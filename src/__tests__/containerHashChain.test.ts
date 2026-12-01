import { describe, expect, it } from 'vitest'
import type { EnhancedGovernanceDecision } from '../../mcp/lib/dynamoSolarGovernance'
import {
  PHOTON_FACTOR_SCALED,
  ZERO_CONTAINER_HASH,
  chainedContainerHash,
  commitmentFromContainer,
  getAncestorHashes,
  governanceToContainer,
  legacyContainerHash,
  verifyContainerRecord,
  type ContainerVortex,
} from '../../mcp/lib/temporalContainer'
import {
  PHOTON_FACTOR_SCALED as frontendPhoton,
  ZERO_CONTAINER_HASH as frontendZero,
  chainedContainerHash as frontendChainedHash,
  commitmentFromScores as frontendCommitment,
  governanceToContainer as frontendGovernanceToContainer,
  legacyContainerHash as frontendLegacyHash,
} from '../../src/lib/temporalContainer'

function decision(): EnhancedGovernanceDecision {
  return {
    solarContext: {
      solarActivityLevel: 'quiet',
      solarActivityModifier: 0,
      recommendation: 'test',
    },
    fullBox7DComposite: 0.81,
    fullBox7DVerdict: 'NEEDS_REVISION',
    waveProximity: 0.9,
    phaseAlignment: 0.7,
    gematriaResonance: 0.66,
    trinitariumMoralScore: 0.55,
    trinitariumGematriaFusion: 0.36,
    recommendation: 'NEEDS_REVISION',
    confidence: 0.6,
    hammerReason: 'test',
  } as EnhancedGovernanceDecision
}

function withFixedTime(container: ContainerVortex, timestamp: number): ContainerVortex {
  const next = { ...container, timestamp }
  const commitment = commitmentFromContainer(next)
  return { ...next, containerHash: chainedContainerHash(commitment) }
}

describe('container hash chain', () => {
  it('matches the Solidity sha256(abi.encode(...)) vector', () => {
    const digest = chainedContainerHash({
      proposalHash: ('0x' + '11'.repeat(32)) as `0x${string}`,
      timestamp: 1717200000n,
      resonance7D: 820000000000000000n,
      gematria: 790000000000000000n,
      moral: 680000000000000000n,
      fusion: 540000000000000000n,
      photonFactorScaled: PHOTON_FACTOR_SCALED,
      previousContainerHash: ZERO_CONTAINER_HASH as `0x${string}`,
    })
    expect(PHOTON_FACTOR_SCALED).toBe(444444444n)
    expect(digest).toBe('0x2c71309fa883d0992b5109be851469da5c340a2535187d099c82d37f671ee0dc')
  })

  it('commits the previous digest: a different parent changes the hash', () => {
    const first = governanceToContainer(decision(), 'alpha proposal', 'human')
    const second = governanceToContainer(decision(), 'beta proposal', 'human', first.containerHash)
    const orphan = governanceToContainer(decision(), 'beta proposal', 'human', ZERO_CONTAINER_HASH)
    expect(second.previousContainerHash).toBe(first.containerHash)
    expect(second.containerHash).not.toBe(orphan.containerHash)
    expect(verifyContainerRecord(second)).toEqual({ valid: true, scheme: 'chained' })
  })

  it('recomputes the digest, so a stored hash that ignores the payload does not verify', () => {
    const container = governanceToContainer(decision(), 'gamma proposal', 'agent')
    const tampered = { ...container, containerHash: '0x' + 'ab'.repeat(32) }
    expect(verifyContainerRecord(tampered)).toEqual({ valid: false, scheme: 'none' })
  })

  it('still accepts a historical JSON digest that omitted the link', () => {
    const container = governanceToContainer(decision(), 'delta proposal', 'human', '0x' + '11'.repeat(32))
    const legacy = legacyContainerHash({
      proposalHash: container.proposalHash,
      timestamp: container.timestamp,
      resonance7D: container.resonanceProfile.fullBox7DComposite,
      gematria: container.resonanceProfile.gematriaResonance,
      moral: container.moralOverlay.trinitariumMoralScore,
      fusion: container.moralOverlay.trinitariumGematriaFusion,
    })
    const historical = { ...container, containerHash: legacy }
    expect(verifyContainerRecord(historical)).toEqual({ valid: true, scheme: 'legacy' })
    const edited = {
      ...historical,
      resonanceProfile: { ...historical.resonanceProfile, fullBox7DComposite: 0.1 },
    }
    expect(verifyContainerRecord(edited).valid).toBe(false)
  })

  it('walks ancestors instead of repeating the parent', () => {
    const a = withFixedTime(governanceToContainer(decision(), 'one', 'human', ZERO_CONTAINER_HASH), 1_700_000_000)
    const b = withFixedTime(governanceToContainer(decision(), 'two', 'human', a.containerHash), 1_700_000_100)
    const c = withFixedTime(governanceToContainer(decision(), 'three', 'ambient', b.containerHash), 1_700_000_200)
    expect(getAncestorHashes([a, b, c], c.containerHash, 3)).toEqual([
      b.containerHash,
      a.containerHash,
      ZERO_CONTAINER_HASH,
    ])
  })

  it('changing a record invalidates verification from that record through the tip', () => {
    const a = withFixedTime(governanceToContainer(decision(), 'one', 'human', ZERO_CONTAINER_HASH), 1_700_000_000)
    const b = withFixedTime(governanceToContainer(decision(), 'two', 'human', a.containerHash), 1_700_000_100)
    const c = withFixedTime(governanceToContainer(decision(), 'three', 'ambient', b.containerHash), 1_700_000_200)
    const chain = [a, b, c]
    expect(chain.every(record => verifyContainerRecord(record).scheme === 'chained')).toBe(true)

    const tamperedB: ContainerVortex = {
      ...b,
      resonanceProfile: { ...b.resonanceProfile, gematriaResonance: 0.01 },
    }
    const repairedB = withFixedTime(tamperedB, tamperedB.timestamp)
    expect(repairedB.containerHash).not.toBe(b.containerHash)
    expect(verifyContainerRecord(repairedB).valid).toBe(true)
    expect(c.previousContainerHash).not.toBe(repairedB.containerHash)

    const tip = { ...c, previousContainerHash: repairedB.containerHash }
    expect(verifyContainerRecord(tip).valid).toBe(false)
    const repairedTip = withFixedTime(tip, tip.timestamp)
    expect(verifyContainerRecord(repairedTip).valid).toBe(true)
    expect(repairedTip.containerHash).not.toBe(c.containerHash)
  })
})

