// src/lib/solarGovernanceIntegration.ts
// Integrates real-time solar data into Dynamo governance decisions
// Uses the canonical Codex TDF formula (tPTT × TAU × 1/BHS) instead of FNV-1a.

import { solarDataFetcher, SolarData } from './solarDataFetcher';
import { TemporalBlurrnSignal } from './temporalBlurrnSignal';
import { computeFullTDF, VortexTdfParams } from './vortexMath';
import { runKuramotoCoupling } from './kuramotoOscillators';
import { computeWaveResonance, computeHybridResonance, computeFullBoxResonance, computeCalibratedWaveVortex, textToEmbedding16 } from './wavePropagation';
import { computeGematriaVortex, DEFAULT_SOLAR_GEMATRIA_TEXT } from './gematriaEngine';
import { computeTrinitariumOverlay, computeTrinitariumGematriaFusion } from './trinitariumMoralOverlay';

// Solar-Isotopic Hammer helpers (kept in sync with mcp/lib version)
const ACTIVITY_ORDINAL: Record<string, number> = { quiet: 0, moderate: 1, active: 2, storm: 3 }

function normalizeProposalText(text: string): string {
  let t = text.toLowerCase();
  t = t.replace(/[^\w\s]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  const stop = ['the', 'a', 'an', 'is', 'are', 'of', 'for', 'to', 'and', 'or', 'but', 'in', 'on', 'with', 'that', 'this'];
  return t.split(' ').filter(w => w && !stop.includes(w)).join(' ');
}

function fnvHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const MIN_FINGERPRINT_WORDS = 3;
const ANCHOR_WORDS = ['general', 'proposal', 'matter'];

function deriveProposalCodexParams(words: string[], solarData: SolarData): VortexTdfParams {
  const effective = words.length >= MIN_FINGERPRINT_WORDS
    ? words
    : [...words, ...ANCHOR_WORDS.slice(0, MIN_FINGERPRINT_WORDS - words.length)];
  const wordCount = Math.max(effective.length, 1)
  const combined = effective.join(' ')
  const totalChars = combined.length
  const uniqueChars = new Set(combined).size
  // Solar micro-variation only. The clock is not an input: the same text and
  // the same solar snapshot always produce the same parameters.
  const solarMicro = Math.floor((solarData.xray?.long ?? 0) * 1e6)
  const hashVal = fnvHash(combined + String(solarMicro))

  const T_c = 0.5 + (wordCount / 50) + (uniqueChars / Math.max(totalChars, 1)) * 0.5
  const P_s = 0.1 + (hashVal % 100000) / 100000
  const E_t = 0.1 + (uniqueChars / Math.max(totalChars, 1))
  const activityOrdinal = ACTIVITY_ORDINAL[solarData.activityLevel] ?? 1
  const delta_t = 1 + activityOrdinal * 2
  const voids = 7
  const bhs_n = 2 + (hashVal % 4)

  return { T_c, P_s, E_t, delta_t, voids, bhs_n }
}

/** X-ray long flux (W/m²) → P_s.
 *  Below M1 (1e-5) the linear map xray*1e7 stands, floored at 0.1.
 *  M1 and above continue on log10, so X-class flares do not share one value.
 *  M1 → 100, X1 → 200, X10 → 300. A missing reading stays NaN.
 */
export function solarPowerSpectral(xrayLong: number): number {
  if (typeof xrayLong !== 'number' || !Number.isFinite(xrayLong)) return Number.NaN
  if (xrayLong <= 0) return 0.1
  if (xrayLong < 1e-5) return Math.max(xrayLong * 1e7, 0.1)
  return 100 * (1 + Math.log10(xrayLong / 1e-5))
}

function deriveSolarCodexParams(solarData: SolarData): VortexTdfParams {
  const activityOrdinal = ACTIVITY_ORDINAL[solarData.activityLevel] ?? 1

  const T_c = 0.5 + (activityOrdinal / 6)
  const P_s = solarPowerSpectral(solarData.xray.long)
  const E_t = 0.1 + ((solarData.particles.spectralIndex || 0) / 10)
  const delta_t = 1 + activityOrdinal * 2
  const voids = 3 + activityOrdinal
  const bhs_n = 3 + (activityOrdinal % 3)

  return { T_c, P_s, E_t, delta_t, voids, bhs_n }
}

function computeProposalTdf(words: string[], solarData: SolarData): number {
  const params = deriveProposalCodexParams(words, solarData)
  return computeFullTDF(params).tdf
}

function getSolarReferenceTdf(solarData: SolarData): number {
  const params = deriveSolarCodexParams(solarData)
  return computeFullTDF(params).tdf
}

// Cascade index for cross-correlation lag — derived from TDF fine structure,
// not content hash (content hashes are now replaced by Kuramoto oscillators).
function tdfCascade(tdf: number): number {
  return Math.floor((tdf % 1e6) / 10000) % 100;
}

export interface SolarGovernanceContext {
  solarActivityLevel: string;
  solarActivityModifier: number; // -0.2 to +0.2
  currentSunMetamorphosisIndex: number;
  timestamp: string;
  recommendation: string;
  solarIsotopicResonance?: number;
  proposalTdf?: number;
  solarReferenceTdf?: number;
}

export class SolarGovernanceIntegration {
  
  async getSolarContextForGovernance(): Promise<SolarGovernanceContext> {
    try {
      // Fetch current solar data
      const solarData = await solarDataFetcher.fetchCurrentSolarData();
      
      // Generic solar context (activity level + modifier only).
      // The real per-proposal resonance is the calculated solar isotopic hammer.
      let activityModifier = 0;
      let recommendation = "Standard governance conditions";

      switch (solarData.activityLevel) {
        case 'quiet':
          activityModifier = 0.05;
          recommendation = "Calm solar conditions - high decision stability";
          break;
        case 'moderate':
          activityModifier = 0;
          recommendation = "Normal solar conditions";
          break;
        case 'active':
          activityModifier = -0.08;
          recommendation = "Elevated solar activity - consider increased caution";
          break;
        case 'storm':
          activityModifier = -0.15;
          recommendation = "Solar storm detected - recommend delayed or weighted decisions";
          break;
      }

      return {
        solarActivityLevel: solarData.activityLevel,
        solarActivityModifier: activityModifier,
        currentSunMetamorphosisIndex: 0.5, // legacy neutral placeholder (real resonance is the hammer)
        timestamp: solarData.timestamp,
        recommendation
      };

    } catch {
      
      // Missing feed: closed, not a moderate pass.
      return {
        solarActivityLevel: 'storm',
        solarActivityModifier: -0.15,
        currentSunMetamorphosisIndex: 0.5,
        timestamp: new Date().toISOString(),
        recommendation: "Solar data unavailable — fail closed"
      };
    }
  }

  /**
   * SOLAR ISOTOPIC HAMMER v2 — Structural Resonance (src/lib mirror)
   * Computes multi-dimensional resonance inside the isotopic temporal vortex.
   */
  async getProposalSolarIsotopicResonance(proposal: string, spectralQuality?: number, sunNeuralEmbedding?: number[]): Promise<{
    structuralResonance: number
    measurementFailed?: boolean
    proximity: number
    phaseAlignment: number
    vortexAlignment: number
    synchronization: number
    crossCorrelationStrength: number
    crossCorrelationLag: number
    signalTiming: 'leading' | 'trailing' | 'synced'
    solarIsotopicResonance: number
    solarActivityLevel: string
    solarReferenceTdf: number
    proposalTdf: number
    phaseCoherenceProposal: number
    phaseCoherenceSun: number
    vortexVolume: number
    activityModifier: number
    spectralQuality?: number
    neuralContextUsed: boolean
    phaseType: 'push' | 'pull'
    isotope: string
    waveProximity: number
    waveVortexAlignment: number
    waveSynchronization: number
    hybridVortexAlignment: number
    hybrid4DComposite: number
    hybridVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
    fullWave4DComposite: number
    calibratedWave4DComposite: number
    fullBoxProximity: number
    fullBoxVortexAlignment: number
    fullBoxSynchronization: number
    fullBoxNeuralProximity: number
    fullBoxNeuralVortex: number
    fullBox4DComposite: number
    fullBoxVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
    fullBoxThresholds: { strong: number; good: number; weak: number }
    fullBoxGematriaResonance: number
    fullBox7DComposite: number
    fullBox7DVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
    signalPurity: number
    neuralSunEmbedding?: number[]
    neuralProposalEmbedding?: number[]
    neuralWaveProximity: number
    neuralWaveVortexAlignment: number
    gematriaEnglishOrdinal: number
    gematriaFullReduction: number
    gematriaReverseOrdinal: number
    gematriaDigitalRootEO: number
    gematriaDigitalRootFR: number
    gematriaResonance: number
    gematriaTDF: number
    trinitariumMoralScore?: number
    trinitariumVirtueAlignment?: number
    trinitariumHarmPotential?: number
    trinitariumIntentAlignment?: number
    trinitariumSacredTextAffinity?: number
    trinitariumDetectedVirtues?: string[]
    trinitariumDetectedConcerns?: string[]
    trinitariumGematriaFusion?: number
    moralNumerologicalTension?: string
  }> {
    try {
      const solarData = await solarDataFetcher.fetchCurrentSolarData()

      const normalized = normalizeProposalText(proposal || 'empty-proposal')
      const words = normalized ? normalized.split(/\s+/).filter(w => w.length > 0) : []
      const proposalTdf = computeProposalTdf(words, solarData)
      const propCascade = tdfCascade(proposalTdf)

      const proposalSignal = new TemporalBlurrnSignal(
        { content: proposal },
        proposalTdf,
        propCascade
      )

      const solarRefTdf = getSolarReferenceTdf(solarData)
      const sunCascade = tdfCascade(solarRefTdf)
      const sunSignal = new TemporalBlurrnSignal(
        { source: 'sun', ...solarData },
        solarRefTdf,
        sunCascade
      )

      const kuramoto = runKuramotoCoupling(proposalTdf, solarRefTdf, solarData.activityLevel)

      const proposalEmbedding = textToEmbedding16(proposal)

      const waveResonance = computeWaveResonance(kuramoto, proposalTdf, solarRefTdf, sunNeuralEmbedding, proposalEmbedding)

      const gematriaVortex = computeGematriaVortex(proposal || 'empty-proposal', DEFAULT_SOLAR_GEMATRIA_TEXT)

      const trinitarium = computeTrinitariumOverlay({
        proposalText: proposal || '',
        gematriaResonance: gematriaVortex.gematriaResonance,
      })

      const { trinitariumGematriaFusion, moralNumerologicalTension } = computeTrinitariumGematriaFusion(
        trinitarium.trinitariumMoralScore,
        gematriaVortex.gematriaResonance,
      )

      const correlation = proposalSignal.crossCorrelate(sunSignal)

      const deltaDiff = Math.abs((proposalTdf % 1e6) - (solarRefTdf % 1e6))
      const proximity = Math.exp(-Math.pow(deltaDiff / 1e6, 2))

      const phaseAlignment = kuramoto.phaseAlignment

      const syncRaw = Math.max(0, 1 - deltaDiff / 1e6)
      const synchronization = Math.max(0.15, syncRaw)

      // Replace dead vortexAlignment (always ~1.0) with calibrated wave vortex
      const calibratedVortex = computeCalibratedWaveVortex(waveResonance.waveVortexAlignment)

      const hybrid = computeHybridResonance(
        proximity,
        phaseAlignment,
        synchronization,
        waveResonance.waveVortexAlignment,
        waveResonance.waveSynchronization,
        solarData.activityLevel,
      )

      const fullBox = computeFullBoxResonance(
        waveResonance.waveProximity,
        phaseAlignment,
        waveResonance.waveVortexAlignment,
        waveResonance.waveSynchronization,
        solarData.activityLevel,
        waveResonance.neuralWaveProximity,
        waveResonance.neuralWaveVortexAlignment,
        gematriaVortex.gematriaResonance,
      )

      const neuralContextUsed = spectralQuality !== undefined
      // vortexAlignment was dead (always 1.0) — replaced with live calibratedVortex.
      const structuralResonance = neuralContextUsed
        ? Math.max(0.15, Math.min(0.98,
            proximity * 0.18 + phaseAlignment * 0.18 + calibratedVortex * 0.27 + synchronization * 0.27 + spectralQuality! * 0.10
          ))
        : Math.max(0.15, Math.min(0.98,
            proximity * 0.20 + phaseAlignment * 0.20 + calibratedVortex * 0.30 + synchronization * 0.30
          ))

      const solarIsotopicResonance = structuralResonance

      const signalTiming = kuramoto.signalTiming

      let activityModifier = 0
      switch (solarData.activityLevel) {
        case 'quiet': activityModifier = 0.05; break
        case 'active': activityModifier = -0.08; break
        case 'storm': activityModifier = -0.15; break
        default: activityModifier = 0
      }

      return {
        structuralResonance,
        proximity,
        phaseAlignment,
        vortexAlignment: calibratedVortex,
        synchronization,
        crossCorrelationStrength: correlation.strength,
        crossCorrelationLag: correlation.lag,
        signalTiming,
        solarIsotopicResonance,
        solarActivityLevel: solarData.activityLevel || 'moderate',
        solarReferenceTdf: solarRefTdf,
        proposalTdf,
        phaseCoherenceProposal: kuramoto.phaseCoherenceProposal,
        phaseCoherenceSun: kuramoto.phaseCoherenceSun,
        vortexVolume: correlation.metadata?.vortexVolume ?? proposalTdf * solarRefTdf,
        activityModifier,
        spectralQuality: neuralContextUsed ? spectralQuality : undefined,
        neuralContextUsed,
        phaseType: kuramoto.phaseType,
        isotope: kuramoto.isotope,
        waveProximity: waveResonance.waveProximity,
        waveVortexAlignment: waveResonance.waveVortexAlignment,
        waveSynchronization: waveResonance.waveSynchronization,
        hybridVortexAlignment: hybrid.hybridVortexAlignment,
        hybrid4DComposite: hybrid.hybrid4DComposite,
        hybridVerdict: hybrid.hybridVerdict,
        fullWave4DComposite: hybrid.fullWave4DComposite,
        calibratedWave4DComposite: hybrid.calibratedWave4DComposite,
        fullBoxProximity: fullBox.fullBoxProximity,
        fullBoxVortexAlignment: fullBox.fullBoxVortexAlignment,
        fullBoxSynchronization: fullBox.fullBoxSynchronization,
        fullBoxNeuralProximity: fullBox.fullBoxNeuralProximity,
        fullBoxNeuralVortex: fullBox.fullBoxNeuralVortex,
        fullBox4DComposite: fullBox.fullBox4DComposite,
        fullBoxVerdict: fullBox.fullBoxVerdict,
        fullBoxThresholds: fullBox.fullBoxThresholds,
        fullBoxGematriaResonance: fullBox.fullBoxGematriaResonance,
        fullBox7DComposite: fullBox.fullBox7DComposite,
        fullBox7DVerdict: fullBox.fullBox7DVerdict,
        signalPurity: fullBox.signalPurity,
        neuralSunEmbedding: sunNeuralEmbedding,
        neuralProposalEmbedding: proposalEmbedding,
        neuralWaveProximity: waveResonance.neuralWaveProximity,
        neuralWaveVortexAlignment: waveResonance.neuralWaveVortexAlignment,
        gematriaEnglishOrdinal: gematriaVortex.proposal.englishOrdinal,
        gematriaFullReduction: gematriaVortex.proposal.fullReduction,
        gematriaReverseOrdinal: gematriaVortex.proposal.reverseOrdinal,
        gematriaDigitalRootEO: gematriaVortex.proposal.digitalRootEO,
        gematriaDigitalRootFR: gematriaVortex.proposal.digitalRootFR,
        gematriaResonance: gematriaVortex.gematriaResonance,
        gematriaTDF: gematriaVortex.gematriaTDF,
        trinitariumMoralScore: trinitarium.trinitariumMoralScore,
        trinitariumVirtueAlignment: trinitarium.virtueAlignment,
        trinitariumHarmPotential: trinitarium.harmPotential,
        trinitariumIntentAlignment: trinitarium.intentAlignment,
        trinitariumSacredTextAffinity: trinitarium.sacredTextAffinity,
        trinitariumDetectedVirtues: trinitarium.details.detectedVirtues,
        trinitariumDetectedConcerns: trinitarium.details.detectedConcerns,
        trinitariumGematriaFusion,
        moralNumerologicalTension,
      }
    } catch {
      const fallbackTdf = 5.781e12 + 424242

      return {
        structuralResonance: 0.10,
        measurementFailed: true,
        proximity: 0.10,
        phaseAlignment: 0.10,
        vortexAlignment: 0.10,
        synchronization: 0.10,
        crossCorrelationStrength: 0.10,
        crossCorrelationLag: 1,
        signalTiming: 'synced' as const,
        solarIsotopicResonance: 0.10,
        solarActivityLevel: 'storm',
        solarReferenceTdf: fallbackTdf,
        proposalTdf: fallbackTdf,
        phaseCoherenceProposal: 0.75,
        phaseCoherenceSun: 0.75,
        vortexVolume: fallbackTdf * (fallbackTdf + 1000),
        activityModifier: 0,
        spectralQuality: undefined,
        neuralContextUsed: false,
        phaseType: 'pull',
        isotope: 'C-12',
        waveProximity: 0.10,
        waveVortexAlignment: 0.10,
        waveSynchronization: 0.10,
        hybridVortexAlignment: 0.10,
        hybrid4DComposite: 0.10,
        hybridVerdict: 'REJECT' as const,
        fullWave4DComposite: 0.10,
        calibratedWave4DComposite: 0.10,
        fullBoxProximity: 0.10,
        fullBoxVortexAlignment: 0.10,
        fullBoxSynchronization: 0.10,
        fullBoxNeuralProximity: 0.10,
        fullBoxNeuralVortex: 0.10,
        fullBox4DComposite: 0.10,
        fullBoxVerdict: 'REJECT' as const,
        fullBoxThresholds: { strong: 0.85, good: 0.75, weak: 0.52 },
        fullBoxGematriaResonance: 0.10,
        fullBox7DComposite: 0.10,
        fullBox7DVerdict: 'REJECT' as const,
        signalPurity: 0.85,
        neuralSunEmbedding: undefined,
        neuralProposalEmbedding: undefined,
        neuralWaveProximity: 0.10,
        neuralWaveVortexAlignment: 0.10,
        gematriaEnglishOrdinal: 0,
        gematriaFullReduction: 0,
        gematriaReverseOrdinal: 0,
        gematriaDigitalRootEO: 0,
        gematriaDigitalRootFR: 0,
        gematriaResonance: 0.10,
        gematriaTDF: 0,
        trinitariumMoralScore: 0.70,
        trinitariumVirtueAlignment: 0.70,
        trinitariumHarmPotential: 0.10,
        trinitariumIntentAlignment: 0.70,
        trinitariumSacredTextAffinity: 0.50,
        trinitariumDetectedVirtues: [],
        trinitariumDetectedConcerns: [],
        trinitariumGematriaFusion: 0.56,
        moralNumerologicalTension: 'Mild',
      }
    }
  }
}

export const solarGovernance = new SolarGovernanceIntegration()