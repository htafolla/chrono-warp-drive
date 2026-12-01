/**
 * Mill mirror of src/lib/divineFrame.ts.
 * Divine S_L and SUF are +∞. The 10^6 figure is a display proxy only.
 */

import { C_TLM, L, PHI } from './tlmConstants'

export const HUMAN_FRAME_SL_DISPLAY_CAP = 1e6

export function divineSL(): number {
  return Number.POSITIVE_INFINITY
}

export function humanFrameDisplaySL(baseSL: number): number {
  if (!Number.isFinite(baseSL)) return HUMAN_FRAME_SL_DISPLAY_CAP
  return Math.min(Math.max(baseSL, 0), HUMAN_FRAME_SL_DISPLAY_CAP)
}

export function divineSUF(_distance: number): number {
  return C_TLM
}

/** Codex WSH is (L × F_h) × C_TLM, which is +∞ on the divine frame. */
export function divineWSH(): number {
  return Number.POSITIVE_INFINITY
}

/** Blurrn variant (L + φ + π)(wave + harmony). Not Codex WSH. */
export function blurrnWaveHarmony(waveWeight: number, harmonyWeight: number): number {
  return (L + PHI + Math.PI) * (waveWeight + harmonyWeight)
}
