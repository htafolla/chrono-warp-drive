import { createHash, createPrivateKey, sign } from 'crypto'

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex')

export interface StoreArgs {
  mailbox: string
  jobId: number
  result: string
  verdict: string
  resonanceJson: string
  evaluatedAt: string
  proposal: string
  citation: string
}

export interface ReceiptEnv {
  rpc: string
  contract: string
  writer: string
  secretKey: string
  network: 'testnet' | 'mainnet'
  spendGo: boolean
}

export function receiptEnv(env: NodeJS.ProcessEnv = process.env): ReceiptEnv {
  const network = env.NEAR_RECEIPT_NETWORK === 'mainnet' ? 'mainnet' : 'testnet'
  if (network === 'mainnet' && env.NEAR_SPEND_GO !== '1') {
    throw new Error('mainnet receipt needs NEAR_SPEND_GO=1')
  }
  const contract = env.NEAR_RECEIPT_CONTRACT?.trim() || ''
  const writer = env.NEAR_WRITER_ACCOUNT?.trim() || ''
  const secretKey = env.NEAR_WRITER_KEY?.trim() || ''
  if (!contract || !writer || !secretKey) throw new Error('Receipt writer is not configured')
  const rpc = (env.NEAR_RECEIPT_RPC || (network === 'mainnet'
    ? 'https://rpc.mainnet.fastnear.com'
    : 'https://rpc.testnet.fastnear.com')).replace(/\/$/, '')
  return { rpc, contract, writer, secretKey, network, spendGo: env.NEAR_SPEND_GO === '1' }
}

export function decodeNearSecret(value: string): { seed: Buffer; publicKey: Buffer } {
  const raw = value.startsWith('ed25519:') ? value.slice('ed25519:'.length) : value
  const bytes = base58Decode(raw)
  if (bytes.length !== 64) throw new Error('Receipt writer key has the wrong length')
  return { seed: bytes.subarray(0, 32), publicKey: bytes.subarray(32) }
}

export function signTransaction(seed: Buffer, tx: Buffer): Buffer {
  const hash = createHash('sha256').update(tx).digest()
  const key = createPrivateKey({ key: Buffer.concat([PKCS8_PREFIX, seed]), format: 'der', type: 'pkcs8' })
  return sign(null, hash, key)
}

export function functionCallTx(input: {
  signerId: string
  publicKey: Buffer
  nonce: bigint
  receiverId: string
  blockHash: Buffer
  method: string
  args: Buffer
  gas: bigint
}): Buffer {
  const out: Buffer[] = []
  out.push(borshString(input.signerId))
  out.push(Buffer.from([0]), input.publicKey)
  out.push(u64(input.nonce))
  out.push(borshString(input.receiverId))
  if (input.blockHash.length !== 32) throw new Error('bad block hash')
  out.push(input.blockHash)
  out.push(u32(1))
  out.push(Buffer.from([2]))
  out.push(borshString(input.method))
  out.push(u32(input.args.length), input.args)
  out.push(u64(input.gas))
  out.push(u128(0n))
  return Buffer.concat(out)
}

export function signedTxBytes(tx: Buffer, signature: Buffer): Buffer {
  if (signature.length !== 64) throw new Error('bad signature')
  return Buffer.concat([tx, Buffer.from([0]), signature])
}

