import { createHash } from 'crypto'
import { encodeAbiParameters, parseAbiParameters } from 'viem'
import type { EnhancedGovernanceDecision } from './dynamoSolarGovernance.js'
import type { StructuredDerivativeProposal } from './structuredProposal.js'
import { PHOTON_FACTOR } from './tlmConstants.js'

export interface ContainerSolarSnapshot {
  timestamp: number
  activityLevel: string
  xrayFlux: number
  kpIndex: number
  protonFlux: number
  magnetometer: number
  solarTdf: number
}

export interface ContainerResonanceProfile {
  fullBox7DComposite: number
  fullBox7DVerdict: string
  waveProximity: number
  phaseAlignment: number
  calibratedVortex: number
  calibratedSync: number
  neuralProximity: number
  neuralVortex: number
  gematriaResonance: number
  structuralResonance: number
  verdict: string
  confidence: number
}

export interface ContainerMoralOverlay {
  trinitariumMoralScore: number
  virtueAlignment: number
  moralSafety: number
  intentAlignment: number
  trinitariumGematriaFusion: number
  moralNumerologicalTension: string
}

export interface ContainerVortex {
  containerId: string
  timestamp: number
  proposalHash: string
  solarSnapshot: ContainerSolarSnapshot
  resonanceProfile: ContainerResonanceProfile
  moralOverlay: ContainerMoralOverlay
  hammerReason: string
  vortexMessage?: string
  previousContainerHash: string
  containerHash: string
  source: 'human' | 'agent' | 'ambient'
  // Phase 6 photon factor fields
  photonFactorApplied?: boolean
  dualBlackHoleTotal?: number
  phaseCoherence?: number
  cti?: number
}

const SCALE_1E18 = 1e18
const XRAY_SCALE = 1e9
const KP_SCALE = 1e2
const PHOTON_SCALE = 1e9

/** Genesis link: 32 zero bytes. Matches `latestContainerHash` before the first store. */
export const ZERO_CONTAINER_HASH = '0x' + '0'.repeat(64)

/**
 * `Math.round((4/9) * 1e9)`. Same constant as
 * `TemporalContainerRegistry.PHOTON_FACTOR_SCALED`.
 */
export const PHOTON_FACTOR_SCALED = BigInt(Math.round(PHOTON_FACTOR * PHOTON_SCALE))

export type ContainerHashScheme = 'chained' | 'legacy'

export interface ContainerCommitment {
  proposalHash: `0x${string}`
  timestamp: bigint
  resonance7D: bigint
  gematria: bigint
  moral: bigint
  fusion: bigint
  photonFactorScaled: bigint
  previousContainerHash: `0x${string}`
}

function asBytes32(hex: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('expected a 32-byte hex digest')
  }
  return hex as `0x${string}`
}

/**
 * Chained digest. Same bytes as `computeContainerHash` in
 * `contracts/TemporalContainer.sol`: sha256(abi.encode(... previousContainerHash)).
 * Changing the payload or any earlier digest changes this value.
 */
export function chainedContainerHash(commitment: ContainerCommitment): string {
  const encoded = encodeAbiParameters(
    parseAbiParameters('bytes32, uint256, uint256, uint256, uint256, uint256, uint256, bytes32'),
    [
      commitment.proposalHash,
      commitment.timestamp,
      commitment.resonance7D,
      commitment.gematria,
      commitment.moral,
      commitment.fusion,
      commitment.photonFactorScaled,
      commitment.previousContainerHash,
    ],
  )
  return '0x' + createHash('sha256').update(Buffer.from(encoded.slice(2), 'hex')).digest('hex')
}

/**
 * Pre-fix digest: SHA-256 of the JSON object that did not include
 * `previousContainerHash`. Historical containers still match this.
 * The link is not part of the preimage, so this scheme does not carry a
 * tamper forward to later records.
 */
export function legacyContainerHash(input: {
  proposalHash: string
  timestamp: number
  resonance7D: number
  gematria: number
  moral: number
  fusion: number
}): string {
  return '0x' + createHash('sha256')
    .update(JSON.stringify({
      proposalHash: input.proposalHash,
      timestamp: input.timestamp,
      resonance7D: input.resonance7D,
      gematria: input.gematria,
      moral: input.moral,
      fusion: input.fusion,
      photonFactor: PHOTON_FACTOR,
    }))
    .digest('hex')
}

export function commitmentFromContainer(container: ContainerVortex): ContainerCommitment {
  return {
    proposalHash: asBytes32(container.proposalHash),
    timestamp: BigInt(Math.floor(container.timestamp)),
    resonance7D: scaleToUint256(container.resonanceProfile.fullBox7DComposite),
    gematria: scaleToUint256(container.resonanceProfile.gematriaResonance),
    moral: scaleToUint256(container.moralOverlay.trinitariumMoralScore),
    fusion: scaleToUint256(container.moralOverlay.trinitariumGematriaFusion),
    photonFactorScaled: PHOTON_FACTOR_SCALED,
    previousContainerHash: asBytes32(container.previousContainerHash || ZERO_CONTAINER_HASH),
  }
}

