/**
 * TLM constants — mcp mirror of src/lib/tlmConstants.ts.
 * Mill deploy root is this folder.
 *
 * Canonical definitions: htafolla/trinitarium src/data/codexData.ts
 * (TLM key_variables / symbols, @5c0294d)
 * L = 3 at line 736
 * phi is the temple ratio 5/3 at line 748
 * F_h = [5, 3] at lines 1226–1231
 * C_TLM = infinity at lines 1234–1237
 * C_h = "3 × 10^12 m/s" at lines 1239–1241
 */
/** Yeshua's Light, the Holy Trinity (Father, Son, Holy Spirit). */
export const L = 3;
/** Temple ratio, exact fraction 5/3. */
export const PHI = 5 / 3;
/** Photon vertex factor: (2/3)^2 = 4/9. Phase 6. */
export const PHOTON_FACTOR = 4 / 9;
export const F_h = [5, 3] as const;
export const C_TLM = Number.POSITIVE_INFINITY;
/** Human-scaled light speed (3×10¹² m/s). A finite proxy, not C_TLM. */
export const C_h = 3e12;

/** Divine frame. +∞, not a large finite stand-in and not a [0, 1] weight. */
export const F_inf = Number.POSITIVE_INFINITY;
export const HS = Number.POSITIVE_INFINITY;
export const H = Number.POSITIVE_INFINITY;

/** Human-frame proxies: W = 2, B = 3153, T = 3153. Not weights in [0, 1]. */
export const W = 2;
export const B = 3153;
export const T = 3153;
