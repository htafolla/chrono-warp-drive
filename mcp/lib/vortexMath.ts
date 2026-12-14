// mcp/lib/vortexMath.ts
// Canonical vortex TDF math for the solar isotopic hammer.
// TLM constants (L, PHI) come from ./tlmConstants.ts. Canonical definitions: htafolla/trinitarium src/data/codexData.ts (TLM key_variables / symbols, @5c0294d): L = 3 line 736, phi = 5/3 line 748, F_h = [5, 3] lines 1226–1231, C_TLM = ∞ lines 1234–1237, C_h = "3 × 10^12 m/s" lines 1239–1241.
// Keep the body of this file identical to src/lib/vortexMath.ts except the tlmConstants import.

import { L, PHI } from './tlmConstants.js';

const TAU = 0.865;
const C = 3e8;
const TAU_NUM = 173n;
const TAU_DEN = 200n;
const C_EXACT = 300_000_000n;
const FINGERPRINT_BASE = 5_781_000_000_000n;
const FINGERPRINT_SPAN = 100_000_000n;

/** Public exponent cap. Exact reduction stays finite past the float64 overflow near n=1384. */
export const BLACK_HOLE_N_MAX = 4096;

export interface VortexTdfParams {
  T_c: number;
  P_s: number;
  E_t: number;
  delta_t: number;
  voids: number;
  bhs_n: number;
}

export interface PublicTdf {
  tptt: number;
  bhs: number;
  tdfValue: number;
  tdfRaw: string;
  tdfFingerprint: string;
  s_l: number;
}

export function tPTT(T_c: number, P_s: number, E_t: number, delta_t: number): number {
  return T_c * (P_s / E_t) * PHI * (C / delta_t);
}

const piByDigits = new Map<number, bigint>();

function floatToRatio(value: number): [bigint, bigint] {
  if (!Number.isFinite(value)) throw new RangeError('expected a finite number');
  if (value === 0) return [0n, 1n];
  const sign = value < 0 ? -1n : 1n;
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(value));
  const bits = view.getBigUint64(0);
  const exp = Number((bits >> 52n) & 0x7ffn);
  const frac = bits & ((1n << 52n) - 1n);
  if (exp === 0) return [sign * frac, 1n << 1074n];
  const mant = frac | (1n << 52n);
  const e = exp - 1075;
  if (e >= 0) return [sign * (mant << BigInt(e)), 1n];
  return [sign * mant, 1n << BigInt(-e)];
}

function floorDiv(numerator: bigint, denominator: bigint): bigint {
  const q = numerator / denominator;
  const r = numerator % denominator;
  if (r !== 0n && numerator < 0n) return q - 1n;
  return q;
}

function piScaled(digits: number): bigint {
  const cached = piByDigits.get(digits);
  if (cached !== undefined) return cached;
  const guard = 8;
  const scale = 10n ** BigInt(digits + guard);
  const atanInv = (x: bigint): bigint => {
    let xpow = x;
    let sum = 0n;
    for (let k = 0n; ; k++) {
      const term = scale / ((2n * k + 1n) * xpow);
      if (term === 0n) break;
      sum += (k & 1n) === 0n ? term : -term;
      xpow *= x * x;
    }
    return sum;
  };
  const raw = 16n * atanInv(5n) - 4n * atanInv(239n);
  const unit = 10n ** BigInt(guard);
  const pi = (raw + unit / 2n) / unit;
  piByDigits.set(digits, pi);
  return pi;
}

function modPi(num: bigint, den: bigint): [bigint, bigint] {
  if (den < 0n) return modPi(-num, -den);
  const digits = num.toString().replace('-', '').length + 30;
  const scale = 10n ** BigInt(digits);
  const pi = piScaled(digits);
  const q = floorDiv(num * scale, den * pi);
  let remN = num * scale - q * den * pi;
  const step = pi * den;
  for (let i = 0; i < 6 && remN < 0n; i++) remN += step;
  for (let i = 0; i < 6 && remN >= step; i++) remN -= step;
  if (remN < 0n || remN >= step) {
    throw new RangeError('BlackHole_Seq reduction did not land in [0, π)');
  }
  return [remN, den * scale];
}

function ratioToFloat(num: bigint, den: bigint): number {
  if (num === 0n) return 0;
  const scale = 10n ** 20n;
  const scaled = (num * scale + den / 2n) / den;
  const digits = scaled.toString().padStart(21, '0');
  const intPart = digits.slice(0, -20);
  const frac = digits.slice(-20, -3);
  return Number(`${intPart}.${frac}`);
}

