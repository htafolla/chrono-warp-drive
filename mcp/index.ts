import { createHash } from 'crypto'
import { AsyncLocalStorage } from 'node:async_hooks'
import { Hono, Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { cors } from 'hono/cors'
import { streamSSE } from 'hono/streaming'
import { z } from 'zod'
import { createWalletClient, createPublicClient } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { publish, subscribe, getRedisClient } from './pubsub'
import { createGovernanceRouter, evaluateGovernance } from './governance'
import { dynamoSolarGovernance, getPublicFeed, getHistory, getHistoryStats, readStoredSolarSnapshot } from './lib/dynamoSolarGovernance.js'
import { prepareRegistryStore, sendRegistryStore } from './registryStore.js'
import {
  authorizeBearer,
  judgedProposal,
  PUBLIC_GOVERN_PER_MINUTE,
  readNearReceipt,
  RECEIPT_PER_MINUTE,
  publicGovernWindow,
  receiptWriteWindow,
  storedResult,
  type NearReceiptRequest,
} from './nearReceipt.js'
import { historyBackupResponse, historyMigrateResponse } from './lib/historyHttp.js'
import { isStructuredProposal, extractProposalText } from './lib/structuredProposal.js'
import { ambientField } from './lib/ambientField.js'
import { governanceToContainer, determineSource, hashProposalText, chainedContainerHash, commitmentFromContainer, ZERO_CONTAINER_HASH } from './lib/temporalContainer.js'
import { claimChainSave, finishChainSave, releaseChainSave, replayChainSave } from './lib/chainSaveLedger.js'
import type { ContainerVortex } from './lib/temporalContainer.js'
import { containerOriginHashField, originFromRedisHash, SEED_ROUTE_SOURCE, REDIS_CONTAINER_ORIGIN_KEY } from './lib/containerOrigin.js'
import { mountDevSeedRoute } from './lib/devSeedRoute.js'
import { baseMainnet, getPrivateKey, CONTRACT_ADDRESS, buildFallbackTransport, buildReadTransport, chainPreviousForNewContainer, deployerCanPayStoreGas, prepareChainStore } from './lib/contractClient.js'
import { asAddress, asBigint, asContainerPage, asOnChainContainer, containerIdOf, readContractView, writeContractTx } from './lib/looseContract.js'
import { temporalManifold } from './lib/temporalManifold.js'
import { L, PHI } from './lib/tlmConstants.js'
import { blackHoleSequence, computePublicTdf, BLACK_HOLE_N_MAX } from './lib/vortexMath.js'
import { sentenceEmbedder, sentenceEmbedderAbandons, sentenceEmbedderLoad } from './lib/wavePropagation.js'
import { SolarSnapshotRejected, type PinnedSolarSnapshot } from './lib/solarDataFetcher.js'
import { isotopeIdFromTdf } from './lib/isotopeId.js'
import {
  TextDerivedSignal,
  triangulateTexts,
  fuseTexts,
  resolveTimestampMs,
  type ResolvedClock,
} from './lib/signalFromText.js'
import { crossCorrelateFromProposalText } from './lib/solarGovernanceIntegration.js'
import {
  PERSIST_COOLDOWN_MS,
  MINT_ADDRESS_CAP,
  MINT_ADDRESS_CAP_WINDOW_MS,
  MINT_SIGNATURE_MAX_AHEAD_SECONDS,
  MINT_SIGNATURE_TTL_SECONDS,
  abortMintWrite,
  acquirePersistCooldown,
  authorizeWrite,
  claimMintSlot,
  clientRateKey,
  commitMintSlot,
  confirmPendingMint,
  ensureLandedCap,
  cooldownDenial,
  isAddress,
  isBytes32,
  isUnixSeconds,
  isVortexSignature,
  forgetPendingMint,
  markPendingMint,
  persistCooldownRemaining,
  readPendingMint,
  readVortexSigningKey,
  releasePersistCooldown,
  replacePendingMint,
  rejectedMint,
  rejectedSignature,
  rejectedWrite,
  releaseAddressCap,
  releaseMintSlot,
  rememberMintedContainers,
  reserveAddressCap,
  signVortex,
  verifyVortexSignature,
} from './lib/writeGate.js'
import {
  authorizePersist,
  encodePaymentRequiredHeader,
  exactUsdcRequirements,
  notePaidUnfulfilled,
  notePaymentFulfilled,
  paymentRequiredChallenge,
  settleExactPayment,
  facilitatorConfigError,
  persistFailureCause,
  type ExactPayment,
} from './lib/x402Exact.js'
import { claimPaidUnfulfilled, readPaidUnfulfilled, reopenPaidUnfulfilled, seedPaidUnfulfilled } from './lib/paidUnfulfilled.js'
import { createWitnessRouter } from './lib/witnessHttp.js'
import {
  createWitness,
  recordWitnessEntry,
  WitnessInputError,
  WitnessSigningUnavailable,
  WitnessTelemetryUnavailable,
} from './lib/witnessSolar.js'
import { VORTEX_TOKEN_ADDRESS, VORTEX_TREASURY, getChainExecutor, isMintNotSent, onChainMintId, type RegistryContainer } from './lib/chainPort.js'
import { vortexMintKey, vortexRegisteredKey, containersKey, mintBacklogKey, mintBacklogDeadKey, mintBacklogLockKey, mintPendingKey, mintPresendKey, mintSendPrefix, tokenImageKeyBase } from './lib/chainAddresses.js'

interface PersistHttpAuth {
  authorization?: string
  payment?: string
}

const persistHttpAuth = new AsyncLocalStorage<PersistHttpAuth>()

function persistAuthFrom(c: Context): PersistHttpAuth {
  const authorization = c.req.header('authorization')
  const payment = c.req.header('payment-signature') ?? c.req.header('x-payment')
  return {
    authorization: authorization && authorization.trim() !== '' ? authorization : undefined,
    payment: payment && payment.trim() !== '' ? payment.trim() : undefined,
  }
}

const NEURAL_FUSION_URL = process.env.NEURAL_FUSION_URL?.trim() ?? ''

const containerStore: ContainerVortex[] = []
let latestContainerHash = ZERO_CONTAINER_HASH

export function rememberContainerForTests(container: ContainerVortex): void {
  const id = container.containerId.toLowerCase()
  if (!containerStore.some((entry) => entry.containerId.toLowerCase() === id)) {
    containerStore.push(container)
  }
}

export function resetBootMemoryForTests(): void {
  containerStore.length = 0
  latestContainerHash = ZERO_CONTAINER_HASH
}

// The container list, its origin tags and the mint queue are keyed by contract too.
// Legacy contracts keep the old names, so the 933 old containers never show up
// under the current registry and a legacy backlog is never minted on the current token.
const REDIS_CONTAINER_KEY = containersKey(CONTRACT_ADDRESS)
const MAX_REDIS_CONTAINERS = 1000
// Keyed by contract. The legacy token's mint map and the legacy registry's ids
// stay under the old keys and never answer for the current contracts.
const REDIS_VORTEX_KEY_MINT = vortexMintKey(VORTEX_TOKEN_ADDRESS)
const REDIS_VORTEX_KEY_REGISTERED = vortexRegisteredKey(CONTRACT_ADDRESS)
const REDIS_VORTEX_TOKEN_IMAGE = tokenImageKeyBase(VORTEX_TOKEN_ADDRESS)
const TOKEN_IMAGE_TTL = 86400

const MINT_BACKLOG_KEY = mintBacklogKey(VORTEX_TOKEN_ADDRESS)
const MINT_BACKLOG_DEAD_KEY = mintBacklogDeadKey(VORTEX_TOKEN_ADDRESS)
const MINT_BACKLOG_LOCK_KEY = mintBacklogLockKey(VORTEX_TOKEN_ADDRESS)
/** Same Redis the drain uses. Field is the containerHash. */
const MINT_PENDING_KEY = mintPendingKey(VORTEX_TOKEN_ADDRESS)
/** SET NX claim taken before a send. Held through the receipt wait. Expiry of this key is not permission to send again. */
const MINT_SEND_PREFIX = mintSendPrefix(VORTEX_TOKEN_ADDRESS)
/** Nonce reserved before writeContract. No TTL. A crash after broadcast leaves this row. */
const MINT_PRESEND_KEY = mintPresendKey(VORTEX_TOKEN_ADDRESS)
/** Atomic INCR cap. The key expires with MINT_ADDRESS_CAP_WINDOW_MS. */
const MINT_CAP_PREFIX = 'vortex:mint:cap:'
const MINT_CAP_HOLD_PREFIX = 'vortex:mint:cap-hold:'
/** Longer than the 120s receipt wait, so a live transaction is not failed while still inside that wait. */
const PENDING_MINT_TTL_MS = 10 * 60 * 1000
/** Backlog replay cadence for the long-running MCP process. */
export const MINT_DRAIN_INTERVAL_MS = 60_000
/** Longer than viem's 180s receipt default and longer than MINT_RECEIPT_TIMEOUT_MS (120s). */
const MINT_BACKLOG_LOCK_PX = 240_000
const MINT_BACKLOG_DEAD_CAP = 1000
const AUTO_MINT_RATE_KEY = 'auto-mint'
const REPLAY_RATE_KEY = 'mint-replay'
const PROPOSAL_TEXT_LIMIT = 140

const REFRESH_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
end
return nil
`

const RELEASE_LOCK_LUA = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`

const DEAD_LETTER_LUA = `
local removed = redis.call('LREM', KEYS[1], 1, ARGV[1])
if removed == 0 then
  return 0
end
redis.call('RPUSH', KEYS[2], ARGV[2])
redis.call('LTRIM', KEYS[2], ARGV[3], ARGV[4])
return removed
`

const REPLACE_HEAD_LUA = `
local removed = redis.call('LREM', KEYS[1], 1, ARGV[1])
if removed == 0 then
  return 0
end
redis.call('LPUSH', KEYS[1], ARGV[2])
return 1
`

const DURABLE_WRITE_LUA = `
-- durable-mint-write
local cur = redis.call('HGET', KEYS[1], ARGV[1])
local mode = ARGV[2]
local payload = ARGV[3]
local match = ARGV[4]
if (not cur) or cur == false then
  redis.call('HSET', KEYS[1], ARGV[1], payload)
  return 1
end
if mode == 'insert' then
  return 0
end
if mode == 'same' and string.find(cur, '"txHash":"' .. match .. '"', 1, true) then
  redis.call('HSET', KEYS[1], ARGV[1], payload)
  return 1
end
if mode == 'replace-failed' and string.find(cur, '"state":"failed"', 1, true) then
  redis.call('HSET', KEYS[1], ARGV[1], payload)
  return 1
end
return 0
`

const CAP_RESERVE_LUA = `
-- mint-cap-reserve
local hold = redis.call('GET', KEYS[2])
if hold then
  local current = redis.call('GET', KEYS[1])
  if not current then return 0 end
  return tonumber(current)
end
local n = redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], ARGV[1])
if n > tonumber(ARGV[2]) then
  local left = redis.call('DECR', KEYS[1])
  if left <= 0 then redis.call('DEL', KEYS[1]) end
  return -1
end
redis.call('SET', KEYS[2], ARGV[3], 'PX', ARGV[1])
return n
`

const CAP_ENSURE_LUA = `
-- mint-cap-ensure
local hold = redis.call('GET', KEYS[2])
if hold then
  local current = redis.call('GET', KEYS[1])
  if not current then return 0 end
  return tonumber(current)
end
local n = redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], ARGV[1])
redis.call('SET', KEYS[2], ARGV[2], 'PX', ARGV[1])
return n
`

const CAP_RELEASE_LUA = `
-- mint-cap-release
local addr = redis.call('GET', KEYS[1])
if not addr then return 0 end
redis.call('DEL', KEYS[1])
local capKey = ARGV[1] .. addr
local n = redis.call('DECR', capKey)
if n <= 0 then redis.call('DEL', capKey) end
return n
`

let drainInFlight: Promise<void> | null = null
let drainTimer: ReturnType<typeof setInterval> | null = null
let mintDrainRuns = 0

interface MintBacklogEntry {
  containerId: string
  containerHash: string
  skippedAt: string
  reason: string
  proposalText?: string
  attempts?: number
  state?: 'pending'
  txHash?: string
  nonce?: number
  expiresAt?: number
}

async function restoreBootState(): Promise<void> {
  try {
    const client = await getRedisClient()
    if (!client) return
    const raw = await client.lrange(REDIS_CONTAINER_KEY, 0, -1)
    for (const entry of raw.reverse()) {
      try {
        const c = JSON.parse(entry) as ContainerVortex
        containerStore.push(c)
        if (c.containerHash && c.containerHash !== '0x' + '0'.repeat(64)) {
          latestContainerHash = c.containerHash
        }
      } catch { /* skip corrupt */ }
    }
    // Rebuild Manifold from persisted containers. Skip a row only when it has
    // no proposal text and it matches the random-metric seed shape. Unknown
    // evidence-list ids stay and are flagged. Real containers stay.
    let originById = new Map<string, 'seed' | 'real'>()
    try {
      originById = originFromRedisHash(await client.hgetall(REDIS_CONTAINER_ORIGIN_KEY))
    } catch { /* origin tags optional */ }
    temporalManifold.populateFromContainers(containerStore.map(c => ({
      ...c,
      origin: originById.get(c.containerId.toLowerCase()),
    })))

    // Start ambient field AFTER restoring Manifold history
    ambientField.start()
    // Sync mint mappings to Redis — runs if Redis count < on-chain totalSupply
    try {
      const existing = await client.hgetall(REDIS_VORTEX_KEY_MINT)
      const redisCount = existing ? Object.keys(existing).length : 0
      const { publicClient } = getVortexTokenClient()
      const abi = (await import('./lib/abi/VortexTokenV41.json', { with: { type: 'json' } })).default as any[]
      const supplyRaw = await readContractView(publicClient, {
        address: VORTEX_TOKEN_ADDRESS, abi,
        functionName: 'totalSupply',
      }).catch(() => 0n)
      const onChainSupply = typeof supplyRaw === 'bigint' ? supplyRaw : 0n
      if (redisCount < Number(onChainSupply)) {
        let synced = 0
        for (let i = 0n; i < onChainSupply; i++) {
          try {
            const tokenId = asBigint(await readContractView(publicClient, {
              address: VORTEX_TOKEN_ADDRESS, abi,
              functionName: 'tokenByIndex',
              args: [i],
            }))
            const data = await readContractView(publicClient, {
              address: VORTEX_TOKEN_ADDRESS, abi,
              functionName: 'getContainerData',
              args: [tokenId],
            })
            const containerId = containerIdOf(data)
            if (!existing?.[containerId.toLowerCase()]) {
              await client.hset(REDIS_VORTEX_KEY_MINT, containerId.toLowerCase(), tokenId.toString())
              synced++
            }
          } catch { /* skipped */ }
        }
      }
      // Sync registered container IDs to Redis set via paginated listContainers
      try {
        const registryAbi = (await import('./lib/abi/TemporalContainerRegistry.json', { with: { type: 'json' } })).default as any[]
        const existingReg = await client.scard(REDIS_VORTEX_KEY_REGISTERED).catch(() => 0)
        const [firstPage, regTotal] = asContainerPage(await readContractView(publicClient, {
          address: CONTRACT_ADDRESS, abi: registryAbi,
          functionName: 'listContainers',
          args: [0n, 500n],
        }))
        if (firstPage.length > 0 && Number(regTotal) !== existingReg) {
          const allIds = [...firstPage]
          let offset = BigInt(firstPage.length)
          while (allIds.length < Number(regTotal)) {
            const [page] = asContainerPage(await readContractView(publicClient, {
              address: CONTRACT_ADDRESS, abi: registryAbi,
              functionName: 'listContainers',
              args: [offset, 500n],
            }))
            allIds.push(...page)
            offset += BigInt(page.length)
          }
          await client.del(REDIS_VORTEX_KEY_REGISTERED)
          await client.sadd(REDIS_VORTEX_KEY_REGISTERED, ...allIds.map((id: string) => id.toLowerCase()))
        }
      } catch { /* registry sync failed */ }
    } catch { /* sync failed */ }
  } catch { /* Redis unavailable */ }
}

// Bootstrap: load containers from Redis on module init.
// Mint checks are per request. The Redis mint-mapping sync above is main's
// tokenByIndex walk, and it does not gate minting. A backlog replay starts
// after that restore and does not gate minting either.
;(async () => {
  await restoreBootState()
  if (process.env.VITEST) return
  void drainMintBacklog().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(String(`[mint] backlog drain failed: ${message}`) + '\n')
  })
  startMintDrainTimer()
})()

function temporalManifoldProposalHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16)
}

