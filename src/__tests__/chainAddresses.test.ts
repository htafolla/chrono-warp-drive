import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as ui from '@/config/contracts'
import * as server from '../../mcp/lib/chainAddresses'
import { formatDivineScore, jsonSafeScore } from '@/lib/divineFrame'

describe('contract addresses', () => {
  it('UI and server name the same contracts', () => {
    expect(ui.REGISTRY_ADDRESS).toBe(server.REGISTRY_ADDRESS)
    expect(ui.VORTEX_TOKEN_ADDRESS).toBe(server.VORTEX_TOKEN_ADDRESS)
    expect(ui.LEGACY_REGISTRY_ADDRESS).toBe(server.LEGACY_REGISTRY_ADDRESS)
    expect(ui.LEGACY_VORTEX_TOKEN_ADDRESS).toBe(server.LEGACY_VORTEX_TOKEN_ADDRESS)
  })

  it('keeps legacy Redis keys for the legacy contracts only', () => {
    expect(server.vortexMintKey(server.LEGACY_VORTEX_TOKEN_ADDRESS)).toBe('dynamo:vortex:mint')
    expect(server.vortexRegisteredKey(server.LEGACY_REGISTRY_ADDRESS)).toBe('dynamo:vortex:registered')
    expect(server.vortexMintKey(server.VORTEX_TOKEN_ADDRESS)).toBe(`dynamo:vortex:mint:${server.VORTEX_TOKEN_ADDRESS.toLowerCase()}`)
    expect(server.vortexRegisteredKey(server.REGISTRY_ADDRESS)).toBe(`dynamo:vortex:registered:${server.REGISTRY_ADDRESS.toLowerCase()}`)
  })
})

