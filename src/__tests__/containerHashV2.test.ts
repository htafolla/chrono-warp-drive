import { describe, expect, it } from 'vitest'
import { chainedContainerHash, chainedContainerHashV2, SCORE_SPEC_SUN_GEMATRIA } from '../../mcp/lib/containerDigest.js'

const proposal = '0x1111111111111111111111111111111111111111111111111111111111111111' as const

describe('v2 container digest', () => {
  it('seals the sky proof and leaves the v1 digest unchanged', () => {
    const commitment = {
      proposalHash: proposal,
      timestamp: 1717200000n,
      resonance7D: 820000000000000000n,
      gematria: 790000000000000000n,
      moral: 680000000000000000n,
      fusion: 540000000000000000n,
      photonFactorScaled: 444444444n,
      previousContainerHash: '0x' + '0'.repeat(64) as const,
    }
    const v1 = chainedContainerHash(commitment)
    expect(v1).toBe('0x2c71309fa883d0992b5109be851469da5c340a2535187d099c82d37f671ee0dc')
    const v2 = chainedContainerHashV2(commitment, {
      snapshotHash: '0x' + '22'.repeat(32) as const,
      solarReferenceTdf: 5781044875275n,
      spectralIndex: 2500000000000000000n,
      solarGematriaResonance: 790000000000000000n,
      fusionSealed: 420000000000000000n,
      scoreSpec: SCORE_SPEC_SUN_GEMATRIA,
      proposalTdf: 5781000000001n,
    })
    expect(v2).not.toBe(v1)
    expect(v2).toMatch(/^0x[0-9a-f]{64}$/)
  })
})
