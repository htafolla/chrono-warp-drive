import { http, createWalletClient, createPublicClient, defineChain, fallback, nonceManager, encodeFunctionData, toFunctionSelector, type AbiFunction, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import type { ContainerVortex } from './temporalContainer.js'
import { containerToContractParams, relinkContainerToChainHead, relinkSkyProof, ZERO_CONTAINER_HASH } from './temporalContainer.js'
import { readContractView, writeContractTx } from './looseContract.js'
import { REGISTRY_ADDRESS } from './chainAddresses.js'

const RPC_URLS = [
  'https://mainnet.base.org',
  'https://base-rpc.publicnode.com',
  process.env.BASE_RPC_URL,
].filter((u): u is string => !!u)

const UNIQUE_RPC_URLS = [...new Set(RPC_URLS)]

export function buildFallbackTransport() {
  return fallback(
    UNIQUE_RPC_URLS.map(url => http(url, { timeout: 5000 })),
    { rank: false }
  )
}

export function buildReadTransport() {
  return fallback(
    UNIQUE_RPC_URLS.map(url => http(url, { timeout: 5000 })),
    { rank: false }
  )
}

export const baseMainnet = defineChain({
  id: 8453,
  name: 'Base',
  network: 'base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: UNIQUE_RPC_URLS } },
})

export const CONTRACT_ADDRESS = REGISTRY_ADDRESS

export function getPrivateKey(): `0x${string}` {
  const pk = process.env.DEPLOYER_PRIVATE_KEY
  if (!pk) throw new Error('DEPLOYER_PRIVATE_KEY not set')
  return (pk.startsWith('0x') ? pk : `0x${pk}`) as `0x${string}`
}

let cachedClients: { walletClient: ReturnType<typeof createWalletClient>; publicClient: ReturnType<typeof createPublicClient>; account: ReturnType<typeof privateKeyToAccount> } | null = null

function getContractClient() {
  if (cachedClients) return cachedClients
  const account = privateKeyToAccount(getPrivateKey(), { nonceManager })

  const walletClient = createWalletClient({
    account,
    chain: baseMainnet,
    transport: buildFallbackTransport(),
  })

  const publicClient = createPublicClient({
    chain: baseMainnet,
    transport: buildReadTransport(),
  })

  cachedClients = { walletClient, publicClient, account }
  return cachedClients
}

/** Base L1 GasPriceOracle. getL1Fee quotes the L1 data fee for calldata. */
const BASE_L1_BLOCK_ORACLE = '0x420000000000000000000000000000000000000F' as const

const l1FeeAbi = [{
  type: 'function',
  name: 'getL1Fee',
  stateMutability: 'view',
  inputs: [{ name: '_data', type: 'bytes' }],
  outputs: [{ type: 'uint256' }],
}] as const

/**
 * Execution fee is estimated gasLimit × maxFeePerGas.
 * The L1 data fee is quoted, then included again as headroom for a Base L1 price move.
 */
export function persistGasWei(gasLimit: bigint, maxFeePerGas: bigint, l1DataFee: bigint): bigint {
  return gasLimit * maxFeePerGas + l1DataFee * 2n
}

type GasCheck = (container: ContainerVortex) => Promise<boolean>
let gasCheckForTests: GasCheck | null = null

export function setDeployerGasCheckForTests(check: GasCheck | null): void {
  gasCheckForTests = check
}

async function loadRegistryAbi(): Promise<any[]> {
  return (await import('./abi/TemporalContainerRegistry.json', { with: { type: 'json' } })).default as any[]
}

function storeContainerArgs(container: ContainerVortex): readonly unknown[] {
  const params = containerToContractParams(container)
  return [
    params.containerId as `0x${string}`,
    params.timestamp,
    params.proposalHash as `0x${string}`,
    {
      timestamp: params.solarSnapshot.timestamp,
      activityLevel: params.solarSnapshot.activityLevel,
      xrayFlux: params.solarSnapshot.xrayFlux,
      kpIndex: params.solarSnapshot.kpIndex,
      protonFlux: params.solarSnapshot.protonFlux,
      magnetometer: params.solarSnapshot.magnetometer,
      solarTdf: params.solarSnapshot.solarTdf,
    },
    {
      fullBox7DComposite: params.resonanceProfile.fullBox7DComposite,
      fullBox7DVerdict: params.resonanceProfile.fullBox7DVerdict,
      waveProximity: params.resonanceProfile.waveProximity,
      phaseAlignment: params.resonanceProfile.phaseAlignment,
      calibratedVortex: params.resonanceProfile.calibratedVortex,
      calibratedSync: params.resonanceProfile.calibratedSync,
      neuralProximity: params.resonanceProfile.neuralProximity,
      neuralVortex: params.resonanceProfile.neuralVortex,
      gematriaResonance: params.resonanceProfile.gematriaResonance,
      structuralResonance: params.resonanceProfile.structuralResonance,
      verdict: params.resonanceProfile.verdict,
      confidence: params.resonanceProfile.confidence,
    },
    {
      trinitariumMoralScore: params.moralOverlay.trinitariumMoralScore,
      virtueAlignment: params.moralOverlay.virtueAlignment,
      moralSafety: params.moralOverlay.moralSafety,
      intentAlignment: params.moralOverlay.intentAlignment,
      trinitariumGematriaFusion: params.moralOverlay.trinitariumGematriaFusion,
      moralNumerologicalTension: params.moralOverlay.moralNumerologicalTension,
    },
    {
      photonFactorApplied: params.photonOverlay.photonFactorApplied,
      dualBlackHoleTotal: params.photonOverlay.dualBlackHoleTotal,
      phaseCoherence: params.photonOverlay.phaseCoherence,
      cti: params.photonOverlay.cti,
    },
    params.hammerReason,
    params.containerHash as `0x${string}`,
    params.source,
  ]
}

function encodeStoreData(abi: readonly unknown[], functionName: string, args: readonly unknown[]): Hex {
  const encode = encodeFunctionData as unknown as (req: {
    abi: readonly unknown[]
    functionName: string
    args: readonly unknown[]
  }) => Hex
  return encode({ abi, functionName, args })
}

function estimateStoreGas(client: object, account: `0x${string}`, abi: readonly unknown[], functionName: string, args: readonly unknown[]): Promise<bigint> {
  const estimate = (client as { estimateContractGas: (req: never) => Promise<bigint> }).estimateContractGas
  return estimate({
    address: CONTRACT_ADDRESS,
    abi,
    functionName,
    args,
    account,
  } as never)
}

/**
 * True when the signer can pay estimated gasLimit × maxFeePerGas plus L1 data-fee headroom.
 * A test hook skips the RPC quote. A quote failure is not enough balance: the caller must not settle.
 */
/**
 * `chained`: this branch's registry. `storeContainer` recomputes the digest
 * against its own `latestContainerHash` and takes `_photonOverlay`.
 * `legacy-deployed`: the registry at CONTRACT_ADDRESS today. Its
 * `storeContainer` has no `_photonOverlay` and stores the caller hash as given.
 * The newer selector does not match that bytecode, so the call reverts and
 * storage is unchanged. Callers encode the deployed signature instead.
 */
export type RegistryGeneration = 'v2' | 'chained' | 'legacy-deployed'

export interface PreparedChainStore {
  generation: RegistryGeneration
  container: ContainerVortex
  abi: readonly object[]
  args: readonly unknown[]
  functionName: 'storeContainer' | 'storeContainerV2'
}

export interface ChainPersistProbe {
  generation: RegistryGeneration
  chainHead?: string
}

let chainPersistProbe: ChainPersistProbe | null = null

export function setChainPersistProbeForTests(probe: ChainPersistProbe | null): void {
  chainPersistProbe = probe
}

const latestHashAbi = [{
  type: 'function',
  name: 'latestContainerHash',
  stateMutability: 'view',
  inputs: [],
  outputs: [{ type: 'bytes32' }],
}] as const

function readOnlyClient() {
  return createPublicClient({
    chain: baseMainnet,
    transport: buildReadTransport(),
  })
}

/** Deployed registry `storeContainer` without `_photonOverlay`. */
export const LEGACY_STORE_SELECTOR = '0x7e789762' as const

interface StoreAbiItem extends AbiFunction {
  inputs: AbiFunction['inputs']
}

function storeContainerAbi(abi: readonly object[], legacy: boolean): StoreAbiItem {
  const full = abi.find((item) => {
    const entry = item as { type?: string; name?: string }
    return entry.type === 'function' && entry.name === 'storeContainer'
  }) as StoreAbiItem | undefined
  if (!full) throw new Error('registry ABI has no storeContainer')
  if (!legacy) return full
  return { ...full, inputs: full.inputs.filter((input) => input.name !== '_photonOverlay') }
}

function skyStoreAbi(abi: readonly object[]): StoreAbiItem {
  const full = abi.find((item) => {
    const entry = item as { type?: string; name?: string }
    return entry.type === 'function' && entry.name === 'storeContainerV2'
  }) as StoreAbiItem | undefined
  if (!full) throw new Error('registry ABI has no storeContainerV2')
  return full
}

/** Selector of `storeContainer`. `legacy` drops `_photonOverlay`. */
export function storeContainerSelector(abi: readonly object[], legacy: boolean): `0x${string}` {
  return toFunctionSelector(storeContainerAbi(abi, legacy))
}

export function generationFromBytecode(
  code: string,
  legacySelector: string,
  chainedSelector: string,
  skySelector: string,
): RegistryGeneration {
  const hex = code.toLowerCase()
  if (hex.includes(skySelector.slice(2).toLowerCase())) return 'v2'
  if (hex.includes(chainedSelector.slice(2).toLowerCase())) return 'chained'
  if (hex.includes(legacySelector.slice(2).toLowerCase())) return 'legacy-deployed'
  throw new Error('registry bytecode has neither storeContainer selector')
}

interface RegistryInspection {
  bytecode: `0x${string}`
  chainHead?: string
}

let registryInspectionForTests: RegistryInspection | null = null
let generationCache: { code: string; generation: RegistryGeneration } | null = null

export function setRegistryInspectionForTests(inspection: RegistryInspection | null): void {
  registryInspectionForTests = inspection
  generationCache = null
}

export function resetRegistryGenerationCacheForTests(): void {
  generationCache = null
}

function asBytes32(value: unknown): string {
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error('latestContainerHash did not return a 32-byte digest')
  }
  return value
}

