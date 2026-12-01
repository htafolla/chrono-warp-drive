import { describe, expect, it, vi } from 'vitest'
import { computeFullBoxResonance } from '../../mcp/lib/wavePropagation'
import { guardedRawTdf, computeFullTDF } from '../../mcp/lib/vortexMath'
import { computeDualBlackHoleSync } from '../../src/lib/temporalDisplacementFactor'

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

describe('7D neural redistribution', () => {
  it('lets an all-ones neural-absent vector pass the quiet line', () => {
    const scored = computeFullBoxResonance(1, 1, 1, 1, 'quiet', 0, 0, 1)
    expect(scored.fullBox7DComposite).toBeGreaterThanOrEqual(0.82)
    expect(scored.fullBox7DVerdict).toBe('PASS')
    expect(scored.fullBox7DComposite).toBeCloseTo(0.98, 10)
  })

  it('redistributes when only one neural input is positive', () => {
    const one = computeFullBoxResonance(0, 0, 0, 0, 'quiet', 1, 0, 0)
    const none = computeFullBoxResonance(0, 0, 0, 0, 'quiet', 0, 0, 0)
    expect(one.fullBox7DComposite).toBe(none.fullBox7DComposite)
  })
})

describe('unguarded TDF division', () => {
  it('returns 0 instead of a non-finite raw value when BHS is 0', () => {
    expect(guardedRawTdf(10, 0)).toBe(0)
    expect(guardedRawTdf(10, Number.NaN)).toBe(0)
    const finite = computeFullTDF({ T_c: 1, P_s: 1, E_t: 1, delta_t: 1, voids: 7, bhs_n: 2 })
    expect(Number.isFinite(finite.tdf)).toBe(true)
  })
})

describe('dual black-hole sync', () => {
  it('stays inside [0, 1] even when the gap exceeds π', () => {
    for (const n of [1, 2, 5, 12, 29]) {
      const sync = computeDualBlackHoleSync(7, n).syncEfficiency
      expect(sync).toBeGreaterThanOrEqual(0)
      expect(sync).toBeLessThanOrEqual(1)
    }
  })
})

describe('proposal fingerprint clock', () => {
  it('does not change the 7D score when only the evaluation time changes', async () => {
    const { solarDataFetcher } = await import('../../mcp/lib/solarDataFetcher.js')
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(SOLAR)
    const { solarGovernance } = await import('../../mcp/lib/solarGovernanceIntegration.js')
    const text = 'Origin creates, Transpondence redeems, Resonance sanctifies'
    const early = await solarGovernance.getProposalSolarIsotopicResonance(text, undefined, undefined, 1_700_000_000_000)
    const later = await solarGovernance.getProposalSolarIsotopicResonance(text, undefined, undefined, 1_700_000_000_000 + 86_400_000)
    expect(early.fullBox7DComposite).toBe(later.fullBox7DComposite)
    expect(early.proposalTdf).toBe(later.proposalTdf)
    expect(early.evaluatedAtMs).not.toBe(later.evaluatedAtMs)
  })
})
