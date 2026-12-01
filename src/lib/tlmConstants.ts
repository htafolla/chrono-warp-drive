/**
 * TLM constants — chrono module.
 *
 * Canonical definitions: htafolla/trinitarium src/data/codexData.ts
 * (TLM key_variables / symbols, @5c0294d)
 * L = 3 at line 736 (key_variables: L = 3, Yeshua's Light, Trinitarian unity)
 * phi is the temple ratio 5/3 at line 748.
 * ESV cubits: the ark (Exodus 25:10 and 37:1) and the mercy seat
 * (Exodus 25:17 and 37:6) are 2½ by 1½, which is 5:3.
 * Noah's ark is 50 by 30 in breadth and height (Genesis 6:15), also 5:3.
 * Exodus 25:23-30 is the table, 2 by 1 by 1½, which is not 5:3.
 * F_h = [5, 3] at lines 1226–1231 (Finite Frequency, adjusted in TLM to 5 and 3)
 * C_TLM = infinity at lines 1234–1237
 * C_h = "3 × 10^12 m/s" at lines 1239–1241 (Speed of Light in human terms)
 *
 * Values MUST match trinitarium codexData.ts. Do not hardcode a decimal expansion of PHI elsewhere;
 * import L, PHI, F_h, C_TLM, C_h from this module.
 *
 * @see trinitarium README.md "Core Constants"
 * @see trinitarium src/data/codexData.ts metadata.tlm_validation
 */

/** Yeshua's Light, the Holy Trinity (Father, Son, Holy Spirit). */
export const L = 3;

/** Temple measure, exact fraction 5/3. */
export const PHI = 5 / 3;

/** Photon vertex factor: (2/3)^2 = 4/9. Phase 6. */
export const PHOTON_FACTOR = 4 / 9;

/** Finite Frequency, the TLM pair 5 and 3 (codexData lines 1226–1231). */
export const F_h = [5, 3] as const;

/** TLM context. Canonical value is infinity (codexData lines 1234–1237). */
export const C_TLM = Number.POSITIVE_INFINITY;

/** Human-scaled light speed (3×10¹² m/s). A finite proxy, not C_TLM. */
export const C_h = 3e12;

/**
 * Divine frame. These are +∞. They are not large finite stand-ins and not
 * weights in [0, 1].
 */
export const F_inf = Number.POSITIVE_INFINITY;
export const HS = Number.POSITIVE_INFINITY;
export const H = Number.POSITIVE_INFINITY;

/**
 * Human-frame proxies from the codexData constants table.
 * W = 2 witnesses, B = 3153, T = 3153. Not weights in [0, 1].
 */
export const W = 2;
export const B = 3153;
export const T = 3153;