/**
 * Recompute the digest from the payload. A chained record matches
 * `chainedContainerHash`. A container stored before the link was committed
 * matches `legacyContainerHash` and is reported as `legacy`.
 */
export function verifyContainerRecord(container: ContainerVortex): {
  valid: boolean
  scheme: ContainerHashScheme | 'none'
} {
  let chained = ''
  try {
    chained = chainedContainerHash(commitmentFromContainer(container))
  } catch {
    chained = ''
  }
  if (chained && chained.toLowerCase() === container.containerHash.toLowerCase()) {
    return { valid: true, scheme: 'chained' }
  }
  const legacy = legacyContainerHash({
    proposalHash: container.proposalHash,
    timestamp: container.timestamp,
    resonance7D: container.resonanceProfile.fullBox7DComposite,
    gematria: container.resonanceProfile.gematriaResonance,
    moral: container.moralOverlay.trinitariumMoralScore,
    fusion: container.moralOverlay.trinitariumGematriaFusion,
  })
  if (legacy.toLowerCase() === container.containerHash.toLowerCase()) {
    return { valid: true, scheme: 'legacy' }
  }
  return { valid: false, scheme: 'none' }
}

/**
 * Walk `previousContainerHash` through `records`, keyed by `containerHash`.
 * Slot 0 is the parent digest. A zero digest, or a digest with no record,
 * ends the walk; the remaining slots are the zero digest. This is the
 * off-chain form of `getAncestors`.
 */
export function getAncestorHashes(
  records: readonly ContainerVortex[],
  containerHash: string,
  count: number,
): string[] {
  const byHash = new Map(records.map(record => [record.containerHash.toLowerCase(), record]))
  const start = byHash.get(containerHash.toLowerCase())
  if (!start || count <= 0) return []
  const out: string[] = []
  let current = start.previousContainerHash
  for (let i = 0; i < count; i++) {
    out.push(current)
    const normalized = current.toLowerCase()
    if (normalized === ZERO_CONTAINER_HASH || !byHash.has(normalized)) {
      for (let j = i + 1; j < count; j++) out.push(ZERO_CONTAINER_HASH)
      break
    }
    current = byHash.get(normalized)!.previousContainerHash
  }
  return out
}

function scaleToUint256(value: number): bigint {
  return BigInt(Math.round(value * SCALE_1E18))
}

function scaleXray(value: number): bigint {
  return BigInt(Math.round(value * XRAY_SCALE))
}

function scaleKp(value: number): bigint {
  return BigInt(Math.round(value * KP_SCALE))
}

function scalePhoton(value: number | undefined): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0n
  return BigInt(Math.round(value * PHOTON_SCALE))
}

/** Same bytes32 the chain container uses: sha256 of the proposal text. */
export function hashProposalText(proposalText: string): string {
  return '0x' + createHash('sha256').update(proposalText).digest('hex')
}

function planetaryKp(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0
  return Math.min(value, 9)
}

export function governanceToContainer(
  decision: EnhancedGovernanceDecision,
  proposalText: string,
  source: 'human' | 'agent' | 'ambient' = 'human',
  previousHash?: string,
  extras?: { dualBlackHoleTotal?: number; phaseCoherence?: number; cti?: number },
): ContainerVortex {
  const timestamp = Math.floor(Date.now() / 1000)
  const proposalHash = hashProposalText(proposalText)

  const solarSnapshot: ContainerSolarSnapshot = {
    timestamp,
    activityLevel: decision.solarContext?.solarActivityLevel ?? 'quiet',
    xrayFlux: decision.solarContext?.solarIsotopicResonance ?? 0,
    kpIndex: planetaryKp(decision.solarContext?.kpIndex),
    protonFlux: 0,
    magnetometer: 0,
    solarTdf: decision.solarContext?.proposalTdf ?? 0,
  }

  const resonanceProfile: ContainerResonanceProfile = {
    fullBox7DComposite: decision.fullBox7DComposite ?? 0,
    fullBox7DVerdict: decision.fullBox7DVerdict ?? 'NEEDS_REVISION',
    waveProximity: decision.waveProximity ?? 0,
    phaseAlignment: decision.phaseAlignment ?? 0,
    calibratedVortex: decision.resonanceScore ?? decision.fullBoxVortexAlignment ?? 0,
    calibratedSync: decision.synchronization ?? 0,
    neuralProximity: decision.fullBoxNeuralProximity ?? 0,
    neuralVortex: decision.fullBoxNeuralVortex ?? 0,
    gematriaResonance: decision.gematriaResonance ?? decision.fullBoxGematriaResonance ?? 0,
    structuralResonance: decision.structuralResonance ?? 0,
    verdict: decision.recommendation ?? decision.finalRecommendation ?? 'NEEDS_REVISION',
    confidence: decision.confidence ?? 0.5,
  }

  const moralOverlay: ContainerMoralOverlay = {
    trinitariumMoralScore: decision.trinitariumMoralScore ?? 0.5,
    virtueAlignment: decision.trinitariumVirtueAlignment ?? 0.5,
    moralSafety: decision.trinitariumHarmPotential != null
      ? 1 - decision.trinitariumHarmPotential
      : 0.85,
    intentAlignment: decision.trinitariumIntentAlignment ?? 0.5,
    trinitariumGematriaFusion: decision.trinitariumGematriaFusion ?? 0,
    moralNumerologicalTension: decision.moralNumerologicalTension ?? 'Mild',
  }

  const containerId = '0x' + createHash('sha256')
    .update(proposalHash + timestamp.toString())
    .digest('hex')

  const previousContainerHash = previousHash ?? ZERO_CONTAINER_HASH
  const containerHash = chainedContainerHash({
    proposalHash: asBytes32(proposalHash),
    timestamp: BigInt(timestamp),
    resonance7D: scaleToUint256(resonanceProfile.fullBox7DComposite),
    gematria: scaleToUint256(resonanceProfile.gematriaResonance),
    moral: scaleToUint256(moralOverlay.trinitariumMoralScore),
    fusion: scaleToUint256(moralOverlay.trinitariumGematriaFusion),
    photonFactorScaled: PHOTON_FACTOR_SCALED,
    previousContainerHash: asBytes32(previousContainerHash),
  })

  return {
    containerId,
    timestamp,
    proposalHash,
    solarSnapshot,
    resonanceProfile,
    moralOverlay,
    hammerReason: decision.hammerReason ?? '',
    vortexMessage: decision.vortexMessage,
    previousContainerHash,
    containerHash,
    source,
    photonFactorApplied: true,
    dualBlackHoleTotal: extras?.dualBlackHoleTotal,
    phaseCoherence: extras?.phaseCoherence,
    cti: extras?.cti,
  }
}