async function fetchSunNeuralEmbedding(): Promise<number[] | undefined> {
  if (!NEURAL_FUSION_URL) return undefined
  try {
    const res = await fetch(`${NEURAL_FUSION_URL}/process-current-sun`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return undefined
    const data = await res.json() as any
    return data?.neuralOutput?.neuralEmbedding16 ?? data?.neuralEmbedding16 ?? undefined
  } catch {
    return undefined
  }
}

// ===== Inlined: isotopicSignal.ts =====
interface CorrelationResult {
  strength: number;
  lag: number;
  metadata: Record<string, any>;
}
interface TriangulationResult {
  anchors: number[][];
  confidence: number;
}
interface IsotopicFingerprint {
  coreId: string;
  variantDelta: number[];
  isotopicRatio: number;
  provenance: string[];
}
abstract class IsotopicSignal {
  abstract embed(): number[];
  abstract crossCorrelate(other: IsotopicSignal): CorrelationResult;
  abstract triangulate(others: IsotopicSignal[]): TriangulationResult;
  abstract fuseSymbiotically(partners: IsotopicSignal[]): FusedSignal;
  abstract getIsotopeId(): string;
  abstract getVariantDelta(): number[];
  abstract getIsotopicFingerprint(reference?: IsotopicSignal): IsotopicFingerprint;
  calculateIsotopicRatio(other: IsotopicSignal): number {
    const delta = this.getVariantDelta();
    const otherDelta = other.getVariantDelta();
    const maxDelta = Math.max(Math.abs(delta[0]), Math.abs(otherDelta[0])) + 1e-9;
    return 1 - (Math.abs(delta[0] - otherDelta[0]) / maxDelta);
  }
}
class FusedSignal extends IsotopicSignal {
  constructor(private compressedData: number[]) {
    super();
  }
  embed(): number[] { return this.compressedData; }

  getIsotopeId(): string {
    const lead = Math.abs(this.compressedData[0] ?? 0);
    return isotopeIdFromTdf(lead);
  }

  getVariantDelta(): number[] {
    const lead = Math.abs(this.compressedData[0] ?? 0);
    return [lead % 1e6];
  }

  getIsotopicFingerprint(): IsotopicFingerprint {
    return {
      coreId: this.getIsotopeId(),
      variantDelta: this.getVariantDelta(),
      isotopicRatio: this.compressedData[2] ?? 0,
      provenance: ['synthesis'],
    };
  }

  crossCorrelate(other: IsotopicSignal): CorrelationResult {
    const mine = this.embed();
    const theirs = other.embed();
    const lag = Math.abs((mine[1] ?? 0) - (theirs[1] ?? 0));
    const vortexVolume = (mine[0] ?? 0) * (theirs[0] ?? 0);
    return { strength: this.calculateIsotopicRatio(other), lag, metadata: { vortexVolume } };
  }

  triangulate(others: IsotopicSignal[]): TriangulationResult {
    if (others.length === 0) return { anchors: [], confidence: 0 };
    const strengths = others.map((partner) => this.crossCorrelate(partner).strength);
    const confidence = strengths.reduce((sum, value) => sum + value, 0) / strengths.length;
    return { anchors: others.map((partner) => partner.embed()), confidence };
  }

  fuseSymbiotically(): FusedSignal { return this; }
}

// ===== Inlined: temporalBlurrnSignal.ts =====
// PHI and L come from ./lib/tlmConstants.ts (exact 5/3 and Trinity 3).
const TAU = 0.865;

class TemporalBlurrnSignal extends IsotopicSignal {
  private tdfValue: number;
  private cascadeIndex: number;
  private phaseCoherence: number;
  private rawSignal: any;

  constructor(rawSignal: any, tdfValue: number, cascadeIndex: number) {
    super();
    this.rawSignal = rawSignal;
    this.tdfValue = tdfValue;
    this.cascadeIndex = cascadeIndex;
    const reducedTdf = tdfValue % Math.sqrt(PHI);
    this.phaseCoherence = Math.pow(Math.sin(2 * Math.PI * TAU * reducedTdf), 2);
  }

  getTdfValue(): number { return this.tdfValue }
  getCascadeIndex(): number { return this.cascadeIndex }
  getPhaseCoherence(): number { return this.phaseCoherence }

  embed(): number[] {
    return [this.tdfValue * PHI, this.cascadeIndex, this.phaseCoherence];
  }

  getIsotopeId(): string {
    return isotopeIdFromTdf(this.tdfValue);
  }

  getVariantDelta(): number[] {
    return [this.tdfValue % 1e6, this.cascadeIndex * TAU, 1 - this.phaseCoherence];
  }

  getIsotopicFingerprint(reference?: IsotopicSignal): IsotopicFingerprint {
    return {
      coreId: this.getIsotopeId(),
      variantDelta: this.getVariantDelta(),
      isotopicRatio: reference ? this.calculateIsotopicRatio(reference) : this.phaseCoherence,
      provenance: [`TDF:${this.tdfValue}`, `cascade:${this.cascadeIndex}`]
    };
  }

  crossCorrelate(other: IsotopicSignal): CorrelationResult {
    if (!(other instanceof TemporalBlurrnSignal)) {
      return { strength: 0.3, lag: 0, metadata: {} };
    }
    const phaseAlign = 1 - Math.abs(this.phaseCoherence - (other as TemporalBlurrnSignal).phaseCoherence);
    const strength = this.calculateIsotopicRatio(other) * phaseAlign;
    const lag = Math.abs(this.cascadeIndex - (other as any).cascadeIndex);
    const vortexVolume = this.tdfValue * (other as any).tdfValue; // W x M = V
    return {
      strength,
      lag,
      metadata: { vortexVolume }
    };
  }

  triangulate(others: IsotopicSignal[]): TriangulationResult {
    return { anchors: [this.embed()], confidence: this.phaseCoherence };
  }

  fuseSymbiotically(partners: IsotopicSignal[]): FusedSignal {
    const allEmbeds = [this.embed(), ...partners.map(p => p.embed())];
    const fusedData = allEmbeds.reduce((acc, val) => acc.map((v, i) => v + val[i]), Array(allEmbeds[0].length).fill(0))
      .map(v => v / allEmbeds.length);
    return new FusedSignal(fusedData);
  }
}

// ===== Inlined: temporalCalculator.ts (full formula chain) =====
// Core Constants from TLM
const FREQ = 528;
const C = 3e8;
const DELTA_T = 1e-6;
const K = 0.5;
const N = 3;
const G = 1.0;
const S = 0.1;
const PHI_DARK = Math.PI / 6;

interface Isotope {
  type: string;
  factor: number;
}

const ISOTOPES: Isotope[] = [
  { type: "C-12", factor: 1.0 },
  { type: "C-14", factor: 0.8 }
];

// Blurrn-themed isotopes
const BLURRN_ISOTOPES: Isotope[] = [
  { type: "Trinitarium-166", factor: PHI },
  { type: "Chronovium-865", factor: 0.865 },
  { type: "Vortexite-528", factor: 0.528 },
];

function kuramoto(
  theta: number[],
  omega: number[],
  fractalToggle: boolean,
  isotope: Isotope,
  phaseType: string,
  oscillatorIndex: number = 0
): number {
  const phiOffset = phaseType === "push" ? Math.PI / 4 : -Math.PI / 4;
  let sum = 0;
  for (let j = 0; j < Math.min(N, theta.length); j++) {
    if (j !== oscillatorIndex && !isNaN(theta[j])) {
      sum += Math.sin(theta[j] - theta[oscillatorIndex] + PHI_DARK + phiOffset +
        (fractalToggle ? S * isotope.factor : 0));
    }
  }
  return omega[oscillatorIndex] + (K / Math.max(N - 1, 1)) * sum;
}

function calculatePhaseCoherence(phases: number[]): number {
  if (phases.length < 2) return 0;
  let sumCos = 0;
  let sumSin = 0;
  for (const phase of phases) {
    sumCos += Math.cos(phase);
    sumSin += Math.sin(phase);
  }
  const avgCos = sumCos / phases.length;
  const avgSin = sumSin / phases.length;
  return Math.sqrt(avgCos * avgCos + avgSin * avgSin);
}

function wave(
  x: number, t: number, n: number,
  isotope: Isotope, lambda: number, phaseType: string
): number {
  const phiDynamic = phaseType === "push" ? Math.PI / 4 : -Math.PI / 4;
  const amplitude = Math.min(phaseType === "push" ? G * 1.2 : G * 0.8, G * 1.5);
  const mainWave = amplitude * Math.sin(
    (2 * Math.PI * x) / lambda -
    2 * Math.PI * FREQ * (t * Math.pow(PHI, n)) +
    phiDynamic
  ) * isotope.factor;
  return Math.min(mainWave + 0.1, 2.0);
}

function tPTT(T_c: number, P_s: number, E_t: number, delta_t: number): number {
  return T_c * (P_s / E_t) * PHI * (C / delta_t);
}

function harmonicOscillator(t: number): number {
  return Math.sin(2 * Math.PI * FREQ * t + Math.PI / PHI);
}

function validateTLM(phi: number): boolean {
  return Math.abs(phi - PHI) <= 1e-9;
}

// Full TDF chain: TDF = tPTT(T_c, P_s, E_t, delta_t) * TAU * (1 / blackHoleSequence(voids, n))
function computeFullTDF(
  T_c: number, P_s: number, E_t: number, delta_t: number,
  voids: number, bhs_n: number
): { tptt: number; bhs: number; tdf: number; s_l: number; tdfRaw: string; tdfFingerprint: string } {
  const pub = computePublicTdf({ T_c, P_s, E_t, delta_t, voids, bhs_n })
  return {
    tptt: pub.tptt,
    bhs: pub.bhs,
    tdf: pub.tdfValue,
    s_l: pub.s_l,
    tdfRaw: pub.tdfRaw,
    tdfFingerprint: pub.tdfFingerprint,
  }
}

// ===== Signal Store (in-memory, persists within a warm invocation) =====
const signalStore = new Map<string, TextDerivedSignal>();
const signalClock = new Map<string, ResolvedClock>();

function readClock(input: unknown): ResolvedClock {
  if (input === undefined || input === null) return resolveTimestampMs(undefined)
  if (typeof input === 'number' || typeof input === 'string') return resolveTimestampMs(input)
  throw new Error('timestamp must be a finite number of milliseconds or an ISO-8601 string')
}

function emitIsotopic(args: { content: string; tdf?: number; cascadeIndex?: number; referenceId?: string; timestamp?: number | string }) {
  const clock = readClock(args.timestamp)
  const signal = new TextDerivedSignal(args.content, { tdf: args.tdf, cascadeIndex: args.cascadeIndex })
  const id = signal.getIsotopeId()
  signalStore.set(id, signal)
  signalClock.set(id, clock)
  const body: Record<string, unknown> = {
    signalId: id,
    phaseCoherence: signal.getPhaseCoherence(),
    tdfValue: signal.getTdfValue(),
    cascadeIndex: signal.getCascadeIndex(),
    timestamp: clock.timestamp,
    timestampMs: clock.timestampMs,
  }
  if (args.referenceId && signalStore.has(args.referenceId)) {
    const reference = signalStore.get(args.referenceId)
    if (reference) body.isotopicRatio = signal.isotopicRatioWith(reference)
  }
  return body
}

// ===== Comprehensive Glossary for explain_term =====
const GLOSSARY: Record<string, { term: string; short: string; long: string; formula?: string; example?: string }> = {
  'TAU': {
    term: 'TAU (τ)',
    short: 'Temporal Attenuation Unit — damping/scaling factor set at 0.865',
    long: 'TAU is the fundamental damping constant in the Temporal Displacement Factor (TDF) computation. It scales tPTT output before division by BlackHole_Seq. TAU = 0.865 is derived from Chronovium-865 isotope. In cross-correlation, TAU determines the lag scaling between cascades.',
    formula: 'TDF = tPTT × TAU × (1 / BlackHole_Seq)',
  },
  'PHI': {
    term: 'PHI (φ) — Trinitarium Ratio',
    short: 'Fundamental Blurrn constant, the exact fraction 5/3',
    long: 'PHI is the Trinitarium ratio, the exact fraction 5/3 (Trinitarium-166 isotope). It appears throughout the v4.8 engine: as the exponent base in BlackHole_Seq, as a multiplier in tPTT, as a phase offset in harmonic oscillator (π/PHI), and as a signal embed component. Validated by validate_tlm to be the exact fraction 5/3.',
    formula: 'validate_tlm: phi = 5/3',
  },
  'TDF': {
    term: 'Temporal Displacement Factor (TDF)',
    short: 'Composite measure of signal displacement through time',
    long: 'TDF is the core output of the v4.8 formula chain. It combines tPTT (energy-time product), TAU (damping), and BlackHole_Seq (void resonance) into a single scalar. Higher TDF values indicate greater temporal displacement or "warp." The field returned as S_L is TDF × φ, a finite product. Codex S_L is +∞.',
    formula: 'TDF = tPTT × TAU × (1 / BlackHole_Seq)\nreturned S_L = TDF × PHI; Codex S_L = ∞',
  },
  'tPTT': {
    term: 'Temporal Photonic Transpondent Transporter (tPTT)',
    short: 'Energy-time product with isotopic modulation. See compute_tptt tool.',
    long: 'tPTT measures the energy-time product of a signal modulated by PHI and the speed of light constant C. Higher T_c (temporal constant) increases tPTT; higher E_t (entropy) decreases it. The formula encodes how much "photonic work" is transported across a time step.',
    formula: 'tPTT = T_c × (P_s / E_t) × PHI × (C / delta_t)',
    example: `Default: T_c=137, P_s=1.0, E_t=0.5, delta_t=1e-6, PHI=5/3, C=3e8 → tPTT = 137 × (1.0/0.5) × (5/3) × (3e8/1e-6) = ${tPTT(137, 1, 0.5, 1e-6)}`,
  },
  'BlackHole_Seq': {
    term: 'Black Hole Sequence',
    short: 'Void resonance function using PHI exponentiation. See black_hole_sequence tool.',
    long: 'BlackHole_Seq computes a resonance value from void count and PHI exponentiation, modulo π. It represents the "gravitational" component of the TDF chain — more voids or higher n produce larger resonance. The modulo operation wraps it into [0, π) range.',
    formula: 'BlackHole_Seq(L, voids, n) = (L × voids × PHI^n) % π',
    example: `Default: L=${L}, voids=7, n=3, PHI=5/3 → (3 × 7 × (5/3)^3) = 21 × 125/27 = 2625/27. Code product ${((L * 7) * Math.pow(PHI, 3))}; 2625/27 mod π = ${blackHoleSequence(7, 3)}`,
  },
  'vortexVolume': {
    term: 'Vortex Volume',
    short: 'Cross-correlation product W × M = V. Output of cross_correlate tool.',
    long: 'Vortex volume is a metadata output of cross_correlate representing the "volume" of temporal overlap between two signals. Computed as the product of the two signals\' TDF values. Higher vortex volume indicates stronger temporal entanglement.',
    formula: 'vortexVolume = TDF_A × TDF_B',
  },
  'isotopicRatio': {
    term: 'Isotopic Ratio',
    short: 'Pairwise similarity measure between isotopic signals, range [0, 1]',
    long: 'Isotopic ratio measures how similar two signals\' variant deltas are. Computed as 1 minus the normalized absolute difference of the first delta component. Higher values (closer to 1) indicate near-identical isotopic composition. Used in cross_correlate and pairwise signal comparison.',
    formula: 'isotopicRatio(A, B) = 1 − |δA₀ − δB₀| / max(|δA₀|, |δB₀|)',
  },
  'phaseCoherence': {
    term: 'Phase Coherence (R)',
    short: 'Kuramoto order parameter measuring phase synchronization',
    long: 'Phase coherence R is the Kuramoto order parameter. It measures how synchronized a set of oscillators are. R=1 means perfect synchronization (all phases aligned), R=0 means complete desynchronization (phases uniformly distributed). Computed from the circular mean of phases.',
    formula: 'R = sqrt( (Σ cos(θᵢ)/N)² + (Σ sin(θᵢ)/N)² )',
  },
  'cascadeIndex': {
    term: 'Cascade Index',
    short: 'Iteration number in a signal cascade sequence',
    long: 'Cascade index tracks which iteration of a cascade process a signal belongs to. It affects the variant delta and phase coherence computation. Higher cascade indices represent later stages of temporal evolution, with increasing TAU-based damping.',
  },
  'blurrn-native matrix': {
    term: 'Blurrn-native Matrix',
    short: 'The mathematical framework built on PHI and TAU constants',
    long: 'The Blurrn-native matrix refers to the entire v4.8 computational framework centered on the Trinitarium ratio (PHI=5/3) and Chronovium damping (TAU=0.865). It encompasses TDF computation, isotopic fingerprinting, cross-correlation, symbiotic fusion, and phase coherence — all built on these two fundamental constants.',
  },
  'FREQ': {
    term: 'Base Frequency (528 Hz)',
    short: 'Fundamental oscillation frequency, also known as the "Love Frequency"',
    long: '528 Hz is the base frequency used in harmonic_oscillator and wave_function computations. Known as the "Love Frequency" in cymatics. In the v4.8 engine, it drives the harmonic oscillator and appears in the wave function\'s phase argument.',
    formula: 'P_o = sin(2π × 528 × t + π/PHI)',
  },
  'kuramoto': {
    term: 'Kuramoto Synchronization',
    short: 'Phase-coupled oscillator model with push-pull dynamics. See kuramoto_sync tool.',
    long: 'The Kuramoto model describes the synchronization of coupled oscillators. In v4.8, it uses push-pull phase dynamics (push = +π/4 offset, pull = -π/4 offset), fractal toggle for isotopic modulation, and configurable coupling strength K=0.5. oscillatorIndex selects which oscillator receives the frequency update.',
    formula: 'dθᵢ/dt = ωᵢ + (K/N) × Σⱼ sin(θⱼ − θᵢ + φ_dark + φ_type + S × isotope.factor)',
  },
  'symbiotic fusion': {
    term: 'Symbiotic Fusion',
    short: 'Polymorphic signal fusion preserving phase relationships. See fuse_symbiotic tool.',
    long: 'Symbiotic fusion combines multiple isotopic signals into a single FusedSignal by averaging their embeddings. Unlike simple aggregation, it preserves the phase relationships between signals — each contributes equally to the fused output. The fused isotope id is derived from the averaged embedding.',
  },
  'push-pull': {
    term: 'Push-Pull Dynamics',
    short: 'Phase offset mode: push (+π/4) amplifies, pull (-π/4) damps',
    long: 'Push-pull dynamics control whether oscillator coupling is constructive (push) or destructive (pull). Push mode adds +π/4 to the phase offset, amplifying synchronization. Pull mode subtracts π/4, damping synchronization. Also affects wave function amplitude: push amplifies (G×1.2), pull damps (G×0.8).',
  },
  'C': {
    term: 'Speed of Light (C = 3e8)',
    short: 'Universal constant used in tPTT computation',
    long: 'The speed of light C = 3×10⁸ m/s appears in the tPTT formula as a scaling factor, encoding relativistic effects into temporal displacement. Multiplies the energy-time product to produce extremely large tPTT values (~10¹⁷ range).',
  },
  'isotope': {
    term: 'Isotopes (Standard & Blurrn)',
    short: 'Configurable factors that modulate computations across v4.8 engine',
    long: 'Isotopes provide configurable modulation factors across the v4.8 engine. Standard isotopes: C-12 (1.0), C-14 (0.8). Blurrn isotopes: Trinitarium-166 (5/3 = PHI), Chronovium-865 (0.865 = TAU), Vortexite-528 (0.528). Isotope selection affects wave amplitude, Kuramoto sync (fractal toggle), and isotopic fingerprinting.',
  },
  'S_L': {
    term: 'compute_tdf field S_L (not Codex S_L)',
    short: 'The tool still returns TDF × φ under this key',
    long: 'Codex S_L is +∞ on the divine frame (ENNReal). The number this tool returns as S_L is the finite product TDF × φ. It is a human-frame spectral product, not the Codex sum and not the 10^6 display cap. The governance verdict does not read it.',
    formula: 'returned S_L = TDF × PHI; Codex S_L = ∞',
  },
  'voids': {
    term: 'Voids',
    short: 'Count parameter for BlackHole_Seq — represents topological cavities',
    long: 'Voids represent topological cavities or "holes" in the temporal manifold. Used as a multiplier in BlackHole_Seq, more voids amplify the resonance output. Default: 7.',
    formula: 'BlackHole_Seq ∝ voids',
  },
}

// ===== Comprehensive Markdown Documentation for get_docs =====
const FULL_DOCS = `# Dynamo MCP v4.8 — Full Documentation

## Overview
Dynamo MCP (Blurrn) is a Temporal Displacement Engine providing tools for isotopic signal processing, TDF (Temporal Displacement Factor) computation, phase synchronization, symbiotic fusion, governance, and solar-enhanced decision-making.

## Core Constants
| Constant | Value     | Description |
|----------|-----------|-------------|
| PHI      | 5/3       | Trinitarium ratio (exact 5/3) |
| TAU      | 0.865     | Temporal Attenuation Unit (Chronovium-865) |
| FREQ     | 528 Hz    | Base oscillation frequency |
| C        | 3e8 m/s   | Speed of light |
| L        | 3         | BlackHole_Seq scale factor |

## Tool Reference

### 1. compute_tdf
Full Temporal Displacement Factor chain: \`TDF = tPTT × TAU × (1 / BlackHole_Seq)\`.
- **Inputs**: \`T_c\`, \`P_s\`, \`E_t\`, \`delta_t\`, \`voids\`, \`bhs_n\`
- **Outputs**: \`tdfValue\`, \`tdfRaw\` (decimal string), \`tdfFingerprint\`, \`S_L\`, \`tau\`, \`tPTT\`, \`BlackHole_Seq\`
- **Example**: \`{"T_c":137,"P_s":1.0,"E_t":0.5,"delta_t":1e-6,"voids":7,"bhs_n":3}\`

### 2. emit_isotopic_signal
Emits a new isotopic signal, stores it in memory, and returns its fingerprint.
- **Inputs**: \`content\` (required), \`tdf\`, \`cascadeIndex\`, \`referenceId\`
- **Outputs**: \`signalId\`, \`isotopicRatio\`, \`phaseCoherence\`, \`tdfValue\`
- **Use case**: Create traceable signals for later cross-correlation, triangulation, or fusion.

### 3. cross_correlate
Cross-correlates two isotopic signals. Returns strength (0–1), lag, \`vortexVolume\` (W × M = V), and \`isotopicRatio\`.
- **Inputs**: \`contentA\` (required), \`contentB\` (optional)
- **Outputs**: \`strength\`, \`lag\`, \`vortexVolume\`, \`isotopicRatio\`
- **Use case**: Measure similarity and temporal entanglement between two signals.

### 4. list_isotopes
Lists all available isotopes (standard + Blurrn-native). Use the exact \`name\` when selecting isotopes for other tools.
- **Inputs**: none
- **Outputs**: Array of isotopes with \`id\`, \`name\`, \`factor\`, and \`type\`
- **Gotcha**: Isotope names are case-sensitive (e.g., use \`"Trinitarium-166"\`, not \`"trinitarium-166"\`).

### 5. triangulate_signals
Triangulates 2+ signals and returns isotopic fingerprints plus a full pairwise correlation matrix.
- **Inputs**: \`signals\` array (min 2)
- **Outputs**: \`signalCount\`, \`results\` (with fingerprints and correlations)
- **Use case**: Multi-signal analysis to identify the strongest relationships.
- **Gotcha**: Computation is O(n²). Keep signal count reasonable (< 20) for performance.

### 6. fuse_symbiotic
Fuses 2+ signals using **polymorphic isotopic fusion**. Unlike simple averaging, this method preserves phase relationships between signals and derives a composite isotope id from the fused embedding.
- **Inputs**: \`partners\` array (min 2)
- **Outputs**: \`fused\`, \`partnerCount\`, \`fusedEmbedding\`, \`fusedIsotopeId\`
- **Use case**: Combine multiple perspectives (e.g., agent reviews) into one coherent signal before governance.

### 7. optimize_cascade
Simulates cascade iterations to find efficient \`deltaPhase\` values.
- **Inputs**: \`n\` (max 5000), \`deltaPhase\`
- **Outputs**: \`iterations\`, \`finalEfficiency\`, \`peakEfficiency\`, results array

### 8. get_phase_coherence
Returns phase coherence of a stored signal. Checks memory first. An unknown id is reconstructed from that id text.
- **Inputs**: \`signalId\`
- **Outputs**: \`signalId\`, \`phaseCoherence\`, \`tdfValue\`, \`cascadeIndex\`, \`stored\` (boolean)
- **Gotcha**: An unknown id is reconstructed from that id text, so two unknown ids differ.

### 9. compute_tptt
Standalone \`tPTT\` calculation.
- **Inputs**: \`T_c\`, \`P_s\`, \`E_t\`, \`delta_t\`
- **Outputs**: \`tPTT\` value

### 10. black_hole_sequence
Standalone \`BlackHole_Seq\` calculation.
- **Inputs**: \`voids\`, \`n\`
- **Outputs**: \`BlackHole_Seq\` value

### 11. kuramoto_sync
Kuramoto synchronization with push-pull dynamics.
- **Inputs**: \`phases\`, \`frequencies\`, \`isotope\`, \`phaseType\` ("push" / "pull")
- **Outputs**: \`frequencyUpdate\`, \`phaseCoherence\`, \`isotopeUsed\`, \`phaseType\`
- **Gotcha**: Both arrays must be the same length.

### 12. wave_function
Computes wave amplitude with isotope modulation.
- **Inputs**: \`x\`, \`t\`, \`n\`, \`isotope\`, \`lambda\`, \`phaseType\`
- **Outputs**: \`amplitude\` (capped at 2.0)

### 13. harmonic_oscillator
\`P_o = sin(2π × 528 × t + π/PHI)\`
- **Inputs**: \`t\`
- **Outputs**: \`P_o\`, \`FREQ\`, \`PHI\`

### 14. validate_tlm
Validates that the Trinitarium ratio (\`phi\`) is the exact fraction 5/3.
- **Inputs**: \`phi\` (default 5/3)
- **Outputs**: \`valid\` (boolean), \`range\`

## Governance System Overview (v4.8)

**Primary solar API:** \`witness_with_solar\` is the non-gating Ed25519 witness. It binds an action to one NOAA telemetry window and returns a detached signature. It does not issue a PASS/REJECT verdict. Keys: \`GET /.well-known/witness-keys.json\`. Check: \`POST /verify\`. Paid persistence is \`persistToChain\` at 0.01 USDC and is not gated by a solar band. \`govern_with_solar\` remains live for existing callers and is **deprecated**.

Dynamo uses a **dual-oscillator governance model** for go/no-go decisions:

### The Two Oscillators

| Oscillator     | Endpoint                | Purpose                                      | Key Outputs |
|----------------|-------------------------|----------------------------------------------|-------------|
| **Solar**      | \`/govern_with_solar\` (deprecated; prefer \`/witness_with_solar\`) | Real-world environmental conditions (NOAA)   | \`adjustedVoteWeight\`, \`solarModulation\`, solar context |
| **Alignment**  | \`/governance\`           | Proposal-specific resonance & alignment      | \`resonanceScore\`, \`isotopicRatio\`, \`recommendation\` |

### Decision Logic

The final verdict merges **both oscillators**:

- **Solar conditions** (storm, active, moderate, quiet) set the environmental context.
- **Governance alignment** (\`resonanceScore\`, \`recommendation\`) evaluates how well the proposal fits known patterns.
- **Merge rules** (simplified):
  - Storm → No (regardless of alignment)
  - Clear + REJECT → No
  - Caution + NEEDS_REVISION → Maybe
  - Clear + PASS → Yes

### Neural Metrics (Supporting)

The UI also pulls neural metrics from \`/process-current-sun\`:
- \`metamorphosisIndex\`
- \`confidenceScore\`
- \`solarModulation\`

These provide deeper insight but do not override the dual-oscillator verdict.

### 15. evaluate_governance
Full governance pipeline (emit → cross-correlate → triangulate → fuse → decide).
- **Inputs**: \`proposalText\`, \`agentReviews\`, \`codeDiff\`, \`historicalSignalIds\`
- **Outputs**: \`recommendation\`, \`confidence\`, \`voteWeight\`, \`reasoning\`

### 16. govern_with_solar

> **Deprecated — use \`witness_with_solar\`.** This tool and \`POST /govern_with_solar\` stay live and backward-compatible. New callers should use \`witness_with_solar\` (section 21), \`GET /.well-known/witness-keys.json\`, and \`POST /verify\`.

Enhanced governance decision with real-time solar context from NOAA GOES (7 channels: X-ray, protons, electrons, magnetometer, solar wind, Kp). Legacy verdict API.

This tool runs the **Solar Isotopic Hammer (v2)** — a multi-dimensional resonance calculation inside the isotopic temporal vortex.

**Structural Resonance Formula:**
The hammer computes a composite score from **four dimensions**:

| Dimension | Weight (4D) | Weight (5D with neural) | Description |
|-----------|-------------|------------------------|-------------|
| Proximity | 0.20 | 0.18 | Gaussian similarity between proposal and sun TDF deltas |
| Phase Alignment | 0.20 | 0.18 | Structural coherence match (1 - |proposalCoherence - sunCoherence|) |
| Vortex Alignment (Volume) | 0.30 | 0.27 | Energy volume fit, log-space ratio (protects small heroes) |
| Synchronization | 0.30 | 0.27 | Temporal cascade alignment — equal weight with volume |
| Spectral Quality | — | 0.10 | NeuralFusion reconstruction quality — how well the model understands this solar state |

**Signal Timing:**
- **Leading** (↑): Proposal cascade is ahead of the sun — anticipatory signal
- **Trailing** (↓): Proposal cascade is behind the sun — reactive signal
- **Synced** (→): Proposal and sun cascades are within 2 steps — aligned
**4D formula: resonanceScore = proximity × 0.20 + phaseAlignment × 0.20 + vortexAlignment × 0.30 + synchronization × 0.30**
**5D formula (when spectralQuality provided): resonanceScore = proximity × 0.18 + phaseAlignment × 0.18 + vortexAlignment × 0.27 + synchronization × 0.27 + spectralQuality × 0.10**

Clamped to [0.15, 0.98]. Sync weight at 0.30 — temporal alignment now equals volume in importance, preventing poor timing from being carried by high proximity alone.

**Key Response Fields:**
- \`structuralResonance\` — composite score (0–1), 4D or 5D resonance
- \`proximity\` — Gaussian similarity of proposal vs sun TDF deltas (0–1)
- \`phaseAlignment\` — coherence match between proposal and sun phase structures (0–1)
- \`vortexAlignment\` — energy volume fit, log-space ratio (0–1, protects small heroes)
- \`synchronization\` — temporal cascade alignment, exponential decay from lag=0 (0–1)
- \`spectralQuality\` — present when NeuralFusion context was provided (0–1)
- \`neuralContextUsed\` — boolean, true if spectralQuality was used in the calculation
- \`crossCorrelationLag\` — absolute cascade index offset between proposal and sun
- \`signalTiming\` — "leading", "trailing", or "synced"
- \`recommendation\` — PASS, NEEDS_REVISION, or REJECT (thresholds depend on solar activity — see adaptive thresholds below)
- \`confidence\` — hammer confidence (0.72–0.93)
- \`solarContext\` — activity level, modification, NOAA timestamp
- \`hammerReason\` — human-readable explanation
- \`adjustedVoteWeight\` — solar-adjusted vote weight (0.5–1.5)
- \`smoothedResonance\` — 3-minute rolling average (if 3+ samples)
- \`trend\` — "rising", "falling", or "stable"
- \`momentum\` — display-only: rate of change per minute (dR/dt)
- \`adaptiveThresholds\` — the decision thresholds applied for this solar activity level:
  - \`strong\` — minimum resonance for strong PASS
  - \`good\` — minimum resonance for good PASS
  - \`weak\` — minimum resonance for NEEDS_REVISION

**Adaptive Decision Thresholds:**
Thresholds shift dynamically based on solar activity level:

| Solar Activity | Strong PASS | Good PASS | NEEDS_REVISION | Effect |
|----------------|-------------|-----------|----------------|--------|
| Quiet          | ≥ 0.82      | ≥ 0.72    | ≥ 0.58         | Easier to PASS — stable conditions |
| Moderate       | ≥ 0.88      | ≥ 0.78    | ≥ 0.62         | Standard thresholds |
| Active         | ≥ 0.88      | ≥ 0.78    | ≥ 0.62         | Standard + confidence penalty |
| Storm          | ≥ 0.92      | ≥ 0.84    | ≥ 0.70         | Harder to PASS — unstable conditions |

Storm override: PASS → NEEDS_REVISION regardless of score, confidence drops 0.12.

**Important notes:**
- Sync weight (0.30) is now equal to volume — prevents proposals with poor timing from being carried by proximity alone
- Log-space vortex alignment means proposals with very different TDF magnitudes aren't unfairly penalized by raw ratio
- \`momentum\` and \`peakForecast\` are display-only — computed for transparency but do not modify confidence or recommendations
- \`spectralQuality\` is an optional 5th dimension from NeuralFusion. When provided, weights automatically rebalance to 0.18/0.18/0.27/0.27/0.10. When absent, the original 4D formula applies. Check \`neuralContextUsed\` in the response to know which was used.

**Input:** \`proposal\` (string), \`baseVoteWeight\` (0.5–1.5, default 1.0), \`sharePublicly\` (boolean, default false — if true, adds proposal to public feed), \`persistToChain\` (boolean — write a non-REJECT verdict and return \`temporalContainer.containerId\`), \`x402Payment\` (base64 x402 v2 exact USDC-on-Base payment, 0.01 USDC, used when persisting without the operator key), \`spectralQuality\` (number 0–1, optional — NeuralFusion spectral quality as 5th resonance dimension)

**persistToChain auth:** evaluation stays open. Persisting accepts \`Authorization: Bearer <MCP_WRITE_API_KEY>\` or an x402 exact payment (header \`PAYMENT-SIGNATURE\`, or \`x402Payment\`). The Groover registry does not publish a verify route for an apiKey or a DID signature, so the agent path is the x402 payment: scheme \`exact\`, network \`eip155:8453\`, asset Base USDC, amount \`10000\` (0.01 USDC, the cap) paid to the vortex treasury. \`X402_FACILITATOR_URL\` settles it. REJECT does not persist and is not charged. Cooldown, replay, and the vortex signing key are unchanged. Factory-parity mint (step 4) uses this \`containerId\` as \`dynamoCitation\`.

**When to use:**
- Legacy callers that still need a PASS / NEEDS_REVISION / REJECT verdict
- Existing \`govern_with_solar\` integrations during the deprecation window

**Prefer \`witness_with_solar\`** for new work. It is the primary solar endpoint and does not gate on a verdict.

**When to use \`evaluate_governance\` instead:**
- Purely technical or low-level protocol decisions
- When you want to exclude external modifiers

### 17. call_connected_tool
Universal proxy tool. Dynamically calls **any** other Dynamo MCP tool by name.
- **Inputs**: \`tool_name\`, \`params\`
- **Outputs**: \`success\`, \`tool\`, \`result\` (or \`error\`)
- **Use case**: Meta-orchestration and dynamic tool routing.

### 18. get_docs
Returns this documentation. Optionally filter by tool name.
- **Inputs**: \`tool\` (optional)
- **Outputs**: \`docs\`, \`toolCount\`

### 19. explain_term
Looks up a term from the Dynamo glossary.
- **Inputs**: \`term\`
- **Outputs**: \`term\`, \`short\`, \`long\`, \`formula\`, \`example\`

### 20. explain_governance_output
Converts a governance output (from either \`evaluate_governance\` or \`govern_with_solar\`) into human-readable plain text.
- **Inputs**: \`governanceOutput\`
- **Outputs**: \`explanation\`

### 21. witness_with_solar

**Primary non-gating Ed25519 witness API.** Prefer this over deprecated \`govern_with_solar\`.

Witness, not judge. Binds \`sha256(canonical_action)\` to one NOAA telemetry window and returns a detached Ed25519 signature. The solar-stability band (\`QUIET\`, \`MODERATE\`, \`ACTIVE\`, \`STORM\`) is computed only from Kp, GOES X-ray flare class/flux, proton flux, and IMF Bz.

Telemetry is an operator-attested TLS observation of NOAA SWPC. NOAA SWPC feeds are unsigned TLS. The receipt does not claim safety authority.

- **Inputs**: \`proposal\` or \`action\` or \`structuredProposal\`, optional \`telemetryWindow\` (must match the server-derived NOAA window), \`evaluatedAtMs\`, \`persistToChain\`, \`x402Payment\`, \`dryRun\`
- **Outputs**: \`receipt\`, \`signature\`, \`keyId\`, \`solarStabilityBand\`, \`solarProvenance.snapshotHash\`
- **Keys**: \`GET /.well-known/witness-keys.json\`
- **Check**: \`POST /verify\` with \`{ receipt, signature }\`
- **Log**: \`GET /witness_history\` (separate from \`/history\`)
- **dryRun**: signs the receipt and skips the witness log. \`persistToChain: true\` with \`dryRun: true\` is HTTP 400 before x402 settlement.

## HTTP Endpoints (non-tool)

### /public_feed (GET)
Returns the most recent proposals shared publicly via \`govern_with_solar\` (up to 50 entries).
- **Method**: GET
- **Outputs**: \`{ success: true, entries: [{ proposal, resonanceScore, recommendation, activityLevel, timestamp }] }\`
- **Use case**: Display recent governance activity on dashboards.

## Data Flow
1. Emit signals → store in memory
2. Cross-correlate or triangulate for fingerprinting
3. Fuse signals symbiotically
4. Compute TDF / tPTT / BlackHole_Seq
5. Analyze phase with Kuramoto and wave functions
6. Evaluate governance (with optional solar context)

## Common Workflows
- **Signal Analysis**: \`emit_isotopic_signal\` → \`cross_correlate\` → \`triangulate_signals\`
- **Temporal Analysis**: \`compute_tdf\` → \`compute_tptt\` → \`black_hole_sequence\`
- **Witness (primary)**: \`witness_with_solar\`, then \`POST /verify\`
- **Governance (legacy)**: \`evaluate_governance\` or deprecated \`govern_with_solar\`
- **Phase Analysis**: \`kuramoto_sync\` → \`wave_function\` → \`harmonic_oscillator\`

## Choosing a solar endpoint

| Tool                    | Role | Recommendation |
|-------------------------|------|----------------|
| \`witness_with_solar\`    | Non-gating Ed25519 witness of an action and a NOAA window | **Primary.** New callers start here. |
| \`evaluate_governance\`   | Proposal resonance without solar context | Technical decisions that should ignore external modifiers |
| \`govern_with_solar\`     | Legacy solar verdict (PASS / NEEDS_REVISION / REJECT) | **Deprecated.** Still live for existing callers |

**Quick Guidance:**
- Use \`witness_with_solar\` for new solar-grounded records. Read \`GET /.well-known/witness-keys.json\` and check with \`POST /verify\`.
- Use \`evaluate_governance\` for low-level technical decisions with no solar witness.
- \`govern_with_solar\` remains backward-compatible and is not the recommended endpoint.

## Solar Isotopic Hammer (v2)

> **Note (May 2026):** Dynamo uses the Solar Isotopic Hammer for per-proposal resonance scoring. The old v1 neural modulation (activity-level-aware gain on metamorphosis/confidence) has been replaced with a direct Gaussian similarity score against live NOAA solar data.

The Solar Isotopic Hammer computes a per-proposal resonance score by:
1. Normalizing proposal text (lowercase, strip punctuation/stop words)
2. Computing per-word FNV-1a fingerprints (mod 999983)
3. XOR-combining word fingerprints into a single proposal delta
4. Comparing against the sun's real-time reference delta (from NOAA GOES data)
5. Applying Gaussian similarity: \`score = exp(-(deltaDiff / 1e6)^2)\`
6. Clamping to [0.15, 0.98] with a fallback of 0.80 on error

Short proposals (< 3 words) are padded with anchor words (\`general\`, \`proposal\`, \`matter\`) for stability.

### Why XOR + Gaussian?

Previous versions used FNV whole-string avalanche hash (which destroyed semantic similarity) and \`calculateIsotopicRatio\` (which floored any delta > ~360k to 0.15). The bag-of-words XOR combiner preserves semantic similarity — related proposals produce related deltas. The Gaussian similarity function gives smooth 0–1 scores across the full delta range.

### Public Feed

When \`sharePublicly: true\` is passed to \`govern_with_solar\`, the proposal and its resonance score are stored in an in-memory ring buffer (max 50 entries). Access via \`GET /public_feed\`.

### Observability

All govern_with_solar responses include:
- \`resonanceScore\` — primary Gaussian similarity (0–1)
- \`recommendation\` — PASS / NEEDS_REVISION / REJECT
- \`confidence\` — hammer confidence level
- \`hammerReason\` — human-readable explanation
- \`solarContext\` — full NOAA activity level, reference TDF, proposal TDF
`


// ===== MCP Server =====
const app = new Hono()
app.use('/*', cors())
app.route('/', createWitnessRouter())


function ok(c: Context, data: Record<string, unknown>) {
  return c.json({ success: true, ...data })
}

function fail(c: Context, message: string, status: ContentfulStatusCode = 400) {
  return c.json({ success: false, error: message }, status)
}

// Tool 1: emit_isotopic_signal — emits and persists a signal
const EmitSchema = z.object({
  content: z.string().min(1, 'content is required'),
  tdf: z.number().positive().optional(),
  cascadeIndex: z.number().int().min(0).optional(),
  referenceId: z.string().optional(),
  timestamp: z.union([z.number(), z.string()]).optional(),
})

app.post('/emit_isotopic_signal', async (c: Context) => {
  const parsed = EmitSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  try {
    const content = parsed.data.content
    if (!content) return fail(c, 'content is required')
    return ok(c, emitIsotopic({ ...parsed.data, content }))
  } catch (err) {
    return fail(c, err instanceof Error ? err.message : 'invalid timestamp')
  }
})

// Tool 2: cross_correlate
const CrossSchema = z.object({
  contentA: z.string().min(1),
  contentB: z.string().optional(),
  timestamp: z.union([z.number(), z.string()]).optional(),
})

app.post('/cross_correlate', async (c: Context) => {
  const parsed = CrossSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  try {
    const clock = readClock(parsed.data.timestamp)
    const score = await crossCorrelateFromProposalText(
      parsed.data.contentA,
      parsed.data.contentB ?? 'reference-signal',
      clock.timestampMs,
    )
    return ok(c, { ...score, timestamp: clock.timestamp, timestampMs: clock.timestampMs })
  } catch (err) {
    return fail(c, err instanceof Error ? err.message : 'invalid timestamp')
  }
})

// Tool 3: compute_tdf — full formula chain: TDF = tPTT * TAU * (1 / BlackHole_Seq)
const TdfSchema = z.object({
  T_c: z.number().positive().default(137),
  P_s: z.number().positive().default(1.0),
  E_t: z.number().min(0).default(0.5),
  delta_t: z.number().positive().default(1e-6),
  voids: z.number().positive().default(7),
  bhs_n: z.number().int().min(1).max(BLACK_HOLE_N_MAX).default(3),
})

app.post('/compute_tdf', async (c: Context) => {
  const parsed = TdfSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const { T_c, P_s, E_t, delta_t, voids, bhs_n } = parsed.data
  const { tptt, bhs, tdf, s_l, tdfRaw, tdfFingerprint } = computeFullTDF(T_c, P_s, E_t, delta_t, voids, bhs_n)

  return ok(c, {
    tdfValue: tdf,
    tdfRaw,
    tdfFingerprint,
    S_L: s_l,
    tau: TAU,
    tPTT: tptt,
    BlackHole_Seq: bhs,
    parameters: { T_c, P_s, E_t, delta_t, voids, bhs_n },
  })
})

// Tool 4: list_isotopes
app.post('/list_isotopes', async (c: Context) => {
  const std = ISOTOPES.map((iso, i) => ({
    id: `isotope-${i}`, name: iso.type, factor: iso.factor, type: 'standard',
  }))
  const blurrn = BLURRN_ISOTOPES.map((iso, i) => ({
    id: `blurrn-${i}`, name: iso.type, factor: iso.factor, type: 'blurrn',
  }))
  return ok(c, { isotopes: [...std, ...blurrn] })
})

// Tool 5: triangulate_signals
const TriangulateSchema = z.object({
  signals: z.array(z.object({
    content: z.string(),
    tdf: z.number().positive().optional(),
  })).min(2, 'Need at least 2 signals'),
  timestamp: z.union([z.number(), z.string()]).optional(),
})

app.post('/triangulate_signals', async (c: Context) => {
  const parsed = TriangulateSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  try {
    const clock = readClock(parsed.data.timestamp)
    const signals = parsed.data.signals.flatMap((signal) => {
      if (!signal.content) return []
      return [{ content: signal.content, tdf: signal.tdf }]
    })
    const score = triangulateTexts(signals)
    return ok(c, { ...score, timestamp: clock.timestamp, timestampMs: clock.timestampMs })
  } catch (err) {
    return fail(c, err instanceof Error ? err.message : 'invalid timestamp')
  }
})

// Tool 6: fuse_symbiotic
const FuseSchema = z.object({
  partners: z.array(z.object({ content: z.string() })).min(2, 'Need at least 2 partners'),
})

app.post('/fuse_symbiotic', async (c: Context) => {
  const parsed = FuseSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const fused = fuseTexts(parsed.data.partners.map((partner) => partner.content))

  return ok(c, {
    fused: true,
    partnerCount: parsed.data.partners.length,
    fusedEmbedding: fused.fusedEmbedding,
    fusedIsotopeId: fused.fusedIsotopeId,
  })
})

// Tool 7: optimize_cascade
const CascadeSchema = z.object({
  n: z.number().int().min(1).max(5000).default(100),
  deltaPhase: z.number().default(0.1),
})

app.post('/optimize_cascade', async (c: Context) => {
  const parsed = CascadeSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const { n, deltaPhase } = parsed.data
  const results = Array.from({ length: n }, (_, i) => ({
    iteration: i,
    efficiency: Math.min(100, (i / n) * 100 * (1 + Math.sin(i * deltaPhase) * 0.2)),
  }))

  return ok(c, {
    iterations: n,
    finalEfficiency: results[results.length - 1].efficiency,
    peakEfficiency: Math.max(...results.map(r => r.efficiency)),
    results,
  })
})

// Tool 8: get_phase_coherence — now uses signal store
const CoherenceSchema = z.object({
  signalId: z.string().min(1),
})

app.post('/get_phase_coherence', async (c: Context) => {
  const parsed = CoherenceSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  if (signalStore.has(parsed.data.signalId)) {
    const signal = signalStore.get(parsed.data.signalId)!
    const clock = signalClock.get(parsed.data.signalId)
    return ok(c, {
      signalId: parsed.data.signalId,
      phaseCoherence: signal.getPhaseCoherence(),
      tdfValue: signal.getTdfValue(),
      cascadeIndex: signal.getCascadeIndex(),
      timestamp: clock?.timestamp,
      timestampMs: clock?.timestampMs,
      stored: true,
    })
  }

  const derived = new TextDerivedSignal(parsed.data.signalId)
  return ok(c, {
    signalId: parsed.data.signalId,
    phaseCoherence: derived.phaseCoherence,
    tdfValue: derived.tdfValue,
    cascadeIndex: derived.cascadeIndex,
    stored: false,
  })
})

// ===== New Tools: v4.8 Engine Primitives =====

// Tool 9: compute_tptt — standalone tPTT calculation
const TpttSchema = z.object({
  T_c: z.number().positive().default(137),
  P_s: z.number().positive().default(1.0),
  E_t: z.number().min(0).default(0.5),
  delta_t: z.number().positive().default(1e-6),
})

app.post('/compute_tptt', async (c: Context) => {
  const parsed = TpttSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const { T_c, P_s, E_t, delta_t } = parsed.data
  const result = tPTT(T_c, P_s, E_t, delta_t)
  return ok(c, {
    tPTT: result,
    parameters: { T_c, P_s, E_t, delta_t, PHI, C },
  })
})

// Tool 10: black_hole_sequence — standalone BlackHole_Seq
const BhsSchema = z.object({
  voids: z.number().positive().default(7),
  n: z.number().int().min(1).max(BLACK_HOLE_N_MAX).default(3),
})

app.post('/black_hole_sequence', async (c: Context) => {
  const parsed = BhsSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const { voids, n } = parsed.data
  const result = blackHoleSequence(voids, n)
  return ok(c, {
    BlackHole_Seq: result,
    parameters: { voids, n, L, PHI },
  })
})

// Tool 11: kuramoto_sync — Kuramoto phase synchronization
const KuramotoSchema = z.object({
  phases: z.array(z.number()).min(2, 'Need at least 2 phases'),
  frequencies: z.array(z.number()).min(2),
  fractalToggle: z.boolean().default(false),
  isotope: z.string().default('C-12'),
  phaseType: z.enum(['push', 'pull']).default('push'),
  oscillatorIndex: z.number().int().min(0).default(0),
})

app.post('/kuramoto_sync', async (c: Context) => {
  const parsed = KuramotoSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const { phases, frequencies, fractalToggle, isotope: isoName, phaseType, oscillatorIndex } = parsed.data
  const allIsotopes = [...ISOTOPES, ...BLURRN_ISOTOPES]
  const isotope = allIsotopes.find(i => i.type === isoName) ?? ISOTOPES[0]

  const freqUpdate = kuramoto(phases, frequencies, fractalToggle, isotope, phaseType, oscillatorIndex)
  const coherence = calculatePhaseCoherence(phases)

  return ok(c, {
    frequencyUpdate: freqUpdate,
    phaseCoherence: coherence,
    oscillatorIndex,
    isotopeUsed: isotope.type,
    phaseType,
  })
})

// Tool 12: wave_function — standalone wave computation
const WaveSchema = z.object({
  x: z.number().default(1.0),
  t: z.number().default(0.0),
  n: z.number().default(1),
  isotope: z.string().default('C-12'),
  lambda: z.number().positive().default(0.530),
  phaseType: z.enum(['push', 'pull']).default('push'),
})

app.post('/wave_function', async (c: Context) => {
  const parsed = WaveSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  const allIsotopes = [...ISOTOPES, ...BLURRN_ISOTOPES]
  const isotope = allIsotopes.find(i => i.type === parsed.data.isotope) ?? ISOTOPES[0]

  const amplitude = wave(parsed.data.x, parsed.data.t, parsed.data.n, isotope, parsed.data.lambda, parsed.data.phaseType)
  return ok(c, { amplitude, parameters: { ...parsed.data, isotopeUsed: isotope.type } })
})

// Tool 13: harmonic_oscillator — P_o = sin(2pi * 528 * t + pi / PHI)
const HOSchema = z.object({
  t: z.number().default(0.0),
})

app.post('/harmonic_oscillator', async (c: Context) => {
  const parsed = HOSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  return ok(c, { P_o: harmonicOscillator(parsed.data.t), t: parsed.data.t, FREQ, PHI })
})

// Tool 14: validate_tlm — TLM validation
const TlmSchema = z.object({
  phi: z.number().default(PHI),
})

app.post('/validate_tlm', async (c: Context) => {
  const parsed = TlmSchema.safeParse(await c.req.json())
  if (!parsed.success) return fail(c, parsed.error.issues.map(i => i.message).join('; '))

  return ok(c, {
    valid: validateTLM(parsed.data.phi),
    phi: parsed.data.phi,
    range: { min: PHI, max: PHI },
  })
})

// Root — tool index (GET = API listing, POST = Streamable HTTP MCP transport)
app.get('/', (c: Context) => {
  return c.json({
    name: 'blurrn-mcp',
    version: '4.8.3',
    tools: 21,
    endpoints: {
      GET: ['/', '/health', '/docs', '/.well-known/agent-card.json', '/.well-known/x402', '/.well-known/agent.json', '/.well-known/witness-keys.json', '/list_isotopes', '/compute_tdf', '/compute_tptt', '/black_hole_sequence', '/validate_tlm', '/harmonic_oscillator', '/get_docs', '/explain_term', '/explain_governance_output', '/public_feed', '/witness_with_solar', '/witness_history'],
      POST: ['/', '/emit_isotopic_signal', '/cross_correlate', '/compute_tdf', '/list_isotopes', '/triangulate_signals', '/fuse_symbiotic', '/optimize_cascade', '/get_phase_coherence', '/compute_tptt', '/black_hole_sequence', '/kuramoto_sync', '/wave_function', '/harmonic_oscillator', '/validate_tlm', '/governance', '/govern_with_solar', '/witness_with_solar', '/verify', '/call_connected_tool', '/get_docs', '/explain_term', '/explain_governance_output'],
    },
  })
})

// Streamable HTTP MCP transport — accept JSON-RPC POST at root
app.post('/', async (c: Context) => {
  return persistHttpAuth.run(persistAuthFrom(c), async () => {
    const body = await c.req.json()
    const result = await handleMCPMessage('streamable-http', body)
    if (!result) {
      return c.body(null, 202)
    }
    return c.json(result)
  })
})

// Health
app.get('/health', (c: Context) => {
  const commit =
    process.env.RAILWAY_GIT_COMMIT_SHA ||
    process.env.GIT_SHA ||
    process.env.GITHUB_SHA ||
    process.env.COMMIT_SHA ||
    null
  return c.json({
    status: 'ok',
    name: 'blurrn-mcp',
    version: '4.8.3',
    tools: 21,
    storedSignals: signalStore.size,
    commit,
    embedder: sentenceEmbedder(),
    embedderLoad: sentenceEmbedderLoad(),
    embedderAbandons: sentenceEmbedderAbandons(),
  })
})

app.get('/solar_snapshot', async (c: Context) => {
  const hash = c.req.query('hash')
  if (!hash) return c.json({ success: false, error: 'hash is required' }, 400)
  const snapshot = await readStoredSolarSnapshot(hash)
  if (!snapshot) return c.json({ success: false, error: 'unknown solar snapshot' }, 404)
  return c.json({ success: true, solarProvenance: snapshot })
})

function pinnedSolarFrom(input: { solarSnapshot?: unknown; snapshotHash?: unknown }): PinnedSolarSnapshot | { snapshotHash: string } | undefined {
  const hasHash = input.snapshotHash !== undefined && input.snapshotHash !== null
  const hasSnapshot = input.solarSnapshot !== undefined && input.solarSnapshot !== null
  if (!hasHash && !hasSnapshot) return undefined
  if (hasHash && typeof input.snapshotHash !== 'string') {
    throw new SolarSnapshotRejected('snapshotHash must be a string')
  }
  if (hasSnapshot && (typeof input.solarSnapshot !== 'object' || input.solarSnapshot === null || Array.isArray(input.solarSnapshot))) {
    throw new SolarSnapshotRejected('solarSnapshot must be an object')
  }
  if (typeof input.snapshotHash === 'string' && input.snapshotHash.length > 0) return { snapshotHash: input.snapshotHash }
  return input.solarSnapshot as PinnedSolarSnapshot
}

const HAMMER = 'https://hammer.rippel.ai'
const HANGAR = 'https://clearing.rippel.ai'

app.get('/.well-known/agent-card.json', (c: Context) => {
  return c.json({
    protocolVersion: '0.3.0',
    name: 'Dynamo Hammer',
    description:
      'Governance MCP (solar, Hammer, triangulation). Evaluation is open. persistToChain is an x402 exact 0.01 USDC payment on Base, or the operator key. Hangars live at clearing.rippel.ai.',
    url: HAMMER,
    provider: { organization: 'Rippel', url: 'https://rippel.ai' },
    version: '4.8.3',
    capabilities: { streaming: false },
    defaultInputModes: ['application/json'],
    defaultOutputModes: ['application/json'],
    skills: [
      {
        id: 'govern_with_solar',
        name: 'govern_with_solar',
        description: `[DEPRECATED — use witness_with_solar] POST ${HAMMER}/govern_with_solar`,
        tags: ['mcp', 'governance'],
      },
      {
        id: 'witness_with_solar',
        name: 'witness_with_solar',
        description: `POST ${HAMMER}/witness_with_solar`,
        tags: ['mcp', 'witness'],
      },
      {
        id: 'hangar',
        name: 'hangar',
        description: `Shops: ${HANGAR}/v1/catalog — unpaid GET 402 to ping`,
        tags: ['hangar'],
      },
    ],
  })
})

app.get('/.well-known/x402', (c: Context) => {
  return c.json({
    x402Version: 2,
    note: 'witness_with_solar is the primary solar endpoint. Observation is free. persistToChain on POST /witness_with_solar accepts the exact USDC payment below, capped at 0.01 USDC, and is not gated by a verdict. Read signing keys at GET /.well-known/witness-keys.json and check a receipt with POST /verify. govern_with_solar remains live for existing callers and is deprecated. Hangar shops stay on clearing.rippel.ai.',
    accepts: [exactUsdcRequirements()],
    resource: `${HAMMER}/witness_with_solar`,
    primary: {
      witness: `${HAMMER}/witness_with_solar`,
      keys: `${HAMMER}/.well-known/witness-keys.json`,
      verify: `${HAMMER}/verify`,
    },
    deprecated: {
      govern_with_solar: {
        resource: `${HAMMER}/govern_with_solar`,
        successor: `${HAMMER}/witness_with_solar`,
        keys: `${HAMMER}/.well-known/witness-keys.json`,
        verify: `${HAMMER}/verify`,
      },
    },
    resources: [
      `${HANGAR}/v1/extract`,
      `${HANGAR}/v1/skim`,
      `${HANGAR}/v1/witness`,
      `${HANGAR}/v1/pin`,
      `${HANGAR}/v1/card`,
      `${HANGAR}/v1/blip`,
    ],
  })
})

app.get('/.well-known/agent.json', (c: Context) => {
  return c.json({
    name: 'Dynamo Hammer',
    endpoints: {
      mcp: `${HAMMER}/`,
      govern: `${HAMMER}/govern_with_solar`,
      witness: `${HAMMER}/witness_with_solar`,
      health: `${HAMMER}/health`,
      catalog: `${HANGAR}/v1/catalog`,
    },
  })
})


// ----- GET helpers for read-only tools (sandbox-friendly) -----

function getQueryParams(c: Context): Record<string, any> {
  const url = new URL(c.req.url)
  const params: Record<string, any> = {}
  url.searchParams.forEach((v, k) => {
    const num = Number(v)
    params[k] = isNaN(num) ? v : num
  })
  return params
}

app.get('/list_isotopes', (c: Context) => {
  const std = ISOTOPES.map((iso, i) => ({ id: `isotope-${i}`, name: iso.type, factor: iso.factor, type: 'standard' }))
  const blurrn = BLURRN_ISOTOPES.map((iso, i) => ({ id: `blurrn-${i}`, name: iso.type, factor: iso.factor, type: 'blurrn' }))
  return c.json({ success: true, isotopes: [...std, ...blurrn] })
})

class ToolInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ToolInputError'
  }
}

