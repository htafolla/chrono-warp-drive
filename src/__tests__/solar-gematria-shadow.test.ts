import { describe, expect, it, vi } from 'vitest'
import { SCORE_SPEC_VERSION, solarGematriaText } from '../../mcp/lib/gematriaEngine.js'
import { solarGovernance } from '../../mcp/lib/solarGovernanceIntegration.js'
import { dynamoSolarGovernance } from '../../mcp/lib/dynamoSolarGovernance.js'
import { governanceToContainer } from '../../mcp/lib/temporalContainer.js'
import { solarDataFromPin, type SolarData } from '../../mcp/lib/solarDataFetcher.js'
import type { EnhancedGovernanceDecision } from '../../mcp/lib/dynamoSolarGovernance.js'

const QUIET = {
  observationTime: '2026-12-14T17:17:00Z',
  values: { xrayLong: 4.0256e-7, xrayShort: 1.1e-7, kp: 1, spectralIndex: 2.5, activityLevel: 'quiet' as const },
}
const STORM = {
  observationTime: '2026-12-14T17:17:00Z',
  values: { xrayLong: 2e-4, xrayShort: 1e-5, kp: 7, spectralIndex: 1.2, activityLevel: 'storm' as const },
}

function score(pin: typeof QUIET, extras?: { spectralQuality?: number; sun?: number[]; sealed?: boolean; riskLevel?: 'low' | 'medium' | 'high' }) {
  return dynamoSolarGovernance.enhanceGovernanceDecision(
    'hold the flare window open',
    1,
    false,
    extras?.spectralQuality,
    extras?.sun,
    'human',
    Date.parse('2026-12-14T17:20:45.807Z'),
    false,
    pin,
    extras?.sealed === true,
    extras?.riskLevel,
  )
}

describe('solar gematria shadow fields', () => {
  it('spells only the reference TDF digits', () => {
    expect(solarGematriaText(5781044875275)).toBe('five seven eight one zero four four eight seven five two seven five')
    expect(SCORE_SPEC_VERSION).toBe('sun-gematria-tdf-v1')
  })

  it('keeps the fixed-sentence verdict and adds a sun-bound fusion', async () => {
    const quiet = await score(QUIET)
    const storm = await score(STORM)
    expect(quiet.scoreSpecVersion).toBe('sun-gematria-tdf-v1')
    expect(quiet.solarGematriaText).toBe(solarGematriaText(quiet.solarContext.solarReferenceTdf ?? 0))
    expect(quiet.solarGematriaText).not.toBe(storm.solarGematriaText)
    expect(quiet.solarGematriaResonance).not.toBe(storm.solarGematriaResonance)
    expect(quiet.fusionSealed).toBe(Math.round((quiet.trinitariumMoralScore ?? 0) * (quiet.solarGematriaResonance ?? 0) * 100) / 100)
    const repeat = await score(QUIET)
    expect(quiet.gematriaResonance).toBe(repeat.gematriaResonance)
    expect(quiet.recommendation).toBe(repeat.recommendation)
    expect(quiet.resonanceScore).toBe(repeat.resonanceScore)
    expect(quiet.trinitariumGematriaFusion).toBe(Math.round((quiet.trinitariumMoralScore ?? 0) * (quiet.gematriaResonance ?? 0) * 100) / 100)
  })

  it('sealed mode ignores spectral quality, the sun embedding, and risk', async () => {
    const sun = Array.from({ length: 16 }, () => 0.9)
    const plain = await score(QUIET)
    const sealed = await score(QUIET, { spectralQuality: 0.05, sun, sealed: true, riskLevel: 'high' })
    const openRisk = await score(QUIET, { riskLevel: 'high' })
    const openQuality = await score(QUIET, { spectralQuality: 0.05 })
    expect(sealed.resonanceScore).toBe(plain.resonanceScore)
    expect(sealed.recommendation).toBe(plain.recommendation)
    expect(sealed.neuralContextUsed).toBe(false)
    expect(sealed.neuralSunEmbedding).toBeUndefined()
    expect(sealed.trinitariumMoralScore).toBe(plain.trinitariumMoralScore)
    expect(openRisk.trinitariumMoralScore).not.toBe(plain.trinitariumMoralScore)
    expect(openQuality.resonanceScore).not.toBe(plain.resonanceScore)
  })

  it('does not move the container hash when the shadow fields change', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-14T18:00:00Z'))
    const decision = {
      solarContext: { solarActivityLevel: 'quiet', solarActivityModifier: 0, recommendation: '', kpIndex: 1, xrayLong: 4e-7, proposalTdf: 5 },
      solarProvenance: { observationTime: '2026-12-14T17:17:00Z', pinned: false },
      gematriaResonance: 0.783,
      trinitariumMoralScore: 0.55,
      trinitariumGematriaFusion: 0.43,
      fullBox7DComposite: 0.8,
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
      fullBoxGematriaResonance: 0.783,
      signalPurity: 0,
    } as EnhancedGovernanceDecision
    const before = governanceToContainer(decision, 'hold the flare window open', 'human')
    const after = governanceToContainer({
      ...decision,
      solarGematriaText: 'five seven eight',
      solarGematriaResonance: 0.91,
      fusionSealed: 0.5,
      scoreSpecVersion: SCORE_SPEC_VERSION,
    }, 'hold the flare window open', 'human')
    expect(after.containerHash).toBe(before.containerHash)
    expect(after.resonanceProfile.gematriaResonance).toBe(0.783)
    expect(after.moralOverlay.trinitariumGematriaFusion).toBe(0.43)
    vi.useRealTimers()
  })

  it('reproduces the solar text from the pinned snapshot', async () => {
    const data: SolarData = solarDataFromPin(QUIET)
    const hammer = await solarGovernance.getProposalSolarIsotopicResonance(
      'hold the flare window open',
      undefined,
      undefined,
      Date.parse('2026-12-14T17:20:45.807Z'),
      data,
    )
    const again = await solarGovernance.getProposalSolarIsotopicResonance(
      'hold the flare window open',
      undefined,
      undefined,
      Date.parse('2026-12-14T18:00:00.000Z'),
      data,
    )
    expect(again.solarGematriaText).toBe(hammer.solarGematriaText)
    expect(again.solarGematriaResonance).toBe(hammer.solarGematriaResonance)
    expect(again.structuralResonance).toBe(hammer.structuralResonance)
  })
})