describe('per-contract Redis namespacing', () => {
  const NEW_REG = server.REGISTRY_ADDRESS.toLowerCase()
  const NEW_TOK = server.VORTEX_TOKEN_ADDRESS.toLowerCase()

  it('legacy registry keeps the un-suffixed container list and origin hash', () => {
    expect(server.containersKey(server.LEGACY_REGISTRY_ADDRESS)).toBe('dynamo:containers')
    expect(server.containerOriginKey(server.LEGACY_REGISTRY_ADDRESS)).toBe('dynamo:containers:origin')
    expect(server.containersKey(server.LEGACY_REGISTRY_ADDRESS.toUpperCase().replace('0X', '0x'))).toBe('dynamo:containers')
  })

  it('the new registry gets its own container list and origin hash', () => {
    expect(server.containersKey(server.REGISTRY_ADDRESS)).toBe(`dynamo:containers:${NEW_REG}`)
    expect(server.containerOriginKey(server.REGISTRY_ADDRESS)).toBe(`dynamo:containers:origin:${NEW_REG}`)
  })

  it('legacy token keeps the un-suffixed mint queue keys', () => {
    const t = server.LEGACY_VORTEX_TOKEN_ADDRESS
    expect(server.mintBacklogKey(t)).toBe('vortex:mint:backlog')
    expect(server.mintBacklogDeadKey(t)).toBe('vortex:mint:backlog:dead')
    expect(server.mintBacklogLockKey(t)).toBe('vortex:mint:backlog:lock')
    expect(server.mintPendingKey(t)).toBe('vortex:mint:pending')
    expect(server.mintPresendKey(t)).toBe('vortex:mint:presend')
    expect(server.mintSendPrefix(t)).toBe('vortex:mint:send:')
  })

  it('the new token gets its own mint queue keys', () => {
    const t = server.VORTEX_TOKEN_ADDRESS
    expect(server.mintBacklogKey(t)).toBe(`vortex:mint:backlog:${NEW_TOK}`)
    expect(server.mintBacklogDeadKey(t)).toBe(`vortex:mint:backlog:dead:${NEW_TOK}`)
    expect(server.mintBacklogLockKey(t)).toBe(`vortex:mint:backlog:lock:${NEW_TOK}`)
    expect(server.mintPendingKey(t)).toBe(`vortex:mint:pending:${NEW_TOK}`)
    expect(server.mintPresendKey(t)).toBe(`vortex:mint:presend:${NEW_TOK}`)
    expect(server.mintSendPrefix(t)).toBe(`vortex:mint:send:${NEW_TOK}:`)
  })

  it('no current key equals any legacy key, so no legacy row is read or minted', () => {
    const legacy = [
      server.containersKey(server.LEGACY_REGISTRY_ADDRESS),
      server.containerOriginKey(server.LEGACY_REGISTRY_ADDRESS),
      server.mintBacklogKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.mintBacklogDeadKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.mintBacklogLockKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.mintPendingKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.mintPresendKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.mintSendPrefix(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.vortexMintKey(server.LEGACY_VORTEX_TOKEN_ADDRESS),
      server.vortexRegisteredKey(server.LEGACY_REGISTRY_ADDRESS),
    ]
    const current = [
      server.containersKey(server.REGISTRY_ADDRESS),
      server.containerOriginKey(server.REGISTRY_ADDRESS),
      server.mintBacklogKey(server.VORTEX_TOKEN_ADDRESS),
      server.mintBacklogDeadKey(server.VORTEX_TOKEN_ADDRESS),
      server.mintBacklogLockKey(server.VORTEX_TOKEN_ADDRESS),
      server.mintPendingKey(server.VORTEX_TOKEN_ADDRESS),
      server.mintPresendKey(server.VORTEX_TOKEN_ADDRESS),
      server.mintSendPrefix(server.VORTEX_TOKEN_ADDRESS),
      server.vortexMintKey(server.VORTEX_TOKEN_ADDRESS),
      server.vortexRegisteredKey(server.REGISTRY_ADDRESS),
    ]
    for (const k of current) expect(legacy).not.toContain(k)
    expect(new Set(current).size).toBe(current.length)
  })

  it('the origin key that the server writes follows the current registry', async () => {
    const { REDIS_CONTAINER_ORIGIN_KEY, containerOriginHashField } = await import('../../mcp/lib/containerOrigin')
    expect(REDIS_CONTAINER_ORIGIN_KEY).toBe(server.containerOriginKey(server.REGISTRY_ADDRESS))
    expect(containerOriginHashField('0xabc', 'real').key).toBe(`dynamo:containers:origin:${NEW_REG}`)
  })
})

describe('chain-save ledger, token image and autoMint keys', () => {
  const NEW_REG = server.REGISTRY_ADDRESS.toLowerCase()
  const NEW_TOK = server.VORTEX_TOKEN_ADDRESS.toLowerCase()

  it('chain-save prefix: legacy registry unsuffixed, others suffixed', () => {
    expect(server.chainSavePrefix(server.LEGACY_REGISTRY_ADDRESS)).toBe('vortex:chain-save:')
    expect(server.chainSavePrefix(server.REGISTRY_ADDRESS)).toBe(`vortex:chain-save:${NEW_REG}:`)
    expect(server.chainSavePrefix(server.REGISTRY_ADDRESS)).not.toBe(server.chainSavePrefix(server.LEGACY_REGISTRY_ADDRESS))
  })

  it('the ledger row key the server uses is under the current registry prefix', async () => {
    const { CHAIN_SAVE_LEDGER_PREFIX, chainSaveLedgerKey } = await import('../../mcp/lib/chainSaveLedger')
    expect(CHAIN_SAVE_LEDGER_PREFIX).toBe(`vortex:chain-save:${NEW_REG}:`)
    expect(chainSaveLedgerKey('a proposal').startsWith(`vortex:chain-save:${NEW_REG}:`)).toBe(true)
    expect(chainSaveLedgerKey('a proposal').startsWith('vortex:chain-save:0x')).toBe(true)
  })

  it('token image cache: legacy token unsuffixed, current token suffixed', () => {
    expect(server.tokenImageKeyBase(server.LEGACY_VORTEX_TOKEN_ADDRESS)).toBe('dynamo:vortex:token-image')
    expect(server.tokenImageKeyBase(server.VORTEX_TOKEN_ADDRESS)).toBe(`dynamo:vortex:token-image:${NEW_TOK}`)
    // Token id 1 on each token must not share a cache key.
    expect(`${server.tokenImageKeyBase(server.VORTEX_TOKEN_ADDRESS)}:1`).not.toBe(`${server.tokenImageKeyBase(server.LEGACY_VORTEX_TOKEN_ADDRESS)}:1`)
  })

  it('autoMint writes the mint map under the current token key, never the legacy map', () => {
    const src = readFileSync(join(__dirname, '../../mcp/lib/chainPort.ts'), 'utf8')
    expect(src).toContain('client.hset(vortexMintKey(VORTEX_TOKEN_ADDRESS)')
    expect(src).not.toContain("'dynamo:vortex:mint'")
    expect(server.vortexMintKey(server.VORTEX_TOKEN_ADDRESS)).not.toBe('dynamo:vortex:mint')
  })

  it('no server file hardcodes a contract-state Redis key outside chainAddresses.ts', () => {
    const banned = [
      "'dynamo:containers'", "'dynamo:containers:origin'", "'dynamo:vortex:mint'", "'dynamo:vortex:registered'",
      "'dynamo:vortex:token-image'", "'dynamo:vortex:containers'", "'vortex:chain-save:'",
      "'vortex:mint:backlog'", "'vortex:mint:backlog:dead'", "'vortex:mint:backlog:lock'",
      "'vortex:mint:pending'", "'vortex:mint:presend'", "'vortex:mint:send:'",
    ]
    const root = join(__dirname, '../../mcp')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name === 'abi') continue
        const full = join(dir, name)
        if (statSync(full).isDirectory()) walk(full)
        else if (/\.(ts|mjs)$/.test(name)) files.push(full)
      }
    }
    walk(root)
    const hits: string[] = []
    for (const f of files) {
      if (f.endsWith('lib/chainAddresses.ts')) continue
      const text = readFileSync(f, 'utf8')
      for (const b of banned) if (text.includes(b)) hits.push(`${f.replace(root, 'mcp')}: ${b}`)
    }
    expect(hits).toEqual([])
  })

  it('no current key equals any legacy key (adds chain-save and token image)', () => {
    expect(server.chainSavePrefix(server.REGISTRY_ADDRESS)).not.toBe(server.chainSavePrefix(server.LEGACY_REGISTRY_ADDRESS))
    expect(server.tokenImageKeyBase(server.VORTEX_TOKEN_ADDRESS)).not.toBe(server.tokenImageKeyBase(server.LEGACY_VORTEX_TOKEN_ADDRESS))
  })
})

describe('divine S_L display', () => {
  it('shows +∞ as ∞, and survives JSON', () => {
    expect(formatDivineScore(Number.POSITIVE_INFINITY)).toBe('∞')
    expect(formatDivineScore('∞')).toBe('∞')
    expect(formatDivineScore(null)).toBe('—')
    expect(formatDivineScore(1234)).toBe('1.23e+3')
    expect(JSON.parse(JSON.stringify({ s: jsonSafeScore(Number.POSITIVE_INFINITY) })).s).toBe('∞')
  })
})
