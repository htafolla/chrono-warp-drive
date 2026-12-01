// Permanent history stays exact while Redis keeps only a bounded tail.
// Older records move to immutable NDJSON chunks. Nothing is trimmed until the
// object store has the same bytes the list still holds.

import { createHash, randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'

export const REDIS_HISTORY_KEY = 'dynamo:history'
export const REDIS_HISTORY_PERMANENT_KEY = 'dynamo:history:permanent'
export const HISTORY_TOTAL_KEY = 'dynamo:history:permanent:total'
export const HISTORY_ARCHIVED_KEY = 'dynamo:history:permanent:archived'
export const HISTORY_LOCK_KEY = 'dynamo:history:permanent:archive-lock'
export const HISTORY_PASSING_KEY = 'dynamo:history:passing'
export const HISTORY_REJECTED_KEY = 'dynamo:history:rejected'
export const HISTORY_CHUNK_SIZE = 10_000
export const HISTORY_TAIL_MAX = 20_000
export const HISTORY_OBJECT_PREFIX = 'dynamo/history/permanent'
export const HISTORY_LOCK_TTL_MS = 15 * 60 * 1000

const MANIFEST_KEY = `${HISTORY_OBJECT_PREFIX}/manifest.json`

export const RELEASE_LOCK_LUA = `if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`

export const REFRESH_LOCK_LUA = `if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
return 0`

export class HistoryArchiveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HistoryArchiveError'
  }
}

export interface HistoryMulti {
  lpush(key: string, value: string): HistoryMulti
  rpush(key: string, value: string): HistoryMulti
  ltrim(key: string, start: number, stop: number): HistoryMulti
  set(key: string, value: string): HistoryMulti
  incr(key: string): HistoryMulti
  exec(): Promise<Array<[Error | null, unknown]> | null>
}

export interface HistoryRedis {
  watch(...keys: string[]): Promise<unknown>
  unwatch(): Promise<unknown>
  multi(): HistoryMulti
  llen(key: string): Promise<number>
  lrange(key: string, start: number, stop: number): Promise<string[]>
  get(key: string): Promise<string | null>
  set(key: string, value: string, ...args: Array<string | number>): Promise<string | null>
  eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<unknown>
  dump?(key: string): Promise<Buffer | null>
}

export interface ObjectStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>
  get(key: string): Promise<Uint8Array | null>
}

export interface ArchiveChunk {
  seq: number
  key: string
  count: number
  sha256: string
  bytes: number
}

export interface ArchiveManifest {
  version: 1
  listKey: string
  chunkSize: number
  tailMax: number
  chunks: ArchiveChunk[]
  chainSha256: string
}

export interface HistoryCounters {
  total: number
  passing: number
  rejected: number
  revision: number
  archived: number
  tail: number
}

export interface HistoryMigrationReport {
  apply: boolean
  alreadyComplete: boolean
  bucketConfigured: boolean
  listLength: number
  exactTotal: number | null
  counterAction: 'present' | 'set' | 'would-set'
  archivedRecords: number
  tailMax: number
  chunkSize: number
  recordsToArchive: number
  tailAfter: number
  chunks: ArchiveChunk[]
  backupRunId: string | null
  dumpKey: string | null
  trimmed: number
  objectsWritten: number
}

export interface MigrationOptions {
  redis: HistoryRedis
  store: ObjectStore | null
  apply: boolean
  includeDump?: boolean
  chunkSize?: number
  tailMax?: number
  backupWindow?: number
  now?: () => Date
}

interface ResolvedOptions {
  chunkSize: number
  tailMax: number
  backupWindow: number
  now: () => Date
}