export function containerToContractParams(container: ContainerVortex) {
  return {
    containerId: container.containerId,
    timestamp: BigInt(Math.floor(container.timestamp)),
    proposalHash: container.proposalHash,
    solarSnapshot: {
      timestamp: BigInt(container.solarSnapshot.timestamp),
      activityLevel: container.solarSnapshot.activityLevel,
      xrayFlux: scaleXray(container.solarSnapshot.xrayFlux),
      kpIndex: scaleKp(container.solarSnapshot.kpIndex),
      protonFlux: BigInt(Math.round(container.solarSnapshot.protonFlux)),
      magnetometer: BigInt(Math.round(container.solarSnapshot.magnetometer)),
      solarTdf: BigInt(Math.round(container.solarSnapshot.solarTdf)),
    },
    resonanceProfile: {
      fullBox7DComposite: scaleToUint256(container.resonanceProfile.fullBox7DComposite),
      fullBox7DVerdict: container.resonanceProfile.fullBox7DVerdict,
      waveProximity: scaleToUint256(container.resonanceProfile.waveProximity),
      phaseAlignment: scaleToUint256(container.resonanceProfile.phaseAlignment),
      calibratedVortex: scaleToUint256(container.resonanceProfile.calibratedVortex),
      calibratedSync: scaleToUint256(container.resonanceProfile.calibratedSync),
      neuralProximity: scaleToUint256(container.resonanceProfile.neuralProximity),
      neuralVortex: scaleToUint256(container.resonanceProfile.neuralVortex),
      gematriaResonance: scaleToUint256(container.resonanceProfile.gematriaResonance),
      structuralResonance: scaleToUint256(container.resonanceProfile.structuralResonance),
      verdict: container.resonanceProfile.verdict,
      confidence: scaleToUint256(container.resonanceProfile.confidence),
    },
    moralOverlay: {
      trinitariumMoralScore: scaleToUint256(container.moralOverlay.trinitariumMoralScore),
      virtueAlignment: scaleToUint256(container.moralOverlay.virtueAlignment),
      moralSafety: scaleToUint256(container.moralOverlay.moralSafety),
      intentAlignment: scaleToUint256(container.moralOverlay.intentAlignment),
      trinitariumGematriaFusion: scaleToUint256(container.moralOverlay.trinitariumGematriaFusion),
      moralNumerologicalTension: container.moralOverlay.moralNumerologicalTension,
    },
    photonOverlay: {
      photonFactorApplied: container.photonFactorApplied ?? true,
      dualBlackHoleTotal: scalePhoton(container.dualBlackHoleTotal),
      phaseCoherence: scaleToUint256(container.phaseCoherence ?? 0),
      cti: BigInt(Math.round(container.cti ?? 0)),
    },
    hammerReason: container.hammerReason,
    containerHash: container.containerHash,
    source: container.source,
  }
}

export function determineSource(
  input: string | StructuredDerivativeProposal,
): 'human' | 'agent' | 'ambient' {
  if (typeof input === 'string') return 'human'
  if (!input.source) {
    process.stderr.write('[determineSource] Proposal missing source field — treating as human\n')
    return 'human'
  }
  return input.source as 'human' | 'agent' | 'ambient'
}
