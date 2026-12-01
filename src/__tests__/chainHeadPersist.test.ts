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
