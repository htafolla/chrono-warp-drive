import { afterEach, describe, expect, it } from 'vitest'
import { encodeFunctionData } from 'viem'
import type { EnhancedGovernanceDecision } from '../../mcp/lib/dynamoSolarGovernance'
import {
  prepareChainStore,
  setChainPersistProbeForTests,
} from '../../mcp/lib/contractClient'
import {
  ZERO_CONTAINER_HASH,
  governanceToContainer,
  relinkContainerToChainHead,
  verifyContainerRecord,
} from '../../mcp/lib/temporalContainer'

afterEach(() => {
  setChainPersistProbeForTests(null)
})

function decision(): EnhancedGovernanceDecision {
  return {
    solarContext: { solarActivityLevel: 'quiet', recommendation: 'test' },
    fullBox7DComposite: 0.82,
    gematriaResonance: 0.79,
    trinitariumMoralScore: 0.68,
    trinitariumGematriaFusion: 0.54,
    recommendation: 'NEEDS_REVISION',
    confidence: 0.6,
    hammerReason: 'test',
  } as EnhancedGovernanceDecision
}

describe('on-chain persist head', () => {
  it('links a paid persist to the chain head after an off-chain-only container', async () => {
    const offChain = governanceToContainer(decision(), 'kept in redis only', 'human', ZERO_CONTAINER_HASH)
    expect(verifyContainerRecord(offChain)).toEqual({ valid: true, scheme: 'chained' })

    const redisHead = offChain.containerHash
    const next = governanceToContainer(decision(), 'paid persist', 'human', redisHead)
    expect(next.previousContainerHash).toBe(redisHead)

    setChainPersistProbeForTests({ generation: 'chained', chainHead: ZERO_CONTAINER_HASH })
    const prepared = await prepareChainStore(next)
    expect(prepared.generation).toBe('chained')
    expect(prepared.container.previousContainerHash).toBe(ZERO_CONTAINER_HASH)
    expect(prepared.container.containerHash).not.toBe(next.containerHash)
    expect(prepared.container).toEqual(relinkContainerToChainHead(next, ZERO_CONTAINER_HASH))
    expect(verifyContainerRecord(prepared.container)).toEqual({ valid: true, scheme: 'chained' })
    expect(verifyContainerRecord(offChain).valid).toBe(true)
    expect(prepared.args).toHaveLength(10)
    expect(prepared.functionName).toBe('storeContainer')
  })

  it('seals the sky proof when the registry bytecode is v2', async () => {
    const sky = decision()
    sky.scoreSpecVersion = 'sun-gematria-tdf-v1'
    sky.solarGematriaResonance = 0.79
    sky.fusionSealed = 0.42
    sky.solarContext = {
      solarActivityLevel: 'quiet',
      recommendation: 'test',
      solarReferenceTdf: 5781044875275,
      proposalTdf: 5781000000001,
    }
    sky.solarProvenance = {
      pinned: false,
      snapshotHash: '22'.repeat(32),
      values: { spectralIndex: 2.5, xrayLong: 1e-6, xrayShort: 1e-7, kp: 2, activityLevel: 'quiet' },
    } as EnhancedGovernanceDecision['solarProvenance']
    const row = governanceToContainer(sky, 'sky proof', 'human', ZERO_CONTAINER_HASH)
    expect(row.solarProof?.scoreSpec).toBe(2)
    setChainPersistProbeForTests({ generation: 'v2', chainHead: ZERO_CONTAINER_HASH })
    const prepared = await prepareChainStore(row)
    expect(prepared.functionName).toBe('storeContainerV2')
    expect(prepared.args).toHaveLength(11)
    expect(verifyContainerRecord(prepared.container).valid).toBe(true)
    expect(prepared.container.containerHash).not.toBe(row.containerHash)
  })

  it('keeps the deployed storeContainer selector, which has no photon overlay', async () => {
    const offChain = governanceToContainer(decision(), 'before redeploy', 'agent', '0x' + '22'.repeat(32))
    setChainPersistProbeForTests({ generation: 'legacy-deployed' })
    const legacy = await prepareChainStore(offChain)
    expect(legacy.container.containerHash).toBe(offChain.containerHash)
    expect(legacy.args).toHaveLength(9)

    setChainPersistProbeForTests({ generation: 'chained', chainHead: ZERO_CONTAINER_HASH })
    const newer = await prepareChainStore(offChain)
    const legacyData = encodeFunctionData({
      abi: legacy.abi as never,
      functionName: 'storeContainer',
      args: legacy.args as never,
    })
    const newerData = encodeFunctionData({
      abi: newer.abi as never,
      functionName: 'storeContainer',
      args: newer.args as never,
    })
    expect(legacyData.slice(0, 10)).not.toBe(newerData.slice(0, 10))
  })
})
