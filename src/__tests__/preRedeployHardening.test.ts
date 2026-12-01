import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChainExecutor } from '../../mcp/lib/chainPort.js'
import type { ContainerVortex } from '../../mcp/lib/temporalContainer.js'
import { ZERO_CONTAINER_HASH } from '../../mcp/lib/temporalContainer.js'
import {
  chainPreviousForNewContainer,
  detectRegistryGeneration,
  LEGACY_STORE_SELECTOR,
  resetRegistryGenerationCacheForTests,
  setRegistryInspectionForTests,
  storeContainerSelector,
} from '../../mcp/lib/contractClient.js'
import { setChainExecutorForTests, VORTEX_TREASURY } from '../../mcp/lib/chainPort.js'
import { advanceWriteClockForTests, resetWriteGuardsForTests, signVortex } from '../../mcp/lib/writeGate.js'
import { dynamoSolarGovernance } from '../../mcp/lib/dynamoSolarGovernance.js'
import { app, resetBootMemoryForTests } from '../../mcp/index'
import { clearRedisClientForTests, setRedisClientForTests } from '../../mcp/redisTestHooks'

function ledgerRedis(): object {
  const kv = new Map<string, string>()
  const api = {
    async get(key: string): Promise<string | null> {
      return kv.get(key) ?? null
    },
    async eval(): Promise<number> {
      return 0
    },
    async set(key: string, value: string, ...rest: Array<string | number>): Promise<'OK' | null> {
      const args = rest.map((part) => String(part))
      if (args.includes('NX') && kv.has(key)) return null
      kv.set(key, value)
      return 'OK'
    },
    async del(key: string): Promise<number> {
      return kv.delete(key) ? 1 : 0
    },
    async hget(): Promise<string | null> {
      return null
    },
    async hset(): Promise<number> {
      return 1
    },
    async lpush(): Promise<number> {
      return 1
    },
    async ltrim(): Promise<string> {
      return 'OK'
    },
    async sadd(): Promise<number> {
      return 1
    },
    multi() {
      const batch = {
        lpush() { return batch },
        ltrim() { return batch },
        hset() { return batch },
        sadd() { return batch },
        exec: async () => [] as unknown[],
      }
      return batch
    },
  }
  return api
}
import registryAbi from '../../mcp/lib/abi/TemporalContainerRegistry.json'

const WRITE_KEY = 'pre-redeploy-write-key'
const SIGN_KEY = 'pre-redeploy-sign-key'

class RecordingChain implements ChainExecutor {
  chainCalls = 0
  keyReads = 0
  seen: ContainerVortex[] = []
  relinked: ContainerVortex | null = null

  async readContainerExact(): Promise<null> {
    return null
  }

  async persistStoredContainer(container: ContainerVortex): Promise<{ txHash: string; container: ContainerVortex }> {
    this.seen.push(container)
    return { txHash: '0x' + 'ab'.repeat(32), container: this.relinked ?? container }
  }

  async persistGovernedContainer(container: ContainerVortex): Promise<{ txHash: string; container: ContainerVortex }> {
    this.chainCalls += 1
    this.seen.push(container)
    return { txHash: '0x' + 'cd'.repeat(32), container: this.relinked ?? container }
  }

  async mintRegistered(): Promise<{ txHash: string; tokenId: string | null; receiptStatus: 'success'; nonce: number }> {
    return { txHash: '0x' + '11'.repeat(32), tokenId: null, receiptStatus: 'success', nonce: 1 }
  }

  async existingMint(): Promise<string | null> {
    return null
  }

  async autoMint(): Promise<{ txHash: string; receiptStatus: 'success'; nonce: number }> {
    return { txHash: '0x' + '11'.repeat(32), receiptStatus: 'success', nonce: 1 }
  }

  async mintReceipt(): Promise<'success' | 'reverted' | 'missing'> {
    return 'success'
  }

  async senderNonce(): Promise<number> {
    return 1
  }

  async findTxByNonce(): Promise<string | null> {
    return null
  }
}

function authHeader(): Record<string, string> {
  return { authorization: `Bearer ${WRITE_KEY}`, 'content-type': 'application/json' }
}

async function postGovern(proposal: string) {
  const res = await app.request('/govern_with_solar', {
    method: 'POST',
    headers: authHeader(),
    body: JSON.stringify({
      proposal,
      persistToChain: true,
      sunNeuralEmbedding: [0.2],
    }),
  })
  const json = await res.json() as {
    temporalContainer?: {
      containerHash?: string
      vortexSignature?: string
      containerId?: string
      signatureExpiresAt?: number
    }
    onChainError?: string
  }
  return { status: res.status, json }
}

