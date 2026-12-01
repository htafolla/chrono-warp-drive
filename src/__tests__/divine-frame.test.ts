import { describe, expect, it } from 'vitest'
import {
  B,
  C_TLM,
  C_h,
  F_h,
  F_inf,
  H,
  HS,
  T,
  W,
} from '../lib/tlmConstants'
import {
  B as mcpB,
  C_TLM as mcpC,
  F_inf as mcpF,
  H as mcpH,
  HS as mcpHS,
  T as mcpT,
  W as mcpW,
} from '../../mcp/lib/tlmConstants'
import {
  blurrnWaveHarmony,
  divineSL,
  divineSUF,
  divineWSH,
  humanFrameDisplaySL,
  jsonSafeScore,
} from '../lib/divineFrame'
import { calculateTDFComponents, computeDynamicSL } from '../lib/temporalDisplacementFactor'

describe('two-frame constants', () => {
  it('keeps the divine constants at +∞ in both trees', () => {
    for (const value of [F_inf, HS, H, C_TLM, mcpF, mcpHS, mcpH, mcpC]) {
      expect(value).toBe(Number.POSITIVE_INFINITY)
    }
  })

  it('keeps the human proxies finite and off the unit interval of weights', () => {
    expect(C_h).toBe(3e12)
    expect(F_h).toEqual([5, 3])
    expect(W).toBe(2)
    expect(B).toBe(3153)
    expect(T).toBe(3153)
    expect(mcpW).toBe(2)
    expect(mcpB).toBe(3153)
    expect(mcpT).toBe(3153)
    expect(W).toBeGreaterThan(1)
    expect(B).toBeGreaterThan(1)
  })

  it('sets divine S_L and SUF at 0 to +∞, and caps only the display proxy', () => {
    expect(divineSL()).toBe(Number.POSITIVE_INFINITY)
    expect(divineSUF(0)).toBe(Number.POSITIVE_INFINITY)
    expect(divineSUF(1)).toBe(Number.POSITIVE_INFINITY)
    expect(humanFrameDisplaySL(5e12)).toBe(1e6)
    expect(humanFrameDisplaySL(12)).toBe(12)
    expect(humanFrameDisplaySL(Number.POSITIVE_INFINITY)).toBe(1e6)
  })

  it('uses Codex WSH as infinity and keeps the Blurrn polynomial as a variant', () => {
    expect(divineWSH()).toBe(Number.POSITIVE_INFINITY)
    const variant = (3 + 5 / 3 + Math.PI) * (1 + 0)
    expect(blurrnWaveHarmony(1, 0)).toBeCloseTo(variant)
    expect(blurrnWaveHarmony(1, 0)).not.toBe(divineWSH())
  })

  it('does not let a small TDF turn S_L back into the cap', () => {
    expect(computeDynamicSL(40, 10, {})).toBe(Number.POSITIVE_INFINITY)
    const components = calculateTDFComponents(1, 0)
    expect(components.S_L).toBe(Number.POSITIVE_INFINITY)
    expect(components.S_L_human_display).toBeLessThanOrEqual(1e6)
    expect(components.S_L_human_display).not.toBe(components.S_L)
  })

  it('stores divine S_L as the string ∞, which JSON keeps', () => {
    const raw = { S_L: Number.POSITIVE_INFINITY }
    expect(JSON.parse(JSON.stringify(raw)).S_L).toBeNull()
    const stored = { S_L: jsonSafeScore(Number.POSITIVE_INFINITY) }
    expect(JSON.parse(JSON.stringify(stored)).S_L).toBe('∞')
    expect(jsonSafeScore(12)).toBe(12)
    expect(jsonSafeScore(undefined)).toBe(0)
  })
})