function resolved(options: MigrationOptions): ResolvedOptions {
  const chunkSize = options.chunkSize ?? HISTORY_CHUNK_SIZE
  const tailMax = options.tailMax ?? HISTORY_TAIL_MAX
  const backupWindow = options.backupWindow ?? 1000
  if (!Number.isInteger(chunkSize) || chunkSize < 1) throw new HistoryArchiveError('chunk size must be a positive integer')
  if (!Number.isInteger(tailMax) || tailMax < 1) throw new HistoryArchiveError('tail max must be a positive integer')
  if (!Number.isInteger(backupWindow) || backupWindow < 1) throw new HistoryArchiveError('backup window must be a positive integer')
  return { chunkSize, tailMax, backupWindow, now: options.now ?? (() => new Date()) }
}

export function sha256Hex(body: Uint8Array): string {
  return createHash('sha256').update(body).digest('hex')
}

export function chainSha256(chunks: readonly { seq: number; count: number; sha256: string }[]): string {
  const lines = chunks.map((chunk) => `${chunk.seq}:${chunk.count}:${chunk.sha256}`)
  const text = lines.length === 0 ? '' : `${lines.join('\n')}\n`
  return sha256Hex(Buffer.from(text, 'utf8'))
}

export function ndjsonBody(lines: readonly string[]): Buffer {
  for (const line of lines) {
    if (line.includes('\n') || line.includes('\r')) {
      throw new HistoryArchiveError('refusing to archive a record that contains a line break')
    }
  }
  return Buffer.from(`${lines.join('\n')}\n`, 'utf8')
}

function parseCount(value: string | null, label: string): number | null {
  if (value == null || value === '') return null
  if (!/^\d+$/.test(value)) throw new HistoryArchiveError(`${label} is not an integer`)
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) throw new HistoryArchiveError(`${label} is out of range`)
  return parsed
}

function requireCount(value: string | null, label: string): number {
  const parsed = parseCount(value, label)
  if (parsed == null) throw new HistoryArchiveError(`${label} is missing`)
  return parsed
}

function bytesOf(body: Uint8Array): Buffer {
  return Buffer.from(body)
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return bytesOf(left).equals(bytesOf(right))
}

export async function readHistoryCounters(redis: HistoryRedis): Promise<HistoryCounters> {
  const stored = parseCount(await redis.get(HISTORY_TOTAL_KEY), HISTORY_TOTAL_KEY)
  const tail = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
  const total = stored == null ? tail : stored
  const passing = parseCount(await redis.get(HISTORY_PASSING_KEY), HISTORY_PASSING_KEY) ?? 0
  const rejected = parseCount(await redis.get(HISTORY_REJECTED_KEY), HISTORY_REJECTED_KEY) ?? 0
  const archived = parseCount(await redis.get(HISTORY_ARCHIVED_KEY), HISTORY_ARCHIVED_KEY) ?? 0
  return {
    total,
    passing,
    rejected,
    revision: total - passing - rejected,
    archived,
    tail,
  }
}

export async function commitHistoryPush(
  redis: HistoryRedis,
  raw: string,
  recommendation: string,
  maxRecent = 10_000,
): Promise<void> {
  if (raw.includes('\n') || raw.includes('\r')) {
    throw new HistoryArchiveError('refusing to store a history record that contains a line break')
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await redis.watch(
      REDIS_HISTORY_KEY,
      REDIS_HISTORY_PERMANENT_KEY,
      HISTORY_TOTAL_KEY,
      HISTORY_PASSING_KEY,
      HISTORY_REJECTED_KEY,
    )
    try {
      const existing = await redis.get(HISTORY_TOTAL_KEY)
      const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
      let tx = redis.multi()
        .lpush(REDIS_HISTORY_KEY, raw)
        .ltrim(REDIS_HISTORY_KEY, 0, maxRecent - 1)
        .rpush(REDIS_HISTORY_PERMANENT_KEY, raw)
      if (existing == null || existing === '') tx = tx.set(HISTORY_TOTAL_KEY, String(length + 1))
      else tx = tx.incr(HISTORY_TOTAL_KEY)
      if (recommendation === 'PASS') tx = tx.incr(HISTORY_PASSING_KEY)
      else if (recommendation === 'REJECT') tx = tx.incr(HISTORY_REJECTED_KEY)
      const result = await tx.exec()
      if (result !== null) return
    } catch (err) {
      await redis.unwatch().catch(() => undefined)
      throw err
    }
  }
  throw new HistoryArchiveError('history push lost a race')
}

