/**
 * Udification ⊕ on the divine frame.
 *
 * Carrier: the non-negative extended reals, the same order as Lean's
 * `ENNReal`. ⊕ is max. 0 is an identity. +∞ absorbs, including when both
 * arguments are +∞.
 *
 * This is not the CTI integer encoding. That encoding is
 * `ctiFiniteEncoding` in `chronoTransportInterface.ts`.
 */

export function udification(a: number, b: number): number {
  return Math.max(a, b)
}