async function registryBytecode(client: object): Promise<string> {
  if (registryInspectionForTests) return registryInspectionForTests.bytecode
  const code = await (client as {
    getBytecode: (args: { address: `0x${string}` }) => Promise<`0x${string}` | undefined>
  }).getBytecode({ address: CONTRACT_ADDRESS })
  if (typeof code !== 'string' || code === '0x' || code.length < 10) {
    throw new Error('registry bytecode missing')
  }
  return code
}

/** Bytecode selectors, cached by the code that was read. A revert string is not a version. */
export async function detectRegistryGeneration(client: object): Promise<RegistryGeneration> {
  const code = await registryBytecode(client)
  if (generationCache?.code === code) return generationCache.generation
  const abi = await loadRegistryAbi()
  const generation = generationFromBytecode(
    code,
    storeContainerSelector(abi, true),
    storeContainerSelector(abi, false),
    toFunctionSelector(skyStoreAbi(abi)),
  )
  generationCache = { code, generation }
  return generation
}

async function readChainHead(client: object): Promise<string> {
  if (registryInspectionForTests?.chainHead) return asBytes32(registryInspectionForTests.chainHead)
  const value = await readContractView(client, {
    address: CONTRACT_ADDRESS,
    abi: latestHashAbi,
    functionName: 'latestContainerHash',
  })
  return asBytes32(value)
}