function emptyManifest(chunkSize: number, tailMax: number): ArchiveManifest {
  return {
    version: 1,
    listKey: REDIS_HISTORY_PERMANENT_KEY,
    chunkSize,
    tailMax,
    chunks: [],
    chainSha256: chainSha256([]),
  }
}

function isChunk(value: unknown): value is ArchiveChunk {
  if (!value || typeof value !== 'object') return false
  const chunk = value as Partial<ArchiveChunk>
  return typeof chunk.seq === 'number'
    && typeof chunk.key === 'string'
    && typeof chunk.count === 'number'
    && typeof chunk.sha256 === 'string'
    && typeof chunk.bytes === 'number'
}

function parseManifest(raw: Uint8Array): ArchiveManifest {
  let parsed: unknown
  try {
    parsed = JSON.parse(bytesOf(raw).toString('utf8'))
  } catch {
    throw new HistoryArchiveError('history manifest is not JSON')
  }
  if (!parsed || typeof parsed !== 'object') throw new HistoryArchiveError('history manifest is not an object')
  const manifest = parsed as Partial<ArchiveManifest>
  if (manifest.version !== 1) throw new HistoryArchiveError('history manifest version is not supported')
  if (manifest.listKey !== REDIS_HISTORY_PERMANENT_KEY) throw new HistoryArchiveError('history manifest is for a different list')
  if (typeof manifest.chunkSize !== 'number' || typeof manifest.tailMax !== 'number') {
    throw new HistoryArchiveError('history manifest sizes are invalid')
  }
  if (!Array.isArray(manifest.chunks) || !manifest.chunks.every(isChunk)) {
    throw new HistoryArchiveError('history manifest chunks are invalid')
  }
  const chain = chainSha256(manifest.chunks)
  if (manifest.chainSha256 !== chain) throw new HistoryArchiveError('history manifest chain hash does not match')
  for (let index = 0; index < manifest.chunks.length; index += 1) {
    const chunk = manifest.chunks[index]
    if (chunk.seq !== index + 1) throw new HistoryArchiveError('history manifest sequence has a gap')
    if (chunk.key !== chunkKey(chunk.seq)) throw new HistoryArchiveError('history manifest chunk key does not match its sequence')
  }
  return {
    version: 1,
    listKey: REDIS_HISTORY_PERMANENT_KEY,
    chunkSize: manifest.chunkSize,
    tailMax: manifest.tailMax,
    chunks: manifest.chunks,
    chainSha256: chain,
  }
}

export async function readManifest(store: ObjectStore): Promise<ArchiveManifest | null> {
  const raw = await store.get(MANIFEST_KEY)
  if (!raw) return null
  return parseManifest(raw)
}

export async function loadManifest(store: ObjectStore, chunkSize: number, tailMax: number): Promise<ArchiveManifest> {
  const existing = await readManifest(store)
  if (!existing) return emptyManifest(chunkSize, tailMax)
  if (existing.chunks.length > 0) {
    if (existing.chunkSize !== chunkSize) throw new HistoryArchiveError('manifest chunk size does not match this run')
    if (existing.tailMax !== tailMax) throw new HistoryArchiveError('manifest tail max does not match this run')
  }
  return { ...existing, chunkSize, tailMax }
}

function chunkKey(seq: number): string {
  return `${HISTORY_OBJECT_PREFIX}/chunks/${String(seq).padStart(6, '0')}.ndjson`
}

function chunkManifestKey(seq: number): string {
  return `${HISTORY_OBJECT_PREFIX}/manifests/${String(seq).padStart(6, '0')}.json`
}