function boundedExponent(value: unknown, fallback: number): number | null {
  const n = value === undefined ? fallback : Number(value)
  if (!Number.isInteger(n) || n < 1 || n > BLACK_HOLE_N_MAX) return null
  return n
}

app.get('/compute_tdf', (c: Context) => {
  const p = getQueryParams(c)
  const bhsN = boundedExponent(p.bhs_n, 3)
  if (bhsN === null) return fail(c, `bhs_n must be an integer from 1 to ${BLACK_HOLE_N_MAX}`)
  try {
    const { tptt, bhs, tdf, s_l, tdfRaw, tdfFingerprint } = computeFullTDF(
      p.T_c ?? 137, p.P_s ?? 1.0, p.E_t ?? 0.5, p.delta_t ?? 1e-6,
      p.voids ?? 7, bhsN,
    )
    return c.json({ success: true, tdfValue: tdf, tdfRaw, tdfFingerprint, S_L: s_l, tau: TAU, tPTT: tptt, BlackHole_Seq: bhs })
  } catch (err) {
    return fail(c, err instanceof Error ? err.message : 'invalid TDF')
  }
})

app.get('/compute_tptt', (c: Context) => {
  const p = getQueryParams(c)
  const result = tPTT(p.T_c ?? 137, p.P_s ?? 1.0, p.E_t ?? 0.5, p.delta_t ?? 1e-6)
  return c.json({ success: true, tPTT: result })
})

app.get('/black_hole_sequence', (c: Context) => {
  const p = getQueryParams(c)
  const n = boundedExponent(p.n, 3)
  if (n === null) return fail(c, `n must be an integer from 1 to ${BLACK_HOLE_N_MAX}`)
  try {
    const result = blackHoleSequence(p.voids ?? 7, n)
    return c.json({ success: true, BlackHole_Seq: result })
  } catch (err) {
    return fail(c, err instanceof Error ? err.message : 'invalid BlackHole_Seq')
  }
})

app.get('/validate_tlm', (c: Context) => {
  const p = getQueryParams(c)
  const phi = p.phi ?? PHI
  return c.json({ success: true, valid: validateTLM(phi), phi, range: { min: PHI, max: PHI } })
})

app.get('/harmonic_oscillator', (c: Context) => {
  const p = getQueryParams(c)
  return c.json({ success: true, P_o: harmonicOscillator(p.t ?? 0.0) })
})

// ===== MCP Standard Protocol (SSE + JSON-RPC) for grok.com Custom Connector =====

// Tool definitions for MCP tools/list
const TOOL_DEFINITIONS = [
  {
    name: 'compute_tdf',
    description: 'Full Temporal Displacement Factor chain: TDF = tPTT × TAU × (1 / BlackHole_Seq).',
    inputSchema: { type: 'object', properties: { T_c: { type: 'number', default: 137, description: 'Temporal constant' }, P_s: { type: 'number', default: 1.0, description: 'Power spectral' }, E_t: { type: 'number', default: 0.5, description: 'Entropy' }, delta_t: { type: 'number', default: 1e-6, description: 'Time step' }, voids: { type: 'number', default: 7, description: 'Voids for BlackHole_Seq' }, bhs_n: { type: 'number', default: 3, description: 'Exponent for BlackHole_Seq' } } },
  },
  {
    name: 'emit_isotopic_signal',
    description: 'Emits a new isotopic signal, stores it in memory, and returns its fingerprint. Create traceable signals for later cross-correlation, triangulation, or fusion.',
    inputSchema: { type: 'object', properties: { content: { type: 'string', description: 'Signal content' }, tdf: { type: 'number', description: 'Optional TDF override' }, cascadeIndex: { type: 'number', description: 'Optional cascade override' }, referenceId: { type: 'string', description: 'Reference signal ID for pairwise isotopic ratio' }, timestamp: { type: 'number', description: 'Evaluation time in ms. Defaults to now. Stored and returned with the result.' } }, required: ['content'] },
  },
  {
    name: 'cross_correlate',
    description: 'Cross-correlates two isotopic signals. Returns strength (0–1), lag, vortexVolume (W × M = V), and isotopicRatio. Measures similarity and temporal entanglement between two signals.',
    inputSchema: { type: 'object', properties: { contentA: { type: 'string', description: 'First signal content' }, contentB: { type: 'string', description: 'Second signal content (optional)' }, timestamp: { type: 'number', description: 'Evaluation time in ms. Defaults to now. Stored and returned with the result.' } }, required: ['contentA'] },
  },
  {
    name: 'list_isotopes',
    description: 'Lists all available isotopes (standard + Blurrn-native). Use the exact name when selecting isotopes for other tools. Isotope names are case-sensitive.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'triangulate_signals',
    description: 'Triangulates 2+ signals and returns isotopic fingerprints plus a full pairwise correlation matrix. Multi-signal analysis to identify the strongest relationships.',
    inputSchema: { type: 'object', properties: { signals: { type: 'array', items: { type: 'object', properties: { content: { type: 'string' }, tdf: { type: 'number' } } }, minItems: 2 }, timestamp: { type: 'number', description: 'Evaluation time in ms. Defaults to now. Stored and returned with the result.' } }, required: ['signals'] },
  },
  {
    name: 'fuse_symbiotic',
    description: 'Fuses 2+ signals using polymorphic isotopic fusion. Unlike simple averaging, this method preserves phase relationships between signals and derives a composite isotope id from the fused embedding.',
    inputSchema: { type: 'object', properties: { partners: { type: 'array', items: { type: 'object', properties: { content: { type: 'string' } } }, minItems: 2 } }, required: ['partners'] },
  },
  {
    name: 'optimize_cascade',
    description: 'Simulates cascade iterations to find efficient deltaPhase values.',
    inputSchema: { type: 'object', properties: { n: { type: 'number', default: 100, description: 'Iteration count (max 5000)' }, deltaPhase: { type: 'number', default: 0.1, description: 'Phase delta' } } },
  },
  {
    name: 'get_phase_coherence',
    description: 'Returns phase coherence of a stored signal. Checks memory first. An unknown id is reconstructed from that id text.',
    inputSchema: { type: 'object', properties: { signalId: { type: 'string', description: 'Signal ID from emit_isotopic_signal' } }, required: ['signalId'] },
  },
  {
    name: 'compute_tptt',
    description: 'Standalone tPTT calculation.',
    inputSchema: { type: 'object', properties: { T_c: { type: 'number', default: 137 }, P_s: { type: 'number', default: 1.0 }, E_t: { type: 'number', default: 0.5 }, delta_t: { type: 'number', default: 1e-6 } } },
  },
  {
    name: 'black_hole_sequence',
    description: 'Standalone BlackHole_Seq calculation.',
    inputSchema: { type: 'object', properties: { voids: { type: 'number', default: 7 }, n: { type: 'number', default: 3 } } },
  },
  {
    name: 'kuramoto_sync',
    description: 'Kuramoto synchronization with push-pull dynamics.',
    inputSchema: { type: 'object', properties: { phases: { type: 'array', items: { type: 'number' }, minItems: 2 }, frequencies: { type: 'array', items: { type: 'number' }, minItems: 2 }, fractalToggle: { type: 'boolean', default: false }, isotope: { type: 'string', default: 'C-12' }, phaseType: { type: 'string', enum: ['push', 'pull'], default: 'push' }, oscillatorIndex: { type: 'number', default: 0 } }, required: ['phases', 'frequencies'] },
  },
  {
    name: 'wave_function',
    description: 'Computes wave amplitude with isotope modulation.',
    inputSchema: { type: 'object', properties: { x: { type: 'number', default: 1.0 }, t: { type: 'number', default: 0.0 }, n: { type: 'number', default: 1 }, isotope: { type: 'string', default: 'C-12' }, lambda: { type: 'number', default: 0.53 }, phaseType: { type: 'string', enum: ['push', 'pull'], default: 'push' } } },
  },
  {
    name: 'harmonic_oscillator',
    description: 'P_o = sin(2pi * 528 * t + pi / PHI). Harmonic oscillator frequency calculation.',
    inputSchema: { type: 'object', properties: { t: { type: 'number', default: 0.0, description: 'Time' } } },
  },
  {
    name: 'validate_tlm',
    description: 'Validates that the Trinitarium ratio (phi) is the exact fraction 5/3.',
    inputSchema: { type: 'object', properties: { phi: { type: 'number', default: PHI, description: 'PHI to validate' } } },
  },
  {
    name: 'evaluate_governance',
    description: 'Full governance pipeline (emit -> cross-correlate -> triangulate -> fuse -> decide).',
    inputSchema: { type: 'object', properties: { proposalId: { type: 'string', minLength: 3, description: 'Proposal identifier' }, proposalText: { type: 'string', minLength: 30, description: 'Full proposal text' }, codeDiff: { type: 'string', description: 'Optional code diff for correlation' }, agentReviews: { type: 'array', items: { type: 'string' }, minItems: 1, description: 'Agent review texts' }, historicalSignalIds: { type: 'array', items: { type: 'string' }, description: 'Past signal IDs for historical coherence' } }, required: ['proposalId', 'proposalText', 'agentReviews'] },
  },
  {
    name: 'govern_with_solar',
    description: '[DEPRECATED — use witness_with_solar] Enhanced governance with real-time solar context from NOAA GOES. Uses the Solar Isotopic Hammer (bag-of-words XOR + Gaussian similarity) for per-proposal resonance scoring. Optionally accepts spectralQuality from NeuralFusion as a 5th resonance dimension. Accepts a raw proposal string OR a structuredDerivativeProposal object (with summary field). persistToChain writes a non-REJECT verdict and returns temporalContainer.containerId. That requires the operator Bearer key or an x402 exact 0.01 USDC payment on Base (PAYMENT-SIGNATURE header or x402Payment). Schema and behavior are unchanged. witness_with_solar is the primary non-gating Ed25519 witness API.',
    inputSchema: { type: 'object', properties: { proposal: { type: 'string', minLength: 10, description: 'Governance proposal text (alternative to structuredProposal)' }, structuredProposal: { type: 'object', description: 'Structured derivative proposal with summary, intent, stateDelta (alternative to proposal string)' }, baseVoteWeight: { type: 'number', default: 1.0, description: 'Base vote weight (0.5-1.5)' }, sharePublicly: { type: 'boolean', default: false, description: 'If true, adds this proposal to the public feed (GET /public_feed)' }, persistToChain: { type: 'boolean', default: false, description: 'When true, persist a non-REJECT verdict and return temporalContainer.containerId. Requires the operator Bearer key or an x402 exact USDC payment on Base (0.01 USDC).' }, x402Payment: { type: 'string', description: 'Base64 x402 v2 PAYMENT-SIGNATURE payload for persistToChain. Exact scheme, eip155:8453, Base USDC, 10000 atomic units (0.01 USDC) to the vortex treasury. Same credential as the PAYMENT-SIGNATURE header.' }, paymentId: { type: 'string', description: 'EIP-3009 nonce of a server-side paid-unfulfilled record. Resume requires this, payer, and the same proposal. A settle tx hash is not a credential.' }, payer: { type: 'string', description: 'Payer (from) bound to that paid-unfulfilled record.' }, spectralQuality: { type: 'number', description: 'Optional NeuralFusion spectral quality (0-1). When provided, used as 5th resonance dimension at 10% weight. Weights rebalance to 0.18/0.18/0.27/0.27/0.10. When absent, 4D formula 0.20/0.20/0.30/0.30 applies.' }, timestamp: { type: 'number', description: 'Evaluation time in ms. Defaults to now, is returned as evaluatedAt, and is the clock mixed into the 7D TDF nonce. The same timestamp reproduces the verdict.' }, dryRun: { type: 'boolean', default: false, description: 'When true, skip the Redis history write. GOVERN_REDIS_WRITE=0 skips that write for every caller. persistToChain is unchanged.' } }, required: [] },
  },
  {
    name: 'witness_with_solar',
    description: 'Witness a canonical action against a NOAA GOES telemetry window. Signs an Ed25519 detached receipt binding sha256(canonical_action), the telemetry window, and the solar snapshot. The solar-stability band (QUIET, MODERATE, ACTIVE, STORM) comes only from Kp, GOES X-ray flare class/flux, proton flux, and IMF Bz. Telemetry is an operator-attested TLS observation of unsigned NOAA SWPC feeds. persistToChain records the receipt for 0.01 USDC (operator key or x402 exact payment) and is not gated by a solar band.',
    inputSchema: {
      type: 'object',
      properties: {
        proposal: { type: 'string', description: 'Action or proposal text (alternative to action or structuredProposal)' },
        action: { type: 'string', description: 'Alias of proposal. Canonical action text when proposal is omitted.' },
        structuredProposal: { type: 'object', description: 'Structured action with summary, intent, and source' },
        telemetryWindow: { type: 'string', description: 'Optional check of the server-derived 5-minute NOAA observation window. Any other value is rejected. The server derives the window from the NOAA observation time.' },
        evaluatedAtMs: { type: 'number', description: 'Evaluation time in ms. Defaults to now and is bound into the receipt.' },
        timestamp: { type: 'number', description: 'Alias of evaluatedAtMs.' },
        persistToChain: { type: 'boolean', default: false, description: 'Record a paid witness entry. Operator Bearer key or x402 exact 0.01 USDC on Base. Not gated by a solar band. HTTP 400 when dryRun is also true, before x402 settlement.' },
        x402Payment: { type: 'string', description: 'Base64 x402 v2 PAYMENT-SIGNATURE payload for persistToChain.' },
        dryRun: { type: 'boolean', default: false, description: 'Sign the receipt without writing the witness log. HTTP 400 when persistToChain is also true; that combination is rejected before x402 settlement.' },
      },
      required: [],
    },
  },
  {
    name: 'call_connected_tool',
    description: 'Universal proxy tool. Dynamically calls any other Dynamo MCP tool by name.',
    inputSchema: { type: 'object', properties: { tool_name: { type: 'string', description: 'Name of the tool to call (e.g. compute_tdf, govern_with_solar)' }, params: { type: 'object', description: 'Tool-specific parameters as a JSON object' } }, required: ['tool_name'] },
  },
  {
    name: 'get_docs',
    description: 'Returns this documentation. Optionally filter by tool name.',
    inputSchema: { type: 'object', properties: { tool: { type: 'string', description: 'Optional tool name to filter docs to a single tool. Omit for full docs.' } } },
  },
  {
    name: 'explain_term',
    description: 'Looks up a term from the Dynamo glossary.',
    inputSchema: { type: 'object', properties: { term: { type: 'string', description: 'Glossary term to explain (case-insensitive). Examples: "TAU", "PHI", "TDF"' } }, required: ['term'] },
  },
  {
    name: 'explain_governance_output',
    description: 'Converts a governance output (from either evaluate_governance or govern_with_solar) into human-readable plain text.',
    inputSchema: { type: 'object', properties: { governanceOutput: { type: 'object', description: 'The JSON output from evaluate_governance or govern_with_solar tool.' } }, required: ['governanceOutput'] },
  },
]