let chainWriteLock: Promise<void> = Promise.resolve()

/** One persist at a time, from the head read through the send. */
export async function withChainWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  let release: () => void = () => {}
  const prev = chainWriteLock
  chainWriteLock = new Promise<void>((resolve) => {
    release = resolve
  })
  await prev
  try {
    return await fn()
  } finally {
    release()
  }
}

function abiWithoutPhotonOverlay(abi: readonly object[]): object[] {
  return abi.map((item) => {
    const entry = item as { type?: string; name?: string; inputs?: { name?: string }[] }
    if (entry.type !== 'function' || entry.name !== 'storeContainer' || !entry.inputs) return item
    return { ...entry, inputs: entry.inputs.filter((input) => input.name !== '_photonOverlay') }
  })
}

/** Deployed `storeContainer` argument order, without `_photonOverlay`. */
function legacyStoreArgs(container: ContainerVortex): readonly unknown[] {
  const args = [...storeContainerArgs(container)]
  args.splice(6, 1)
  return args
}

function skyStoreArgs(container: ContainerVortex): readonly unknown[] {
  const proof = container.solarProof
  if (!proof) throw new Error('v2 store requires a solar proof')
  return [
    ...storeContainerArgs(container),
    {
      snapshotHash: proof.snapshotHash,
      solarReferenceTdf: proof.solarReferenceTdf,
      spectralIndex: proof.spectralIndex,
      solarGematriaResonance: proof.solarGematriaResonance,
      fusionSealed: proof.fusionSealed,
      scoreSpec: proof.scoreSpec,
      proposalTdf: proof.proposalTdf,
    },
  ]
}