describe('frontend container digest', () => {
  it('uses the shared ABI vector that computeContainerHash pins', () => {
    const digest = frontendChainedHash({
      proposalHash: ('0x' + '11'.repeat(32)) as `0x${string}`,
      timestamp: 1717200000n,
      resonance7D: 820000000000000000n,
      gematria: 790000000000000000n,
      moral: 680000000000000000n,
      fusion: 540000000000000000n,
      photonFactorScaled: frontendPhoton,
      previousContainerHash: frontendZero as `0x${string}`,
    })
    expect(frontendPhoton).toBe(444444444n)
    expect(frontendChainedHash).toBe(chainedContainerHash)
    expect(digest).toBe('0x2c71309fa883d0992b5109be851469da5c340a2535187d099c82d37f671ee0dc')
  })

  it('hashes a new container with that digest, and a JSON record still verifies as legacy', () => {
    const container = frontendGovernanceToContainer(decision(), 'frontend proposal', 'human', ZERO_CONTAINER_HASH)
    const commitment = frontendCommitment({
      proposalHash: container.proposalHash,
      timestamp: container.timestamp,
      resonance7D: container.resonanceProfile.fullBox7DComposite,
      gematria: container.resonanceProfile.gematriaResonance,
      moral: container.moralOverlay.trinitariumMoralScore,
      fusion: container.moralOverlay.trinitariumGematriaFusion,
      previousContainerHash: container.previousContainerHash,
    })
    expect(container.containerHash).toBe(frontendChainedHash(commitment))
    expect(verifyContainerRecord(container)).toEqual({ valid: true, scheme: 'chained' })

    const historical = {
      ...container,
      containerHash: frontendLegacyHash({
        proposalHash: container.proposalHash,
        timestamp: container.timestamp,
        resonance7D: container.resonanceProfile.fullBox7DComposite,
        gematria: container.resonanceProfile.gematriaResonance,
        moral: container.moralOverlay.trinitariumMoralScore,
        fusion: container.moralOverlay.trinitariumGematriaFusion,
      }),
    }
    expect(verifyContainerRecord(historical)).toEqual({ valid: true, scheme: 'legacy' })
  })
})