function ratioToDecimal(num: bigint, den: bigint, fracDigits = 18): string {
  if (den < 0n) return ratioToDecimal(-num, -den, fracDigits);
  const neg = num < 0n;
  const abs = neg ? -num : num;
  const scale = 10n ** BigInt(fracDigits);
  let scaled = (abs * scale) / den;
  const rem = (abs * scale) % den;
  if (rem * 2n >= den) scaled += 1n;
  const digits = scaled.toString().padStart(fracDigits + 1, '0');
  const intPart = digits.slice(0, -fracDigits);
  const frac = digits.slice(-fracDigits).replace(/0+$/, '');
  const body = frac.length > 0 ? `${intPart}.${frac}` : intPart;
  return neg ? `-${body}` : body;
}

function fingerprintFromRaw(rawNum: bigint, rawDen: bigint): string {
  if (rawDen < 0n) return fingerprintFromRaw(-rawNum, -rawDen);
  if (rawNum < 0n) rawNum = -rawNum;
  const den = rawDen * 1_000_000_000n;
  const rem = rawNum % den;
  const prod = rem * FINGERPRINT_SPAN;
  let fp = prod / den;
  if ((prod % den) * 2n >= den) fp += 1n;
  if (fp >= FINGERPRINT_SPAN) fp = 0n;
  return (FINGERPRINT_BASE + fp).toString();
}

function assertBhsArgs(voids: number, n: number): void {
  if (!Number.isInteger(n) || n < 0 || n > BLACK_HOLE_N_MAX) {
    throw new RangeError(`BlackHole_Seq n must be an integer from 0 to ${BLACK_HOLE_N_MAX}`);
  }
  if (!Number.isFinite(voids) || voids <= 0) {
    throw new RangeError('BlackHole_Seq voids must be a positive finite number');
  }
}

function sequenceRatio(voids: number, n: number, phi: number): [bigint, bigint] {
  const [vN, vD] = floatToRatio(voids);
  if (Object.is(phi, PHI)) {
    return [BigInt(L) * vN * (5n ** BigInt(n)), vD * (3n ** BigInt(n))];
  }
  if (!Number.isFinite(phi)) throw new RangeError('BlackHole_Seq phi must be finite');
  const [pN, pD] = floatToRatio(phi);
  return [BigInt(L) * vN * (pN ** BigInt(n)), vD * (pD ** BigInt(n))];
}

function blackHoleRemainder(voids: number, n: number, phi: number): { value: number; num: bigint; den: bigint } {
  assertBhsArgs(voids, n);
  const [num, den] = sequenceRatio(voids, n, phi);
  if (num === 0n) return { value: 0, num: 0n, den: 1n };
  const [remN, remD] = modPi(num, den);
  return { value: ratioToFloat(remN, remD), num: remN, den: remD };
}

export function blackHoleSequence(voids: number, n: number, phi: number = PHI): number {
  return blackHoleRemainder(voids, n, phi).value;
}

function exactRawTdf(params: VortexTdfParams): { raw: string; fingerprint: string } {
  const [tcN, tcD] = floatToRatio(params.T_c);
  const [psN, psD] = floatToRatio(params.P_s);
  const [etN, etD] = floatToRatio(params.E_t);
  const [dtN, dtD] = floatToRatio(params.delta_t);
  const base = FINGERPRINT_BASE.toString();
  if (etN === 0n || dtN === 0n) return { raw: '0', fingerprint: base };
  const tpttN = tcN * psN * 5n * C_EXACT * etD * dtD;
  const tpttD = tcD * psD * etN * dtN * 3n;
  const scaledN = tpttN * TAU_NUM;
  const scaledD = tpttD * TAU_DEN;
  const hole = blackHoleRemainder(params.voids, params.bhs_n, PHI);
  if (hole.num === 0n) return { raw: '0', fingerprint: base };
  const rawN = scaledN * hole.den;
  const rawD = scaledD * hole.num;
  return { raw: ratioToDecimal(rawN, rawD), fingerprint: fingerprintFromRaw(rawN, rawD) };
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

/** Public /compute_tdf view: the raw product as a decimal string, plus the fingerprint. */
export function computePublicTdf(params: VortexTdfParams): PublicTdf {
  const tptt = tPTT(params.T_c, params.P_s, params.E_t, params.delta_t);
  const bhs = blackHoleSequence(params.voids, params.bhs_n);
  const tdfValue = guardedRawTdf(tptt, bhs);
  const exact = exactRawTdf(params);
  return {
    tptt,
    bhs,
    tdfValue,
    tdfRaw: exact.raw,
    tdfFingerprint: exact.fingerprint,
    s_l: tdfValue * PHI,
  };
}
