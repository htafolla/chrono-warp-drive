import { createHash, generateKeyPairSync, verify } from 'crypto'
import { describe, expect, it } from 'vitest'
import { base58Encode, decodeNearSecret, functionCallTx, receiptEnv, signTransaction } from '../../mcp/nearBroadcast.js'
import {
  PUBLIC_GOVERN_PER_MINUTE,
  RECEIPT_PER_MINUTE,
  SharedWindow,
  authorizeBearer,
  citationOf,
  readNearReceipt,
  storedResult,
} from '../../mcp/nearReceipt.js'

describe('near receipt', () => {
  it('builds the citation the contract recomputes', () => {
    const citation = citationOf({
      recommendation: 'REJECT',
      resonanceScore: '0.5',
      evaluatedAt: '2026-12-04T00:00:00.000Z',
      proposal: 'Scout security report for expressjs/cors.',
    })
    const canonical = 'dynamo|govern_with_solar|REJECT|0.5|2026-12-04T00:00:00.000Z|Scout security report for expressjs/cors.'
    expect(citation).toBe(createHash('sha256').update(canonical).digest('hex'))
  })

  it('stores the judged proposal and the verdict line as one string', () => {
    const report = 'Files analyzed: 6\nNo Critical, High, or Moderate findings.\nMostly clean.'
    const citation = 'ab'.padEnd(64, 'c')
    const stored = storedResult('expressjs/cors', report, 'REJECT', citation)
    expect(stored.proposal.startsWith('Scout security report for expressjs/cors.')).toBe(true)
    expect(stored.result).toBe(`${stored.proposal}\n\nDynamo REJECT. Citation ${citation}.`)
    expect(Buffer.byteLength(stored.result)).toBeLessThanOrEqual(280)
  })

  it('refuses a body that supplies a citation or a hash', () => {
    expect(() => readNearReceipt({
      mailbox: 'shop.testnet',
      jobId: 1,
      repo: 'expressjs/cors',
      report: 'Files analyzed: 1',
      citation: 'aa',
    })).toThrow(/citation or a hash/)
  })

  it('reads a shop, a job, a repo, and a report', () => {
    expect(readNearReceipt({
      mailbox: 'shop.testnet',
      jobId: 2,
      repo: 'expressjs/cors',
      report: 'Files analyzed: 6',
    })).toEqual({
      mailbox: 'shop.testnet',
      jobId: 2,
      repo: 'expressjs/cors',
      report: 'Files analyzed: 6',
    })
  })

  it('shares one window and does not use a caller address', () => {
    const window = new SharedWindow()
    const start = 1_000_000
    for (let i = 0; i < PUBLIC_GOVERN_PER_MINUTE; i += 1) {
      expect(window.take(start + i, PUBLIC_GOVERN_PER_MINUTE)).toBe(true)
    }
    expect(window.take(start + 50, PUBLIC_GOVERN_PER_MINUTE)).toBe(false)
    expect(window.take(start + 60_001, PUBLIC_GOVERN_PER_MINUTE)).toBe(true)
    const receipt = new SharedWindow()
    for (let i = 0; i < RECEIPT_PER_MINUTE; i += 1) {
      expect(receipt.take(start, RECEIPT_PER_MINUTE)).toBe(true)
    }
    expect(receipt.take(start + 1, RECEIPT_PER_MINUTE)).toBe(false)
  })

  it('fails closed when the receipt key is unset and rejects a wrong bearer', () => {
    expect(authorizeBearer('Bearer secret', undefined)).toBe('missing')
    expect(authorizeBearer(undefined, 'secret')).toBe('unauthorized')
    expect(authorizeBearer('Bearer no', 'secret')).toBe('unauthorized')
    expect(authorizeBearer('Bearer secret', 'secret')).toBe('ok')
  })

  it('signs the sha256 of the transaction and refuses mainnet without the spend flag', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519')
    const der = privateKey.export({ format: 'der', type: 'pkcs8' })
    const seed = der.subarray(der.length - 32)
    const rawPub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
    const packed = `ed25519:${base58Encode(Buffer.concat([seed, rawPub]))}`
    const decoded = decodeNearSecret(packed)
    expect(decoded.publicKey.equals(rawPub)).toBe(true)
    const tx = functionCallTx({
      signerId: 'writer.testnet',
      publicKey: rawPub,
      nonce: 3n,
      receiverId: 'receipt.testnet',
      blockHash: createHash('sha256').update('block').digest(),
      method: 'store',
      args: Buffer.from('{}'),
      gas: 50_000_000_000_000n,
    })
    const signature = signTransaction(seed, tx)
    const hash = createHash('sha256').update(tx).digest()
    expect(verify(null, hash, publicKey, signature)).toBe(true)
    expect(() => receiptEnv({ NEAR_RECEIPT_NETWORK: 'mainnet' })).toThrow(/NEAR_SPEND_GO/)
    expect(() => receiptEnv({})).toThrow(/not configured/)
  })
})
