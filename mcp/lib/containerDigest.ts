import { createHash } from 'crypto'
import { encodeAbiParameters, parseAbiParameters } from 'viem'
import { PHOTON_FACTOR } from './tlmConstants.js'

const SCALE_1E18 = 1e18
const PHOTON_SCALE = 1e9

/** Genesis link: 32 zero bytes. Matches `latestContainerHash` before the first store. */
export const ZERO_CONTAINER_HASH = '0x' + '0'.repeat(64)

/**
 * `Math.round((4/9) * 1e9)`. Same constant as
 * `TemporalContainerRegistry.PHOTON_FACTOR_SCALED`.
 */
export const PHOTON_FACTOR_SCALED = BigInt(Math.round(PHOTON_FACTOR * PHOTON_SCALE))

/** Short code for sun-gematria-tdf-v1. v1 containers do not carry this proof. */
export const SCORE_SPEC_SUN_GEMATRIA = 2

export interface SolarProofCommitment {
  snapshotHash: `0x${string}`
  solarReferenceTdf: bigint
  spectralIndex: bigint
  solarGematriaResonance: bigint
  fusionSealed: bigint
  scoreSpec: number
  proposalTdf: bigint
}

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

function scaleToUint256(value: number): bigint {
  return BigInt(Math.round(value * SCALE_1E18))
}

/**
 * Chained digest. Same bytes as `computeContainerHash` in
 * `contracts/TemporalContainer.sol`:
 * sha256(abi.encode(proposalHash, timestamp, resonance7D, gematria, moral,
 * fusion, photonFactorScaled, previousContainerHash)).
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
 * v2 digest. The first eight words match `chainedContainerHash`. The next
 * seven seal the sky proof. `scoreSpec` is a uint256 word of the short code.
 */
export function chainedContainerHashV2(commitment: ContainerCommitment, proof: SolarProofCommitment): string {
  if (proof.scoreSpec !== SCORE_SPEC_SUN_GEMATRIA) {
    throw new Error('expected score spec 2')
  }
  const encoded = encodeAbiParameters(
    parseAbiParameters('bytes32, uint256, uint256, uint256, uint256, uint256, uint256, bytes32, bytes32, uint256, uint256, uint256, uint256, uint256, uint256'),
    [
      commitment.proposalHash,
      commitment.timestamp,
      commitment.resonance7D,
      commitment.gematria,
      commitment.moral,
      commitment.fusion,
      commitment.photonFactorScaled,
      commitment.previousContainerHash,
      proof.snapshotHash,
      proof.solarReferenceTdf,
      proof.spectralIndex,
      proof.solarGematriaResonance,
      proof.fusionSealed,
      BigInt(proof.scoreSpec),
      proof.proposalTdf,
    ],
  )
  return '0x' + createHash('sha256').update(Buffer.from(encoded.slice(2), 'hex')).digest('hex')
}

/**
 * Scores and the previous digest, scaled the way `computeContainerHash` reads
 * them. Both `governanceToContainer` implementations call this.
 */
export function commitmentFromScores(input: {
  proposalHash: string
  timestamp: number
  resonance7D: number
  gematria: number
  moral: number
  fusion: number
  previousContainerHash?: string
}): ContainerCommitment {
  return {
    proposalHash: asBytes32(input.proposalHash),
    timestamp: BigInt(Math.floor(input.timestamp)),
    resonance7D: scaleToUint256(input.resonance7D),
    gematria: scaleToUint256(input.gematria),
    moral: scaleToUint256(input.moral),
    fusion: scaleToUint256(input.fusion),
    photonFactorScaled: PHOTON_FACTOR_SCALED,
    previousContainerHash: asBytes32(input.previousContainerHash || ZERO_CONTAINER_HASH),
  }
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
