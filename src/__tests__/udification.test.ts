import { describe, expect, it } from 'vitest'
import { udification } from '../lib/udification'
import { computeCTI, ctiFiniteEncoding } from '../lib/chronoTransportInterface'
import { PHOTON_FACTOR } from '../lib/tlmConstants'

describe('Udification ⊕', () => {
  it('is max, with 0 as identity and +∞ absorbing', () => {
    expect(udification(3, 0)).toBe(3)
    expect(udification(0, 3)).toBe(3)
    expect(udification(Number.POSITIVE_INFINITY, 5 / 3)).toBe(Number.POSITIVE_INFINITY)
    expect(udification(5 / 3, Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY)
    expect(udification(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY)).toBe(
      Number.POSITIVE_INFINITY,
    )
  })

  it('is not the CTI integer encoding', () => {
    expect(ctiFiniteEncoding(6, 3)).toBe(5)
    expect(udification(6, 3)).toBe(6)
    expect(ctiFiniteEncoding(6, 3)).not.toBe(udification(6, 3))
  })

  it('keeps the CTI numeric pipeline on the finite encoding', () => {
    const tdf = 10
    const cascadeIndex = 3
    const tau = 0.865
    const phi = 5 / 3
    const n = 2
    const part1 = Math.floor(tdf * cascadeIndex)
    const part2 = Math.floor(tau * phi ** n * PHOTON_FACTOR)
    expect(part1).toBe(30)
    expect(part2).toBe(1)
    expect(computeCTI(tdf, cascadeIndex, tau, phi, n)).toBe(ctiFiniteEncoding(30, 1))
    expect(computeCTI(tdf, cascadeIndex, tau, phi, n)).toBe(31)
  })
})
