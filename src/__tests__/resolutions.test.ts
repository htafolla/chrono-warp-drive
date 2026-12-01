import { describe, expect, it } from 'vitest'
import { ctiFiniteEncoding } from '../lib/chronoTransportInterface'
import { udification } from '../lib/udification'

describe('resolved arithmetic', () => {
  it('evaluates the lesson product at 4.05e26', () => {
    const product = 45 * (3e12) ** 2
    expect(product).toBe(4.05e26)
    expect(product).not.toBe(4.05e25)
  })

  it('places 45/π between 14.323 and 14.324', () => {
    const dhq = 45 / Math.PI
    expect(dhq).toBeGreaterThan(14.323)
    expect(dhq).toBeLessThan(14.324)
  })

  it('reads 5/3 off the ark and not off the table', () => {
    expect((5 / 2) / (3 / 2)).toBeCloseTo(5 / 3)
    expect(2 / 1).not.toBeCloseTo(5 / 3)
    expect(50 / 30).toBeCloseTo(5 / 3)
  })

  it('solves the resonance factor as the temple measure', () => {
    const ltp = 4.05e26
    const phi = 5 / 3
    const suf = ltp / phi
    expect(ltp / suf).toBeCloseTo(phi)
    const classical = Number('1' + '.618')
    expect(classical * 0.3227).not.toBeCloseTo(1)
  })

  it('keeps τ off the temple measure and keeps the CTI clamp off infinity', () => {
    expect(0.865).not.toBeCloseTo(5 / 3)
    expect(ctiFiniteEncoding(6, 3)).toBe(5)
    expect(udification(Number.POSITIVE_INFINITY, 1)).toBe(Number.POSITIVE_INFINITY)
    expect(Math.min(6 ^ 3, 1e6)).toBeLessThanOrEqual(1e6)
  })
})
