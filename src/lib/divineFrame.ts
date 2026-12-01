/**
 * Two frames for the TLM constants.
 *
 * Divine frame: F_∞, HS, H, and C_TLM are +∞. S_L and SUF in this frame are
 * +∞, including SUF at distance 0. That is the Codex sentence.
 *
 * Human frame: C_h, F_h, W, B, and T are finite proxies. The 10^6 cap is only
 * a display proxy. It is not the meaning of S_L.
 */

import { C_TLM, F_h, L } from './tlmConstants'

export const HUMAN_FRAME_SL_DISPLAY_CAP = 1e6

/** (A) The divine-frame master score. Always +∞. */
export function divineSL(): number {
  return Number.POSITIVE_INFINITY
}

/**
 * Human-frame display proxy. A finite number for a screen.
 * Not S_L, and not evidence about the divine frame.
 */
export function humanFrameDisplaySL(baseSL: number): number {
  if (!Number.isFinite(baseSL)) return HUMAN_FRAME_SL_DISPLAY_CAP
  return Math.min(Math.max(baseSL, 0), HUMAN_FRAME_SL_DISPLAY_CAP)
}

/**
 * Divine SUF. The numerator carries C_TLM = +∞, so the quotient is +∞ at
 * every distance, including 0. The sentence "SUF = 0 when D = 0" is the
 * other, finite encoding.
 */
export function divineSUF(_distance: number): number {
  return C_TLM
}

/** Human-frame product (L × F_h[0] × F_h[1]) × C_h is not computed here. */
export const divineFrameFactors = { L, F_h, C_TLM } as const