function installRoute(): RecordingChain {
  process.env.MCP_WRITE_API_KEY = WRITE_KEY
  process.env.VORTEX_SIGNING_KEY = SIGN_KEY
  delete process.env.DEPLOYER_PRIVATE_KEY
  setRedisClientForTests(ledgerRedis() as never)
  resetWriteGuardsForTests()
  const chain = new RecordingChain()
  setChainExecutorForTests(chain)
  vi.spyOn(dynamoSolarGovernance, 'enhanceGovernanceDecision').mockImplementation(async () => ({
    recommendation: 'PASS',
    fullBox7DVerdict: 'PASS',
    fullBox7DComposite: 0.9,
    gematriaResonance: 0.5,
    trinitariumMoralScore: 0.5,
    trinitariumGematriaFusion: 0.4,
    confidence: 0.6,
    solarContext: { solarActivityLevel: 'quiet' },
  } as never))
  return chain
}

afterEach(() => {
  setRegistryInspectionForTests(null)
  resetRegistryGenerationCacheForTests()
  setChainExecutorForTests(null)
  clearRedisClientForTests()
  resetBootMemoryForTests()
  resetWriteGuardsForTests()
  vi.restoreAllMocks()
})

describe('pre-redeploy hardening', () => {
  it('locks the legacy storeContainer selector at 0x7e789762', () => {
    expect(storeContainerSelector(registryAbi, true)).toBe(LEGACY_STORE_SELECTOR)
    expect(storeContainerSelector(registryAbi, true)).toBe('0x7e789762')
    expect(storeContainerSelector(registryAbi, false)).not.toBe(LEGACY_STORE_SELECTOR)
  })

  it('does not treat a transient header-not-found as a legacy registry', async () => {
    await expect(detectRegistryGeneration({
      getBytecode: async () => {
        throw new Error('header not found')
      },
    })).rejects.toThrow(/header not found/)
  })

  it('uses the real bytecode detection on the govern route', async () => {
    const chain = installRoute()

    const decoyHead = '0x' + '22'.repeat(32)
    setRegistryInspectionForTests({ bytecode: '0x7e789762', chainHead: decoyHead })
    expect(await chainPreviousForNewContainer(ZERO_CONTAINER_HASH)).toBe(ZERO_CONTAINER_HASH)
    const legacy = await postGovern('legacy registry keeps the redis head')
    expect(legacy.status, JSON.stringify(legacy.json)).toBe(200)
    expect(chain.seen[0]?.previousContainerHash, JSON.stringify(legacy.json)).toBe(ZERO_CONTAINER_HASH)
    expect(chain.seen[0]?.previousContainerHash).not.toBe(decoyHead)

    resetBootMemoryForTests()
    resetWriteGuardsForTests()
    advanceWriteClockForTests(11_000)
    chain.seen.length = 0
    const chainHead = '0x' + '11'.repeat(32)
    setRegistryInspectionForTests({
      bytecode: '0x' + storeContainerSelector(registryAbi, false).slice(2),
      chainHead,
    })
    const chained = await postGovern('chained registry follows the on-chain head')
    expect(chained.status).toBe(200)
    expect(chain.seen[0]?.previousContainerHash.toLowerCase()).toBe(chainHead)
  })

  it('stores and signs the relinked container, not the pre-relink hash', async () => {
    const chain = installRoute()
    setRegistryInspectionForTests({ bytecode: '0x7e789762' })
    const relinkedHash = '0x' + 'ab'.repeat(32)
    chain.persistGovernedContainer = async (container) => {
      chain.seen.push(container)
      const linked = { ...container, containerHash: relinkedHash }
      chain.relinked = linked
      return { txHash: '0x' + 'cd'.repeat(32), container: linked }
    }

    const result = await postGovern('sign the hash the chain stored')
    expect(result.status).toBe(200)
    expect(result.json.temporalContainer?.containerHash).toBe(relinkedHash)
    expect(result.json.temporalContainer?.containerHash).not.toBe(chain.seen[0]?.containerHash)
    const expiresAt = result.json.temporalContainer?.signatureExpiresAt ?? 0
    const containerId = result.json.temporalContainer?.containerId ?? ''
    expect(result.json.temporalContainer?.vortexSignature).toBe(
      signVortex(relinkedHash, containerId, VORTEX_TREASURY, expiresAt, SIGN_KEY),
    )
    expect(result.json.temporalContainer?.vortexSignature).not.toBe(
      signVortex(chain.seen[0]?.containerHash ?? '', containerId, VORTEX_TREASURY, expiresAt, SIGN_KEY),
    )

    const listed = await app.request('/containers')
    const body = await listed.json() as { containers: Array<{ containerHash: string; containerId: string }> }
    expect(body.containers[0]?.containerHash).toBe(relinkedHash)
    const stored = body.containers[0]
    const signed = result.json.temporalContainer?.vortexSignature
    expect(stored).toBeTruthy()
    expect(signed).toBeTruthy()
  })
})