function runIdOf(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

class WriteCounter {
  count = 0
}

async function putBytes(
  store: ObjectStore,
  key: string,
  body: Uint8Array,
  contentType: string,
  mode: 'immutable' | 'replace',
  writes: WriteCounter,
): Promise<void> {
  const existing = await store.get(key)
  if (existing && sameBytes(existing, body)) return
  if (existing && mode === 'immutable') throw new HistoryArchiveError(`refusing to overwrite ${key}`)
  await store.put(key, body, contentType)
  writes.count += 1
  const stored = await store.get(key)
  if (!stored || !sameBytes(stored, body)) throw new HistoryArchiveError(`verification failed for ${key}`)
}

async function tryLock(redis: HistoryRedis): Promise<string | null> {
  const token = randomUUID()
  const result = await redis.set(HISTORY_LOCK_KEY, token, 'PX', HISTORY_LOCK_TTL_MS, 'NX')
  return result === 'OK' ? token : null
}

async function refreshLock(redis: HistoryRedis, token: string): Promise<void> {
  const result = await redis.eval(REFRESH_LOCK_LUA, 1, HISTORY_LOCK_KEY, token, String(HISTORY_LOCK_TTL_MS))
  if (Number(result) !== 1) throw new HistoryArchiveError('history archive lock was lost')
}

async function releaseLock(redis: HistoryRedis, token: string): Promise<void> {
  await redis.eval(RELEASE_LOCK_LUA, 1, HISTORY_LOCK_KEY, token).catch(() => undefined)
}

function recordedCount(manifest: ArchiveManifest): number {
  return manifest.chunks.reduce((sum, chunk) => sum + chunk.count, 0)
}

function trimmedChunkCount(chunks: readonly ArchiveChunk[], archived: number): number {
  let sum = 0
  for (let index = 0; index < chunks.length; index += 1) {
    if (sum === archived) return index
    sum += chunks[index].count
    if (sum > archived) throw new HistoryArchiveError('archived counter is not on a chunk boundary')
  }
  if (sum !== archived) throw new HistoryArchiveError('archived counter does not match the manifest')
  return chunks.length
}

async function readSlice(redis: HistoryRedis, count: number): Promise<string[]> {
  const rows = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, 0, count - 1)
  if (rows.length !== count) throw new HistoryArchiveError('history shortened while archiving')
  return rows
}

async function trimArchived(redis: HistoryRedis, drop: number, archived: number): Promise<void> {
  const result = await redis.multi()
    .ltrim(REDIS_HISTORY_PERMANENT_KEY, drop, -1)
    .set(HISTORY_ARCHIVED_KEY, String(archived))
    .exec()
  if (result === null) throw new HistoryArchiveError('history trim lost a race')
}

async function verifyObject(store: ObjectStore, key: string, digest: string, count: number): Promise<void> {
  const stored = await store.get(key)
  if (!stored) throw new HistoryArchiveError(`archived object ${key} is missing`)
  const body = bytesOf(stored)
  if (sha256Hex(body) !== digest) throw new HistoryArchiveError(`archived object ${key} failed verification`)
  const text = body.toString('utf8')
  if (!text.endsWith('\n')) throw new HistoryArchiveError(`archived object ${key} failed verification`)
  const lines = text.slice(0, -1).split('\n')
  if (lines.length !== count) throw new HistoryArchiveError(`archived object ${key} failed verification`)
}

