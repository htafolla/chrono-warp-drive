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

describe('divine S_L display', () => {
  it('shows +∞ as ∞, and survives JSON', () => {
    expect(formatDivineScore(Number.POSITIVE_INFINITY)).toBe('∞')
    expect(formatDivineScore('∞')).toBe('∞')
    expect(formatDivineScore(null)).toBe('—')
    expect(formatDivineScore(1234)).toBe('1.23e+3')
    expect(JSON.parse(JSON.stringify({ s: jsonSafeScore(Number.POSITIVE_INFINITY) })).s).toBe('∞')
  })
})
