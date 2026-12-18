import { afterEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../mcp/index'
import { solarDataFetcher } from '../../mcp/lib/solarDataFetcher.js'

const HAMMER = 'https://hammer.rippel.ai'
const SOLAR = {
  timestamp: '2026-05-10T23:55:00.000Z',
  source: 'NOAA_SWPC' as const,
  xray: { short: 1e-6, long: 2e-6, hardnessRatio: 0.5, flareClass: 'C' as const },
  particles: {
    protons: { ge1: 1, ge5: 1, ge10: 1, ge30: 0, ge50: 0, ge100: 0 },
    electrons: { ge2MeV: 1 },
    spectralIndex: 2.5,
  },
  magnetometer: { hp: 10, he: 10, hn: 10, total: 17, perturbation: 5 },
  solarWind: { speed: 400, density: 5, temperature: 1e5, bz: 0, bt: 5 },
  kpIndex: 3,
  activityLevel: 'moderate' as const,
  channelStatus: {
    xray: 'ok' as const, protons: 'ok' as const, electrons: 'ok' as const,
    mag: 'ok' as const, wind: 'ok' as const, kp: 'ok' as const,
  },
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('govern_with_solar deprecation', () => {
  it('points /.well-known/x402 at witness_with_solar and keeps govern discoverable', async () => {
    const res = await app.request('/.well-known/x402')
    expect(res.status).toBe(200)
    const body = await res.json() as {
      x402Version?: number
      note?: string
      resource?: string
      accepts?: unknown[]
      primary?: { witness?: string; keys?: string; verify?: string }
      deprecated?: { govern_with_solar?: { resource?: string; successor?: string; keys?: string; verify?: string } }
      resources?: string[]
    }
    expect(body.x402Version).toBe(2)
    expect(body.accepts?.length).toBeGreaterThan(0)
    expect(body.resource).toBe(`${HAMMER}/witness_with_solar`)
    expect(body.note).toMatch(/witness_with_solar is the primary/i)
    expect(body.note).toMatch(/deprecated/i)
    expect(body.primary?.witness).toBe(`${HAMMER}/witness_with_solar`)
    expect(body.primary?.keys).toBe(`${HAMMER}/.well-known/witness-keys.json`)
    expect(body.primary?.verify).toBe(`${HAMMER}/verify`)
    expect(body.deprecated?.govern_with_solar?.resource).toBe(`${HAMMER}/govern_with_solar`)
    expect(body.deprecated?.govern_with_solar?.successor).toBe(`${HAMMER}/witness_with_solar`)
    expect(body.deprecated?.govern_with_solar?.keys).toBe(`${HAMMER}/.well-known/witness-keys.json`)
    expect(body.deprecated?.govern_with_solar?.verify).toBe(`${HAMMER}/verify`)
    expect(body.resources).toContain('https://clearing.rippel.ai/v1/extract')
  })

  it('marks the MCP tool deprecated without changing its input schema', async () => {
    const listed = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
    const rpc = await listed.json() as {
      result?: {
        tools?: Array<{
          name?: string
          description?: string
          inputSchema?: { properties?: Record<string, { type?: string }> }
        }>
      }
    }
    const govern = rpc.result?.tools?.find((tool) => tool.name === 'govern_with_solar')
    const witness = rpc.result?.tools?.find((tool) => tool.name === 'witness_with_solar')
    expect(govern?.description).toContain('[DEPRECATED — use witness_with_solar]')
    expect(govern?.inputSchema?.properties?.proposal?.type).toBe('string')
    expect(govern?.inputSchema?.properties?.persistToChain?.type).toBe('boolean')
    expect(govern?.inputSchema?.properties?.x402Payment?.type).toBe('string')
    expect(witness?.description).not.toContain('DEPRECATED')
    expect(witness?.description).toMatch(/Ed25519/)
  })

  it('sends successor headers on POST /govern_with_solar and still evaluates', async () => {
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(SOLAR)
    const missing = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(missing.status).toBe(400)
    expect(missing.headers.get('deprecation')).toBe('true')
    expect(missing.headers.get('link')).toBe('</witness_with_solar>; rel="successor-version"')

    const live = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ proposal: 'Hold the flare window open', dryRun: true, timestamp: 1_700_000_000_000 }),
    })
    expect(live.status).toBe(200)
    expect(live.headers.get('deprecation')).toBe('true')
    expect(live.headers.get('link')).toBe('</witness_with_solar>; rel="successor-version"')
    const body = await live.json() as { success?: boolean; solarContext?: { solarActivityLevel?: string }; recommendation?: string }
    expect(body.success).toBe(true)
    expect(body.solarContext?.solarActivityLevel).toBeDefined()
    expect(body.recommendation).toBeDefined()
  })
})
