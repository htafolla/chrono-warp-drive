// mcp/lib/temporalBlurrnSignal.ts
// Exact copy of the deep researched isotopic-vortex implementation
// from src/lib/temporalBlurrnSignal.ts for consistency in the solar hammer.

import { IsotopicSignal, CorrelationResult, TriangulationResult, FusedSignal, IsotopicFingerprint } from './isotopicSignal.js';
import { PHI, PHOTON_FACTOR } from './tlmConstants.js';
import { isotopeIdFromTdf } from './isotopeId.js';

export { FusedSignal };
const TAU = 0.865;

export class TemporalBlurrnSignal extends IsotopicSignal {
  public readonly tdfValue: number;
  public readonly cascadeIndex: number;
  public readonly phaseCoherence: number;
  private rawSignal: any;

  constructor(rawSignal: any, tdfValue: number, cascadeIndex: number) {
    super();
    this.rawSignal = rawSignal;
    this.tdfValue = tdfValue;
    this.cascadeIndex = cascadeIndex;
    const reducedTdf = tdfValue % Math.sqrt(PHI);
    // Phase 6: modulate by photon vertex factor before phase calculation
    const photonModulated = reducedTdf * PHOTON_FACTOR;
    this.phaseCoherence = Math.pow(Math.sin(2 * Math.PI * TAU * photonModulated), 2);
  }

  getTdfValue(): number { return this.tdfValue }
  getCascadeIndex(): number { return this.cascadeIndex }
  getPhaseCoherence(): number { return this.phaseCoherence }

  embed(): number[] {
    return [this.tdfValue * PHI, this.cascadeIndex, this.phaseCoherence];
  }

  getIsotopeId(): string {
    return isotopeIdFromTdf(this.tdfValue);
  }

  getVariantDelta(): number[] {
    return [this.tdfValue % 1e6, this.cascadeIndex * TAU, 1 - this.phaseCoherence];
  }

  getIsotopicFingerprint(): IsotopicFingerprint {
    return {
      coreId: this.getIsotopeId(),
      variantDelta: this.getVariantDelta(),
      isotopicRatio: this.calculateIsotopicRatio(this), // self for fingerprint
      provenance: [`TDF:${this.tdfValue}`, `cascade:${this.cascadeIndex}`]
    };
  }

  crossCorrelate(other: IsotopicSignal): CorrelationResult {
    if (!(other instanceof TemporalBlurrnSignal)) {
      return { strength: 0.3, lag: 0, metadata: {} };
    }
    const phaseAlign = 1 - Math.abs(this.phaseCoherence - (other as TemporalBlurrnSignal).phaseCoherence);
    const strength = this.calculateIsotopicRatio(other) * phaseAlign;
    const lag = Math.abs(this.cascadeIndex - (other as any).cascadeIndex);
    const vortexVolume = this.tdfValue * (other as any).tdfValue; // W × M = V
    return {
      strength,
      lag,
      metadata: { vortexVolume }
    };
  }

  triangulate(others: IsotopicSignal[]): TriangulationResult {
    return { anchors: [this.embed()], confidence: this.phaseCoherence };
  }

  fuseSymbiotically(partners: IsotopicSignal[]): FusedSignal {
    const allEmbeds = [this.embed(), ...partners.map(p => p.embed())];
    const fusedData = allEmbeds.reduce((acc, val) => acc.map((v, i) => v + val[i]), Array(allEmbeds[0].length).fill(0))
      .map(v => v / allEmbeds.length);
    return new FusedSignal(fusedData);
  }
}
