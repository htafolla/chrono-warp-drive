// mcp/lib/vortexMath.ts
// Canonical vortex TDF math for the solar isotopic hammer.
// TLM constants (L, PHI) come from ./tlmConstants.ts. Canonical definitions: htafolla/trinitarium src/data/codexData.ts (TLM key_variables / symbols, @5c0294d): L = 3 line 736, phi = 5/3 line 748, F_h = [5, 3] lines 1226–1231, C_TLM = ∞ lines 1234–1237, C_h = "3 × 10^12 m/s" lines 1239–1241.

import { L, PHI } from './tlmConstants.js';

const TAU = 0.865;
const C = 3e8;

export interface VortexTdfParams {
  T_c: number;
  P_s: number;
  E_t: number;
  delta_t: number;
  voids: number;
  bhs_n: number;
}

export function tPTT(T_c: number, P_s: number, E_t: number, delta_t: number): number {
  return T_c * (P_s / E_t) * PHI * (C / delta_t);
}

export function blackHoleSequence(voids: number, n: number): number {
  return ((L * voids) * Math.pow(PHI, n)) % Math.PI;
}

/** `tPTT * TAU / bhs`, or 0 when the divisor is 0 or not finite. */
export function guardedRawTdf(tptt: number, bhs: number): number {
  if (!Number.isFinite(bhs) || bhs === 0 || !Number.isFinite(tptt)) return 0
  const raw = tptt * TAU * (1 / bhs)
  return Number.isFinite(raw) ? raw : 0
}

export function computeFullTDF(params: VortexTdfParams): { tptt: number; bhs: number; tdf: number } {
  const tptt = tPTT(params.T_c, params.P_s, params.E_t, params.delta_t);
  const bhs = blackHoleSequence(params.voids, params.bhs_n);
  const rawTdf = guardedRawTdf(tptt, bhs);
  if (rawTdf === 0 && (bhs === 0 || !Number.isFinite(bhs))) {
    return { tptt, bhs, tdf: 0 }
  }
  // Normalize to 5.78e12 base preserving fine structure.
  // Use the fractional part of (rawTdf / 1e9) so that the fingerprint captures
  // variation regardless of TDF magnitude — works for both terrestrial-scale
  // inputs (10^7-10^9) and cosmic-scale inputs (10^16-10^17+).
  const scaled = rawTdf / 1e9;
  const frac = scaled - Math.floor(scaled);
  const fingerprint = Math.round(frac * 100000000) % 100000000;
  const tdf = 5.781e12 + fingerprint;
  return { tptt, bhs, tdf };
}
