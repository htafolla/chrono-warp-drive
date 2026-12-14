import { describe, expect, it, vi } from 'vitest'
import {
  MEAN_LIGHT_TIME_SECONDS,
  lookupSolarSnapshot,
  rememberSolarSnapshot,
  solarDataFetcher,
  solarDataFromPin,
  solarProvenance,
  type SolarData,
  type SolarProvenance,
} from '../../mcp/lib/solarDataFetcher.js'
import { dynamoSolarGovernance, governanceHistoryWriteCount, resetGovernanceHistoryWriteCount } from '../../mcp/lib/dynamoSolarGovernance.js'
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

function provenanceFrom(
  values: SolarProvenance['values'],
  time: string,
  pinned = false,
): SolarProvenance {
  const data: SolarData = {
    timestamp: '2026-12-14T17:20:45.000Z',
    source: 'NOAA_SWPC',
    xray: { short: values.xrayShort, long: values.xrayLong, hardnessRatio: 0, flareClass: 'B' },
    particles: {
      protons: { ge1: 0, ge5: 0, ge10: 0, ge30: 0, ge50: 0, ge100: 0 },
      electrons: { ge2MeV: 0 },
      spectralIndex: values.spectralIndex,
    },
    magnetometer: { hp: 0, he: 0, hn: 0, total: 0, perturbation: 0 },
    solarWind: { speed: 0, density: 0, temperature: 0, bz: 0, bt: 0 },
    kpIndex: values.kp,
    activityLevel: values.activityLevel,
    channelStatus: { xray: 'ok', protons: 'ok', electrons: 'ok', mag: 'ok', wind: 'ok', kp: 'ok' },
    observationTimes: { xray: time, protons: null, electrons: null, mag: null, wind: null, kp: time },
    pinned,
  }
  return solarProvenance(data, Date.parse('2026-12-14T17:20:45.807Z'))
}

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

  it('replays a pinned snapshot without fetching, writing history, or storing it over a live one', async () => {
    const fetchSpy = vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData')
    const values = { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' as const }
    resetGovernanceHistoryWriteCount()
    const result = await dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      true,
      undefined,
      undefined,
      'human',
      Date.parse('2026-12-14T17:20:45.807Z'),
      true,
      { observationTime: '2026-12-14T17:17:00Z', values },
    )
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(result.verifyOnly).toBe(true)
    expect(result.solarProvenance?.pinned).toBe(true)
    expect(governanceHistoryWriteCount()).toBe(0)
    expect(lookupSolarSnapshot(result.solarProvenance?.snapshotHash ?? '')).toBeUndefined()
    const again = await dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      false,
      undefined,
      undefined,
      'human',
      Date.parse('2026-12-14T17:20:45.807Z'),
      true,
      { observationTime: '2026-12-14T17:17:00Z', values },
    )
    expect(again.solarContext.proposalTdf).toBe(result.solarContext.proposalTdf)
    expect(again.solarContext.solarReferenceTdf).toBe(result.solarContext.solarReferenceTdf)
    await expect(dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      false,
      undefined,
      undefined,
      'human',
      Date.parse('2026-12-14T17:20:45.807Z'),
      false,
      { snapshotHash: 'ab'.repeat(32) },
    )).rejects.toThrow(/unknown solar snapshot/)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('rejects an impossible pin and changes the hash when kp or the time changes', () => {
    const values = { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' as const }
    expect(() => solarDataFromPin({ values: { ...values, kp: 99 } })).toThrow(/kp/)
    expect(() => solarDataFromPin({ values: { ...values, xrayLong: -1 } })).toThrow(/X-ray/)
    expect(() => solarDataFromPin({ observationTime: 'not-a-time', values })).toThrow(/timestamp/)
    expect(() => solarDataFromPin({ observationTime: '2030-01-01T00:00:00Z', values })).toThrow(/future/)
    const base = provenanceFrom(values, '2026-12-14T17:17:00Z')
    const otherKp = provenanceFrom({ ...values, kp: 2 }, '2026-12-14T17:17:00Z')
    const otherTime = provenanceFrom(values, '2026-12-14T17:18:00Z')
    expect(base.snapshotHash).not.toBe(otherKp.snapshotHash)
    expect(base.snapshotHash).not.toBe(otherTime.snapshotHash)
  })

  it('keeps a stored live snapshot when later pins fill the cache', () => {
    const live = provenanceFrom(
      { xrayLong: 4e-7, xrayShort: 1e-7, kp: 1, spectralIndex: 2, activityLevel: 'quiet' },
      '2026-12-14T17:17:00Z',
      false,
    )
    rememberSolarSnapshot(live)
    for (let kp = 0; kp < 200; kp += 1) {
      const fractional = Number((kp / 100).toFixed(2))
      rememberSolarSnapshot(provenanceFrom(
        { xrayLong: 4e-7, xrayShort: 1e-7, kp: fractional, spectralIndex: 2, activityLevel: 'quiet' },
        `2026-12-14T17:${String(kp % 60).padStart(2, '0')}:00Z`,
        true,
      ))
    }
    expect(lookupSolarSnapshot(live.snapshotHash)?.pinned).toBe(false)
    rememberSolarSnapshot({ ...live, fetchedAt: '1999-01-01T00:00:00.000Z', pinned: true })
    expect(lookupSolarSnapshot(live.snapshotHash)?.pinned).toBe(false)
    expect(lookupSolarSnapshot(live.snapshotHash)?.fetchedAt).toBe(live.fetchedAt)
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
    const replay = governanceToContainer({
      ...decision,
      verifyOnly: true,
      solarProvenance: { ...decision.solarProvenance, pinned: true, observationTime: '2020-01-01T00:00:00.000Z' },
    }, 'hold the flare window open', 'human')
    expect(replay.solarSnapshot.xrayFlux).toBe(0)
    expect(replay.solarSnapshot.timestamp).toBe(replay.timestamp)
  })

  it('keeps a zone-less NOAA time exactly, so a replay hash matches', async () => {
    const values = { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' as const }
    const zoneLess = '2026-12-14 17:16:00'
    const pinned = solarDataFromPin({
      observationTime: zoneLess,
      observationTimes: { kp: zoneLess },
      values,
    })
    expect(pinned.observationTimes?.xray).toBe(zoneLess)
    expect(pinned.observationTimes?.kp).toBe(zoneLess)
    const evaluatedAt = Date.parse('2026-12-14T17:20:45.807Z')
    const fromPin = solarProvenance(pinned, evaluatedAt)
    const fromLive = provenanceFrom(values, zoneLess, false)
    expect(fromPin.snapshotHash).toBe(fromLive.snapshotHash)
    rememberSolarSnapshot(fromLive)
    const fetchSpy = vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData')
    const replayed = await dynamoSolarGovernance.enhanceGovernanceDecision(
      'hold the flare window open',
      1,
      false,
      undefined,
      undefined,
      'human',
      evaluatedAt,
      false,
      { snapshotHash: fromLive.snapshotHash },
    )
    expect(replayed.solarProvenance?.snapshotHash).toBe(fromLive.snapshotHash)
    expect(replayed.verifyOnly).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('refuses a pinned snapshot on persistToChain before any payment challenge', async () => {
    const fetchSpy = vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData')
    const values = { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' }
    const persisted = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        proposal: 'hold the flare window open',
        persistToChain: true,
        solarSnapshot: { observationTime: '2026-12-14T17:17:00Z', values },
      }),
    })
    const persistedBody = await persisted.json() as { error?: string }
    expect(persisted.status).toBe(400)
    expect(persistedBody.error).toMatch(/verify-only/)
    const ignored = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        proposal: 'hold the flare window open',
        dryRun: true,
        snapshotHash: 12,
      }),
    })
    const ignoredBody = await ignored.json() as { error?: string }
    expect(ignored.status).toBe(400)
    expect(ignoredBody.error).toMatch(/snapshotHash must be a string/)
    expect(() => solarDataFromPin({ observationTime: '1900-01-01T00:00:00Z', values })).toThrow(/1990/)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