async function commitChunk(
  redis: HistoryRedis,
  store: ObjectStore,
  manifest: ArchiveManifest,
  rows: string[],
  writes: WriteCounter,
): Promise<ArchiveManifest> {
  const body = ndjsonBody(rows)
  const digest = sha256Hex(body)
  const seq = manifest.chunks.length + 1
  const key = chunkKey(seq)
  const committed = manifest.chunks.some((chunk) => chunk.key === key)
  await putBytes(store, key, body, 'application/x-ndjson', committed ? 'immutable' : 'replace', writes)
  const again = await readSlice(redis, rows.length)
  if (sha256Hex(ndjsonBody(again)) !== digest) {
    throw new HistoryArchiveError('redis prefix changed while uploading a chunk')
  }
  await verifyObject(store, key, digest, rows.length)
  const chunk: ArchiveChunk = { seq, key, count: rows.length, sha256: digest, bytes: body.length }
  const chunks = [...manifest.chunks, chunk]
  const next: ArchiveManifest = {
    version: 1,
    listKey: REDIS_HISTORY_PERMANENT_KEY,
    chunkSize: manifest.chunkSize,
    tailMax: manifest.tailMax,
    chunks,
    chainSha256: chainSha256(chunks),
  }
  const encoded = Buffer.from(JSON.stringify(next), 'utf8')
  await putBytes(store, MANIFEST_KEY, encoded, 'application/json', 'replace', writes)
  const sidecar = Buffer.from(JSON.stringify({ ...chunk, chainSha256: next.chainSha256 }), 'utf8')
  await putBytes(store, chunkManifestKey(seq), sidecar, 'application/json', 'immutable', writes)
  await trimArchived(redis, rows.length, recordedCount(next))
  return next
}

async function archiveNextChunk(
  redis: HistoryRedis,
  store: ObjectStore,
  manifest: ArchiveManifest,
  archived: number,
  exactTail: boolean,
  writes: WriteCounter,
): Promise<{ manifest: ArchiveManifest; archived: number; trimmed: number } | null> {
  const done = trimmedChunkCount(manifest.chunks, archived)
  const pending = manifest.chunks[done]
  if (pending) {
    const rows = await readSlice(redis, pending.count)
    if (sha256Hex(ndjsonBody(rows)) !== pending.sha256) {
      throw new HistoryArchiveError(`redis prefix no longer matches archived chunk ${pending.seq}`)
    }
    await verifyObject(store, pending.key, pending.sha256, pending.count)
    const nextArchived = archived + pending.count
    await trimArchived(redis, pending.count, nextArchived)
    return { manifest, archived: nextArchived, trimmed: pending.count }
  }
  const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
  const excess = length - manifest.tailMax
  if (excess <= 0) return null
  if (!exactTail && excess < manifest.chunkSize) return null
  const take = Math.min(manifest.chunkSize, excess)
  const rows = await readSlice(redis, take)
  const next = await commitChunk(redis, store, manifest, rows, writes)
  return { manifest: next, archived: recordedCount(next), trimmed: take }
}

async function exportSnapshot(
  redis: HistoryRedis,
  store: ObjectStore,
  snapshot: number,
  runId: string,
  window: number,
  writes: WriteCounter,
): Promise<void> {
  const parts: ArchiveChunk[] = []
  let seq = 0
  for (let offset = 0; offset < snapshot; offset += window) {
    seq += 1
    const take = Math.min(window, snapshot - offset)
    const rows = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, offset, offset + take - 1)
    if (rows.length !== take) throw new HistoryArchiveError('history changed during backup export')
    const body = ndjsonBody(rows)
    const digest = sha256Hex(body)
    const key = `${HISTORY_OBJECT_PREFIX}/backups/${runId}/parts/${String(seq).padStart(6, '0')}.ndjson`
    await putBytes(store, key, body, 'application/x-ndjson', 'immutable', writes)
    const check = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, offset, offset + take - 1)
    if (sha256Hex(ndjsonBody(check)) !== digest) throw new HistoryArchiveError('history changed during backup export')
    await verifyObject(store, key, digest, take)
    parts.push({ seq, key, count: take, sha256: digest, bytes: body.length })
  }
  const manifest = {
    version: 1,
    kind: 'full-export',
    listKey: REDIS_HISTORY_PERMANENT_KEY,
    runId,
    listLength: snapshot,
    parts,
    chainSha256: chainSha256(parts),
  }
  const key = `${HISTORY_OBJECT_PREFIX}/backups/${runId}/manifest.json`
  await putBytes(store, key, Buffer.from(JSON.stringify(manifest), 'utf8'), 'application/json', 'immutable', writes)
}

