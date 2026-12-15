import { createHash } from 'crypto'
import type { EnhancedGovernanceDecision } from './dynamoSolarGovernance.js'
import type { StructuredDerivativeProposal } from './structuredProposal.js'
import {
  ZERO_CONTAINER_HASH,
  SCORE_SPEC_SUN_GEMATRIA,
  chainedContainerHash,
  chainedContainerHashV2,
  commitmentFromScores,
  legacyContainerHash,
  type ContainerCommitment,
  type ContainerHashScheme,
  type SolarProofCommitment,
} from './containerDigest.js'

export {
  PHOTON_FACTOR_SCALED,
  ZERO_CONTAINER_HASH,
  chainedContainerHash,
  commitmentFromScores,
  legacyContainerHash,
  type ContainerCommitment,
  type ContainerHashScheme,
} from './containerDigest.js'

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
  solarProof?: SolarProofCommitment
}

const SCALE_1E18 = 1e18
const XRAY_SCALE = 1e9
const KP_SCALE = 1e2
const PHOTON_SCALE = 1e9

/** Recompute the digest so it commits to `chainHead`, the registry's latest hash. */
export function relinkContainerToChainHead(container: ContainerVortex, chainHead: string): ContainerVortex {
  const head = chainHead || ZERO_CONTAINER_HASH
  const containerHash = chainedContainerHash(commitmentFromScores({
    proposalHash: container.proposalHash,
    timestamp: container.timestamp,
    resonance7D: container.resonanceProfile.fullBox7DComposite,
    gematria: container.resonanceProfile.gematriaResonance,
    moral: container.moralOverlay.trinitariumMoralScore,
    fusion: container.moralOverlay.trinitariumGematriaFusion,
    previousContainerHash: head,
  }))
  if (
    container.previousContainerHash.toLowerCase() === head.toLowerCase() &&
    container.containerHash.toLowerCase() === containerHash.toLowerCase()
  ) {
    return container
  }
  return { ...container, previousContainerHash: head, containerHash }
}

/** Recompute the v2 digest so it commits to `chainHead` and the sky proof. */
export function relinkSkyProof(container: ContainerVortex, chainHead: string): ContainerVortex {
  const proof = container.solarProof
  if (!proof) return relinkContainerToChainHead(container, chainHead)
  const head = chainHead || ZERO_CONTAINER_HASH
  const containerHash = chainedContainerHashV2(commitmentFromScores({
    proposalHash: container.proposalHash,
    timestamp: container.timestamp,
    resonance7D: container.resonanceProfile.fullBox7DComposite,
    gematria: container.resonanceProfile.gematriaResonance,
    moral: container.moralOverlay.trinitariumMoralScore,
    fusion: container.moralOverlay.trinitariumGematriaFusion,
    previousContainerHash: head,
  }), proof)
  if (
    container.previousContainerHash.toLowerCase() === head.toLowerCase() &&
    container.containerHash.toLowerCase() === containerHash.toLowerCase()
  ) {
    return container
  }
  return { ...container, previousContainerHash: head, containerHash }
}

export function commitmentFromContainer(container: ContainerVortex): ContainerCommitment {
  return commitmentFromScores({
    proposalHash: container.proposalHash,
    timestamp: container.timestamp,
    resonance7D: container.resonanceProfile.fullBox7DComposite,
    gematria: container.resonanceProfile.gematriaResonance,
    moral: container.moralOverlay.trinitariumMoralScore,
    fusion: container.moralOverlay.trinitariumGematriaFusion,
    previousContainerHash: container.previousContainerHash,
  })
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
  if (container.solarProof) {
    try {
      const sky = chainedContainerHashV2(commitmentFromContainer(container), container.solarProof)
      if (sky.toLowerCase() === container.containerHash.toLowerCase()) {
        return { valid: true, scheme: 'chained' }
      }
    } catch {
      // A proof that is not score spec 2 falls through to the v1 digest.
    }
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

export function solarProofFromDecision(decision: EnhancedGovernanceDecision): SolarProofCommitment | undefined {
  if (decision.verifyOnly || decision.solarProvenance?.pinned) return undefined
  if (decision.scoreSpecVersion !== 'sun-gematria-tdf-v1') return undefined
  const rawHash = decision.solarProvenance?.snapshotHash
  const spectral = decision.solarProvenance?.values?.spectralIndex
  const solarReferenceTdf = decision.solarContext?.solarReferenceTdf
  const proposalTdf = decision.solarContext?.proposalTdf
  const solarGematriaResonance = decision.solarGematriaResonance
  const fusionSealed = decision.fusionSealed
  if (typeof rawHash !== 'string' || !/^[0-9a-fA-F]{64}$/.test(rawHash)) return undefined
  if (typeof spectral !== 'number' || !Number.isFinite(spectral) || spectral < 0 || spectral > 15) return undefined
  if (typeof solarReferenceTdf !== 'number' || !Number.isFinite(solarReferenceTdf) || solarReferenceTdf < 0) return undefined
  if (typeof proposalTdf !== 'number' || !Number.isFinite(proposalTdf) || proposalTdf < 0) return undefined
  if (typeof solarGematriaResonance !== 'number' || !Number.isFinite(solarGematriaResonance) || solarGematriaResonance < 0) return undefined
  if (typeof fusionSealed !== 'number' || !Number.isFinite(fusionSealed) || fusionSealed < 0) return undefined
  return {
    snapshotHash: `0x${rawHash}`,
    solarReferenceTdf: BigInt(Math.round(solarReferenceTdf)),
    spectralIndex: BigInt(Math.round(spectral * SCALE_1E18)),
    solarGematriaResonance: BigInt(Math.round(solarGematriaResonance * SCALE_1E18)),
    fusionSealed: BigInt(Math.round(fusionSealed * SCALE_1E18)),
    scoreSpec: SCORE_SPEC_SUN_GEMATRIA,
    proposalTdf: BigInt(Math.round(proposalTdf)),
  }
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
  const pinned = decision.solarProvenance?.pinned === true || decision.verifyOnly === true
  const observedMs = !pinned && decision.solarProvenance?.observationTime
    ? Date.parse(decision.solarProvenance.observationTime)
    : Number.NaN

  const solarSnapshot: ContainerSolarSnapshot = {
    timestamp: Number.isFinite(observedMs) ? Math.floor(observedMs / 1000) : timestamp,
    activityLevel: decision.solarContext?.solarActivityLevel ?? 'quiet',
    xrayFlux: pinned ? 0 : (decision.solarContext?.xrayLong ?? 0),
    kpIndex: planetaryKp(decision.solarContext?.kpIndex),
    protonFlux: decision.solarContext?.protonFlux ?? 0,
    magnetometer: decision.solarContext?.magnetometer ?? 0,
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
  const containerHash = chainedContainerHash(commitmentFromScores({
    proposalHash,
    timestamp,
    resonance7D: resonanceProfile.fullBox7DComposite,
    gematria: resonanceProfile.gematriaResonance,
    moral: moralOverlay.trinitariumMoralScore,
    fusion: moralOverlay.trinitariumGematriaFusion,
    previousContainerHash,
  }))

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
    solarProof: solarProofFromDecision(decision),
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