export async function broadcastStore(
  args: StoreArgs,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  call?: { contract: string; method: string; gas: bigint; args: Record<string, unknown> },
): Promise<string> {
  const cfg = receiptEnv(env)
  if (call) cfg.contract = call.contract
  const { seed, publicKey } = decodeNearSecret(cfg.secretKey)
  const viewed = await viewKey(fetchImpl, cfg.rpc, cfg.writer, publicKey)
  const nonce = viewed.nonce + 1n
  const argsJson = Buffer.from(JSON.stringify(call?.args ?? {
    mailbox: args.mailbox,
    job_id: args.jobId,
    result: args.result,
    verdict: args.verdict,
    resonance_json: args.resonanceJson,
    evaluated_at: args.evaluatedAt,
    proposal: args.proposal,
    citation: args.citation,
  }))
  const tx = functionCallTx({
    signerId: cfg.writer,
    publicKey,
    nonce,
    receiverId: cfg.contract,
    blockHash: viewed.blockHash,
    method: call?.method ?? 'store',
    args: argsJson,
    gas: call?.gas ?? 50_000_000_000_000n,
  })
  const signature = signTransaction(seed, tx)
  const body = signedTxBytes(tx, signature).toString('base64')
  const response = await fetchImpl(cfg.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'receipt',
      method: 'broadcast_tx_commit',
      params: [body],
    }),
  })
  const text = await response.text()
  if (text.includes(cfg.secretKey) || text.includes(base58Encode(Buffer.concat([seed, publicKey])))) {
    throw new Error('receipt broadcast leaked the writer key')
  }
  const parsed = JSON.parse(text) as { result?: { transaction?: { hash?: string }; status?: { Failure?: unknown; SuccessValue?: string } }; error?: { message?: string } }
  if (parsed.error) throw new Error(parsed.error.message || 'receipt broadcast failed')
  const failure = parsed.result?.status?.Failure
  if (failure) {
    const detail = JSON.stringify(failure)
    const panic = detail.match(/Smart contract panicked: ([^"]+)/)
    throw new Error(panic ? panic[1].slice(0, 180) : 'receipt store failed')
  }
  const hash = parsed.result?.transaction?.hash
  if (!hash) throw new Error('receipt broadcast returned no hash')
  return hash
}

async function viewKey(fetchImpl: typeof fetch, rpc: string, account: string, publicKey: Buffer): Promise<{ nonce: bigint; blockHash: Buffer }> {
  const pk = `ed25519:${base58Encode(publicKey)}`
  const response = await fetchImpl(rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'key',
      method: 'query',
      params: { request_type: 'view_access_key', finality: 'final', account_id: account, public_key: pk },
    }),
  })
  const text = await response.text()
  const nonce = text.match(/"nonce"\s*:\s*"?(\d+)"?/)
  const block = text.match(/"block_hash"\s*:\s*"([^"]+)"/)
  if (!nonce || !block) throw new Error('Receipt writer key was not found')
  return { nonce: BigInt(nonce[1]), blockHash: base58Decode(block[1]) }
}

function borshString(value: string): Buffer {
  const bytes = Buffer.from(value)
  return Buffer.concat([u32(bytes.length), bytes])
}

function u32(value: number): Buffer {
  const out = Buffer.alloc(4)
  out.writeUInt32LE(value)
  return out
}

function u64(value: bigint): Buffer {
  const out = Buffer.alloc(8)
  out.writeBigUInt64LE(value)
  return out
}

function u128(value: bigint): Buffer {
  const out = Buffer.alloc(16)
  out.writeBigUInt64LE(value & ((1n << 64n) - 1n), 0)
  out.writeBigUInt64LE(value >> 64n, 8)
  return out
}

export function base58Decode(value: string): Buffer {
  let n = 0n
  for (const ch of value) {
    const i = B58.indexOf(ch)
    if (i < 0) throw new Error('bad base58')
    n = n * 58n + BigInt(i)
  }
  let hex = n.toString(16)
  if (hex.length % 2) hex = `0${hex}`
  const zeros = value.match(/^1*/)?.[0].length ?? 0
  return Buffer.concat([Buffer.alloc(zeros), Buffer.from(hex || '00', 'hex')])
}

export function base58Encode(bytes: Buffer): string {
  let n = BigInt(`0x${bytes.toString('hex') || '0'}`)
  let out = ''
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out
    n /= 58n
  }
  for (const byte of bytes) {
    if (byte !== 0) break
    out = `1${out}`
  }
  return out || '1'
}