async function uploadDump(
  redis: HistoryRedis,
  store: ObjectStore,
  runId: string,
  length: number,
  writes: WriteCounter,
): Promise<string | null> {
  if (typeof redis.dump !== 'function') throw new HistoryArchiveError('redis DUMP is not available')
  const dumped = await redis.dump(REDIS_HISTORY_PERMANENT_KEY)
  if (dumped == null) {
    if (length === 0) return null
    throw new HistoryArchiveError('redis DUMP returned nothing')
  }
  const body = Buffer.isBuffer(dumped) ? dumped : Buffer.from(dumped)
  const key = `${HISTORY_OBJECT_PREFIX}/backups/${runId}/key.dump`
  await putBytes(store, key, body, 'application/octet-stream', 'immutable', writes)
  return key
}

async function ensureExactTotal(redis: HistoryRedis): Promise<number> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await redis.watch(HISTORY_TOTAL_KEY, REDIS_HISTORY_PERMANENT_KEY)
    try {
      const existing = parseCount(await redis.get(HISTORY_TOTAL_KEY), HISTORY_TOTAL_KEY)
      if (existing != null) {
        await redis.unwatch()
        return existing
      }
      const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
      const result = await redis.multi().set(HISTORY_TOTAL_KEY, String(length)).exec()
      if (result !== null) return length
    } catch (err) {
      await redis.unwatch().catch(() => undefined)
      throw err
    }
  }
  throw new HistoryArchiveError('history total counter lost a race')
}

async function ensureArchivedZero(redis: HistoryRedis): Promise<void> {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await redis.watch(HISTORY_ARCHIVED_KEY)
    try {
      const existing = await redis.get(HISTORY_ARCHIVED_KEY)
      if (existing != null && existing !== '') {
        await redis.unwatch()
        return
      }
      const result = await redis.multi().set(HISTORY_ARCHIVED_KEY, '0').exec()
      if (result !== null) return
    } catch (err) {
      await redis.unwatch().catch(() => undefined)
      throw err
    }
  }
  throw new HistoryArchiveError('history archived counter lost a race')
}

function settled(length: number, tailMax: number, total: number | null, archived: number | null, manifest: ArchiveManifest): boolean {
  if (total == null || archived == null) return false
  if (length > tailMax) return false
  return archived === recordedCount(manifest)
}

async function planChunks(
  redis: HistoryRedis,
  manifest: ArchiveManifest,
  archived: number,
): Promise<ArchiveChunk[]> {
  const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
  const excess = Math.max(0, length - manifest.tailMax)
  const planned: ArchiveChunk[] = []
  let offset = 0
  const done = manifest.chunks.length === 0 ? 0 : trimmedChunkCount(manifest.chunks, archived)
  const pending = manifest.chunks.slice(done)
  for (const chunk of pending) {
    const rows = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, offset, offset + chunk.count - 1)
    if (rows.length !== chunk.count || sha256Hex(ndjsonBody(rows)) !== chunk.sha256) {
      throw new HistoryArchiveError(`redis prefix no longer matches archived chunk ${chunk.seq}`)
    }
    planned.push(chunk)
    offset += chunk.count
  }
  let seq = manifest.chunks.length
  while (offset < excess) {
    const take = Math.min(manifest.chunkSize, excess - offset)
    const rows = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, offset, offset + take - 1)
    if (rows.length !== take) throw new HistoryArchiveError('history changed while planning the archive')
    const body = ndjsonBody(rows)
    seq += 1
    planned.push({
      seq,
      key: chunkKey(seq),
      count: take,
      sha256: sha256Hex(body),
      bytes: body.length,
    })
    offset += take
  }
  return planned
}

