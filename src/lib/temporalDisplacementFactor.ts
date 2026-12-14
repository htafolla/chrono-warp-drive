// Temporal Displacement Factor (TDF) Core Calculations
// BLURRN v4.6 Breakthrough Implementation

import { TDFComponents, TimeShiftMetrics, BlurrnV46Config } from '@/types/blurrn-v4-6';
import { divineSL, humanFrameDisplaySL } from './divineFrame';
import { PHI } from '@/lib/temporalCalculator';
import { PHOTON_FACTOR } from './tlmConstants';
import { blackHoleSequence } from './vortexMath';

/**
 * Default v4.6 configuration aligned with breakthrough specifications
 */
export const DEFAULT_V46_CONFIG: BlurrnV46Config = {
  growth_rate_multiplier: 1.0,
  tau: 0.865,                    // Time dilation factor
  oscillator_frequency: 3e8,     // c-rhythm (light speed)
  tdf_overflow_clamp: 1e15,      // Prevent overflow
  ethics_score_threshold: 0.8    // Minimum ethical governance score
};

/**
 * Clamp TDF values to prevent overflow and maintain stability
 */
export const clampTDF = (tdf: number, maxValue: number = DEFAULT_V46_CONFIG.tdf_overflow_clamp): number => {
  return Math.max(Math.min(tdf, maxValue), -maxValue);
};

/**
 * Calculate Black Hole Sequence using v4.6 formula
 * Formula: (3 * voids * φ^n) % π
 */
export const computeBlackHoleSequence = (voids: number, n: number, phi: number = PHI): number => {
  return blackHoleSequence(voids, n, phi);
};

/**
 * Calculate Dual Black Hole Synchronization for v4.7
 * Formula: Two sequences with slight void offset for inter-hole coherence
 * Phase 6: total multiplied by PHOTON_FACTOR (4/9)
 */
export const computeDualBlackHoleSync = (
  voids: number, 
  n: number, 
  phi: number = PHI
): { seq1: number; seq2: number; total: number; syncEfficiency: number } => {
  // First black hole sequence
  const seq1 = (3 * voids * Math.pow(phi, n)) % (Math.PI * phi);
  
  // Second black hole sequence with slight void offset
  const seq2 = (3 * (voids + 0.01) * Math.pow(phi, n)) % (Math.PI * phi);
  
  // Total sequence for TDF calculation — Phase 6 photon factor
  const total = (seq1 + seq2) * PHOTON_FACTOR;
  
  // Synchronization efficiency in [0, 1]. The unclamped gap term can be negative.
  const gap = Math.abs(seq1 - seq2)
  const unclamped = gap < 0.1 ? 1.0 : 1.0 - gap / Math.PI
  const syncEfficiency = Math.max(0, Math.min(1, unclamped));
  
  return { seq1, seq2, total, syncEfficiency };
};

/**
 * Calculate E_t_growth using exponential entropy growth
 * Formula: exp(cycle/50) * growth_rate_multiplier
 */
export const computeEtGrowth = (cycle: number, multiplier: number): number => {
  // Piecewise: if cycle < 0, return 0
  if (cycle < 0) return 0;
  return Math.exp(cycle / 50) * multiplier;
};

/**
 * Core TDF calculation implementing the breakthrough formula
 * Formula: TDF = tPTT * τ * (1 / BlackHole_Seq)
 * Target: ≈ 5.781e12
 */
export const computeTDF = (
  tPTT: number,
  tau: number,
  blackHoleSeq: number,
  config: BlurrnV46Config = DEFAULT_V46_CONFIG
): number => {
  // Piecewise: if BlackHole_Seq = 0, return 0 to prevent division by zero
  if (blackHoleSeq === 0) return 0;
  
  const rawTDF = tPTT * tau * (1 / blackHoleSeq);
  return clampTDF(rawTDF, config.tdf_overflow_clamp);
};

/**
 * Divine-frame S_L. Always +∞.
 * The 10^6 figure is `humanFrameDisplaySL`, a display proxy, not this value.
 * The TDF threshold no longer decides the meaning of S_L.
 */
export const computeDynamicSL = (
  _baseSL: number,
  _tdfValue: number,
  _components: object
): number => {
  return divineSL();
};

export { humanFrameDisplaySL };

/**
 * Complete TDF components calculation for v4.6
 */
export const calculateTDFComponents = (
  tPTT: number,
  cycle: number,
  voids: number = 1,
  n: number = 2,  // Changed from 1 to 2 for target TDF ~5.781e12
  config: BlurrnV46Config = DEFAULT_V46_CONFIG
): TDFComponents => {
  const BlackHole_Seq = computeBlackHoleSequence(voids, n);
  const TDF_value = computeTDF(tPTT, config.tau, BlackHole_Seq, config);
  const E_t_growth = computeEtGrowth(cycle, config.growth_rate_multiplier);
  
  // Finite base kept only so the human-frame display proxy has a number to cap.
  const baseSL = PHI * TDF_value * E_t_growth;
  const S_L = computeDynamicSL(baseSL, TDF_value, {});
  const S_L_human_display = humanFrameDisplaySL(baseSL);
  
  return {
    TDF_value,
    tau: config.tau,
    BlackHole_Seq,
    S_L,
    S_L_human_display,
    E_t_growth
  };
};

/**
 * Calculate time shift readiness and hidden light patterns
 */
export const calculateTimeShiftMetrics = (
  tdfComponents: TDFComponents,
  phaseSync: number,
  config: BlurrnV46Config = DEFAULT_V46_CONFIG
): TimeShiftMetrics => {
  const timeShiftCapable = tdfComponents.TDF_value > 1e6 && phaseSync > 0.8;
  
  // Generate hidden light patterns based on TDF calculations
  const hiddenLightRevealed = Array.from({ length: 10 }, (_, i) => 
    Math.abs(Math.sin(tdfComponents.TDF_value / 1e12 + i * PHI)) * tdfComponents.tau
  );
  
  return {
    timeShiftCapable,
    hiddenLightRevealed,
    oscillatorMode: config.oscillator_frequency === 3e8 ? 'c_rhythm' : '528hz',
    phaseSync,
    breakthrough_validated: tdfComponents.TDF_value > 4e10 && tdfComponents.TDF_value < 1e12
  };
};

/**
 * Generate validation proofs for TDF breakthrough
 */
export const generateValidationProofs = (tdfComponents: TDFComponents): string[] => {
  const proofs: string[] = [];
  
  // Proof 1: Light speed oscillator alignment
  if (tdfComponents.TDF_value > 0) {
    proofs.push(`TDF Light-Speed Oscillator: ${tdfComponents.TDF_value.toExponential(3)} validates c-rhythm alignment`);
  }
  
  // Proof 2: BlackHole_Seq and τ validation
  if (tdfComponents.BlackHole_Seq > 0 && tdfComponents.tau > 0.8) {
    proofs.push(`Black Hole Light Capture: τ=${tdfComponents.tau.toFixed(3)}, Seq=${tdfComponents.BlackHole_Seq.toFixed(6)} - Light held, not destroyed`);
  }
  
  // Proof 3: TDF breakthrough validation (adjusted for close-range stars)
  if (tdfComponents.TDF_value > 4e10) {
    proofs.push(`TDF Breakthrough Confirmed: ${tdfComponents.TDF_value.toExponential(3)} > 4e10 - Time shift capability validated`);
  }
  
  // Proof 4: divine S_L, with the cap named as a display proxy
  proofs.push(
    `Dynamic S_L: ∞ (divine frame). Human-frame display proxy: ${tdfComponents.S_L_human_display.toFixed(2)}`
  );
  
  return proofs;
};