// MCP JSON-RPC helpers
function mcpResult(id: any, result: any) {
  return { jsonrpc: '2.0', id, result }
}

function mcpError(id: any, code: number, message: string, data?: any) {
  return { jsonrpc: '2.0', id, error: { code, message, data } }
}

// Map tool calls to actual handlers
export const TOOL_HANDLERS: Record<string, (args: any) => any> = {
  compute_tdf: (args: any) => {
    const bhsN = boundedExponent(args?.bhs_n, 3)
    if (bhsN === null) throw new ToolInputError(`bhs_n must be an integer from 1 to ${BLACK_HOLE_N_MAX}`)
    try {
      const { tptt, bhs, tdf, s_l, tdfRaw, tdfFingerprint } = computeFullTDF(
        args.T_c ?? 137, args.P_s ?? 1.0, args.E_t ?? 0.5, args.delta_t ?? 1e-6,
        args.voids ?? 7, bhsN,
      )
      return { tdfValue: tdf, tdfRaw, tdfFingerprint, S_L: s_l, tau: TAU, tPTT: tptt, BlackHole_Seq: bhs }
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'invalid TDF' }
    }
  },
  emit_isotopic_signal: (args: any) => emitIsotopic(args),
  cross_correlate: async (args: any) => {
    const clock = readClock(args.timestamp)
    const score = await crossCorrelateFromProposalText(
      args.contentA,
      args.contentB ?? 'reference-signal',
      clock.timestampMs,
    )
    return { ...score, timestamp: clock.timestamp, timestampMs: clock.timestampMs }
  },
  list_isotopes: () => {
    const std = ISOTOPES.map((iso, i) => ({ id: `isotope-${i}`, name: iso.type, factor: iso.factor, type: 'standard' }))
    const blurrn = BLURRN_ISOTOPES.map((iso, i) => ({ id: `blurrn-${i}`, name: iso.type, factor: iso.factor, type: 'blurrn' }))
    return { isotopes: [...std, ...blurrn] }
  },
  triangulate_signals: (args: any) => {
    const clock = readClock(args.timestamp)
    const score = triangulateTexts(args.signals)
    return { ...score, timestamp: clock.timestamp, timestampMs: clock.timestampMs }
  },
  fuse_symbiotic: (args: any) => {
    const fused = fuseTexts(args.partners.map((partner: { content: string }) => partner.content))
    return { fused: true, partnerCount: args.partners.length, fusedEmbedding: fused.fusedEmbedding, fusedIsotopeId: fused.fusedIsotopeId }
  },
  optimize_cascade: (args: any) => {
    const { n, deltaPhase } = args
    const results = Array.from({ length: n }, (_: any, i: number) => ({
      iteration: i, efficiency: Math.min(100, (i / n) * 100 * (1 + Math.sin(i * deltaPhase) * 0.2)),
    }))
    return { iterations: n, finalEfficiency: results[results.length - 1].efficiency, peakEfficiency: Math.max(...results.map((r: any) => r.efficiency)), results }
  },
  get_phase_coherence: (args: any) => {
    if (signalStore.has(args.signalId)) {
      const signal = signalStore.get(args.signalId)!
      const clock = signalClock.get(args.signalId)
      return { signalId: args.signalId, phaseCoherence: signal.getPhaseCoherence(), tdfValue: signal.getTdfValue(), cascadeIndex: signal.getCascadeIndex(), timestamp: clock?.timestamp, timestampMs: clock?.timestampMs, stored: true }
    }
    const derived = new TextDerivedSignal(args.signalId)
    return { signalId: args.signalId, phaseCoherence: derived.phaseCoherence, tdfValue: derived.tdfValue, cascadeIndex: derived.cascadeIndex, stored: false }
  },
  compute_tptt: (args: any) => {
    return { tPTT: tPTT(args.T_c ?? 137, args.P_s ?? 1.0, args.E_t ?? 0.5, args.delta_t ?? 1e-6) }
  },
  black_hole_sequence: (args: any) => {
    const n = boundedExponent(args?.n, 3)
    if (n === null) throw new ToolInputError(`n must be an integer from 1 to ${BLACK_HOLE_N_MAX}`)
    try {
      return { BlackHole_Seq: blackHoleSequence(args?.voids ?? 7, n) }
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'invalid BlackHole_Seq' }
    }
  },
  kuramoto_sync: (args: any) => {
    const allIsotopes = [...ISOTOPES, ...BLURRN_ISOTOPES]
    const isotope = allIsotopes.find((i: any) => i.type === args.isotope) ?? ISOTOPES[0]
    const freqUpdate = kuramoto(args.phases, args.frequencies, args.fractalToggle ?? false, isotope, args.phaseType ?? 'push', args.oscillatorIndex ?? 0)
    const coherence = calculatePhaseCoherence(args.phases)
    return { frequencyUpdate: freqUpdate, phaseCoherence: coherence, oscillatorIndex: args.oscillatorIndex ?? 0, isotopeUsed: isotope.type, phaseType: args.phaseType ?? 'push' }
  },
  wave_function: (args: any) => {
    const allIsotopes = [...ISOTOPES, ...BLURRN_ISOTOPES]
    const isotope = allIsotopes.find((i: any) => i.type === args.isotope) ?? ISOTOPES[0]
    return { amplitude: wave(args.x ?? 1, args.t ?? 0, args.n ?? 1, isotope, args.lambda ?? 0.53, args.phaseType ?? 'push') }
  },
  harmonic_oscillator: (args: any) => {
    return { P_o: harmonicOscillator(args.t ?? 0) }
  },
  validate_tlm: (args: any) => {
    return { valid: validateTLM(args.phi ?? PHI), phi: args.phi ?? PHI, range: { min: PHI, max: PHI } }
  },
  evaluate_governance: async (args: any) => {
    return evaluateGovernance(TOOL_HANDLERS, args)
  },
  govern_with_solar: async (args: any) => {
    if (args?.persistToChain === true) {
      const ctx = persistHttpAuth.getStore()
      const argPayment = typeof args.x402Payment === 'string' ? args.x402Payment : undefined
      const payment = ctx?.payment ?? argPayment
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (ctx?.authorization) headers.authorization = ctx.authorization
      if (payment) headers['payment-signature'] = payment
      const forwarded: Record<string, unknown> = {}
      if (args && typeof args === 'object') {
        for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
          if (key !== 'x402Payment') forwarded[key] = value
        }
      }
      const res = await app.request('/govern_with_solar', {
        method: 'POST',
        headers,
        body: JSON.stringify(forwarded),
      })
      const payload: unknown = await res.json()
      if (res.status !== 200) {
        const error = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : 'Unauthorized'
        const settleTransaction = payload && typeof payload === 'object' && 'settleTransaction' in payload && typeof payload.settleTransaction === 'string'
          ? payload.settleTransaction
          : undefined
        return { success: false, error, status: res.status, ...(settleTransaction ? { settleTransaction } : {}) }
      }
      return payload
    }
    const rawProposal = args?.proposal ?? args?.structuredProposal
    if (!rawProposal) return { error: 'Either proposal (string) or structuredProposal (object with summary) is required.' }

    const structuredInput = isStructuredProposal(rawProposal) ? rawProposal : null
    if (structuredInput && !structuredInput.source) {
      return { error: 'All proposals must identify their source. Set structuredProposal.source to "human", "agent", "ambient", or "system". Agents must declare themselves.' }
    }

    const proposalText = extractProposalText(structuredInput || String(rawProposal))
    if (!proposalText || proposalText.length < 10) return { error: 'Proposal text must be at least 10 characters.' }

    const proposalSource = structuredInput?.source || 'human'
    const baseVoteWeight = Math.max(0.5, Math.min(1.5, Number(args?.baseVoteWeight ?? 1)))
    const sharePublicly = args?.sharePublicly === true
    const sealed = args?.sealed === true
    const spectralQuality = sealed || args?.spectralQuality === undefined ? undefined : Number(args.spectralQuality)
    const sunNeuralEmbedding = sealed ? undefined : (args?.sunNeuralEmbedding !== undefined ? args.sunNeuralEmbedding : await fetchSunNeuralEmbedding())

    const clock = readClock(args?.timestamp)
    const recordHistory = args?.dryRun !== true && args?.recordHistory !== false && process.env.GOVERN_REDIS_WRITE !== '0'
    try {
      return await dynamoSolarGovernance.enhanceGovernanceDecision(proposalText, baseVoteWeight, sharePublicly, spectralQuality, sunNeuralEmbedding, proposalSource, clock.timestampMs, recordHistory, pinnedSolarFrom(args ?? {}), sealed)
    } catch (err) {
      if (err instanceof SolarSnapshotRejected) throw new ToolInputError(err.message)
      throw err
    }
  },
  witness_with_solar: async (args: Record<string, unknown>) => {
    if (args?.persistToChain === true) {
      const ctx = persistHttpAuth.getStore()
      const argPayment = typeof args.x402Payment === 'string' ? args.x402Payment : undefined
      const payment = ctx?.payment ?? argPayment
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (ctx?.authorization) headers.authorization = ctx.authorization
      if (payment) headers['payment-signature'] = payment
      const forwarded: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(args)) {
        if (key !== 'x402Payment') forwarded[key] = value
      }
      const res = await app.request('/witness_with_solar', {
        method: 'POST',
        headers,
        body: JSON.stringify(forwarded),
      })
      const payload: unknown = await res.json()
      if (res.status !== 200) {
        const record = payload && typeof payload === 'object' ? payload as { error?: unknown; code?: unknown } : null
        const error = record && typeof record.error === 'string' ? record.error : 'Witness request failed'
        const code = record && typeof record.code === 'string' ? record.code : undefined
        return { success: false, error, status: res.status, ...(code ? { code } : {}) }
      }
      return payload
    }
    try {
      const result = await createWitness(args ?? {})
      if (args?.dryRun !== true) await recordWitnessEntry(result, false)
      return { success: true, ...result }
    } catch (err) {
      if (err instanceof WitnessInputError) return { success: false, error: err.message, code: err.code }
      if (err instanceof WitnessSigningUnavailable || err instanceof WitnessTelemetryUnavailable) {
        return { success: false, error: err.message }
      }
      throw err
    }
  },
  call_connected_tool: async (args: any) => {
    const toolName = args?.tool_name
    const params = args?.params ?? {}
    if (!toolName) return { error: 'Missing tool_name parameter' }
    const handler = TOOL_HANDLERS[toolName]
    if (!handler) return { error: `Unknown tool: ${toolName}`, available_tools: Object.keys(TOOL_HANDLERS) }
    try {
      const result = await handler(params)
      return { success: true, tool: toolName, result }
    } catch (err: any) {
      if (err instanceof ToolInputError) throw err
      const message = err instanceof Error ? err.message : 'Tool call failed'
      return { success: false, tool: toolName, error: message }
    }
  },
  get_docs: (args: any) => {
    const filterTool = args?.tool
    if (filterTool) {
      const lines = FULL_DOCS.split('\n')
      const filtered: string[] = []
      let inSection = false
      for (const line of lines) {
        if (line.startsWith('### ') && line.toLowerCase().includes(filterTool.toLowerCase())) {
          inSection = true
          filtered.push(line)
          continue
        }
        if (line.startsWith('### ') && inSection) {
          inSection = false
        }
        if (inSection) filtered.push(line)
      }
      if (filtered.length > 0) {
        return { docs: filtered.join('\n'), tool: filterTool, toolCount: 1 }
      }
      return { docs: `No documentation found for tool "${filterTool}". Use get_docs without parameters to see all tools.`, tool: filterTool, toolCount: 0 }
    }
    return { docs: FULL_DOCS, toolCount: Object.keys(TOOL_HANDLERS).length }
  },
  explain_term: (args: any) => {
    const raw = args?.term
    if (!raw) return { error: 'Missing term parameter', available_terms: Object.keys(GLOSSARY).sort() }
    const termKey = raw.trim().toLowerCase()
    const keyMatch = Object.keys(GLOSSARY).find(k => k.toLowerCase() === termKey)
    let match = keyMatch ? GLOSSARY[keyMatch] : undefined
    if (!match) match = Object.values(GLOSSARY).find(v => v.term.toLowerCase().includes(termKey))
    if (!match) {
      const available = Object.keys(GLOSSARY).sort()
      return { error: `Unknown term "${raw}". Available terms: ${available.join(', ')}`, available_terms: available }
    }
    return {
      term: match.term,
      short: match.short,
      long: match.long,
      formula: match.formula ?? null,
      example: match.example ?? null,
    }
  },
  explain_governance_output: (args: any) => {
    const output = args?.governanceOutput
    if (!output || typeof output !== 'object') {
      return { error: 'Missing or invalid governanceOutput. Provide the JSON output from evaluate_governance or govern_with_solar.' }
    }
    const lines: string[] = []
    const rec = output.recommendation ?? output.finalRecommendation ?? 'unknown'
    const conf = output.confidence ?? output.confidenceAdjustment ?? null
    const weight = output.voteWeight ?? output.adjustedVoteWeight ?? null
    const reason = output.reasoning ?? null
    const solarCtx = output.solarContext ?? null

    lines.push(`Recommendation: ${rec}`)
    if (conf !== null) {
      const confPct = typeof conf === 'number' && conf <= 1 ? `${(conf * 100).toFixed(0)}%` : conf
      lines.push(`Confidence: ${confPct}`)
    }
    if (weight !== null) {
      lines.push(`Vote weight: ${typeof weight === 'number' ? weight.toFixed(3) : weight}`)
    }
    if (reason) {
      lines.push(`Reasoning: ${reason}`)
    }

    const normalizedRec = rec.replace(/ /g, '_')
    if (normalizedRec === 'PASS') {
      lines.push('This proposal PASSED governance. The recommendation is to approve and proceed.')
    } else if (normalizedRec === 'REJECT') {
      lines.push('This proposal was REJECTED by governance. The recommendation is to decline and revisit.')
    } else if (normalizedRec === 'NEEDS_REVISION') {
      lines.push('This proposal NEEDS_REVISION. The recommendation is to revise based on the reasoning provided and resubmit.')
    }

    if (solarCtx) {
      lines.push('')
      lines.push('Solar context:')
      lines.push(`  Activity level: ${solarCtx.solarActivityLevel ?? 'unknown'}`)
      if (solarCtx.solarActivityModifier !== undefined) {
        const mod = solarCtx.solarActivityModifier
        const sign = mod >= 0 ? '+' : ''
        lines.push(`  Solar modifier: ${sign}${mod.toFixed(3)} (${mod >= 0 ? 'boosts' : 'reduces'} confidence and weight)`)
      }
      if (solarCtx.recommendation) lines.push(`  Solar advice: ${solarCtx.recommendation}`)
      if (output.finalRecommendation && output.finalRecommendation !== rec) {
        lines.push(`  Final recommendation (with solar): ${output.finalRecommendation}`)
      }
    }
    return { explanation: lines.join('\n') }
  },
}

// Auto-generate GET documentation for all tools
function buildToolDocs(tool: any) {
  const params: Record<string, any> = {}
  const schema = tool.inputSchema?.properties || {}
  const required = tool.inputSchema?.required || []

  for (const [key, val] of Object.entries(schema as Record<string, any>)) {
    params[key] = {
      type: val.type,
      required: required.includes(key),
      default: val.default,
      description: val.description,
      ...(val.enum ? { enum: val.enum } : {}),
      ...(val.minItems ? { minItems: val.minItems } : {}),
    }
  }

  return {
    name: tool.name,
    description: tool.description,
    method: 'POST',
    url: `https://mcp-production-80e2.up.railway.app/${tool.name}`,
    parameters: params,
    note: 'Send parameters as JSON body with Content-Type: application/json',
  }
}

// Add GET docs for all tools that don't have custom GET handlers
const toolsNeedingDocs = [
  'emit_isotopic_signal',
  'cross_correlate',
  'triangulate_signals',
  'fuse_symbiotic',
  'optimize_cascade',
  'get_phase_coherence',
  'kuramoto_sync',
  'wave_function',
  'evaluate_governance',
]

for (const toolName of toolsNeedingDocs) {
  const toolDef = TOOL_DEFINITIONS.find((t: any) => t.name === toolName)
  if (toolDef) {
    app.get(`/${toolName}`, (c: Context) => c.json(buildToolDocs(toolDef)))
  }
}

// ===== Governance Layer =====
app.route('/', createGovernanceRouter(TOOL_HANDLERS))

app.get('/govern_with_solar', (c: Context) => {
  return c.json({
    name: 'govern_with_solar',
    deprecated: true,
    successor: '/witness_with_solar',
    description: '[DEPRECATED — use witness_with_solar] Legacy solar verdict endpoint. Still live and backward-compatible. New callers should POST /witness_with_solar, read GET /.well-known/witness-keys.json, and check receipts with POST /verify. Enhanced governance with real-time solar context from NOAA GOES. Uses the Solar Isotopic Hammer (bag-of-words XOR + Gaussian similarity) for per-proposal resonance scoring. Accepts a raw proposal string OR a structured derivative proposal.',
    method: 'POST',
    url: 'https://mcp-production-80e2.up.railway.app/govern_with_solar',
    parameters: {
      proposal: { type: 'string', required: false, minLength: 10, description: 'Governance proposal text (alternative to structuredProposal)' },
      structuredProposal: { type: 'object', required: false, description: 'Structured derivative proposal with summary, intent, stateDelta' },
      baseVoteWeight: { type: 'number', required: false, default: 1.0, min: 0.5, max: 1.5, description: 'Base vote weight (0.5-1.5)' },
      sharePublicly: { type: 'boolean', required: false, default: false, description: 'If true, adds this proposal to the public feed (GET /public_feed)' },
      persistToChain: { type: 'boolean', required: false, default: false, description: 'Persist a non-REJECT verdict and return temporalContainer.containerId. Operator Bearer MCP_WRITE_API_KEY, or x402 exact USDC on Base capped at 0.01 USDC (PAYMENT-SIGNATURE or x402Payment).' },
      x402Payment: { type: 'string', required: false, description: 'Base64 x402 v2 exact payment. eip155:8453, Base USDC 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913, amount 10000 (0.01 USDC) to the vortex treasury. Alternative to the PAYMENT-SIGNATURE header.' },
      paymentId: { type: 'string', required: false, description: 'EIP-3009 nonce of a paid-unfulfilled record. Finish that persist with payer and the same proposal. A caller-supplied settle tx hash is refused.' },
      payer: { type: 'string', required: false, description: 'Payer address bound to the paid-unfulfilled record.' },
      spectralQuality: { type: 'number', required: false, description: 'Optional NeuralFusion spectral quality (0-1). When provided, used as 5th resonance dimension at 10% weight. Weights rebalance to 0.18/0.18/0.27/0.27/0.10. When absent, 4D formula 0.20/0.20/0.30/0.30 applies.' },
    },
    when_to_use: [
      'Legacy callers that still need a PASS / NEEDS_REVISION / REJECT verdict',
      'Existing govern_with_solar integrations during the deprecation window',
    ],
    prefer: 'POST /witness_with_solar is the primary non-gating Ed25519 witness. GET /.well-known/witness-keys.json publishes keys. POST /verify checks a receipt.',
    when_to_use_evaluate_governance_instead: [
      'Purely technical or low-level protocol decisions',
      'When you want to exclude external modifiers',
    ],
    solar_behavior: {
      quiet: 'Slight stability boost',
      moderate: 'Neutral (no adjustment)',
      active: 'Mild reduction in vote weight',
      storm: 'Significant reduction in vote weight + [SOLAR STORM WARNING]',
    },
    decision_logic_note: 'Prefer using the numeric confidenceAdjustment for decision-making rather than switching on solarActivityLevel string. The numeric adjustment is the direct governance pipeline output and is more robust if finer-grained solar levels are added later. Use solarActivityLevel and recommendation for logging and transparency.',
    outputs: ['originalRecommendation', 'solarContext', 'adjustedVoteWeight', 'finalRecommendation', 'confidenceAdjustment', 'spectralQuality', 'neuralContextUsed'],
    example: {
      request: '{"proposal":"Deploy new solar observatory","baseVoteWeight":1.0,"spectralQuality":0.82}',
      response: {
        success: true,
        originalRecommendation: 'Deploy new solar observatory',
        solarContext: {
          solarActivityLevel: 'storm',
          solarActivityModifier: -0.15,
          recommendation: 'Solar storm detected - recommend delayed or weighted decisions',
        },
        adjustedVoteWeight: 0.85,
        finalRecommendation: 'Deploy new solar observatory [SOLAR STORM WARNING]',
        confidenceAdjustment: -0.15,
        spectralQuality: 0.82,
        neuralContextUsed: true,
      },
    },
  })
})

app.post('/govern_with_solar/paid-unfulfilled', async (c: Context) => {
  const auth = authorizeWrite(c.req.header('authorization'))
  if (!auth.ok) {
    const status = 'status' in auth ? auth.status : 401
    const error = 'error' in auth ? auth.error : 'Unauthorized'
    return c.json({ success: false, error }, status)
  }
  const body: unknown = await c.req.json().catch(() => null)
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : null
  const proposalHash = record && typeof record.proposal === 'string'
    ? hashProposalText(record.proposal)
    : record && typeof record.proposalHash === 'string' ? record.proposalHash : ''
  const seeded = await seedPaidUnfulfilled({
    settleTransaction: record && typeof record.settleTransaction === 'string' ? record.settleTransaction : '',
    payer: record && typeof record.payer === 'string' ? record.payer : '',
    paymentId: record && typeof record.paymentId === 'string' ? record.paymentId : '',
    proposalHash,
  })
  if (!seeded.ok) {
    const status = 'status' in seeded ? seeded.status : 400
    const error = 'error' in seeded ? seeded.error : 'Invalid paid-unfulfilled seed'
    return c.json({ success: false, error }, status)
  }
  return c.json({ success: true, paymentId: seeded.paymentId, proposalHash: seeded.proposalHash })
})