export async function runHistoryMigration(options: MigrationOptions): Promise<HistoryMigrationReport> {
  const settings = resolved(options)
  const { redis, store } = options
  const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
  const exactTotal = parseCount(await redis.get(HISTORY_TOTAL_KEY), HISTORY_TOTAL_KEY)
  const archivedValue = await redis.get(HISTORY_ARCHIVED_KEY)
  const archived = parseCount(archivedValue, HISTORY_ARCHIVED_KEY)
  const manifest = store
    ? await loadManifest(store, settings.chunkSize, settings.tailMax)
    : emptyManifest(settings.chunkSize, settings.tailMax)
  const base: HistoryMigrationReport = {
    apply: options.apply,
    alreadyComplete: settled(length, settings.tailMax, exactTotal, archived, manifest),
    bucketConfigured: store != null,
    listLength: length,
    exactTotal: exactTotal ?? length,
    counterAction: exactTotal == null ? 'would-set' : 'present',
    archivedRecords: archived ?? 0,
    tailMax: settings.tailMax,
    chunkSize: settings.chunkSize,
    recordsToArchive: Math.max(0, length - settings.tailMax),
    tailAfter: Math.min(length, settings.tailMax),
    chunks: [],
    backupRunId: null,
    dumpKey: null,
    trimmed: 0,
    objectsWritten: 0,
  }
  if (!options.apply) {
    if (base.recordsToArchive > 0 || manifest.chunks.length > 0) {
      base.chunks = await planChunks(redis, manifest, archived ?? 0)
    }
    return base
  }
  if (!store) throw new HistoryArchiveError('history archive bucket is not configured')
  if (base.alreadyComplete) {
    base.chunks = manifest.chunks
    base.counterAction = 'present'
    return base
  }
  const token = await tryLock(redis)
  if (!token) throw new HistoryArchiveError('history archive is already running')
  const writes = new WriteCounter()
  try {
    const runId = runIdOf(settings.now())
    const snapshot = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
    if (options.includeDump) base.dumpKey = await uploadDump(redis, store, runId, snapshot, writes)
    await exportSnapshot(redis, store, snapshot, runId, settings.backupWindow, writes)
    base.backupRunId = runId
    const total = await ensureExactTotal(redis)
    base.exactTotal = total
    base.counterAction = exactTotal == null ? 'set' : 'present'
    let current = await loadManifest(store, settings.chunkSize, settings.tailMax)
    let archivedNow = parseCount(await redis.get(HISTORY_ARCHIVED_KEY), HISTORY_ARCHIVED_KEY) ?? 0
    let trimmed = 0
    for (;;) {
      await refreshLock(redis, token)
      const step = await archiveNextChunk(redis, store, current, archivedNow, true, writes)
      if (!step) break
      current = step.manifest
      archivedNow = step.archived
      trimmed += step.trimmed
    }
    if (recordedCount(current) === 0) await ensureArchivedZero(redis)
    const after = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
    const archivedAfter = parseCount(await redis.get(HISTORY_ARCHIVED_KEY), HISTORY_ARCHIVED_KEY)
    base.listLength = after
    base.archivedRecords = archivedAfter ?? 0
    base.recordsToArchive = Math.max(0, after - settings.tailMax)
    base.tailAfter = after
    base.chunks = current.chunks
    base.trimmed = trimmed
    base.objectsWritten = writes.count
    base.alreadyComplete = settled(after, settings.tailMax, base.exactTotal, archivedAfter, current)
    return base
  } finally {
    await releaseLock(redis, token)
  }
}

export async function maintainPermanentTail(
  redis: HistoryRedis,
  store: ObjectStore | null,
  options?: { chunkSize?: number; tailMax?: number },
): Promise<void> {
  if (!store) return
  const archivedRaw = await redis.get(HISTORY_ARCHIVED_KEY)
  if (archivedRaw == null || archivedRaw === '') return
  const chunkSize = options?.chunkSize ?? HISTORY_CHUNK_SIZE
  const tailMax = options?.tailMax ?? HISTORY_TAIL_MAX
  const length = await redis.llen(REDIS_HISTORY_PERMANENT_KEY)
  if (length < tailMax + chunkSize) return
  const token = await tryLock(redis)
  if (!token) return
  const writes = new WriteCounter()
  try {
    await refreshLock(redis, token)
    const manifest = await loadManifest(store, chunkSize, tailMax)
    const archived = requireCount(await redis.get(HISTORY_ARCHIVED_KEY), HISTORY_ARCHIVED_KEY)
    await archiveNextChunk(redis, store, manifest, archived, false, writes)
  } finally {
    await releaseLock(redis, token)
  }
}

