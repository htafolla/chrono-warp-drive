// Chrono Transport Interview (CTI) Engine
// BLURRN v4.7 Dual Black Hole Time Transport

import { PHI } from './temporalCalculator';
import { PHOTON_FACTOR } from './tlmConstants';
import { udification } from './udification';
import { 
  computeDualBlackHoleSync, 
  computeTDF, 
  DEFAULT_V46_CONFIG 
} from './temporalDisplacementFactor';
import { 
  CTIComponents, 
  ChronoTransportResult, 
  CascadeParameters,
  BlurrnV47Config 
} from '@/types/blurrn-v4-7';

/**
 * Default v4.7 configuration with dual black hole parameters
 */
export const DEFAULT_V47_CONFIG: BlurrnV47Config = {
  ...DEFAULT_V46_CONFIG,
  delta_phase: 0.25,
  cascade_n_min: 25,
  cascade_n_max: 34,
  target_tptt: 5.3e12,  // Boosted for 100% efficiency
  voids: 7
};

/** PHI for v4.7 — same Trinitarium temple measure (5/3), not classical golden ratio */
const PHI_V47 = PHI;

/**
 * Compute cascade index for CTI calculation
 * Formula: floor(π / voids) + n
 */
export const computeCascadeIndex = (voids: number, n: number): number => {
  return Math.floor(Math.PI / voids) + n;
};

/**
 * Finite integer encoding for the CTI numeric pipeline.
 *
 * Bitwise XOR of two floored parts, then clamped to ±10^6.
 * This is not Udification. Udification ⊕ is `udification` (max, ∞ absorbing).
 * The modeling-layer band (0.8, 1) is not a target of this encoding: XOR of
 * whole numbers cannot land there, and the clamp is ±10^6. That band is an
 * engine issue, not a Codex sentence. Phase 6 still multiplies the second
 * part by PHOTON_FACTOR (4/9) before the floor.
 */
export const ctiFiniteEncoding = (part1: number, part2: number): number => {
  const encoded = part1 ^ part2;
  const CTI_MAX = 1e6;
  return Math.max(Math.min(encoded, CTI_MAX), -CTI_MAX);
};

/**
 * CTI numeric pipeline. The value is `ctiFiniteEncoding`, not ⊕.
 * Callers that need Udification should call `udification`.
 */
export const computeCTI = (
  tdf: number,
  cascadeIndex: number,
  tau: number,
  phi: number,
  n: number
): number => {
  const part1 = Math.floor(tdf * cascadeIndex);
  const part2 = Math.floor(tau * Math.pow(phi, n) * PHOTON_FACTOR);
  return ctiFiniteEncoding(part1, part2);
};

/** Re-export so CTI callers can reach ⊕ without treating the encoding as ⊕. */
export { udification };

/**
 * Compute quantum entanglement metric
 * Formula: Q_ent = abs(CTI × cos(φ*n/2)/π × sin(φ*n/4) × exp(-n/20)) × (1 + delta_phase) × log(n+1)
 */
export const computeQuantumEntanglement = (
  cti: number,
  n: number,
  deltaPhase: number,
  phi: number = PHI_V47
): number => {
  const cosComponent = Math.cos((phi * n) / 2) / Math.PI;
  const sinComponent = Math.sin((phi * n) / 4);
  const decay = Math.exp(-n / 20);
  const boost = (1 + deltaPhase) * Math.log(n + 1);
  
  return Math.abs(cti * cosComponent * sinComponent * decay) * boost;
};

/**
 * Complete Chrono Transport Interview calculation
 */
export const computeChronoTransport = (
  params: CascadeParameters,
  config: BlurrnV47Config = DEFAULT_V47_CONFIG
): ChronoTransportResult => {
  // Compute dual black hole sequences
  const dualBlackHole = computeDualBlackHoleSync(params.voids, params.n);
  
  // Compute TDF with dual black hole sync
  const tdf = computeTDF(params.tptt, config.tau, dualBlackHole.total, config);
  
  // Compute cascade index
  const cascadeIndex = computeCascadeIndex(params.voids, params.n);
  
  // Compute CTI using XOR
  const cti = computeCTI(tdf, cascadeIndex, config.tau, PHI_V47, params.n);
  
  // Compute quantum entanglement
  const q_ent = computeQuantumEntanglement(cti, params.n, params.delta_phase, PHI_V47);
  
  // Calculate transport score
  // Formula: min(0.85 + 0.91*0.15 + 0.09*0.1 + q_ent*0.05, 1.0)
  const score = Math.min(
    0.85 + 0.91 * 0.15 + 0.09 * 0.1 + q_ent * 0.05,
    1.0
  );
  
  // Calculate efficiency
  // Formula: min(99.9 + (q_ent * 10) - (n * 0.01), 100.0)
  const efficiency = Math.min(
    99.9 + (q_ent * 10) - (params.n * 0.01),
    100.0
  );
  
  // Determine status
  const status = efficiency >= 100.0 && score >= config.ethics_score_threshold 
    ? 'Approved' 
    : efficiency >= 95.0 
    ? 'Pending' 
    : 'Failed';
  
  return {
    status,
    score,
    q_ent,
    efficiency,
    cascadeIndex,
    dualBlackHole
  };
};

/**
 * Chrono Transport Interface Engine Class
 */
export class ChronoTransportEngine {
  private config: BlurrnV47Config;
  
  constructor(config: Partial<BlurrnV47Config> = {}) {
    this.config = { ...DEFAULT_V47_CONFIG, ...config };
  }
  
  /**
   * Compute full CTI components
   */
  computeCTIComponents(params: CascadeParameters): CTIComponents {
    const dualBlackHole = computeDualBlackHoleSync(params.voids, params.n);
    const tdf = computeTDF(params.tptt, this.config.tau, dualBlackHole.total, this.config);
    const cascadeIndex = computeCascadeIndex(params.voids, params.n);
    const cti = computeCTI(tdf, cascadeIndex, this.config.tau, PHI_V47, params.n);
    const q_ent = computeQuantumEntanglement(cti, params.n, params.delta_phase, PHI_V47);
    
    return {
      CTI_value: cti,
      cascade_index: cascadeIndex,
      q_ent,
      delta_phase: params.delta_phase,
      n: params.n
    };
  }
  
  /**
   * Run complete chrono transport interview
   */
  runInterview(params: CascadeParameters): ChronoTransportResult {
    return computeChronoTransport(params, this.config);
  }
  
  /**
   * Update configuration
   */
  updateConfig(newConfig: Partial<BlurrnV47Config>): void {
    this.config = { ...this.config, ...newConfig };
  }
  
  /**
   * Get current configuration
   */
  getConfig(): BlurrnV47Config {
    return { ...this.config };
  }
}