app.post('/govern_with_solar', async (c: Context) => {
  c.header('Deprecation', 'true')
  c.header('Link', '</witness_with_solar>; rel="successor-version"')
  const body = await c.req.json()
  const persistToChain = body.persistToChain === true && (body.nearReceipt == null)
  const rawProposal = body.proposal ?? body.structuredProposal
  if (!rawProposal || (typeof rawProposal === 'string' && !rawProposal.trim())) {
    return c.json({ success: false, error: 'proposal or structuredProposal required' }, 400)
  }

  // Source identification: agents MUST declare themselves via structuredProposal.source
  const structuredInput = isStructuredProposal(body.structuredProposal) ? body.structuredProposal : null
  if (typeof rawProposal !== 'string' && structuredInput && !structuredInput.source) {
    return c.json({
      success: false,
      error: 'All proposals must identify their source. Set structuredProposal.source to "human", "agent", "ambient", or "system". Agents must declare themselves.',
    }, 400)
  }

  const proposalText = extractProposalText(structuredInput || String(rawProposal))
  if (!proposalText || !proposalText.trim()) {
    return c.json({ success: false, error: 'proposal text cannot be empty' }, 400)
  }
  const proposalSource = structuredInput?.source || 'human'
  let governedProposal = proposalText
  let receiptRequest: NearReceiptRequest | null = null
  if (process.env.VITEST !== 'true' && !publicGovernWindow.take(Date.now(), PUBLIC_GOVERN_PER_MINUTE)) {
    return c.json({ success: false, error: 'Rate-limited' }, 429)
  }
  if (body.nearReceipt != null) {
    const auth = authorizeBearer(c.req.header('authorization'), process.env.DYNAMO_RECEIPT_KEY)
    if (auth === 'missing') return c.json({ success: false, error: 'Receipt key is not configured' }, 503)
    if (auth === 'unauthorized') return c.json({ success: false, error: 'Unauthorized' }, 401)
    if (!receiptWriteWindow.take(Date.now(), RECEIPT_PER_MINUTE)) {
      return c.json({ success: false, error: 'Rate-limited' }, 429)
    }
    try {
      receiptRequest = readNearReceipt(body.nearReceipt)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'bad nearReceipt'
      return c.json({ success: false, error: message }, 400)
    }
    if (!receiptRequest) return c.json({ success: false, error: 'nearReceipt is required' }, 400)
    governedProposal = judgedProposal(receiptRequest.repo, receiptRequest.report)
    if (governedProposal.trim().length < 10) {
      return c.json({ success: false, error: 'proposal text cannot be empty' }, 400)
    }
  }
  // Auth comes after validation so a 400 does not start the persist cooldown.
  // The registry has no public apiKey/DID verify, so agents pay x402 exact USDC on Base.
  let persistSigningKey: string | null = null
  let x402Payment: ExactPayment | null = null
  let resumeById: { paymentId: string; payer: string } | null = null
  if (persistToChain || body.nearReceipt != null) {
    let pinnedForChain: ReturnType<typeof pinnedSolarFrom>
    try {
      pinnedForChain = pinnedSolarFrom(body)
    } catch (err) {
      if (err instanceof SolarSnapshotRejected) return c.json({ success: false, error: err.message }, 400)
      throw err
    }
    if (pinnedForChain) {
      return c.json({ success: false, error: 'pinned solar snapshots are verify-only and cannot be written on chain' }, 400)
    }
  }
  if (persistToChain) {
    const headerPayment = c.req.header('payment-signature') ?? c.req.header('x-payment')
    const bodyPayment = typeof body.x402Payment === 'string' ? body.x402Payment : undefined
    const payment = headerPayment && headerPayment.trim() !== '' ? headerPayment.trim() : bodyPayment
    const grant = await authorizePersist({
      authorizationHeader: c.req.header('authorization'),
      payment,
    })
    if (grant.ok && grant.via === 'x402') x402Payment = grant.payment
    if (!grant.ok) {
      const status = 'status' in grant ? grant.status : 401
      const error = 'error' in grant ? grant.error : 'Unauthorized'
      const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : ''
      const payer = typeof body.payer === 'string' ? body.payer.trim() : ''
      if (status === 402 && paymentId !== '' && payer !== '') {
        resumeById = { paymentId, payer }
      } else if (status === 402 && typeof body.settleTransaction === 'string') {
        return c.json({ success: false, error: 'Unauthorized' }, 401)
      } else if (status === 402) {
        const challenge = paymentRequiredChallenge(`${HAMMER}/govern_with_solar`, error)
        c.header('PAYMENT-REQUIRED', encodePaymentRequiredHeader(challenge))
        return c.json({ success: false, ...challenge }, 402)
      } else if (status === 401) {
        return c.json({ success: false, error, accepts: [exactUsdcRequirements()] }, 401)
      } else {
        return c.json({ success: false, error }, status as ContentfulStatusCode)
      }
    }
    persistSigningKey = readVortexSigningKey()
    if (!persistSigningKey) {
      return c.json({ success: false, error: 'Vortex signing key is not configured' }, 503)
    }
    if (resumeById) {
      const openResume = await readPaidUnfulfilled(resumeById.paymentId)
      const resumeHash = hashProposalText(proposalText)
      const resumeMatches = openResume
        && openResume.state === 'open'
        && openResume.payer.toLowerCase() === resumeById.payer.toLowerCase()
        && openResume.nonce.toLowerCase() === resumeById.paymentId.toLowerCase()
        && openResume.proposalHash.toLowerCase() === resumeHash.toLowerCase()
      if (!resumeMatches) return c.json({ success: false, error: 'Unauthorized' }, 401)
    }
    const priorSave = await replayChainSave(proposalText)
    if (priorSave) {
      if (resumeById) {
        const claimed = await claimPaidUnfulfilled({
          paymentId: resumeById.paymentId,
          payer: resumeById.payer,
          nonce: resumeById.paymentId,
          proposalHash: hashProposalText(proposalText),
        })
        if (!claimed) return c.json({ success: false, error: 'Unauthorized' }, 401)
      }
      return c.json(priorSave)
    }
  }
  const sealed = body.sealed === true
  const spectralQuality = sealed || body.spectralQuality === undefined ? undefined : Number(body.spectralQuality)
  const sunNeuralEmbedding = sealed ? undefined : (body.sunNeuralEmbedding !== undefined ? body.sunNeuralEmbedding : await fetchSunNeuralEmbedding())
  let clock
  try {
    clock = readClock(body.timestamp)
  } catch (err) {
    return c.json({ success: false, error: err instanceof Error ? err.message : 'invalid timestamp' }, 400)
  }
  const recordHistory = body.dryRun !== true && body.recordHistory !== false && process.env.GOVERN_REDIS_WRITE !== '0'
  let result
  try {
    result = await dynamoSolarGovernance.enhanceGovernanceDecision(governedProposal, body.baseVoteWeight ?? 1.0, body.sharePublicly === true, spectralQuality, sunNeuralEmbedding, proposalSource, clock.timestampMs, recordHistory, pinnedSolarFrom(body), sealed)
  } catch (err) {
    if (err instanceof SolarSnapshotRejected) {
      return c.json({ success: false, error: err.message }, 400)
    }
    throw err
  }

  if ((receiptRequest || persistToChain) && result.verifyOnly) {
    return c.json({ success: false, error: 'pinned solar snapshots are verify-only and cannot be written on chain' }, 400)
  }
  if (receiptRequest) {
    const recommendation = result.recommendation
    if (recommendation !== 'PASS' && recommendation !== 'NEEDS_REVISION' && recommendation !== 'REJECT') {
      return c.json({ success: false, error: 'Dynamo returned no verdict' }, 502)
    }
    if (typeof result.resonanceScore !== 'number' || typeof result.evaluatedAt !== 'string' || !result.evaluatedAt) {
      return c.json({ success: false, error: 'Dynamo verdict is missing a field' }, 502)
    }
    const resonanceScore = JSON.stringify(result.resonanceScore)
    if (recommendation !== 'PASS') {
      return c.json({
        success: true,
        recommendation,
        resonanceScore: result.resonanceScore,
        evaluatedAt: result.evaluatedAt,
        proposal: governedProposal,
      })
    }
    const prepared = await prepareRegistryStore(result, governedProposal)
    const citation = prepared.citation
    const stored = storedResult(receiptRequest.repo, receiptRequest.report, recommendation, citation)
    if (stored.proposal !== governedProposal) {
      return c.json({ success: false, error: 'proposal does not match the report' }, 500)
    }
    try {
      const txHash = await sendRegistryStore(prepared, {
        mailbox: receiptRequest.mailbox,
        jobId: receiptRequest.jobId,
        result: stored.result,
        proposal: governedProposal,
      })
      return c.json({
        success: true,
        recommendation,
        resonanceScore: result.resonanceScore,
        evaluatedAt: result.evaluatedAt,
        proposal: governedProposal,
        citation,
        result: stored.result,
        nearReceipt: { txHash },
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'receipt store failed'
      return c.json({ success: false, error: message }, 502)
    }
  }

  if (persistToChain) {
    // Cooldown is checked after governance so the response still includes the result.
    // It starts only once the verdict is allowed to persist, so a 400 or a REJECT does not consume it.
    const retryAfterSeconds = persistCooldownRemaining()
    if (retryAfterSeconds > 0) {
      return c.json({
        success: true,
        ...result,
        temporalContainer: {
          onChainError: `Rate-limited. Try again in ${retryAfterSeconds}s (${PERSIST_COOLDOWN_MS / 1000}s cooldown).`,
        },
      })
    }

    // Resonance gate: only persist non-REJECT verdicts
    const verdict = result.recommendation || result.fullBox7DVerdict
    if (verdict === 'REJECT') {
      return c.json({
        success: true,
        ...result,
        temporalContainer: {
          onChainError: 'Proposal rejected — cannot persist to chain.',
        },
      })
    }
    // Preconditions before any settlement: signing key, facilitator, then gas.
    // An underfunded signer must not reach settleExactPayment.
    persistSigningKey = readVortexSigningKey()
    if (!persistSigningKey) {
      return c.json({ success: false, error: 'Vortex signing key is not configured' }, 503)
    }
    const proposalHash = hashProposalText(proposalText)
    const paidAttempt = x402Payment !== null || resumeById !== null
    if (x402Payment) {
      const existingPaid = await readPaidUnfulfilled(x402Payment.authorization.nonce)
      if (!existingPaid) {
        const configError = facilitatorConfigError()
        if (configError) return c.json({ success: false, error: configError }, 503)
      }
    }
    let chainPrevious = latestContainerHash
    try {
      chainPrevious = await chainPreviousForNewContainer(latestContainerHash)
    } catch {
      // The send reads the head again. A failed read here keeps the Redis head
      // so the route can still reach the chain call; prepareChainStore relinks
      // when the registry answers.
      chainPrevious = latestContainerHash
    }
    if (paidAttempt) {
      const sourceForQuote = determineSource(isStructuredProposal(body.structuredProposal) ? body.structuredProposal : String(rawProposal))
      const quoted = governanceToContainer(result, proposalText, sourceForQuote, chainPrevious)
      if (!(await deployerCanPayStoreGas(quoted))) {
        return c.json({ success: false, error: 'deployer gas balance too low' }, 503)
      }
    }
    const acquired = acquirePersistCooldown()
    const retryAfterSecondsHeld = cooldownDenial(acquired)
    if (retryAfterSecondsHeld !== null) {
      return c.json({
        success: true,
        ...result,
        temporalContainer: {
          onChainError: `Rate-limited. Try again in ${retryAfterSecondsHeld}s (${PERSIST_COOLDOWN_MS / 1000}s cooldown).`,
        },
      })
    }
    const acquiredAt = 'acquiredAt' in acquired ? acquired.acquiredAt : Date.now()
    let settleTransaction: `0x${string}` | undefined
    let claimedResume = false
    const resumePaymentId = x402Payment ? x402Payment.authorization.nonce : resumeById?.paymentId
    const paidChainFailed = async (): Promise<Response> => {
      if (claimedResume && resumePaymentId) await reopenPaidUnfulfilled(resumePaymentId, proposalHash)
      else if (x402Payment && settleTransaction) await notePaidUnfulfilled(x402Payment, proposalHash, settleTransaction)
      releasePersistCooldown(acquiredAt)
      return c.json({ error: 'Chain persist failed', settleTransaction }, 502)
    }
    if (x402Payment) {
      const existingPaid = await readPaidUnfulfilled(x402Payment.authorization.nonce)
      if (existingPaid) {
        const claimed = await claimPaidUnfulfilled({
          paymentId: x402Payment.authorization.nonce,
          payer: x402Payment.authorization.from,
          nonce: x402Payment.authorization.nonce,
          proposalHash,
        })
        if (!claimed) {
          releasePersistCooldown(acquiredAt)
          return c.json({ success: false, error: 'Unauthorized' }, 401)
        }
        settleTransaction = claimed
        claimedResume = true
      }
    }
    if (resumeById && !claimedResume) {
      const claimed = await claimPaidUnfulfilled({
        paymentId: resumeById.paymentId,
        payer: resumeById.payer,
        nonce: resumeById.paymentId,
        proposalHash,
      })
      if (!claimed) {
        releasePersistCooldown(acquiredAt)
        return c.json({ success: false, error: 'Unauthorized' }, 401)
      }
      settleTransaction = claimed
      claimedResume = true
    }
    if (x402Payment && !claimedResume) {
      const settled = await settleExactPayment(x402Payment)
      if (!settled.ok) {
        releasePersistCooldown(acquiredAt)
        const status = 'status' in settled ? settled.status : 401
        const error = 'error' in settled ? settled.error : 'Unauthorized'
        return c.json({ success: false, error }, status)
      }
      settleTransaction = 'transaction' in settled && typeof settled.transaction === 'string' ? settled.transaction : undefined
    }
    const claim = await claimChainSave(proposalText)
    if (claim !== 'claimed') {
      const waited = await replayChainSave(proposalText)
      if (waited) {
        if (x402Payment) notePaymentFulfilled(x402Payment)
        return c.json(waited)
      }
      if (x402Payment || claimedResume) return paidChainFailed()
      return c.json({
        success: true,
        ...result,
        onChainError: 'Chain persist failed',
      })
    }
    const source = determineSource(isStructuredProposal(body.structuredProposal) ? body.structuredProposal : String(rawProposal))
    const draft = governanceToContainer(result, proposalText, source, chainPrevious)
    let persisted: { txHash: string; container: ContainerVortex }
    try {
      persisted = await getChainExecutor().persistGovernedContainer(draft)
      await finishChainSave(proposalText, persisted.txHash)
    } catch (err) {
      await releaseChainSave(proposalText)
      const cause = persistFailureCause(err)
      process.stderr.write(`[govern] persist failed: ${cause}\n`)
      if (x402Payment || claimedResume) return paidChainFailed()
      const failedExpiresAt = Math.floor(Date.now() / 1000) + MINT_SIGNATURE_TTL_SECONDS
      return c.json({
        success: true,
        ...result,
        temporalContainer: {
          containerId: draft.containerId,
          containerHash: draft.containerHash,
          vortexSignature: signVortex(
            draft.containerHash,
            draft.containerId,
            VORTEX_TREASURY,
            failedExpiresAt,
            persistSigningKey,
          ),
          signatureRecipient: VORTEX_TREASURY,
          signatureExpiresAt: failedExpiresAt,
          source: draft.source,
          timestamp: draft.timestamp,
        },
        onChainError: 'Chain persist failed',
      })
    }

    const container = persisted.container
    const signatureExpiresAt = Math.floor(Date.now() / 1000) + MINT_SIGNATURE_TTL_SECONDS
    const vortexSignature = signVortex(
      container.containerHash,
      container.containerId,
      VORTEX_TREASURY,
      signatureExpiresAt,
      persistSigningKey,
    )
    containerStore.push(container)
    latestContainerHash = container.containerHash
    temporalManifold.addFromContainer(container, proposalText)
    ;(async () => {
      try {
        const client = await getRedisClient()
        if (client) {
          const origin = containerOriginHashField(container.containerId, 'real')
          // The container is on the registry now, so /vortex/statuses must say inRegistry.
          await client.multi()
            .lpush(REDIS_CONTAINER_KEY, JSON.stringify(container))
            .ltrim(REDIS_CONTAINER_KEY, 0, MAX_REDIS_CONTAINERS - 1)
            .hset(origin.key, origin.field, origin.value)
            .sadd(REDIS_VORTEX_KEY_REGISTERED, container.containerId.toLowerCase())
            .exec()
        }
      } catch { /* Redis unavailable */ }
    })()

    if (x402Payment) notePaymentFulfilled(x402Payment)
    void autoMintVortex(container, proposalText)

    return c.json({
      success: true,
      ...result,
      temporalContainer: {
        containerId: container.containerId,
        containerHash: container.containerHash,
        vortexSignature,
        signatureRecipient: VORTEX_TREASURY,
        signatureExpiresAt,
        source: container.source,
        timestamp: container.timestamp,
        onChainTx: persisted.txHash,
        explorerUrl: `https://basescan.org/tx/${persisted.txHash}`,
      },
    })
  }

  // Feed non-persisted governance result into Temporal Manifold
  temporalManifold.addPoint({
    timestamp: Date.now(),
    proposalHash: temporalManifoldProposalHash(proposalText),
    source: proposalSource,
    solarActivity: result.solarContext?.solarActivityLevel ?? 'quiet',
    resonance7D: result.fullBox7DComposite ?? 0.5,
    phaseAlignment: result.phaseAlignment ?? 0.5,
    vortexAlignment: result.vortexAlignment ?? 0.5,
    synchronization: result.synchronization ?? 0.5,
    gematriaResonance: result.gematriaResonance ?? 0.5,
    tmoScore: result.trinitariumMoralScore ?? 0.5,
    verdict: result.recommendation ?? result.fullBox7DVerdict ?? 'NEEDS_REVISION',
  }, proposalText)

  return c.json({ success: true, ...result })
})

app.get('/public_feed', (c: Context) => {
  return c.json({ success: true, entries: getPublicFeed() })
})

app.get('/containers', async (c: Context) => {
  const offset = parseInt(c.req.query('offset') || '0', 10)
  const limit = Math.min(parseInt(c.req.query('limit') || '50', 10), 100)
  const page = containerStore.slice(offset, offset + limit)

  // Fetch proposal text from Temporal Manifold
  const points = temporalManifold.getAllPoints()
  const proposalMap = new Map<string, string>()
  for (const point of points) {
    if (point.proposalHash && point.summary) {
      proposalMap.set(point.proposalHash, point.summary)
    }
  }

  // Add proposalText to containers
  const containersWithText = page.map(container => ({
    ...container,
    proposalText: proposalMap.get(container.proposalHash) || undefined
  }))

  return c.json({ success: true, containers: containersWithText, total: containerStore.length, offset, limit })
})

app.get('/containers/:id', (c: Context) => {
  const id = c.req.param('id')
  const container = containerStore.find(v => v.containerId === id)
  if (!container) return c.json({ success: false, error: 'Container not found' }, 404)
  return c.json({ success: true, container })
})

app.get('/ambient/status', (c: Context) => {
  return c.json({
    success: true,
    isRunning: ambientField.isRunning,
    totalVortices: ambientField.totalVortices,
    momentum: ambientField.getFieldMomentum(),
  })
})

// ── Temporal Manifold API ──

app.post('/manifold/sample-now', async (c: Context) => {
  try {
    await ambientField.forceTick()
    return c.json({ success: true, message: 'Ambient field tick forced' })
  } catch (e) {
    return c.json({ success: false, error: String(e) }, 500)
  }
})

app.get('/manifold/status', (c: Context) => {
  return c.json({
    success: true,
    ...temporalManifold.getStatus(),
  })
})

app.get('/manifold/trend', (c: Context) => {
  const hours = Math.min(parseInt(c.req.query('hours') || '24', 10) || 24, 720)
  const trend = temporalManifold.getFieldTrend(hours * 60 * 60 * 1000)
  return c.json({ success: true, trend })
})

app.get('/manifold/resonance-at', (c: Context) => {
  const ts = parseInt(c.req.query('timestamp') || '', 10)
  if (!ts) return c.json({ success: false, error: 'timestamp (ms) required' }, 400)
  const query = temporalManifold.interpolateAt(ts)
  return c.json({ success: true, query })
})

app.get('/manifold/strongest', (c: Context) => {
  const minRes = parseFloat(c.req.query('minResonance') || '0.75')
  const limit = Math.min(parseInt(c.req.query('limit') || '10', 10), 50)
  const points = temporalManifold.getStrongestMoments(minRes, limit)
  return c.json({ success: true, points, count: points.length })
})

app.get('/manifold/axioms', (c: Context) => {
  const minRes = parseFloat(c.req.query('minResonance') || '0.80')
  const minOcc = Math.max(1, parseInt(c.req.query('minOccurrences') || '3', 10))
  const axioms = temporalManifold.getAxioms(minRes, minOcc)
  return c.json({ success: true, axioms, count: axioms.length })
})

app.get('/manifold/ambient-activity', (c: Context) => {
  const limit = Math.min(parseInt(c.req.query('limit') || '20', 10), 100)
  const activity = ambientField.getRecentActivity(limit)
  return c.json({ success: true, activity, count: activity.length })
})

app.get('/manifold/points', (c: Context) => {
  const limit = Math.min(parseInt(c.req.query('limit') || '100', 10), 1000)
  const points = temporalManifold.getAllPoints().slice(-limit)
  return c.json({ success: true, points, count: points.length, total: temporalManifold.getPointCount() })
})

app.get('/history', async (c: Context) => {
  const n = Math.min(parseInt(c.req.query('n') || '100', 10) || 100, 1000)
  const entries = await getHistory(n)
  return c.json({ success: true, entries, count: entries.length })
})

app.get('/history/stats', async (c: Context) => {
  const stats = await getHistoryStats()
  return c.json({ success: true, ...stats })
})

app.get('/history/backup', async (c: Context) => {
  const client = await getRedisClient()
  if (!client) return c.json({ success: false, error: 'Redis unavailable' }, 503)
  try {
    return await historyBackupResponse(client)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backup failed'
    return c.json({ success: false, error: message }, 503)
  }
})

app.post('/history/archive/migrate', async (c: Context) => {
  const auth = authorizeWrite(c.req.header('authorization'))
  if (!auth.ok) {
    const status = 'status' in auth ? auth.status : 401
    const error = 'error' in auth ? auth.error : 'Unauthorized'
    return c.json({ success: false, error }, status)
  }
  const client = await getRedisClient()
  if (!client) return c.json({ success: false, error: 'Redis unavailable' }, 503)
  const body: unknown = await c.req.json().catch(() => null)
  const result = await historyMigrateResponse(client, body)
  return c.json(result.body, result.status as ContentfulStatusCode)
})

app.get('/call_connected_tool', (c: Context) => {
  return c.json({
    name: 'call_connected_tool',
    description: 'Universal proxy tool. Dynamically calls any other Dynamo MCP tool by name. Useful for meta-orchestration and dynamic tool routing.',
    method: 'POST',
    url: 'https://mcp-production-80e2.up.railway.app/call_connected_tool',
    parameters: {
      tool_name: { type: 'string', required: true, description: 'Name of the tool to call (e.g. compute_tdf, govern_with_solar)' },
      params: { type: 'object', required: false, default: {}, description: 'Tool-specific parameters passed directly to the target tool' },
    },
    outputs: ['success', 'tool', 'result (or error)'],
    use_case: 'Meta-orchestration — call tool X based on the output of tool Y.',
    example: {
      request: '{"tool_name":"govern_with_solar","params":{"proposal":"Deploy new observatory","baseVoteWeight":1.0}}',
      response: {
        success: true,
        tool: 'govern_with_solar',
        result: { /* ... tool result ... */ },
      },
    },
    available_tools: Object.keys(TOOL_HANDLERS),
  })
})

app.post('/call_connected_tool', async (c: Context) => {
  return persistHttpAuth.run(persistAuthFrom(c), async () => {
    const body = await c.req.json()
    const toolName = body.tool_name
    const params = body.params ?? {}
    if (!toolName) return c.json({ error: 'Missing tool_name parameter' }, 400)
    const handler = TOOL_HANDLERS[toolName]
    if (!handler) return c.json({ error: `Unknown tool: ${toolName}`, available_tools: Object.keys(TOOL_HANDLERS) }, 404)
    try {
      const result = await handler(params)
      return c.json({ success: true, tool: toolName, result })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Tool call failed'
      const status = err instanceof ToolInputError ? 400 : 500
      return c.json({ success: false, error: message }, status)
    }
  })
})

export default app
export { app, TOOL_DEFINITIONS }

// ===== Documentation Tools =====

app.get('/get_docs', (c: Context) => {
  const tool = c.req.query('tool')
  if (tool) {
    const lines = FULL_DOCS.split('\n')
    const filtered: string[] = []
    let inSection = false
    for (const line of lines) {
      if (line.startsWith('### ') && line.toLowerCase().includes(tool.toLowerCase())) {
        inSection = true
        filtered.push(line)
        continue
      }
      if (line.startsWith('### ') && inSection) inSection = false
      if (inSection) filtered.push(line)
    }
    if (filtered.length > 0) {
      return c.json({ success: true, docs: filtered.join('\n'), tool, toolCount: 1 })
    }
    return c.json({ success: true, docs: FULL_DOCS, toolCount: Object.keys(TOOL_HANDLERS).length })
  }
  return c.json({ success: true, docs: FULL_DOCS, toolCount: Object.keys(TOOL_HANDLERS).length })
})

app.post('/get_docs', async (c: Context) => {
  const body = await c.req.json().catch(() => ({}))
  const tool = body?.tool
  if (tool) {
    const lines = FULL_DOCS.split('\n')
    const filtered: string[] = []
    let inSection = false
    for (const line of lines) {
      if (line.startsWith('### ') && line.toLowerCase().includes(tool.toLowerCase())) {
        inSection = true
        filtered.push(line)
        continue
      }
      if (line.startsWith('### ') && inSection) inSection = false
      if (inSection) filtered.push(line)
    }
    if (filtered.length > 0) {
      return c.json({ success: true, docs: filtered.join('\n'), tool, toolCount: 1 })
    }
    return c.json({ success: true, docs: `No documentation found for tool "${tool}". Use get_docs without parameters to see all tools.`, tool, toolCount: 0 })
  }
  return c.json({ success: true, docs: FULL_DOCS, toolCount: Object.keys(TOOL_HANDLERS).length })
})

app.get('/explain_term', (c: Context) => {
  const raw = c.req.query('term')
  if (!raw) {
    return c.json({ success: true, available_terms: Object.keys(GLOSSARY).sort(), note: 'Use ?term=<name> to look up a term' })
  }
  const termKey = raw.trim().toLowerCase()
  const match = GLOSSARY[termKey] ?? Object.values(GLOSSARY).find(v => v.term.toLowerCase().includes(termKey))
  if (!match) {
    return c.json({ success: false, error: `Unknown term "${raw}". Available terms: ${Object.keys(GLOSSARY).sort().join(', ')}` })
  }
  return c.json({ success: true, term: match.term, short: match.short, long: match.long, formula: match.formula ?? null, example: match.example ?? null })
})

app.post('/explain_term', async (c: Context) => {
  const body = await c.req.json().catch(() => ({}))
  const raw = body?.term
  if (!raw) {
    return c.json({ success: false, error: 'Missing term parameter', available_terms: Object.keys(GLOSSARY).sort() })
  }
  const termKey = raw.trim().toLowerCase()
  const keyMatch = Object.keys(GLOSSARY).find(k => k.toLowerCase() === termKey)
  let match = keyMatch ? GLOSSARY[keyMatch] : undefined
  if (!match) match = Object.values(GLOSSARY).find(v => v.term.toLowerCase().includes(termKey))
  if (!match) {
    const available = Object.keys(GLOSSARY).sort()
    return c.json({ success: false, error: `Unknown term "${raw}". Available terms: ${available.join(', ')}`, available_terms: available })
  }
  return c.json({ success: true, term: match.term, short: match.short, long: match.long, formula: match.formula ?? null, example: match.example ?? null })
})

app.get('/explain_governance_output', (c: Context) => {
  return c.json({
    name: 'explain_governance_output',
    description: 'Converts a governance output (from either evaluate_governance or govern_with_solar) into human-readable plain text. Decodes the recommendation (PASS/REJECT/NEEDS_REVISION), confidence, vote weight, reasoning, and solar context.',
    method: 'POST',
    parameters: {
      governanceOutput: { type: 'object', required: true, description: 'The JSON output from evaluate_governance or govern_with_solar' },
    },
    outputs: ['explanation (human-readable analysis of the governance decision)'],
    example: {
      request: '{"governanceOutput":{"recommendation":"PASS","confidence":0.85,"voteWeight":1.0,"reasoning":"Strong alignment"}}',
      response: {
        success: true,
        explanation: 'Recommendation: PASS\nConfidence: 85%\nVote weight: 1.000\nReasoning: Strong alignment\nThis proposal PASSED governance. The recommendation is to approve and proceed.',
      },
    },
  })
})

app.post('/explain_governance_output', async (c: Context) => {
  const body = await c.req.json().catch(() => ({}))
  const output = body?.governanceOutput
  if (!output || typeof output !== 'object') {
    return c.json({ success: false, error: 'Missing or invalid governanceOutput. Provide the JSON output from evaluate_governance or govern_with_solar.' })
  }
  const lines: string[] = []
  const rec = output.recommendation ?? output.finalRecommendation ?? 'unknown'
  const conf = output.confidence ?? output.confidenceAdjustment ?? null
  const weight = output.voteWeight ?? output.adjustedVoteWeight ?? null
  const reason = output.reasoning ?? null
  const solarCtx = output.solarContext ?? null

  lines.push(`Recommendation: ${rec}`)
  if (conf !== null) {
    const confPct = typeof conf === 'number' && conf <= 1 ? `${(conf * 100).toFixed(0)}%` : String(conf)
    lines.push(`Confidence: ${confPct}`)
  }
  if (weight !== null) {
    lines.push(`Vote weight: ${typeof weight === 'number' ? weight.toFixed(3) : weight}`)
  }
  if (reason) lines.push(`Reasoning: ${reason}`)

  const normalizedRec = rec.replace(/ /g, '_')
  if (normalizedRec === 'PASS') lines.push('This proposal PASSED governance. The recommendation is to approve and proceed.')
  else if (normalizedRec === 'REJECT') lines.push('This proposal was REJECTED by governance. The recommendation is to decline and revisit.')
  else if (normalizedRec === 'NEEDS_REVISION') lines.push('This proposal NEEDS_REVISION. The recommendation is to revise based on the reasoning provided and resubmit.')

  if (solarCtx) {
    lines.push('')
    lines.push('Solar context:')
    lines.push(`  Activity level: ${solarCtx.solarActivityLevel ?? 'unknown'}`)
    if (solarCtx.solarActivityModifier !== undefined) {
      const mod = solarCtx.solarActivityModifier
      const sign = mod >= 0 ? '+' : ''
      lines.push(`  Solar modifier: ${sign}${mod.toFixed(3)} (${mod >= 0 ? 'boosts' : 'reduces'} confidence and weight)`)
    }
    if (solarCtx.recommendation) lines.push(`  Solar advice: ${solarCtx.recommendation}`)
    if (output.finalRecommendation && output.finalRecommendation !== rec) {
      lines.push(`  Final recommendation (with solar): ${output.finalRecommendation}`)
    }
  }

  return c.json({ success: true, explanation: lines.join('\n') })
})

// ===== GET /docs — Full documentation page =====
app.get('/docs', (c: Context) => {
  return c.json({ success: true, docs: FULL_DOCS, toolCount: Object.keys(TOOL_HANDLERS).length, glossaryTerms: Object.keys(GLOSSARY).length })
})

// Debug endpoint to test MCP tool handler directly
app.get('/debug-govern', async (c: Context) => {
  try {
    const handler = TOOL_HANDLERS['govern_with_solar']
    if (!handler) return c.json({ error: 'handler not found' })
    const result = await handler({ proposal: 'Debug test', baseVoteWeight: 1.0 })
    return c.json({ success: true, result, handlerType: typeof handler })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})



async function handleMCPMessage(sessionId: string, msg: any): Promise<any> {
  const { jsonrpc, id, method, params } = msg || {}
  if (jsonrpc !== '2.0' || id === undefined) return null // notifications are ignored

  try {
    switch (method) {
      case 'initialize':
        return mcpResult(id, {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'blurrn-mcp', version: '4.8.0' },
        })
      case 'ping':
        return mcpResult(id, {})
      case 'tools/list':
        return mcpResult(id, { tools: TOOL_DEFINITIONS })
      case 'tools/call': {
        const { name, arguments: args } = params || {}
        if (!name) return mcpError(id, -32602, 'Missing tool name')
        const handler = TOOL_HANDLERS[name]
        if (!handler) return mcpError(id, -32601, `Unknown tool: ${name}`)
        const result = await handler(args ?? {})
        return mcpResult(id, { content: [{ type: 'text', text: JSON.stringify(result) }] })
      }
      default:
        return mcpError(id, -32601, `Method not found: ${method}`)
    }
  } catch (err: any) {
    if (err instanceof ToolInputError) return mcpError(id, -32602, err.message)
    return mcpError(id, -32603, 'Internal error', err instanceof Error ? err.message : 'Internal error')
  }
}

// Session registry — decouples session validity from active SSE subscriber
const activeSessions = new Map<string, true>()

// SSE session store — uses Redis Pub/Sub (production) or in-memory EventEmitter (dev/test)
app.get('/sse', (c: Context) => {
  const sessionId = crypto.randomUUID()
  const channel = `session:${sessionId}`
  activeSessions.set(sessionId, true)

  const cleanup = () => {
    activeSessions.delete(sessionId)
    unsub().catch(() => {})
  }
  c.req.raw.signal.addEventListener('abort', cleanup)

  let unsub: () => Promise<void> = () => Promise.resolve()

  return streamSSE(c, async (stream) => {
    // Subscribe before endpoint event to avoid race
    unsub = await subscribe(channel, async (raw: string) => {
      try {
        await stream.writeSSE({ data: raw })
      } catch {
        cleanup()
      }
    })

    await stream.writeSSE({
      event: 'endpoint',
      data: `/messages?sessionId=${sessionId}`,
    })

    await new Promise<void>((resolve) => {
      c.req.raw.signal.addEventListener('abort', () => {
        resolve()
      })
    })
  })
})

app.post('/messages', async (c: Context) => {
  const sessionId = c.req.query('sessionId')
  if (!sessionId) {
    return c.json({ error: 'Missing session ID — include ?sessionId= in URL' }, 400)
  }

  return persistHttpAuth.run(persistAuthFrom(c), async () => {
    const body = await c.req.json()
    const result = await handleMCPMessage(sessionId, body)
    if (result) {
      await publish(`session:${sessionId}`, JSON.stringify(result))
    }
    return c.json({ ok: true })
  })
})

// ---------- Vortex Token endpoints ----------

function buildVortexTokenClient() {
  const account = privateKeyToAccount(getPrivateKey())
  const walletClient = createWalletClient({
    account,
    chain: baseMainnet,
    transport: buildFallbackTransport(),
  })
  const publicClient = createPublicClient({
    chain: baseMainnet,
    transport: buildReadTransport(),
  })
  return { walletClient, publicClient, account }
}

let cachedVortexClient: ReturnType<typeof buildVortexTokenClient> | null = null

function getVortexTokenClient() {
  if (cachedVortexClient) return cachedVortexClient
  cachedVortexClient = buildVortexTokenClient()
  return cachedVortexClient
}

app.get('/vortex/info', async (c: Context) => {
  try {
    const abi = (await import('./lib/abi/VortexTokenV41.json', { with: { type: 'json' } })).default as any[]
    const { publicClient } = getVortexTokenClient()
    const [totalSupply, totalDonations, treasury] = await Promise.all([
      readContractView(publicClient, { address: VORTEX_TOKEN_ADDRESS, abi, functionName: 'totalSupply' }).then(asBigint),
      readContractView(publicClient, { address: VORTEX_TOKEN_ADDRESS, abi, functionName: 'totalDonations' }).then(asBigint),
      readContractView(publicClient, { address: VORTEX_TOKEN_ADDRESS, abi, functionName: 'treasury' }).then(asAddress),
    ])
    return c.json({
      success: true,
      tokenAddress: VORTEX_TOKEN_ADDRESS,
      registryAddress: CONTRACT_ADDRESS,
      totalSupply: totalSupply.toString(),
      totalDonations: totalDonations.toString(),
      treasury,
      explorerUrl: `https://basescan.org/address/${VORTEX_TOKEN_ADDRESS}`,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

app.get('/vortex/container/:containerId', async (c: Context) => {
  try {
    const containerId = c.req.param('containerId') as `0x${string}`
    const abi = (await import('./lib/abi/VortexTokenV41.json', { with: { type: 'json' } })).default as any[]
    const registryAbi = (await import('./lib/abi/TemporalContainerRegistry.json', { with: { type: 'json' } })).default as any[]
    const { publicClient } = getVortexTokenClient()

    // Check Redis cache first
    let hasToken = false
    let tokenId: bigint | null = null
    try {
      const client = await getRedisClient()
      if (client) {
        const cached = await client.hget(REDIS_VORTEX_KEY_MINT, containerId.toLowerCase()).catch(() => null) as string | null
        if (cached) {
          hasToken = true
          tokenId = BigInt(cached)
        }
      }
    } catch { /* Redis optional */ }

    if (!hasToken) {
      const tid = await readContractView(publicClient, {
        address: VORTEX_TOKEN_ADDRESS, abi,
        functionName: 'tokenByContainerId',
        args: [containerId],
      }).then(asBigint).catch(() => 0n)
      hasToken = tid !== 0n
      tokenId = hasToken ? tid : null
      // Write back to Redis so /vortex/statuses stays in sync
      if (hasToken) {
        try {
          const client = await getRedisClient()
          if (client) await client.hset(REDIS_VORTEX_KEY_MINT, containerId.toLowerCase(), tid.toString())
        } catch { /* best effort */ }
      }
    }

    // Always fetch container data from registry (needed for UI even if token exists)
    let containerData: Record<string, any> | null = null
    try {
      const registryClient = createPublicClient({ chain: baseMainnet, transport: buildReadTransport() })
      const container = asOnChainContainer(await readContractView(registryClient, {
        address: CONTRACT_ADDRESS,
        abi: registryAbi,
        functionName: 'getContainer',
        args: [containerId],
      }))
      containerData = {
        containerId,
        timestamp: Number(container.timestamp),
        verdict: container.resonanceProfile.verdict,
        fullBox7DComposite: container.resonanceProfile.fullBox7DComposite.toString(),
        trinitariumMoralScore: container.moralOverlay.trinitariumMoralScore.toString(),
        moralTension: container.moralOverlay.moralNumerologicalTension,
        source: container.source,
      }
    } catch { /* container might not exist in this registry */ }

    return c.json({
      success: true,
      containerId,
      hasToken,
      tokenId: hasToken ? tokenId!.toString() : null,
      containerData,
      mintFunction: 'mintForDonation',
      contractAddress: VORTEX_TOKEN_ADDRESS,
      vortexUrl: hasToken ? `https://basescan.org/token/${VORTEX_TOKEN_ADDRESS}?a=${tokenId!.toString()}` : null,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

const friendlyMintError = (err: any): string => {
  const msg = err?.message || err?.cause?.message || ''
  if (msg.includes('replacement transaction underpriced'))
    return 'Already processing a mint — please wait a moment and try again.'
  if (msg.includes('nonce too low') || msg.includes('Nonce too low'))
    return 'Nonce conflict — please try again.'
  if (msg.includes('insufficient funds'))
    return 'MCP wallet gas funds depleted — contact admin.'
  if (msg.includes('execution reverted'))
    return 'Contract rejected the transaction (may already be minted).'
  if (msg.includes('SocketError') || msg.includes('other side closed') || msg.includes('fetch failed'))
    return 'Connection interrupted — please try again.'
  return msg
}

app.post('/vortex/persist', async (c: Context) => {
  const auth = authorizeWrite(c.req.header('authorization'))
  const denied = rejectedWrite(auth)
  if (denied) return c.json({ success: false, error: denied.error }, denied.status)
  try {
    const { containerId } = await c.req.json() as { containerId: string }
    if (!containerId) return c.json({ success: false, error: 'containerId required' }, 400)

    const stored = containerStore.find(entry => entry.containerId.toLowerCase() === containerId.toLowerCase())
    if (!stored) return c.json({ success: false, error: 'Container not found in MCP store' }, 404)

    const persisted = await getChainExecutor().persistStoredContainer(stored)
    const linked = persisted.container
    const storedIndex = containerStore.findIndex(entry => entry.containerId.toLowerCase() === linked.containerId.toLowerCase())
    if (storedIndex >= 0) containerStore[storedIndex] = linked
    else containerStore.push(linked)
    latestContainerHash = linked.containerHash

    try {
      const client = await getRedisClient()
      if (client) {
        const origin = containerOriginHashField(linked.containerId, 'real')
        await client.multi()
          .lpush(REDIS_CONTAINER_KEY, JSON.stringify(linked))
          .ltrim(REDIS_CONTAINER_KEY, 0, MAX_REDIS_CONTAINERS - 1)
          .hset(origin.key, origin.field, origin.value)
          .sadd(REDIS_VORTEX_KEY_REGISTERED, linked.containerId.toLowerCase())
          .exec()
      }
    } catch { /* best effort */ }

    return c.json({
      success: true,
      txHash: persisted.txHash,
      containerId: linked.containerId,
      containerHash: linked.containerHash,
      explorerUrl: `https://basescan.org/tx/${persisted.txHash}`,
    })
  } catch (err: any) {
    const msg = friendlyMintError(err)
    return c.json({ success: false, error: msg || 'Persist failed' }, 500)
  }
})

type DurableMintState = 'pending' | 'expired' | 'failed' | 'landed' | 'dropped'

interface DurableMint {
  txHash: string
  containerId: string
  containerHash: string
  recipient: string
  nonce: number
  expiresAt: number
  state: DurableMintState
}

type PendingJudgment = 'pending' | 'expired' | 'landed' | 'failed' | 'dropped'

const MINT_GUARD_UNAVAILABLE = 'Mint guard store is unavailable'

function durableField(containerHash: string): string {
  return containerHash.toLowerCase()
}

function parseDurableMint(raw: string): DurableMint | null {
  try {
    const parsed = JSON.parse(raw) as Partial<DurableMint>
    if (!parsed || typeof parsed.txHash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(parsed.txHash)) return null
    if (typeof parsed.containerId !== 'string' || typeof parsed.containerHash !== 'string') return null
    if (typeof parsed.recipient !== 'string') return null
    if (typeof parsed.nonce !== 'number' || !Number.isFinite(parsed.nonce)) return null
    if (typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) return null
    const state: DurableMintState = parsed.state === 'failed' || parsed.state === 'landed' || parsed.state === 'expired' || parsed.state === 'dropped' ? parsed.state : 'pending'
    return {
      txHash: parsed.txHash,
      containerId: parsed.containerId,
      containerHash: parsed.containerHash,
      recipient: parsed.recipient,
      nonce: parsed.nonce,
      expiresAt: parsed.expiresAt,
      state,
    }
  } catch {
    return null
  }
}

type DurableWrite = 'insert' | 'same' | 'replace-failed'

async function saveDurableMint(record: DurableMint, mode: DurableWrite = 'same'): Promise<boolean> {
  const client = await getRedisClient()
  if (!client) return false
  const wrote = await client.eval(
    DURABLE_WRITE_LUA,
    1,
    MINT_PENDING_KEY,
    durableField(record.containerHash),
    mode,
    JSON.stringify(record),
    record.txHash,
  )
  return Number(wrote) === 1
}

async function loadDurableMint(containerHash: string): Promise<DurableMint | null> {
  const client = await getRedisClient()
  if (!client) return null
  const raw = await client.hget(MINT_PENDING_KEY, durableField(containerHash))
  if (typeof raw !== 'string' || raw.length === 0) return null
  return parseDurableMint(raw)
}

async function redisAddressCount(recipient: string): Promise<number | null> {
  const client = await getRedisClient()
  if (!client) return null
  const raw = await client.get(MINT_CAP_PREFIX + recipient.toLowerCase())
  if (typeof raw !== 'string' || raw.length === 0) return 0
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

async function reserveDurableCap(containerId: string, recipient: string): Promise<'reserved' | 'capped' | 'unavailable'> {
  const client = await getRedisClient()
  if (!client) return 'unavailable'
  const counted = await client.eval(
    CAP_RESERVE_LUA,
    2,
    MINT_CAP_PREFIX + recipient.toLowerCase(),
    MINT_CAP_HOLD_PREFIX + containerId.toLowerCase(),
    String(MINT_ADDRESS_CAP_WINDOW_MS),
    String(MINT_ADDRESS_CAP),
    recipient.toLowerCase(),
  )
  if (Number(counted) < 0) return 'capped'
  reserveAddressCap(containerId, recipient)
  return 'reserved'
}

async function ensureDurableCap(containerId: string, recipient: string): Promise<void> {
  ensureLandedCap(containerId, recipient)
  const client = await getRedisClient()
  if (!client) return
  await client.eval(
    CAP_ENSURE_LUA,
    2,
    MINT_CAP_PREFIX + recipient.toLowerCase(),
    MINT_CAP_HOLD_PREFIX + containerId.toLowerCase(),
    String(MINT_ADDRESS_CAP_WINDOW_MS),
    recipient.toLowerCase(),
  )
}

async function releaseDurableCap(containerId: string): Promise<void> {
  releaseAddressCap(containerId)
  const client = await getRedisClient()
  if (!client) return
  await client.eval(
    CAP_RELEASE_LUA,
    1,
    MINT_CAP_HOLD_PREFIX + containerId.toLowerCase(),
    MINT_CAP_PREFIX,
  )
}

async function claimMintSend(containerHash: string): Promise<string | null> {
  const client = await getRedisClient()
  if (!client) return null
  const token = drainLockToken()
  const claimed = await client.set(
    MINT_SEND_PREFIX + durableField(containerHash),
    token,
    'PX',
    PENDING_MINT_TTL_MS,
    'NX',
  )
  return claimed === 'OK' ? token : null
}

async function releaseMintSend(containerHash: string, token: string): Promise<void> {
  if (token === 'local') return
  const client = await getRedisClient()
  if (!client) return
  await client.eval(RELEASE_LOCK_LUA, 1, MINT_SEND_PREFIX + durableField(containerHash), token)
}

async function clearMintSend(containerHash: string): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  await client.del(MINT_SEND_PREFIX + durableField(containerHash))
}

type MintTokenRead = { tokenId: string | null } | { error: string }

async function readMintToken(containerId: string, containerHash: string): Promise<MintTokenRead> {
  try {
    const tokenId = await getChainExecutor().existingMint(containerId, containerHash)
    return { tokenId }
  } catch (err: unknown) {
    return { error: friendlyMintError(err) }
  }
}

async function landSavedMint(record: DurableMint, containerId: string, containerHash: string): Promise<void> {
  record.state = 'landed'
  await saveDurableMint(record, 'same')
  await ensureDurableCap(containerId, record.recipient)
  confirmPendingMint(containerId)
  rememberMintedContainers([containerId, containerHash])
}

async function rememberSubmittedMint(
  record: DurableMint,
  mode: DurableWrite,
): Promise<void> {
  await saveDurableMint(record, mode)
  replacePendingMint(record.containerId, record.txHash, record.recipient)
}

function pendingMintRecord(input: {
  txHash: string
  containerId: string
  containerHash: string
  recipient: string
  nonce: number
  expiresAt?: number
  state?: DurableMintState
}): DurableMint {
  return {
    txHash: input.txHash,
    containerId: input.containerId,
    containerHash: input.containerHash,
    recipient: input.recipient.toLowerCase(),
    nonce: input.nonce,
    expiresAt: input.expiresAt ?? Date.now() + PENDING_MINT_TTL_MS,
    state: input.state ?? 'pending',
  }
}

async function pruneDurableMints(now = Date.now()): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  const all = await client.hgetall(MINT_PENDING_KEY) as Record<string, string>
  for (const [field, raw] of Object.entries(all ?? {})) {
    const record = typeof raw === 'string' ? parseDurableMint(raw) : null
    if (!record) {
      await client.hdel(MINT_PENDING_KEY, field)
      continue
    }
    if ((record.state === 'landed' || record.state === 'failed') && record.expiresAt <= now) {
      await client.hdel(MINT_PENDING_KEY, field)
    }
  }
}

/**
 * Receipt first, then the sender's confirmed nonce. Expiry alone is not a drop:
 * the transaction can still land, so the caller must not release the cap or
 * submit another mint until a revert or a nonce move proves this hash is dead.
 */
async function judgeDurableMint(record: DurableMint, now = Date.now()): Promise<PendingJudgment> {
  if (record.state === 'landed') return 'landed'
  const receipt = await getChainExecutor().mintReceipt(record.txHash)
  if (receipt === 'success') return 'landed'
  if (receipt === 'reverted') return 'failed'
  if (record.state === 'dropped') return 'dropped'
  const nonce = await getChainExecutor().senderNonce()
  if (nonce > record.nonce) return 'dropped'
  if (record.state === 'failed') return 'failed'
  if (now >= record.expiresAt) return 'expired'
  return 'pending'
}

/** Receipt, then nonce. A nonce move with no receipt is dropped and keeps the cap slot. */
async function releaseIfProvenDead(record: DurableMint): Promise<'landed' | 'expired' | 'failed' | 'dropped'> {
  const receipt = await getChainExecutor().mintReceipt(record.txHash)
  if (receipt === 'success') {
    await landSavedMint(record, record.containerId, record.containerHash)
    await clearMintSend(record.containerHash)
    return 'landed'
  }
  if (record.state === 'failed' || receipt === 'reverted') {
    record.state = 'failed'
    await saveDurableMint(record, 'same')
    await releaseDurableCap(record.containerId)
    await clearMintSend(record.containerHash)
    return 'failed'
  }
  const nonce = await getChainExecutor().senderNonce()
  if (nonce <= record.nonce) {
    record.state = 'expired'
    await saveDurableMint(record, 'same')
    return 'expired'
  }
  return 'dropped'
}

function jsonMintWaiting(c: Context, txHash: string): Response {
  return c.json({
    success: false,
    pending: true,
    error: 'Mint transaction is pending',
    txHash,
    explorerUrl: `https://basescan.org/tx/${txHash}`,
  }, 202)
}

function jsonMintTaken(c: Context, tokenId: string | null, txHash: string): Response {
  return c.json({ success: false, error: 'Container already has a vortex token', tokenId, txHash }, 409)
}

function jsonMintDropped(c: Context, txHash: string): Response {
  return c.json({
    success: false,
    status: 'dropped',
    error: 'Mint transaction dropped',
    txHash,
    explorerUrl: `https://basescan.org/tx/${txHash}`,
  }, 409)
}

function jsonMintGuardDown(c: Context): Response {
  return c.json({ success: false, error: MINT_GUARD_UNAVAILABLE }, 503)
}

function vortexSignatureRejection(
  c: Context,
  containerHash: string,
  containerId: string,
  to: string,
  expiresAt: number,
  signature: string,
): Response | null {
  const signingKey = readVortexSigningKey()
  if (!signingKey) return c.json({ success: false, error: 'Vortex signing key is not configured' }, 503)
  try {
    const verdict = verifyVortexSignature(containerHash, containerId, to, expiresAt, signature, signingKey)
    const signatureFailure = rejectedSignature(verdict)
    if (!signatureFailure) return null
    const error = signatureFailure === 'expired' ? 'Vortex signature expired' : 'Invalid vortex signature'
    return c.json({ success: false, error }, 401)
  } catch {
    return c.json({ success: false, error: 'Invalid vortex signature' }, 401)
  }
}

interface MintDeadLetterInput {
  proposal: string
  containerHash: string
  oldHash: string
  reason: string
  nonce?: number
}

function deadLetterIdentity(row: { containerHash?: string; oldHash?: string; nonce?: number }): string {
  const hash = typeof row.containerHash === 'string' ? row.containerHash.toLowerCase() : ''
  const old = typeof row.oldHash === 'string' ? row.oldHash.toLowerCase() : ''
  if (/^0x[0-9a-f]{64}$/.test(old)) return `${hash}|${old}`
  return `${hash}|nonce:${row.nonce ?? ''}`
}

/** One letter per containerHash and old hash. A second writer, including the drain, does not append again. */
async function recordMintDeadLetter(input: MintDeadLetterInput): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  const identity = deadLetterIdentity(input)
  const existing = await client.lrange(MINT_BACKLOG_DEAD_KEY, 0, -1) as string[]
  for (const row of existing ?? []) {
    try {
      const parsed = JSON.parse(row) as { containerHash?: string; oldHash?: string; nonce?: number }
      if (deadLetterIdentity(parsed) === identity) return
    } catch { /* skip a malformed letter */ }
  }
  const record = JSON.stringify({
    proposal: input.proposal,
    containerHash: input.containerHash,
    oldHash: input.oldHash,
    reason: input.reason,
    timestamp: new Date().toISOString(),
    ...(input.nonce !== undefined ? { nonce: input.nonce } : {}),
  })
  await client.rpush(MINT_BACKLOG_DEAD_KEY, record)
  await client.ltrim(MINT_BACKLOG_DEAD_KEY, -MINT_BACKLOG_DEAD_CAP, -1)
}

async function proposalTextForHash(containerHash: string): Promise<string> {
  const client = await getRedisClient()
  if (!client) return ''
  const rows = await client.lrange(MINT_BACKLOG_KEY, 0, -1) as string[]
  const want = containerHash.toLowerCase()
  for (const row of rows ?? []) {
    try {
      const parsed = JSON.parse(row) as { containerHash?: string; proposalText?: string }
      if (parsed.containerHash?.toLowerCase() === want && typeof parsed.proposalText === 'string' && parsed.proposalText.trim()) {
        return parsed.proposalText
      }
    } catch { /* skip */ }
  }
  return ''
}

async function realProposal(containerHash: string, proposal: string): Promise<string> {
  if (proposal.trim() && !isBytes32(proposal)) return proposal
  const found = await proposalTextForHash(containerHash)
  return found || proposal
}

/** One letter on the transition into dropped. A later read of the same hash does not write again. */
async function noteDroppedMint(record: DurableMint, proposal: string): Promise<void> {
  if (record.state !== 'dropped') {
    record.state = 'dropped'
    await saveDurableMint(record, 'same')
  }
  await recordMintDeadLetter({
    proposal: await realProposal(record.containerHash, proposal),
    containerHash: record.containerHash,
    oldHash: record.txHash,
    reason: 'dropped',
  })
}

interface PreSendMint {
  containerId: string
  containerHash: string
  recipient: string
  deployer: string
  nonce: number
  proposal: string
}

function parsePreSend(raw: string): PreSendMint | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PreSendMint>
    if (!parsed || typeof parsed.containerId !== 'string' || typeof parsed.containerHash !== 'string') return null
    if (typeof parsed.recipient !== 'string' || typeof parsed.deployer !== 'string') return null
    if (typeof parsed.nonce !== 'number' || !Number.isFinite(parsed.nonce)) return null
    return {
      containerId: parsed.containerId,
      containerHash: parsed.containerHash,
      recipient: parsed.recipient,
      deployer: parsed.deployer,
      nonce: parsed.nonce,
      proposal: typeof parsed.proposal === 'string' ? parsed.proposal : '',
    }
  } catch {
    return null
  }
}

async function savePreSend(record: PreSendMint): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  await client.hset(MINT_PRESEND_KEY, durableField(record.containerHash), JSON.stringify(record))
}

async function loadPreSend(containerHash: string): Promise<PreSendMint | null> {
  const client = await getRedisClient()
  if (!client) return null
  const raw = await client.hget(MINT_PRESEND_KEY, durableField(containerHash))
  if (typeof raw !== 'string' || raw.length === 0) return null
  return parsePreSend(raw)
}

async function clearPreSend(containerHash: string): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  await client.hdel(MINT_PRESEND_KEY, durableField(containerHash))
}

type PreSendRecovery = 'absent' | 'adopted' | 'unresolved'

/**
 * A leftover pre-send row may have been broadcast. It is dead-lettered once and never sent again, whatever the nonce says.
 * The row and the cap slot stay. findTxByNonce adoption works only with the test stub; a live node returns null.
 */
async function recoverPreSend(containerHash: string): Promise<PreSendRecovery> {
  const pre = await loadPreSend(containerHash)
  if (!pre) return 'absent'
  const hash = await getChainExecutor().findTxByNonce(pre.nonce)
  if (hash && /^0x[0-9a-fA-F]{64}$/.test(hash)) {
    await saveDurableMint(pendingMintRecord({
      txHash: hash,
      containerId: pre.containerId,
      containerHash: pre.containerHash,
      recipient: pre.recipient,
      nonce: pre.nonce,
    }), 'insert')
    await clearPreSend(containerHash)
    return 'adopted'
  }
  await letterPreSend(pre)
  return 'unresolved'
}

async function letterPreSend(pre: PreSendMint): Promise<void> {
  await recordMintDeadLetter({
    proposal: await realProposal(pre.containerHash, pre.proposal || pre.containerHash),
    containerHash: pre.containerHash,
    oldHash: '',
    reason: 'possibly-sent',
    nonce: pre.nonce,
  })
}

function jsonMintAccepted(c: Context, containerId: string, to: string, tokenId: string, txHash: string): Response {
  return c.json({
    success: true,
    tokenAddress: VORTEX_TOKEN_ADDRESS,
    containerId,
    to,
    tokenId,
    txHash,
    explorerUrl: `https://basescan.org/tx/${txHash}`,
  })
}

/** The original hash is already on chain. Do not mint again. A missing receipt does not mark this hash landed. */
async function durableMintConflict(
  c: Context,
  record: DurableMint,
  containerId: string,
  containerHash: string,
): Promise<Response | null> {
  const found = await readMintToken(containerId, containerHash)
  if ('error' in found) {
    process.stderr.write(String(`[mint] ${found.error}`) + '\n')
    return c.json({ success: false, error: found.error, txHash: record.txHash }, 500)
  }
  let receipt: 'success' | 'reverted' | 'missing' = 'missing'
  try {
    receipt = await getChainExecutor().mintReceipt(record.txHash)
  } catch (err: unknown) {
    const msg = friendlyMintError(err)
    process.stderr.write(String(`[mint] ${msg}`) + '\n')
    return c.json({ success: false, error: msg, txHash: record.txHash }, 500)
  }
  if (!found.tokenId && receipt !== 'success') return null
  if (receipt !== 'success') return jsonMintTaken(c, found.tokenId, record.txHash)
  await landSavedMint(record, containerId, containerHash)
  if (found.tokenId) await storeVortexStatusInRedis(containerId, found.tokenId)
  return jsonMintTaken(c, found.tokenId, record.txHash)
}

/**
 * Shared pending observation for the first submit and every later retry.
 * A visible token confirms the original hash. No token keeps the 202.
 */
async function resolvePendingObservation(
  c: Context,
  containerId: string,
  containerHash: string,
  to: string,
  txHash: string,
  recipient: string,
): Promise<Response> {
  const found = await readMintToken(containerId, containerHash)
  if ('error' in found) {
    process.stderr.write(String(`[mint] ${found.error}`) + '\n')
    return c.json({ success: false, pending: true, error: found.error, txHash }, 500)
  }
  const tokenId = found.tokenId
  if (!tokenId) return jsonMintWaiting(c, txHash)
  const durable = await loadDurableMint(containerHash)
  if (durable) await landSavedMint(durable, containerId, containerHash)
  else {
    confirmPendingMint(containerId)
    rememberMintedContainers([containerId, containerHash])
  }
  await storeVortexStatusInRedis(containerId, tokenId)
  if (recipient !== to.toLowerCase()) return jsonMintTaken(c, tokenId, txHash)
  return jsonMintAccepted(c, containerId, to, tokenId, txHash)
}

// A timed-out mint stays pending in Redis, keyed by containerHash. The retry returns the original txHash.
async function jsonMintPending(
  c: Context,
  containerId: string,
  containerHash: string,
  to: string,
  expiresAt: number,
  signature: string,
): Promise<Response | null> {
  const record = await loadDurableMint(containerHash)
  if (record?.state === 'landed') return jsonMintTaken(c, null, record.txHash)
  const memory = readPendingMint(containerId)
  if (!record && !memory) return null
  const signingKey = readVortexSigningKey()
  if (!signingKey) return c.json({ success: false, error: 'Vortex signing key is not configured' }, 503)
  let verdict: { ok: true } | { ok: false; reason: 'invalid' | 'expired' }
  try {
    verdict = verifyVortexSignature(containerHash, containerId, to, expiresAt, signature, signingKey)
  } catch {
    return c.json({ success: false, error: 'Invalid vortex signature' }, 401)
  }
  const signatureFailure = rejectedSignature(verdict)
  if (signatureFailure) {
    const error = signatureFailure === 'expired' ? 'Vortex signature expired' : 'Invalid vortex signature'
    return c.json({ success: false, error }, 401)
  }
  if (record) {
    let judgment: PendingJudgment
    try {
      judgment = await judgeDurableMint(record)
    } catch (err: unknown) {
      const msg = friendlyMintError(err)
      process.stderr.write(String(`[mint] ${msg}`) + '\n')
      return c.json({ success: false, pending: true, error: msg, txHash: record.txHash }, 500)
    }
    if (judgment === 'landed') {
      await landSavedMint(record, containerId, containerHash)
      const found = await readMintToken(containerId, containerHash)
      if ('error' in found) {
        process.stderr.write(String(`[mint] ${found.error}`) + '\n')
        return c.json({ success: false, error: found.error, txHash: record.txHash }, 500)
      }
      if (found.tokenId) await storeVortexStatusInRedis(containerId, found.tokenId)
      return jsonMintTaken(c, found.tokenId, record.txHash)
    }
    if (judgment === 'expired' || judgment === 'pending') {
      if (judgment === 'expired') {
        record.state = 'expired'
        await saveDurableMint(record, 'same')
      }
      return resolvePendingObservation(c, containerId, containerHash, to, record.txHash, record.recipient)
    }
    if (judgment === 'dropped') {
      await noteDroppedMint(record, containerHash)
      return jsonMintDropped(c, record.txHash)
    }
    const proven = await releaseIfProvenDead(record)
    if (proven === 'landed') {
      const found = await readMintToken(containerId, containerHash)
      if ('error' in found) {
        process.stderr.write(String(`[mint] ${found.error}`) + '\n')
        return c.json({ success: false, error: found.error, txHash: record.txHash }, 500)
      }
      if (found.tokenId) await storeVortexStatusInRedis(containerId, found.tokenId)
      return jsonMintTaken(c, found.tokenId, record.txHash)
    }
    if (proven === 'expired') {
      return resolvePendingObservation(c, containerId, containerHash, to, record.txHash, record.recipient)
    }
    if (proven === 'dropped') {
      await noteDroppedMint(record, containerHash)
      return jsonMintDropped(c, record.txHash)
    }
    const taken = await durableMintConflict(c, record, containerId, containerHash)
    if (taken) return taken
    return null
  }
  return resolvePendingObservation(c, containerId, containerHash, to, memory!.txHash, memory!.recipient)
}

// Exact containerId match only. No store fallback, no listContainers scan, no prefix match.
app.post('/vortex/mint', async (c: Context) => {
  const auth = authorizeWrite(c.req.header('authorization'))
  const denied = rejectedWrite(auth)
  if (denied) return c.json({ success: false, error: denied.error }, denied.status)
  let reservedId: string | null = null
  let writeStarted = false
  let submittedHash: string | null = null
  let sendClaim: string | null = null
  let activeHash: string | null = null
  let activeRecipient = ''
  try {
    const body = await c.req.json() as {
      containerId?: unknown
      to?: unknown
      containerHash?: unknown
      signature?: unknown
      expiresAt?: unknown
    }
    const containerId = body.containerId
    const to = body.to
    const containerHash = body.containerHash
    const signature = body.signature
    if (typeof containerId !== 'string' || typeof to !== 'string' || typeof containerHash !== 'string' || typeof signature !== 'string' || !isUnixSeconds(body.expiresAt)) {
      return c.json({ success: false, error: 'containerId, containerHash, to, signature, and expiresAt are required' }, 400)
    }
    // 18-character prefixes, non-strings, and wrong-length signatures fail here, before a slot is claimed.
    if (!isBytes32(containerId) || !isBytes32(containerHash) || !isAddress(to) || !isVortexSignature(signature)) {
      return c.json({ success: false, error: 'containerId and containerHash must be exact 32-byte hex ids; to must be an address; signature must be a 32-byte hex string' }, 400)
    }
    const expiresAt = body.expiresAt
    const nowSeconds = Math.floor(Date.now() / 1000)
    if (expiresAt > nowSeconds + MINT_SIGNATURE_MAX_AHEAD_SECONDS) {
      return c.json({ success: false, error: 'expiresAt must be a unix second at most 1 hour ahead' }, 400)
    }

    const pendingRetry = await jsonMintPending(c, containerId, containerHash, to, expiresAt, signature)
    if (pendingRetry) return pendingRetry

    if (await loadPreSend(containerHash)) {
      const deniedPre = vortexSignatureRejection(c, containerHash, containerId, to, expiresAt, signature)
      if (deniedPre) return deniedPre
      const recovered = await recoverPreSend(containerHash)
      if (recovered === 'adopted') {
        const adopted = await loadDurableMint(containerHash)
        if (adopted) return jsonMintWaiting(c, adopted.txHash)
      }
      if (recovered === 'unresolved') {
        return c.json({ success: false, status: 'dropped', error: 'Mint nonce is unresolved' }, 409)
      }
    }

    if (!await getRedisClient()) {
      const deniedSig = vortexSignatureRejection(c, containerHash, containerId, to, expiresAt, signature)
      if (deniedSig) return deniedSig
      return jsonMintGuardDown(c)
    }
    const redisCount = await redisAddressCount(to)
    if (redisCount === null) return jsonMintGuardDown(c)
    const claim = claimMintSlot({
      containerId,
      recipient: to,
      rateKey: clientRateKey(),
      addressCount: redisCount,
    })
    const claimDenied = rejectedMint(claim)
    if (claimDenied) return c.json({ success: false, error: claimDenied.error }, claimDenied.status)
    reservedId = containerId

    const deniedSig = vortexSignatureRejection(c, containerHash, containerId, to, expiresAt, signature)
    if (deniedSig) {
      releaseMintSlot(containerId)
      reservedId = null
      return deniedSig
    }

    const container: RegistryContainer | null = await getChainExecutor().readContainerExact(containerId)
    if (!container) {
      releaseMintSlot(containerId)
      reservedId = null
      return c.json({ success: false, error: 'Container not found' }, 404)
    }
    const registryHash = container.containerHash || ''
    // The hash checked here is the on-chain registry value, after it matches the signed request.
    // dynamo:containers is trimmed to 1000 and is never the source of this hash.
    if (registryHash.toLowerCase() !== containerHash.toLowerCase()) {
      releaseMintSlot(containerId)
      reservedId = null
      return c.json({ success: false, error: 'Signed containerHash does not match the registry' }, 401)
    }

    const already = await readMintToken(containerId, registryHash)
    if ('error' in already) {
      releaseMintSlot(containerId)
      reservedId = null
      process.stderr.write(String(`[mint] ${already.error}`) + '\n')
      return c.json({ success: false, error: already.error }, 500)
    }
    if (already.tokenId) {
      rememberMintedContainers([containerId, containerHash])
      releaseMintSlot(containerId)
      reservedId = null
      const prior = await loadDurableMint(containerHash)
      const knownHash = prior?.txHash ?? readPendingMint(containerId)?.txHash
      if (knownHash) return jsonMintTaken(c, already.tokenId, knownHash)
      return c.json({ success: false, error: 'Container already has a vortex token', tokenId: already.tokenId }, 409)
    }

    activeHash = containerHash
    activeRecipient = to
    sendClaim = await claimMintSend(containerHash)
    if (!sendClaim) {
      releaseMintSlot(containerId)
      reservedId = null
      if (!await getRedisClient()) return jsonMintGuardDown(c)
      const held = await loadDurableMint(containerHash)
      if (held) return jsonMintWaiting(c, held.txHash)
      return c.json({ success: false, pending: true, error: 'Mint transaction is pending' }, 202)
    }
    const cap = await reserveDurableCap(containerId, to)
    if (cap !== 'reserved') {
      await releaseMintSend(containerHash, sendClaim)
      sendClaim = null
      releaseMintSlot(containerId)
      reservedId = null
      if (cap === 'unavailable') return jsonMintGuardDown(c)
      return c.json({ success: false, error: 'Per-address mint cap exceeded' }, 429)
    }
    writeStarted = true
    const priorFailed = await loadDurableMint(containerHash)
    const writeMode: DurableWrite = priorFailed?.state === 'failed' ? 'replace-failed' : 'insert'
    let mintedRecord: DurableMint | null = null
    const minted = await getChainExecutor().mintRegistered({
      to,
      containerId,
      container,
      onPrepared: async (prepared) => {
        await savePreSend({
          containerId,
          containerHash,
          recipient: to,
          deployer: prepared.deployer,
          nonce: prepared.nonce,
          proposal: await proposalTextForHash(containerHash),
        })
      },
      onSubmitted: async (submitted) => {
        submittedHash = submitted.txHash
        mintedRecord = pendingMintRecord({
          txHash: submitted.txHash,
          containerId,
          containerHash,
          recipient: to,
          nonce: submitted.nonce,
        })
        await rememberSubmittedMint(mintedRecord, writeMode)
        await clearPreSend(containerHash)
      },
    })
    if (minted.receiptStatus === 'pending') {
      markPendingMint(containerId, minted.txHash, to)
      reservedId = null
      writeStarted = false
      sendClaim = null
      return resolvePendingObservation(c, containerId, registryHash, to, minted.txHash, to.toLowerCase())
    }
    let tokenId = minted.tokenId
    if (minted.receiptStatus !== 'success') {
      const found = await readMintToken(containerId, registryHash)
      if ('error' in found) {
        releaseMintSlot(containerId)
        reservedId = null
        writeStarted = false
        process.stderr.write(String(`[mint] ${found.error}`) + '\n')
        return c.json({ success: false, error: found.error, txHash: minted.txHash }, 500)
      }
      if (!found.tokenId) {
        const failedMint = mintedRecord ?? pendingMintRecord({
          txHash: minted.txHash,
          containerId,
          containerHash,
          recipient: to,
          nonce: minted.nonce,
        })
        failedMint.state = 'failed'
        await saveDurableMint(failedMint, 'same')
        forgetPendingMint(containerId)
        abortMintWrite(containerId)
        await releaseDurableCap(containerId)
        await clearMintSend(containerHash)
        sendClaim = null
        reservedId = null
        writeStarted = false
        return c.json({ success: false, error: 'Mint transaction reverted', txHash: minted.txHash }, 500)
      }
      tokenId = found.tokenId
    } else if (!tokenId) {
      const found = await readMintToken(containerId, registryHash)
      if ('error' in found) {
        releaseMintSlot(containerId)
        reservedId = null
        writeStarted = false
        process.stderr.write(String(`[mint] ${found.error}`) + '\n')
        return c.json({ success: false, error: found.error, txHash: minted.txHash }, 500)
      }
      if (!found.tokenId) {
        releaseMintSlot(containerId)
        reservedId = null
        writeStarted = false
        return c.json({ success: false, error: 'Mint transaction did not produce a token', txHash: minted.txHash }, 500)
      }
      tokenId = found.tokenId
    }
    const landedMint = mintedRecord ?? pendingMintRecord({
      txHash: minted.txHash,
      containerId,
      containerHash,
      recipient: to,
      nonce: minted.nonce,
    })
    await landSavedMint(landedMint, containerId, containerHash)
    await clearMintSend(containerHash)
    sendClaim = null
    commitMintSlot(containerId, to)
    reservedId = null
    writeStarted = false
    if (tokenId) await storeVortexStatusInRedis(containerId, tokenId)

    return c.json({
      success: true,
      tokenAddress: VORTEX_TOKEN_ADDRESS,
      containerId,
      to,
      tokenId,
      txHash: minted.txHash,
      explorerUrl: `https://basescan.org/tx/${minted.txHash}`,
    })
  } catch (err: any) {
    const pre = activeHash ? await loadPreSend(activeHash) : null
    if (pre) {
      if (!isMintNotSent(err)) {
        await letterPreSend(pre)
        process.stderr.write(String(`[mint] ${err.message}`) + '\n')
        return c.json({ success: false, error: friendlyMintError(err) }, 500)
      }
      await clearPreSend(activeHash)
    }
    if (reservedId) {
    if (submittedHash) {
      markPendingMint(reservedId, submittedHash, activeRecipient)
    } else if (writeStarted) {
        abortMintWrite(reservedId)
        await releaseDurableCap(reservedId)
        if (sendClaim && activeHash) await releaseMintSend(activeHash, sendClaim)
      } else {
        releaseMintSlot(reservedId)
        if (sendClaim && activeHash) await releaseMintSend(activeHash, sendClaim)
      }
    }
    const msg = friendlyMintError(err)
    return c.json({ success: false, error: msg }, 500)
  }
})

// Store a container→token mapping in Redis (for pre-minted tokens)
app.post('/vortex/store-mapping', async (c: Context) => {
  try {
    const { containerId, tokenId } = await c.req.json()
    if (!containerId || !tokenId) return c.json({ success: false, error: 'containerId and tokenId required' }, 400)
    await storeVortexStatusInRedis(containerId, tokenId.toString())
    return c.json({ success: true, containerId, tokenId })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// Batch vortex statuses — Redis-only, no on-chain fallback (all claimed containers
// are recorded in dynamo:vortex:mint hash at mint time and on startup sync).
// Any container NOT in the hash is necessarily unclaimed.
app.get('/vortex/statuses', async (c: Context) => {
  try {
    const containerIds = containerStore.map(c => c.containerId) as string[]
    const statuses: Record<string, { claimed: boolean; tokenId: string | null; inRegistry: boolean }> = {}

    let redisMap: Record<string, string> | null = null
    let registered: Set<string> | null = null
    try {
      const client = await getRedisClient()
      if (client) {
        const [entries, regIds] = await Promise.all([
          client.hgetall(REDIS_VORTEX_KEY_MINT).catch(() => null) as Promise<Record<string, string> | null>,
          client.smembers(REDIS_VORTEX_KEY_REGISTERED).catch(() => [] as string[]) as Promise<string[]>,
        ])
        if (entries) redisMap = entries
        if (regIds.length > 0) registered = new Set(regIds)
      }
    } catch { /* Redis optional */ }

    for (const cid of containerIds) {
      const tid = redisMap?.[cid.toLowerCase()]
      const inRegistry = registered?.has(cid.toLowerCase()) ?? false
      statuses[cid] = tid
        ? { claimed: true, tokenId: tid, inRegistry }
        : { claimed: false, tokenId: null, inRegistry }
    }

    return c.json({ success: true, statuses })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})

// Generate SVG image for a vortex token
const VORTEX_SVG_COLORS: Record<string, string> = {
  'PASS': '#10b981',
  'NEEDS_REVISION': '#f59e0b',
  'FAIL': '#ef4444',
}
const VORTEX_TENSION_COLORS: Record<string, string> = {
  'Aligned': '#10b981',
  'Mild': '#f59e0b',
  'Significant': '#f97316',
}
function vortexSvgColor(verdict: string): string { return VORTEX_SVG_COLORS[verdict] || '#ef4444' }
function vortexTensionColor(tension: string): string { return VORTEX_TENSION_COLORS[tension] || '#ef4444' }
function vortexScoreColor(val: bigint): string {
  if (val >= 780000000000000000n) return '#10b981'
  if (val >= 500000000000000000n) return '#f59e0b'
  return '#ef4444'
}
function vortexPct(val: bigint): string {
  const pct = Number(val / 10n ** 16n)
  return Math.min(pct, 100).toString() + '%'
}
function vortexPctNum(val: bigint): number {
  return Math.min(Number(val / 10n ** 16n), 100)
}
function vortexShortId(cid: string): string {
  return (cid.startsWith('0x') ? cid.slice(2, 10) : cid.slice(0, 8)).toLowerCase()
}

function vortexSvg(tokenId: string, containerData: any): string {
  const parseBig = (v: any): bigint => v ? BigInt(v.toString()) : 0n
  const verdict = containerData.verdict || ''
  const tension = containerData.moralTension || ''
  const vc = vortexSvgColor(verdict)
  const tc = vortexTensionColor(tension)
  const source = containerData.source || ''
  const cid = containerData.containerId || ''
  const ts = containerData.timestamp ? Number(containerData.timestamp) * 1000 : 0
  const hammerReason = containerData.hammerReason || ''
  const sourceColor = source === 'ai' ? '#8b5cf6' : '#06b6d4'
  const sourceLabel = source === 'ai' ? 'AI' : 'Human'
  const badgeW = sourceLabel === 'AI' ? 36 : 52
  const dateStr = ts ? new Date(ts).toISOString().slice(0, 10) : ''

  const compositeVal = parseBig(containerData.fullBox7DComposite)
  const compositePct = Math.min(Number(compositeVal) / 1e16, 100)
  const compositeFmt = compositePct.toFixed(1)

  const tmoVal = parseBig(containerData.trinitariumMoralScore)
  const tmoPct = Math.min(Number(tmoVal) / 1e16, 100)
  const tmoFmt = tmoPct.toFixed(1)

  const ringR = 54
  const circ = 2 * Math.PI * ringR
  const dashOff = circ * (1 - compositePct / 100)

  const wrap = (text: string, max: number): string[] => {
    const words = text.split(' ')
    const lines: string[] = []
    let cur = ''
    for (const w of words) {
      const next = (cur + ' ' + w).trim()
      if (next.length > max && cur.length > 0) {
        lines.push(cur.trim())
        cur = w
      } else {
        cur = next
      }
    }
    if (cur.trim()) lines.push(cur.trim())
    return lines.slice(0, 3)
  }
  const msgLines = hammerReason ? wrap(hammerReason, 22) : []

  // Cosmic particles from tokenId
  const particles = Array.from({ length: 6 }, (_, i) => {
    const seed = (parseInt(tokenId) * (i + 1) * 7) % 360
    const angle = (seed * Math.PI) / 180
    const r = 40 + (seed % 141)
    const px = 175 + Math.cos(angle) * r
    const py = 175 + Math.sin(angle) * r
    const sz = 1 + (seed % 3)
    const op = (0.05 + (seed % 5) * 0.025).toFixed(2)
    return `<circle cx="${px.toFixed(0)}" cy="${py.toFixed(0)}" r="${sz}" fill="#fff" opacity="${op}"/>`
  }).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="350" height="350" viewBox="0 0 350 350">
<defs><radialGradient id="g"><stop offset="0%" stop-color="${vc}" stop-opacity=".08"/><stop offset="100%" stop-color="${vc}" stop-opacity="0"/></radialGradient></defs>
<rect width="350" height="350" fill="#16162a"/>
<circle cx="175" cy="185" r="115" fill="url(#g)"/>
${particles}
<circle cx="310" cy="35" r="18" fill="none" stroke="#f59e0b" stroke-width=".5" opacity=".08"/>
<line x1="310" y1="10" x2="310" y2="8" stroke="#f59e0b" stroke-width="1" opacity=".1"/>
<line x1="310" y1="60" x2="310" y2="62" stroke="#f59e0b" stroke-width="1" opacity=".1"/>
<line x1="285" y1="35" x2="283" y2="35" stroke="#f59e0b" stroke-width="1" opacity=".1"/>
<line x1="335" y1="35" x2="337" y2="35" stroke="#f59e0b" stroke-width="1" opacity=".1"/>
<line x1="292" y1="17" x2="290" y2="15" stroke="#f59e0b" stroke-width="1" opacity=".08"/>
<line x1="328" y1="53" x2="330" y2="55" stroke="#f59e0b" stroke-width="1" opacity=".08"/>
<line x1="292" y1="53" x2="290" y2="55" stroke="#f59e0b" stroke-width="1" opacity=".08"/>
<line x1="328" y1="17" x2="330" y2="15" stroke="#f59e0b" stroke-width="1" opacity=".08"/>
<text x="25" y="24" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#555" font-weight="bold">VORTEX #${tokenId} · ${dateStr}</text>
<rect x="${350 - badgeW - 16}" y="12" width="${badgeW}" height="16" rx="8" fill="${sourceColor}" opacity=".2"/>
<text x="${350 - badgeW / 2 - 16}" y="24" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="8" fill="${sourceColor}">${sourceLabel}</text>
${msgLines.map((l, i) => `<text x="175" y="${58 + i * 23}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="16" font-weight="bold" fill="${vc}" opacity=".95">${l}</text>`).join('')}
<circle cx="175" cy="${msgLines.length ? 190 : 175}" r="${ringR + 6}" fill="none" stroke="${vc}" stroke-width="3" opacity=".08"/>
<circle cx="175" cy="${msgLines.length ? 190 : 175}" r="${ringR}" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="7"/>
<circle cx="175" cy="${msgLines.length ? 190 : 175}" r="${ringR}" fill="none" stroke="${vc}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOff}" transform="rotate(-90 175 ${msgLines.length ? 190 : 175})"/>
<text x="175" y="${(msgLines.length ? 190 : 175) + 2}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="34" font-weight="bold" fill="#eee">${compositeFmt}%</text>
<text x="175" y="${(msgLines.length ? 190 : 175) + 22}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="8" fill="#555">7D COMPOSITE</text>
<text x="175" y="${(msgLines.length ? 190 : 175) + 38}" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="8" fill="#444">TMO ${tmoFmt}%</text>
<rect x="22" y="278" width="130" height="28" rx="14" fill="${vc}" opacity=".32"/>
<text x="87" y="296" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="11" font-weight="bold" fill="${vc}">${verdict}</text>
<rect x="198" y="278" width="130" height="28" rx="14" fill="${tc}" opacity=".12"/>
<text x="263" y="296" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="11" fill="${tc}">${tension}</text>
<text x="175" y="335" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="8" fill="#2a2a40">Anchored on Base</text>
</svg>`
}

app.get('/vortex/token-image/:tokenId', async (c: Context) => {
  try {
    const tokenId = c.req.param('tokenId')
    const format = c.req.query('format') || 'png'
    const cacheKey = `${REDIS_VORTEX_TOKEN_IMAGE}:${tokenId}`

    const client = await getRedisClient()
    let data: any = null
    if (client) {
      const cached = await client.get(cacheKey)
      if (cached) {
        try { data = JSON.parse(cached) } catch { /* fall through */ }
      }
    }

    if (!data) {
      const abi = (await import('./lib/abi/VortexTokenV41.json', { with: { type: 'json' } })).default as any[]
      const { publicClient } = getVortexTokenClient()
      data = await readContractView(publicClient, {
        address: VORTEX_TOKEN_ADDRESS,
        abi,
        functionName: 'getContainerData',
        args: [BigInt(tokenId)],
      })
      if (client) {
        await client.set(cacheKey, JSON.stringify(data), 'EX', TOKEN_IMAGE_TTL)
      }
    }

    const svg = vortexSvg(tokenId, data)
    if (format === 'png') {
      const sharp = (await import('sharp')).default
      const png = await sharp(Buffer.from(svg)).resize(350, 350).png().toBuffer()
      c.header('Content-Type', 'image/png')
      c.header('Cache-Control', 'public, max-age=86400')
      return c.body(png)
    }
    c.header('Content-Type', 'image/svg+xml')
    c.header('Cache-Control', 'public, max-age=86400')
    return c.body(svg)
  } catch (err: any) {
    return c.body(`<svg xmlns="http://www.w3.org/2000/svg" width="350" height="350"><rect width="350" height="350" fill="#1a1a2e"/><text x="175" y="180" text-anchor="middle" font-family="DejaVu Sans Mono, monospace" font-size="10" fill="#555">Token not found</text></svg>`, 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=60' })
  }
})

async function storeVortexStatusInRedis(containerId: string, tokenId: string) {
  try {
    const client = await getRedisClient()
    if (client) await client.hset(REDIS_VORTEX_KEY_MINT, containerId.toLowerCase(), tokenId)
  } catch { /* Redis optional */ }
}

type AutoMintOutcome =
  | { kind: 'minted'; txHash: string }
  | { kind: 'on-chain' }
  | { kind: 'skipped'; reason: string }
  | { kind: 'reverted' }
  | { kind: 'pending'; txHash: string; nonce: number; expiresAt: number; submitted: boolean }
  | { kind: 'error'; error: unknown }

type BacklogRedis = {
  eval: (script: string, numKeys: number, ...args: Array<string | number>) => Promise<unknown>
  lindex: (key: string, index: number) => Promise<string | null>
  lrem: (key: string, count: number, element: string) => Promise<unknown>
  get: (key: string) => Promise<string | null>
}

function truncateProposal(proposalText: string): string {
  return proposalText.slice(0, PROPOSAL_TEXT_LIMIT)
}

async function holdRecordedMint(
  record: DurableMint,
  proposal: string,
  reason: 'dropped' | 'expired' | 'pending',
): Promise<AutoMintOutcome> {
  if (reason === 'dropped') {
    await noteDroppedMint(record, proposal)
    return { kind: 'skipped', reason: 'Mint transaction dropped' }
  }
  if (reason === 'expired' && record.state !== 'expired') {
    record.state = 'expired'
    await saveDurableMint(record, 'same')
  }
  return { kind: 'pending', txHash: record.txHash, nonce: record.nonce, expiresAt: record.expiresAt, submitted: false }
}

async function settleFailedWrite(containerId: string, writeFailureBudget: 'keep' | 'release'): Promise<void> {
  await releaseDurableCap(containerId)
  if (writeFailureBudget === 'release') releaseMintSlot(containerId)
  else abortMintWrite(containerId)
}

// Auto-mint token for newly governed containers (v4).
// Same containerId, caller limit, address cap, global mint budget, and in-process slot as POST /vortex/mint.
// The hash checked is this container's own hash (the governed payload), not a row from dynamo:containers.
// The on-chain mint id is container.containerId, the same id POST /vortex/mint writes.
// A replay releases the budget stamp on failure so a stuck backlog entry cannot fill the window.
async function runAutoMint(
  container: ContainerVortex,
  proposalText: string,
  writeFailureBudget: 'keep' | 'release' = 'keep',
  rateKey: string = AUTO_MINT_RATE_KEY,
): Promise<AutoMintOutcome> {
  const alreadyPending = await loadDurableMint(container.containerHash)
  if (alreadyPending) {
    try {
      const judgment = await judgeDurableMint(alreadyPending)
      if (judgment === 'landed' || alreadyPending.state === 'landed') {
        await landSavedMint(alreadyPending, container.containerId, container.containerHash)
        return { kind: 'on-chain' }
      }
      if (judgment === 'dropped' || judgment === 'expired' || judgment === 'pending') {
        return holdRecordedMint(alreadyPending, proposalText, judgment)
      }
      const found = await readMintToken(container.containerId, container.containerHash)
      if ('error' in found) return { kind: 'error', error: new Error(found.error) }
      if (found.tokenId) {
        await landSavedMint(alreadyPending, container.containerId, container.containerHash)
        return { kind: 'on-chain' }
      }
      return { kind: 'reverted' }
    } catch (err: unknown) {
      return { kind: 'error', error: err }
    }
  }
  const recovered = await recoverPreSend(container.containerHash)
  if (recovered === 'adopted') {
    const adopted = await loadDurableMint(container.containerHash)
    if (adopted) return { kind: 'pending', txHash: adopted.txHash, nonce: adopted.nonce, expiresAt: adopted.expiresAt, submitted: false }
  }
  if (recovered === 'unresolved') return { kind: 'skipped', reason: 'Mint nonce is unresolved' }
  const redisCount = await redisAddressCount(VORTEX_TREASURY)
  if (redisCount === null) return { kind: 'skipped', reason: MINT_GUARD_UNAVAILABLE }
  const claim = claimMintSlot({
    containerId: container.containerId,
    recipient: VORTEX_TREASURY,
    rateKey,
    addressCount: redisCount,
  })
  const denied = rejectedMint(claim)
  if (denied) return { kind: 'skipped', reason: denied.error }
  let writeStarted = false
  let submittedHash: string | null = null
  let sendClaim: string | null = null
  try {
    const existing = await getChainExecutor().existingMint(container.containerId, container.containerHash)
    if (existing) {
      rememberMintedContainers([container.containerId, container.containerHash])
      releaseMintSlot(container.containerId)
      return { kind: 'on-chain' }
    }
    if (!proposalText.trim()) {
      releaseMintSlot(container.containerId)
      return { kind: 'error', error: new Error('empty proposal text') }
    }
    sendClaim = await claimMintSend(container.containerHash)
    if (!sendClaim) {
      releaseMintSlot(container.containerId)
      if (!await getRedisClient()) return { kind: 'skipped', reason: MINT_GUARD_UNAVAILABLE }
      const held = await loadDurableMint(container.containerHash)
      if (held) return { kind: 'pending', txHash: held.txHash, nonce: held.nonce, expiresAt: held.expiresAt, submitted: false }
      return { kind: 'skipped', reason: 'Mint already in progress' }
    }
    const cap = await reserveDurableCap(container.containerId, VORTEX_TREASURY)
    if (cap !== 'reserved') {
      await releaseMintSend(container.containerHash, sendClaim)
      releaseMintSlot(container.containerId)
      return { kind: 'skipped', reason: cap === 'unavailable' ? MINT_GUARD_UNAVAILABLE : 'Per-address mint cap exceeded' }
    }
    writeStarted = true
    const priorFailed = await loadDurableMint(container.containerHash)
    const writeMode: DurableWrite = priorFailed?.state === 'failed' ? 'replace-failed' : 'insert'
    let pendingExpiresAt = Date.now() + PENDING_MINT_TTL_MS
    let mintedRecord: DurableMint | null = null
    const result = await getChainExecutor().autoMint(onChainMintId(container.containerId), container, proposalText, {
      onPrepared: async (prepared) => {
        await savePreSend({
          containerId: container.containerId,
          containerHash: container.containerHash,
          recipient: VORTEX_TREASURY,
          deployer: prepared.deployer,
          nonce: prepared.nonce,
          proposal: proposalText,
        })
      },
      onSubmitted: async (submitted) => {
        submittedHash = submitted.txHash
        pendingExpiresAt = Date.now() + PENDING_MINT_TTL_MS
        mintedRecord = pendingMintRecord({
          txHash: submitted.txHash,
          containerId: container.containerId,
          containerHash: container.containerHash,
          recipient: VORTEX_TREASURY,
          nonce: submitted.nonce,
          expiresAt: pendingExpiresAt,
        })
        await rememberSubmittedMint(mintedRecord, writeMode)
        await clearPreSend(container.containerHash)
      },
    })
    if (!mintedRecord) {
      mintedRecord = pendingMintRecord({
        txHash: result.txHash,
        containerId: container.containerId,
        containerHash: container.containerHash,
        recipient: VORTEX_TREASURY,
        nonce: result.nonce,
        expiresAt: pendingExpiresAt,
      })
    }
    if (result.receiptStatus === 'pending') {
      markPendingMint(container.containerId, result.txHash, VORTEX_TREASURY)
      return { kind: 'pending', txHash: result.txHash, nonce: result.nonce, expiresAt: pendingExpiresAt, submitted: true }
    }
    if (result.receiptStatus !== 'success') {
      const found = await readMintToken(container.containerId, container.containerHash)
      if ('error' in found) return { kind: 'error', error: new Error(found.error) }
      if (found.tokenId) {
        mintedRecord.state = 'landed'
        await landSavedMint(mintedRecord, container.containerId, container.containerHash)
        releaseMintSlot(container.containerId)
        await clearMintSend(container.containerHash)
        return { kind: 'on-chain' }
      }
      mintedRecord.state = 'failed'
      await saveDurableMint(mintedRecord, 'same')
      forgetPendingMint(container.containerId)
      await clearMintSend(container.containerHash)
      await settleFailedWrite(container.containerId, writeFailureBudget)
      return { kind: 'reverted' }
    }
    mintedRecord.state = 'landed'
    await landSavedMint(mintedRecord, container.containerId, container.containerHash)
    await clearMintSend(container.containerHash)
    commitMintSlot(container.containerId, VORTEX_TREASURY)
    process.stderr.write(String(`[vortex] Auto-minted v4 token for container ${container.containerHash.slice(0, 18)}… tx: ${result.txHash}`) + '\n')
    return { kind: 'minted', txHash: result.txHash }
  } catch (err: unknown) {
    const pre = await loadPreSend(container.containerHash)
    if (pre) {
      if (!isMintNotSent(err)) {
        await letterPreSend(pre)
        return { kind: 'error', error: err }
      }
      await clearPreSend(container.containerHash)
    }
    if (submittedHash) {
      markPendingMint(container.containerId, submittedHash, VORTEX_TREASURY)
    } else if (writeStarted) {
      await settleFailedWrite(container.containerId, writeFailureBudget)
      if (sendClaim) await releaseMintSend(container.containerHash, sendClaim)
    } else {
      releaseMintSlot(container.containerId)
      if (sendClaim) await releaseMintSend(container.containerHash, sendClaim)
    }
    return { kind: 'error', error: err }
  }
}

async function pushMintBacklog(
  container: ContainerVortex,
  reason: string,
  proposalText: string,
  pending?: { txHash: string; nonce: number; expiresAt: number },
): Promise<void> {
  const entry: MintBacklogEntry = {
    containerId: container.containerId,
    containerHash: container.containerHash,
    skippedAt: new Date().toISOString(),
    reason,
    proposalText: truncateProposal(proposalText),
    ...(pending ? { state: 'pending' as const, txHash: pending.txHash, nonce: pending.nonce, expiresAt: pending.expiresAt } : {}),
  }
  process.stderr.write(String(`[vortex] Auto-mint skipped: ${reason} containerId=${container.containerId}`) + '\n')
  try {
    const client = await getRedisClient()
    if (!client) {
      process.stderr.write(String(`[mint] backlog not stored; redis unavailable containerId=${container.containerId}`) + '\n')
      return
    }
    await client.rpush(MINT_BACKLOG_KEY, JSON.stringify(entry))
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(String(`[mint] backlog not stored containerId=${container.containerId}: ${message}`) + '\n')
  }
}

async function containerForBacklog(entry: MintBacklogEntry): Promise<ContainerVortex | null> {
  const id = entry.containerId.toLowerCase()
  const local = containerStore.find((candidate) => candidate.containerId.toLowerCase() === id)
  if (local) return local
  const client = await getRedisClient()
  if (!client) return null
  const raw = await client.lrange(REDIS_CONTAINER_KEY, 0, -1) as string[]
  for (const item of raw) {
    try {
      const stored = JSON.parse(item) as ContainerVortex
      if (stored.containerId?.toLowerCase() === id) return stored
    } catch { /* skip corrupt */ }
  }
  return null
}

async function confirmedBacklogSkip(entry: MintBacklogEntry): Promise<boolean> {
  const existing = await getChainExecutor().existingMint(entry.containerId, entry.containerHash)
  if (!existing) return false
  rememberMintedContainers([entry.containerId, entry.containerHash])
  process.stderr.write(String(`[mint] backlog skip; token already on chain containerId=${entry.containerId}`) + '\n')
  return true
}

async function removeExactBacklogEntry(client: { lrem: (key: string, count: number, element: string) => Promise<unknown> }, raw: string): Promise<void> {
  await client.lrem(MINT_BACKLOG_KEY, 1, raw)
}

async function settleObservedMint(
  client: BacklogRedis,
  raw: string,
  judged: DurableMint,
  proposal: string,
  reason: 'expired' | 'dropped',
): Promise<void> {
  if (judged.state !== reason) {
    judged.state = reason
    await saveDurableMint(judged, 'same')
  }
  process.stderr.write(String(`[mint] backlog pending ${reason}; cap held containerId=${judged.containerId} txHash=${judged.txHash}`) + '\n')
  await recordMintDeadLetter({
    proposal: await realProposal(judged.containerHash, proposal),
    containerHash: judged.containerHash,
    oldHash: judged.txHash,
    reason,
  })
  await removeExactBacklogEntry(client, raw)
}

async function deadLetterBacklogEntry(client: BacklogRedis, raw: string, reason: string): Promise<void> {
  const record = JSON.stringify({
    raw,
    reason,
    deadAt: new Date().toISOString(),
  })
  await client.eval(
    DEAD_LETTER_LUA,
    2,
    MINT_BACKLOG_KEY,
    MINT_BACKLOG_DEAD_KEY,
    raw,
    record,
    String(-MINT_BACKLOG_DEAD_CAP),
    '-1',
  )
  process.stderr.write(String(`[mint] backlog dead-lettered reason=${reason}`) + '\n')
}

function drainLockToken(): string {
  return `${process.pid}:${Date.now()}:${Math.random().toString(16).slice(2)}`
}

function backlogRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function validBacklogId(value: unknown): value is string {
  return typeof value === 'string' && isBytes32(value)
}

function validProposalText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

async function removeIfChainConfirms(client: BacklogRedis, raw: string, entry: MintBacklogEntry): Promise<boolean> {
  let already = false
  try {
    already = await confirmedBacklogSkip(entry)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(String(`[mint] backlog drain stopped on RPC error containerId=${entry.containerId}: ${message}`) + '\n')
    return false
  }
  if (!already) {
    process.stderr.write(String(`[mint] backlog left in place; chain has no token containerId=${entry.containerId}`) + '\n')
    return false
  }
  await removeExactBacklogEntry(client, raw)
  return true
}

function backlogPendingTx(record: Record<string, unknown>): string | null {
  if (record.state !== 'pending') return null
  if (typeof record.txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(record.txHash)) return record.txHash
  return ''
}

async function pendingRecordForBacklog(
  entry: MintBacklogEntry,
  record: Record<string, unknown>,
  txHash: string,
): Promise<DurableMint> {
  const stored = await loadDurableMint(entry.containerHash)
  if (stored) return stored
  const nonce = typeof record.nonce === 'number' && Number.isFinite(record.nonce) ? record.nonce : 0
  const expiresAt = typeof record.expiresAt === 'number' && Number.isFinite(record.expiresAt) ? record.expiresAt : 0
  const recipient = typeof record.recipient === 'string' ? record.recipient : VORTEX_TREASURY
  return {
    txHash,
    containerId: entry.containerId,
    containerHash: entry.containerHash,
    recipient,
    nonce,
    expiresAt,
    state: 'pending',
  }
}

async function renewDrainLock(client: BacklogRedis, token: string): Promise<boolean> {
  const refreshed = await client.eval(REFRESH_LOCK_LUA, 1, MINT_BACKLOG_LOCK_KEY, token, String(MINT_BACKLOG_LOCK_PX))
  return refreshed === 'OK'
}

/** One pass. Removal happens only after existingMint finds a token for the raw string that was checked. */
async function drainMintBacklogOnce(client: BacklogRedis, token: string): Promise<void> {
  for (;;) {
    if (!await renewDrainLock(client, token)) return
    const raw = await client.lindex(MINT_BACKLOG_KEY, 0) as string | null
    if (!raw) return
    let record: Record<string, unknown> | null
    try {
      record = backlogRecord(JSON.parse(raw) as unknown)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      process.stderr.write(String(`[mint] backlog dead-letter; head entry is not JSON: ${message}`) + '\n')
      await deadLetterBacklogEntry(client, raw, 'invalid json')
      continue
    }
    if (!record || !validBacklogId(record.containerId) || !validBacklogId(record.containerHash)) {
      process.stderr.write(String('[mint] backlog dead-letter; head entry has a bad id') + '\n')
      await deadLetterBacklogEntry(client, raw, 'missing ids')
      continue
    }
    if (!validProposalText(record.proposalText)) {
      process.stderr.write(String(`[mint] backlog dead-letter; proposal text missing containerId=${record.containerId}`) + '\n')
      await deadLetterBacklogEntry(client, raw, 'missing proposal text')
      continue
    }
    const entry: MintBacklogEntry = {
      containerId: record.containerId,
      containerHash: record.containerHash,
      skippedAt: typeof record.skippedAt === 'string' ? record.skippedAt : '',
      reason: typeof record.reason === 'string' ? record.reason : '',
      proposalText: record.proposalText,
      attempts: typeof record.attempts === 'number' ? record.attempts : 0,
      state: record.state === 'pending' ? 'pending' : undefined,
      txHash: typeof record.txHash === 'string' ? record.txHash : undefined,
    }
    const pendingTx = backlogPendingTx(record)
    if (pendingTx !== null) {
      if (pendingTx === '') {
        process.stderr.write(String(`[mint] backlog dead-letter; pending tx missing containerId=${entry.containerId}`) + '\n')
        await deadLetterBacklogEntry(client, raw, 'bad pending tx')
        continue
      }
      // Renew inside this entry before the chain read. A pending hash is not resubmitted.
      if (!await renewDrainLock(client, token)) return
      let landed = false
      try {
        landed = await confirmedBacklogSkip(entry)
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        process.stderr.write(String(`[mint] backlog drain stopped on RPC error containerId=${entry.containerId}: ${message}`) + '\n')
        return
      }
      if (landed) {
        const stored = await loadDurableMint(entry.containerHash)
        if (stored) {
          stored.state = 'landed'
          await saveDurableMint(stored)
        }
        confirmPendingMint(entry.containerId)
        await removeExactBacklogEntry(client, raw)
        continue
      }
      const judged = await pendingRecordForBacklog(entry, record, pendingTx)
      await saveDurableMint(judged, 'insert')
      let judgment: PendingJudgment
      try {
        judgment = await judgeDurableMint(judged)
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        process.stderr.write(String(`[mint] backlog drain stopped on RPC error containerId=${entry.containerId}: ${message}`) + '\n')
        return
      }
      if (judgment === 'pending') {
        process.stderr.write(String(`[mint] backlog pending left in place containerId=${entry.containerId} txHash=${pendingTx}`) + '\n')
        return
      }
      if (judgment === 'landed') {
        await landSavedMint(judged, entry.containerId, entry.containerHash)
        await removeExactBacklogEntry(client, raw)
        continue
      }
      if (judgment === 'expired' || judgment === 'dropped') {
        await settleObservedMint(client, raw, judged, String(record.proposalText), judgment)
        return
      }
      const proven = await releaseIfProvenDead(judged)
      if (proven === 'landed') {
        await removeExactBacklogEntry(client, raw)
        continue
      }
      if (proven === 'expired' || proven === 'dropped') {
        await settleObservedMint(client, raw, judged, String(record.proposalText), proven)
        return
      }
      process.stderr.write(String(`[mint] backlog pending reverted; no resend containerId=${entry.containerId} txHash=${pendingTx}`) + '\n')
      await deadLetterBacklogEntry(client, raw, 'reverted')
      continue
    }
    const stored = await containerForBacklog(entry)
    if (!stored) {
      process.stderr.write(String(`[mint] backlog dead-letter; container missing containerId=${entry.containerId}`) + '\n')
      await deadLetterBacklogEntry(client, raw, 'missing container')
      continue
    }
    // Replay checks and submits the backlog entry's own hash, not a trimmed redis substitute.
    const container: ContainerVortex = {
      ...stored,
      containerId: entry.containerId,
      containerHash: entry.containerHash,
    }
    let already: boolean
    try {
      already = await confirmedBacklogSkip(entry)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      process.stderr.write(String(`[mint] backlog drain stopped on RPC error containerId=${entry.containerId}: ${message}`) + '\n')
      return
    }
    if (already) {
      await removeExactBacklogEntry(client, raw)
      continue
    }
    // Renew inside this entry, immediately before the mint, so the receipt wait
    // starts under a fresh lock TTL instead of the TTL left from the loop gate.
    if (!await renewDrainLock(client, token)) return
    // Saved on the entry when the mint was skipped. dynamo:containers is not a source for this text.
    const proposalText = record.proposalText
    const outcome = await runAutoMint(container, proposalText, 'release', REPLAY_RATE_KEY)
    if (outcome.kind === 'pending') {
      if (!outcome.submitted) {
        process.stderr.write(String(`[mint] backlog left in place containerId=${entry.containerId} reason=mint already pending`) + '\n')
        return
      }
      const updated = JSON.stringify({
        ...record,
        state: 'pending',
        txHash: outcome.txHash,
        nonce: outcome.nonce,
        expiresAt: outcome.expiresAt,
      })
      await client.eval(REPLACE_HEAD_LUA, 1, MINT_BACKLOG_KEY, raw, updated)
      process.stderr.write(String(`[mint] backlog pending containerId=${entry.containerId} txHash=${outcome.txHash}`) + '\n')
      return
    }
    if (outcome.kind === 'error') {
      const message = outcome.error instanceof Error ? outcome.error.message : String(outcome.error)
      process.stderr.write(String(`[mint] backlog drain stopped on RPC error containerId=${entry.containerId}: ${message}`) + '\n')
      return
    }
    if (outcome.kind === 'reverted') {
      process.stderr.write(String(`[mint] backlog revert dead-lettered containerId=${entry.containerId}`) + '\n')
      await deadLetterBacklogEntry(client, raw, 'reverted')
      continue
    }
    if (outcome.kind === 'minted' || outcome.kind === 'on-chain') {
      const removed = await removeIfChainConfirms(client, raw, entry)
      if (!removed) return
      continue
    }
    process.stderr.write(String(`[mint] backlog left in place containerId=${entry.containerId} reason=${outcome.reason}`) + '\n')
    return
  }
}

/**
 * Cross-process drain. SET NX PX so two processes overlapping during a deploy
 * cannot both walk the list. The loser returns; the holder finishes the list.
 */
export async function replayMintBacklog(): Promise<void> {
  const client = await getRedisClient()
  if (!client) return
  await pruneDurableMints()
  const token = drainLockToken()
  const acquired = await client.set(MINT_BACKLOG_LOCK_KEY, token, 'PX', MINT_BACKLOG_LOCK_PX, 'NX')
  if (acquired !== 'OK') return
  try {
    await drainMintBacklogOnce(client, token)
  } finally {
    await client.eval(RELEASE_LOCK_LUA, 1, MINT_BACKLOG_LOCK_KEY, token)
  }
}

/** In-process coalesce. A second caller in this process waits on the same pass. */
async function drainMintBacklog(): Promise<void> {
  mintDrainRuns += 1
  if (drainInFlight) return drainInFlight
  const run = replayMintBacklog()
  drainInFlight = run
  try {
    await run
  } finally {
    if (drainInFlight === run) drainInFlight = null
  }
}

export function mintDrainRunCount(): number {
  return mintDrainRuns
}

export function resetMintDrainRunCountForTests(): void {
  mintDrainRuns = 0
}

/** Railway keeps this process up. The timer records a dropped or expired mint and does not submit a replacement. */
export function startMintDrainTimer(): void {
  if (drainTimer) return
  const timer = setInterval(() => {
    void drainMintBacklog().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err)
      process.stderr.write(String(`[mint] backlog drain failed: ${message}`) + '\n')
    })
  }, MINT_DRAIN_INTERVAL_MS)
  if (typeof timer.unref === 'function') timer.unref()
  drainTimer = timer
}

export function stopMintDrainTimerForTests(): void {
  if (drainTimer) clearInterval(drainTimer)
  drainTimer = null
}

export async function autoMintVortex(container: ContainerVortex, proposalText: string): Promise<string | null> {
  const outcome = await runAutoMint(container, proposalText, 'keep')
  if (outcome.kind === 'error') {
    const message = outcome.error instanceof Error ? outcome.error.message : String(outcome.error)
    await pushMintBacklog(container, message, proposalText)
    return null
  }
  if (outcome.kind === 'reverted') {
    await pushMintBacklog(container, 'mint transaction reverted', proposalText)
    return null
  }
  if (outcome.kind === 'pending') {
    await pushMintBacklog(container, 'mint transaction pending', proposalText, {
      txHash: outcome.txHash,
      nonce: outcome.nonce,
      expiresAt: outcome.expiresAt,
    })
    return null
  }
  if (outcome.kind === 'skipped' || outcome.kind === 'on-chain') {
    const reason = outcome.kind === 'skipped' ? outcome.reason : 'Container already has a vortex token'
    process.stderr.write(String(`[vortex] Auto-mint skipped: ${reason}`) + '\n')
    return null
  }
  try {
    await drainMintBacklog()
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(String(`[mint] backlog drain failed: ${message}`) + '\n')
  }
  return outcome.txHash
}

// === Dev: seed test containers ===
mountDevSeedRoute(app, async (c: Context) => {
  const auth = authorizeWrite(c.req.header('authorization'))
  const denied = rejectedWrite(auth)
  if (denied) return c.json({ success: false, error: denied.error }, denied.status)
  const signingKey = readVortexSigningKey()
  if (!signingKey) return c.json({ success: false, error: 'Vortex signing key is not configured' }, 503)
  try {
    const count = Math.min(50, parseInt((c.req.query('count') || '30') as string))
    const { publicClient, walletClient, account } = getVortexTokenClient()

    const nonce = await publicClient.getTransactionCount({ address: account.address })

    const containerToContractParams = (await import('./lib/temporalContainer.js')).containerToContractParams

    const sources: ('human' | 'agent' | 'ambient')[] = ['human', 'agent', 'ambient']
    const tensions = ['Mild', 'Low', 'Moderate', 'High']

    const containers: ContainerVortex[] = Array.from({ length: count }, (_, i) => {
      // Generate independent random metrics so no two containers follow a pattern
      const r = () => Math.random()

      // fullBox7DComposite: natural distribution — most ~0.5-0.9, few extremes
      const compRaw = r() * 0.5 + r() * 0.3 + r() * 0.2
      const fullBox7DComposite = Math.min(0.99, 0.15 + compRaw * 0.85)

      // Each sub-metric varies independently — they can disagree with composite
      const jitter = (base: number, range: number) => Math.max(0.01, Math.min(0.99, base + (r() - 0.5) * range))

      const waveProximity = jitter(fullBox7DComposite, 0.35)
      const phaseAlignment = jitter(fullBox7DComposite, 0.40)
      const calibratedVortex = jitter(fullBox7DComposite, 0.30)
      const calibratedSync = jitter(fullBox7DComposite, 0.38)
      const neuralProximity = jitter(fullBox7DComposite, 0.32)
      const neuralVortex = jitter(fullBox7DComposite, 0.28)
      const gematriaResonance = jitter(fullBox7DComposite, 0.36)
      const structuralResonance = jitter(fullBox7DComposite, 0.34)

      // Average of sub-metrics determines a "true score" — can differ from composite
      const avgSub = (waveProximity + phaseAlignment + calibratedVortex + calibratedSync +
                      neuralProximity + neuralVortex + gematriaResonance + structuralResonance) / 8

      // Verdict based on avgSub, not composite — creates organic disagreement
      const verdict: 'PASS' | 'NEEDS_REVISION' | 'FAIL' =
        avgSub >= 0.65 ? 'PASS' :
        avgSub >= 0.42 ? 'NEEDS_REVISION' :
        'FAIL'

      // Confidence: how much avgSub agrees with composite
      const agreement = 1 - Math.abs(avgSub - fullBox7DComposite)
      const confidence = Math.min(0.99, Math.max(0.25, agreement * 0.5 + r() * 0.4))

      // Moral overlay: independent from resonance — good resonance can have poor morals
      const trinitariumMoralScore = jitter(0.55, 0.50)
      const virtueAlignment = jitter(trinitariumMoralScore, 0.30)
      const moralSafety = jitter(trinitariumMoralScore, 0.35)
      const intentAlignment = jitter(trinitariumMoralScore, 0.28)

      // Fusion can be radically different — it's the oddball metric
      const trinitariumGematriaFusion = jitter(0.50, 0.55)

      // Tension selects based on moral-verdict disagreement
      const moralNumerologicalTension =
        (verdict === 'PASS' && trinitariumMoralScore < 0.4) ? 'High' :
        (verdict === 'FAIL' && trinitariumMoralScore > 0.7) ? 'High' :
        Math.abs(avgSub - trinitariumMoralScore) > 0.35 ? 'Moderate' :
        tensions[Math.floor(r() * tensions.length)]

      // Solar data: completely independent
      const solarScore = r()
      const activityLevel = solarScore > 0.7 ? 'high' as const :
                            solarScore > 0.4 ? 'moderate' as const :
                            'quiet' as const

      const seed = `seed-container-${i}-${Date.now()}-${r()}`
      const containerId = '0x' + createHash('sha256').update(seed).digest('hex')

      return {
        containerId,
        timestamp: Math.floor(Date.now() / 1000),
        proposalHash: '0x' + createHash('sha256').update(`proposal-${i}-${r()}`).digest('hex'),
        solarSnapshot: {
          timestamp: Math.floor(Date.now() / 1000),
          activityLevel,
          xrayFlux: 1e-8 + r() * 2.0e-6,
          kpIndex: Math.floor(r() * 9),
          protonFlux: Math.floor(r() * 200),
          magnetometer: Math.floor((r() - 0.5) * 200),
          solarTdf: Math.floor(r() * 5),
        },
        resonanceProfile: {
          fullBox7DComposite: Number(fullBox7DComposite.toFixed(4)),
          fullBox7DVerdict: verdict,
          waveProximity: Number(waveProximity.toFixed(4)),
          phaseAlignment: Number(phaseAlignment.toFixed(4)),
          calibratedVortex: Number(calibratedVortex.toFixed(4)),
          calibratedSync: Number(calibratedSync.toFixed(4)),
          neuralProximity: Number(neuralProximity.toFixed(4)),
          neuralVortex: Number(neuralVortex.toFixed(4)),
          gematriaResonance: Number(gematriaResonance.toFixed(4)),
          structuralResonance: Number(structuralResonance.toFixed(4)),
          verdict,
          confidence: Number(confidence.toFixed(4)),
        },
        moralOverlay: {
          trinitariumMoralScore: Number(trinitariumMoralScore.toFixed(4)),
          virtueAlignment: Number(virtueAlignment.toFixed(4)),
          moralSafety: Number(moralSafety.toFixed(4)),
          intentAlignment: Number(intentAlignment.toFixed(4)),
          trinitariumGematriaFusion: Number(trinitariumGematriaFusion.toFixed(4)),
          moralNumerologicalTension,
        },
        hammerReason: verdict === 'PASS' ? 'Strong alignment verified' :
                       verdict === 'NEEDS_REVISION' ? 'Partial alignment detected' :
                       'Poor alignment - major revision needed',
        previousContainerHash: ZERO_CONTAINER_HASH,
        containerHash: ZERO_CONTAINER_HASH,
        source: sources[Math.floor(r() * sources.length)],
      }
    })
    let previousHash = ZERO_CONTAINER_HASH
    for (const seeded of containers) {
      seeded.previousContainerHash = previousHash
      seeded.containerHash = chainedContainerHash(commitmentFromContainer(seeded))
      previousHash = seeded.containerHash
    }

    const results: {
      id: string
      onChain: string | null
      store: boolean
      error?: string
      signature: string
      signatureRecipient: string
      signatureExpiresAt: number
    }[] = []
    for (let i = 0; i < containers.length; i++) {
      const c = containers[i]
      let saved = c
      const signatureExpiresAt = Math.floor(Date.now() / 1000) + MINT_SIGNATURE_TTL_SECONDS
      const entry: typeof results[number] = {
        id: c.containerId.slice(0, 20),
        onChain: null,
        store: false,
        signature: signVortex(c.containerHash, c.containerId, VORTEX_TREASURY, signatureExpiresAt, signingKey),
        signatureRecipient: VORTEX_TREASURY,
        signatureExpiresAt,
      }
      try {
        const prepared = await prepareChainStore(c, publicClient)
        saved = prepared.container
        const currentNonce = BigInt(nonce) + BigInt(i)
        entry.signature = signVortex(
          prepared.container.containerHash,
          prepared.container.containerId,
          VORTEX_TREASURY,
          signatureExpiresAt,
          signingKey,
        )
        const txHash = await writeContractTx(walletClient, {
          address: CONTRACT_ADDRESS,
          abi: prepared.abi,
          functionName: prepared.functionName,
          args: prepared.args,
          nonce: currentNonce,
        })
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
        entry.onChain = receipt.transactionHash
        containerStore.push(prepared.container)
      } catch (err: any) {
        entry.error = err.message
      }
      try {
        const client = await getRedisClient()
        if (client) {
          const origin = containerOriginHashField(saved.containerId, 'seed', SEED_ROUTE_SOURCE)
          const batch = client.multi()
            .lpush(REDIS_CONTAINER_KEY, JSON.stringify(saved))
            .ltrim(REDIS_CONTAINER_KEY, 0, MAX_REDIS_CONTAINERS - 1)
            .hset(origin.key, origin.field, origin.value)
          if (entry.onChain) batch.sadd(REDIS_VORTEX_KEY_REGISTERED, saved.containerId.toLowerCase())
          await batch.exec()
          entry.store = true
        }
      } catch { /* redis failed */ }
      results.push(entry)
    }

    const ok = results.filter(r => r.onChain && r.store)
    const failed = results.filter(r => !r.onChain || !r.store)
    return c.json({
      success: true,
      total: containers.length,
      registered: ok.length,
      failed: failed.length,
      results: failed.length > 0 ? failed : undefined,
    })
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 500)
  }
})