/**
 * Bytes for one `storeContainer` call.
 * A chained registry links `previous` to the on-chain head, not to a Redis
 * container that was never stored. A legacy registry keeps the caller's hash
 * and omits `_photonOverlay`.
 */
function preparedStore(
  generation: RegistryGeneration,
  container: ContainerVortex,
  abi: readonly object[],
  head: string,
): PreparedChainStore {
  if (generation === 'legacy-deployed') {
    return {
      generation,
      container,
      abi: abiWithoutPhotonOverlay(abi),
      args: legacyStoreArgs(container),
      functionName: 'storeContainer',
    }
  }
  if (generation === 'v2' && container.solarProof) {
    const linked = relinkSkyProof(container, head)
    return {
      generation,
      container: linked,
      abi,
      args: skyStoreArgs(linked),
      functionName: 'storeContainerV2',
    }
  }
  const linked = relinkContainerToChainHead(container, head)
  return { generation, container: linked, abi, args: storeContainerArgs(linked), functionName: 'storeContainer' }
}

export async function prepareChainStore(
  container: ContainerVortex,
  publicClient?: object,
): Promise<PreparedChainStore> {
  const abi = await loadRegistryAbi()
  if (chainPersistProbe?.generation === 'legacy-deployed') {
    return preparedStore('legacy-deployed', container, abi, '')
  }
  if (chainPersistProbe?.generation === 'chained' || chainPersistProbe?.generation === 'v2') {
    return preparedStore(chainPersistProbe.generation, container, abi, chainPersistProbe.chainHead ?? ZERO_CONTAINER_HASH)
  }
  const client = publicClient ?? readOnlyClient()
  const generation = await detectRegistryGeneration(client)
  if (generation === 'legacy-deployed') return preparedStore(generation, container, abi, '')
  return preparedStore(generation, container, abi, await readChainHead(client))
}

/** Previous digest for a container that will be stored on-chain. */
export async function chainPreviousForNewContainer(redisHead: string): Promise<string> {
  if (chainPersistProbe?.generation === 'legacy-deployed') return redisHead
  if (chainPersistProbe?.generation === 'chained' || chainPersistProbe?.generation === 'v2') {
    return chainPersistProbe.chainHead ?? ZERO_CONTAINER_HASH
  }
  const client = readOnlyClient()
  const generation = await detectRegistryGeneration(client)
  if (generation === 'legacy-deployed') return redisHead
  return readChainHead(client)
}

export async function deployerCanPayStoreGas(container: ContainerVortex): Promise<boolean> {
  if (gasCheckForTests) return gasCheckForTests(container)
  try {
    const { publicClient, account } = getContractClient()
    const prepared = await prepareChainStore(container, publicClient)
    const data = encodeStoreData(prepared.abi, prepared.functionName, prepared.args)
    const gasLimit = await estimateStoreGas(publicClient, account.address, prepared.abi, prepared.functionName, prepared.args)
    const fees = await (publicClient as { estimateFeesPerGas: () => Promise<{ maxFeePerGas?: bigint }> }).estimateFeesPerGas()
    if (fees.maxFeePerGas === undefined) return false
    const l1 = await readContractView(publicClient, {
      address: BASE_L1_BLOCK_ORACLE,
      abi: l1FeeAbi,
      functionName: 'getL1Fee',
      args: [data],
    })
    if (typeof l1 !== 'bigint') return false
    const balance = await publicClient.getBalance({ address: account.address })
    return balance >= persistGasWei(gasLimit, fees.maxFeePerGas, l1)
  } catch {
    return false
  }
}

export async function persistContainerToChain(container: ContainerVortex): Promise<{ txHash: string; container: ContainerVortex }> {
  return withChainWriteLock(async () => {
    const { walletClient, publicClient } = getContractClient()
    const prepared = await prepareChainStore(container, publicClient)
    if (!(await deployerCanPayStoreGas(prepared.container))) {
      throw new Error('deployer gas balance too low')
    }

    const txHash = await writeContractTx(walletClient, {
      address: CONTRACT_ADDRESS,
      abi: prepared.abi,
      functionName: prepared.functionName,
      args: prepared.args,
    })

    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
    return { txHash: receipt.transactionHash, container: prepared.container }
  })
}