interface BackupMeta {
  kind: 'meta'
  success: true
  timestamp: string
  total: number
  passing: number
  rejected: number
  revision: number
  archived: number
  tail: number
}

function encodeLine(value: unknown): Buffer {
  return Buffer.from(`${JSON.stringify(value)}\n`, 'utf8')
}

async function* iterateBackup(
  redis: HistoryRedis,
  store: ObjectStore | null,
  manifest: ArchiveManifest,
  stats: HistoryCounters,
  pageSize: number,
  now: Date,
): AsyncGenerator<Buffer> {
  const meta: BackupMeta = {
    kind: 'meta',
    success: true,
    timestamp: now.toISOString(),
    total: stats.total,
    passing: stats.passing,
    rejected: stats.rejected,
    revision: stats.revision,
    archived: recordedCount(manifest),
    tail: stats.tail,
  }
  yield encodeLine(meta)
  let emitted = 0
  for (const chunk of manifest.chunks) {
    if (!store) throw new HistoryArchiveError('history archive bucket is not configured')
    const stored = await store.get(chunk.key)
    if (!stored) throw new HistoryArchiveError(`archived object ${chunk.key} is missing`)
    const body = bytesOf(stored)
    if (sha256Hex(body) !== chunk.sha256) throw new HistoryArchiveError(`archived object ${chunk.key} failed verification`)
    const text = body.toString('utf8')
    if (!text.endsWith('\n')) throw new HistoryArchiveError(`archived object ${chunk.key} failed verification`)
    const lines = text.slice(0, -1).split('\n')
    if (lines.length !== chunk.count) throw new HistoryArchiveError(`archived object ${chunk.key} failed verification`)
    for (const line of lines) {
      emitted += 1
      yield encodeLine(entryLine(line))
    }
  }
  const tail = stats.tail
  for (let offset = 0; offset < tail; offset += pageSize) {
    const take = Math.min(pageSize, tail - offset)
    const rows = await redis.lrange(REDIS_HISTORY_PERMANENT_KEY, offset, offset + take - 1)
    if (rows.length !== take) throw new HistoryArchiveError('history changed during backup')
    for (const row of rows) {
      emitted += 1
      yield encodeLine(entryLine(row))
    }
  }
  yield encodeLine({
    kind: 'end',
    count: emitted,
    total: stats.total,
    ok: emitted === recordedCount(manifest) + tail,
  })
}

function entryLine(raw: string): { kind: 'entry'; entry: unknown } | { kind: 'entry'; invalid: true; raw: string } {
  try {
    return { kind: 'entry', entry: JSON.parse(raw) as unknown }
  } catch {
    return { kind: 'entry', invalid: true, raw }
  }
}

export async function openHistoryBackup(
  redis: HistoryRedis,
  store: ObjectStore | null,
  options?: { pageSize?: number; now?: () => Date },
): Promise<Readable> {
  const pageSize = options?.pageSize ?? 500
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new HistoryArchiveError('backup page size must be a positive integer')
  const manifest = store
    ? await readManifest(store) ?? emptyManifest(HISTORY_CHUNK_SIZE, HISTORY_TAIL_MAX)
    : emptyManifest(HISTORY_CHUNK_SIZE, HISTORY_TAIL_MAX)
  const stats = await readHistoryCounters(redis)
  if (stats.total !== recordedCount(manifest) + stats.tail) {
    throw new HistoryArchiveError('history archive does not account for the exact total')
  }
  const now = (options?.now ?? (() => new Date()))()
  return Readable.from(iterateBackup(redis, store, manifest, stats, pageSize, now))
}
