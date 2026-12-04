import { createHash, timingSafeEqual } from 'crypto'

/** In-memory brakes for one process. They are not a global cap. */
export const PUBLIC_GOVERN_PER_MINUTE = 30
export const RECEIPT_PER_MINUTE = 6
export const WINDOW_MS = 60_000
const CHAIN_BYTES = 280

export function scoutProposal(repo: string, report: string): string {
  const summary = report.split('\n').filter((line) =>
    line.includes('Files analyzed')
    || line.includes('Critical')
    || line.includes('High')
    || line.includes('Moderate')
    || line.includes('No Critical')
    || line.includes('critical vulnerability')
    || line.includes('high-severity')
    || line.includes('Mostly clean')
  ).join(' ')
  const text = `Scout security report for ${repo}. ${summary}`.replace(/\s+/g, ' ').trim()
  return text.slice(0, 700)
}

export function chainResult(text: string, maxBytes = CHAIN_BYTES): string {
  if (Buffer.byteLength(text) <= maxBytes) return text
  const match = text.match(/\n*Dynamo [A-Z_]+. Citation [0-9a-f]{64}\.\s*$/)
  if (!match || match.index == null) throw new Error('Dynamo line missing')
  const line = match[0].trim()
  const lineBytes = Buffer.byteLength(line)
  if (lineBytes > maxBytes) throw new Error('Dynamo line does not fit')
  const head = Buffer.from(text.slice(0, match.index).trimEnd())
  const room = maxBytes - lineBytes - 1
  let start = Math.max(0, head.length - room)
  while (start < head.length && (head[start] & 0xc0) === 0x80) start += 1
  const prefix = head.subarray(start).toString('utf8')
  const out = prefix.length > 0 ? `${prefix}\n${line}` : line
  if (Buffer.byteLength(out) > maxBytes) throw new Error('result does not fit')
  return out
}

export function citationOf(verdict: {
  recommendation: string
  resonanceScore: string
  evaluatedAt: string
  proposal: string
}): string {
  const canonical = [
    'dynamo',
    'govern_with_solar',
    verdict.recommendation,
    verdict.resonanceScore,
    verdict.evaluatedAt,
    verdict.proposal,
  ].join('|')
  return createHash('sha256').update(canonical).digest('hex')
}

const LONGEST_TAIL = Buffer.byteLength(`\n\nDynamo NEEDS_REVISION. Citation ${'0'.repeat(64)}.`)

/** The judged text is the text that is stored, minus the verdict line. */
export function judgedProposal(repo: string, report: string): string {
  const full = scoutProposal(repo, report)
  const room = 280 - LONGEST_TAIL
  const bytes = Buffer.from(full)
  if (bytes.length <= room) return full
  let end = room
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1
  return bytes.subarray(0, end).toString('utf8')
}

export function storedResult(repo: string, report: string, recommendation: string, citation: string): {
  proposal: string
  result: string
} {
  const proposal = judgedProposal(repo, report)
  const result = `${proposal}\n\nDynamo ${recommendation}. Citation ${citation}.`
  if (Buffer.byteLength(result) > 280) throw new Error('result does not fit')
  return { proposal, result }
}

/** One shared window. A forwarded IP is not a key. */
export class SharedWindow {
  private stamps: number[] = []

  reset(): void {
    this.stamps = []
  }

  take(now: number, limit: number, windowMs = WINDOW_MS): boolean {
    const floor = now - windowMs
    this.stamps = this.stamps.filter((stamp) => stamp > floor)
    if (this.stamps.length >= limit) return false
    this.stamps.push(now)
    return true
  }
}

export const publicGovernWindow = new SharedWindow()
export const receiptWriteWindow = new SharedWindow()

export function resetNearReceiptWindows(): void {
  publicGovernWindow.reset()
  receiptWriteWindow.reset()
}

export type BearerVerdict = 'ok' | 'missing' | 'unauthorized'

/** Fail closed when the receipt key is unset. The compare does not stop at the first different byte. */
export function authorizeBearer(authorizationHeader: string | undefined, expected: string | undefined): BearerVerdict {
  if (!expected || expected.trim() === '') return 'missing'
  const match = /^Bearer\s+(\S+)$/i.exec((authorizationHeader ?? '').trim())
  if (!match) return 'unauthorized'
  const provided = createHash('sha256').update(match[1]).digest()
  const want = createHash('sha256').update(expected.trim()).digest()
  if (!timingSafeEqual(provided, want)) return 'unauthorized'
  return 'ok'
}

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

export interface NearReceiptRequest {
  mailbox: string
  jobId: number
  repo: string
  report: string
}

/** The body may name the shop, the job, the repo, and the report. It may not name the citation or the hash. */
export function readNearReceipt(value: unknown): NearReceiptRequest | null {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  if ('citation' in body || 'result' in body || 'resultHash' in body || 'hash' in body) {
    throw new Error('A receipt body cannot carry a citation or a hash')
  }
  const mailbox = typeof body.mailbox === 'string' ? body.mailbox.trim() : ''
  const repo = typeof body.repo === 'string' ? body.repo.trim() : ''
  const report = typeof body.report === 'string' ? body.report : ''
  const jobId = typeof body.jobId === 'number' ? body.jobId : Number.NaN
  if (!mailbox || !mailbox.includes('.') || mailbox.length > 64) throw new Error('bad mailbox')
  if (!Number.isInteger(jobId) || jobId < 0) throw new Error('bad job')
  if (!REPO.test(repo)) throw new Error('bad repo')
  if (!report.trim() || Buffer.byteLength(report) > 20_000) throw new Error('bad report')
  return { mailbox, jobId, repo, report }
}
