import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { withChainWriteLock } from '../../mcp/lib/contractClient'

describe('deployer nonce lock', () => {
  it('gives a mint and a stored persist different pending nonces', async () => {
    let pending = 4
    let held = 0

    async function readPendingNonce(): Promise<number> {
      return withChainWriteLock(async () => {
        held += 1
        expect(held).toBe(1)
        const nonce = pending
        await new Promise<void>((resolve) => { setTimeout(resolve, 15) })
        pending = nonce + 1
        held -= 1
        return nonce
      })
    }

    const [mintNonce, persistNonce] = await Promise.all([
      readPendingNonce(),
      readPendingNonce(),
    ])
    expect(mintNonce).not.toBe(persistNonce)
    expect([mintNonce, persistNonce].sort((a, b) => a - b)).toEqual([4, 5])
  })

  it('reads mint nonces on the same lock as stored-container persist', () => {
    const source = readFileSync('mcp/lib/chainPort.ts', 'utf8')
    expect(source).not.toContain('withWriteLock')
    const mintReads = source.split('getTransactionCount({ address: account.address, blockTag: \'pending\' })').length - 1
    expect(mintReads).toBe(3)
    expect(source.split('withChainWriteLock').length - 1).toBe(4)
  })
})
