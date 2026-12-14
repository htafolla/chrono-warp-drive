import { describe, expect, it, vi } from 'vitest'
import {
  MEAN_LIGHT_TIME_SECONDS,
  lookupSolarSnapshot,
  solarDataFetcher,
  solarProvenance,
} from '../../mcp/lib/solarDataFetcher.js'
import { dynamoSolarGovernance } from '../../mcp/lib/dynamoSolarGovernance.js'
import { governanceToContainer } from '../../mcp/lib/temporalContainer.js'
import type { EnhancedGovernanceDecision } from '../../mcp/lib/dynamoSolarGovernance.js'
import { app } from '../../mcp/index.js'

const XRAY = [
  { time_tag: '2026-12-14T17:16:00Z', energy: '0.05-0.4nm', flux: 1.2e-7 },
  { time_tag: '2026-12-14T17:17:00Z', energy: '0.05-0.4nm', flux: 1.1e-7 },
  { time_tag: '2026-12-14T17:16:00Z', energy: '0.1-0.8nm', flux: 3e-7 },
  { time_tag: '2026-12-14T17:17:00Z', energy: '0.1-0.8nm', flux: 4.0256e-7 },
]
const KP = [
  { time_tag: '2026-12-14T17:15:00Z', kp_index: 2 },
  { time_tag: '2026-12-14T17:16:00Z', kp_index: 1 },
]

describe('NOAA observation time', () => {
  it('keeps each channel time_tag and the mean light-time emission instant', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const href = String(url)
      if (href.includes('xrays')) return Response.json(XRAY)
      if (href.includes('planetary_k_index')) return Response.json(KP)
      if (href.includes('integral-protons')) return Response.json([{ time_tag: '2026-12-14T17:10:00Z', energy: '>=10 MeV', flux: 0.2 }])
      if (href.includes('integral-electrons')) return Response.json([{ time_tag: '2026-12-14T17:11:00Z', energy: '>=2 MeV', flux: 10 }])
      if (href.includes('magnetometers')) return Response.json([{ time_tag: '2026-12-14T17:14:00Z', Hp: 1, He: 0, Hn: 0 }])
      if (href.includes('plasma')) return Response.json([['time'], ['2026-12-14T17:12:00Z', 5, 400, 1e5]])
      if (href.includes('mag-5-minute')) return Response.json([['time'], ['2026-12-14T17:12:00Z', 0, 0, 1, 0, 0, 1]])
      return Response.json([])
    })
    const solar = await solarDataFetcher.fetchCurrentSolarData(true)
    expect(solar.xray.long).toBe(4.0256e-7)
    expect(solar.kpIndex).toBe(1)
    expect(solar.observationTimes?.xray).toBe('2026-12-14T17:17:00Z')
    expect(solar.observationTimes?.kp).toBe('2026-12-14T17:16:00Z')
    expect(solar.observationTimes?.protons).toBe('2026-12-14T17:10:00Z')
    const evaluatedAt = Date.parse('2026-12-14T17:20:45.807Z')
    const provenance = solarProvenance(solar, evaluatedAt)
    expect(provenance.observationTime).toBe('2026-12-14T17:17:00Z')
    expect(provenance.emissionTime).toBe(new Date(Date.parse('2026-12-14T17:17:00Z') - MEAN_LIGHT_TIME_SECONDS * 1000).toISOString())
    expect(provenance.dataAgeSeconds).toBe(226)
    expect(provenance.lightTimeSeconds).toBe(499)
    expect(provenance.values.xrayLong).toBe(4.0256e-7)
    expect(provenance.snapshotHash).toHaveLength(64)
    expect(solarProvenance(solar, evaluatedAt).snapshotHash).toBe(provenance.snapshotHash)
    vi.restoreAllMocks()
  })

  it('scores a pinned snapshot without fetching and can be read back by hash', async () => {
    const fetchSpy = vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData')
    const result = await dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      false,
      undefined,
      undefined,
      'human',
      Date.parse('2026-12-14T17:20:45.807Z'),
      false,
      { observationTime: '2026-12-14T17:17:00Z', values: { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' } },
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.solarProvenance?.observationTime).toBe('2026-12-14T17:17:00Z')
    expect(result.solarProvenance?.pinned).toBe(true)
    expect(result.solarContext.xrayLong).toBe(4.0256e-7)
    const hash = result.solarProvenance?.snapshotHash ?? ''
    expect(lookupSolarSnapshot(hash)?.values.kp).toBe(1)
    const again = await dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      false,
      undefined,
      undefined,
      'human',
      Date.parse('2026-12-14T17:20:45.807Z'),
      false,
      { snapshotHash: hash },
    )
    expect(again.solarContext.proposalTdf).toBe(result.solarContext.proposalTdf)
    expect(again.solarContext.solarReferenceTdf).toBe(result.solarContext.solarReferenceTdf)
    expect(fetchSpy).not.toHaveBeenCalled()
    const stored = await app.request(`/solar_snapshot?hash=${hash}`)
    expect(stored.status).toBe(200)
    fetchSpy.mockRestore()
  })

  it('puts the observation time and the real flux on the chain snapshot', () => {
    const decision = {
      solarContext: { solarActivityLevel: 'quiet', solarActivityModifier: 0.05, recommendation: '', kpIndex: 1, xrayLong: 4.0256e-7, proposalTdf: 5 },
      solarProvenance: { observationTime: '2026-12-14T17:17:00Z' },
      neuralContextUsed: false,
      waveProximity: 0,
      waveVortexAlignment: 0,
      waveSynchronization: 0,
      hybridVortexAlignment: 0,
      hybrid4DComposite: 0,
      fullBoxProximity: 0,
      fullBoxVortexAlignment: 0,
      fullBoxSynchronization: 0,
      fullBoxNeuralProximity: 0,
      fullBoxNeuralVortex: 0,
      fullBox4DComposite: 0,
      fullBoxGematriaResonance: 0,
      fullBox7DComposite: 0,
      signalPurity: 0,
    } as EnhancedGovernanceDecision
    const container = governanceToContainer(decision, 'hold the flare window open', 'human')
    expect(container.solarSnapshot.timestamp).toBe(Math.floor(Date.parse('2026-12-14T17:17:00Z') / 1000))
    expect(container.solarSnapshot.xrayFlux).toBe(4.0256e-7)
    expect(container.timestamp).not.toBe(container.solarSnapshot.timestamp)
  })
})
