import { governanceToContainer, relinkSkyProof, type ContainerVortex } from './lib/temporalContainer.js'
import { broadcastStore, receiptEnv } from './nearBroadcast.js'

type Decision = Parameters<typeof governanceToContainer>[0]

function word(value: number): string {
  return BigInt(Math.round(value * 1e18)).toString()
}

function bare(hash: string): string {
  return hash.startsWith('0x') ? hash.slice(2) : hash
}

function registryContract(env: NodeJS.ProcessEnv): string {
  const contract = env.NEAR_REGISTRY_CONTRACT?.trim() || ''
  if (!contract) throw new Error('Registry is not configured')
  return contract
}

export async function latestContainerHash(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Promise<string> {
  const cfg = receiptEnv(env)
  const response = await fetchImpl(cfg.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'latest',
      method: 'query',
      params: {
        request_type: 'call_function',
        finality: 'final',
        account_id: registryContract(env),
        method_name: 'latest_container_hash',
        args_base64: Buffer.from('{}').toString('base64'),
      },
    }),
  })
  const parsed = await response.json() as { result?: { result?: number[] }; error?: { message?: string } }
  if (parsed.error) throw new Error(parsed.error.message || 'latest hash failed')
  const bytes = parsed.result?.result
  if (!bytes) throw new Error('latest hash missing')
  return JSON.parse(Buffer.from(bytes).toString('utf8')) as string
}

export interface PreparedRegistry {
  container: ContainerVortex
  citation: string
}

let skyReady: boolean | null = null

/** True when the deployed registry exposes the v2 proof. A missing method stays on v1. */
export async function registryHasSkyProof(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (skyReady != null) return skyReady
  const cfg = receiptEnv(env)
  const response = await fetchImpl(cfg.rpc, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'sky',
      method: 'query',
      params: {
        request_type: 'call_function',
        finality: 'final',
        account_id: registryContract(env),
        method_name: 'get_solar_proof_v2',
        args_base64: Buffer.from(JSON.stringify({ container_id: '0x' + '11'.repeat(32) })).toString('base64'),
      },
    }),
  })
  const parsed = await response.json() as { error?: { message?: string; data?: string } }
  const text = `${parsed.error?.message || ''} ${parsed.error?.data || ''}`.toLowerCase()
  skyReady = !/method\s*not\s*found|methodresolveerror|unknown method/.test(text)
  return skyReady
}

export function resetRegistrySkyProbeForTests(): void {
  skyReady = null
}

export async function prepareRegistryStore(decision: Decision, proposal: string, env: NodeJS.ProcessEnv = process.env): Promise<PreparedRegistry> {
  const previous = await latestContainerHash(env)
  const drafted = governanceToContainer(decision, proposal, 'agent', previous)
  const useSky = Boolean(drafted.solarProof) && await registryHasSkyProof(env)
  const container = useSky
    ? relinkSkyProof(drafted, previous)
    : { ...drafted, solarProof: undefined }
  return { container, citation: bare(container.containerHash) }
}

export async function sendRegistryStore(prepared: PreparedRegistry, input: {
  mailbox: string
  jobId: number
  result: string
  proposal: string
}, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const container = prepared.container
  const profile = container.resonanceProfile
  const moral = container.moralOverlay
  const solar = container.solarSnapshot
  if (!input.result.endsWith(`Dynamo ${profile.verdict}. Citation ${prepared.citation}.`)) {
    throw new Error('result line does not match the container')
  }
  return broadcastStore({
    mailbox: input.mailbox,
    jobId: input.jobId,
    result: input.result,
    verdict: profile.verdict,
    resonanceJson: '0',
    evaluatedAt: String(container.timestamp),
    proposal: input.proposal,
    citation: prepared.citation,
  }, env, fetch, {
    contract: registryContract(env),
    method: container.solarProof ? 'store_for_job_v2' : 'store_for_job',
    gas: 100_000_000_000_000n,
    args: {
      mailbox: input.mailbox,
      job_id: input.jobId,
      result: input.result,
      proposal: input.proposal,
      container_id: container.containerId,
      timestamp: container.timestamp,
      proposal_hash: container.proposalHash,
      solar_snapshot: {
        timestamp: solar.timestamp,
        activity_level: solar.activityLevel,
        xray_flux: String(Math.round(solar.xrayFlux)),
        kp_index: String(Math.round(solar.kpIndex)),
        proton_flux: String(Math.round(solar.protonFlux)),
        magnetometer: String(Math.round(solar.magnetometer)),
        solar_tdf: String(Math.round(solar.solarTdf)),
      },
      resonance_profile: {
        full_box_7d_composite: word(profile.fullBox7DComposite),
        full_box_7d_verdict: profile.fullBox7DVerdict,
        wave_proximity: word(profile.waveProximity),
        phase_alignment: word(profile.phaseAlignment),
        calibrated_vortex: word(profile.calibratedVortex),
        calibrated_sync: word(profile.calibratedSync),
        neural_proximity: word(profile.neuralProximity),
        neural_vortex: word(profile.neuralVortex),
        gematria_resonance: word(profile.gematriaResonance),
        structural_resonance: word(profile.structuralResonance),
        verdict: profile.verdict,
        confidence: word(profile.confidence),
      },
      moral_overlay: {
        trinitarium_moral_score: word(moral.trinitariumMoralScore),
        virtue_alignment: word(moral.virtueAlignment),
        moral_safety: word(moral.moralSafety),
        intent_alignment: word(moral.intentAlignment),
        trinitarium_gematria_fusion: word(moral.trinitariumGematriaFusion),
        moral_numerological_tension: moral.moralNumerologicalTension,
      },
      hammer_reason: container.hammerReason.slice(0, 280),
      container_hash: container.containerHash,
      source: container.source,
      ...(container.solarProof ? {
        proof: {
          snapshot_hash: container.solarProof.snapshotHash,
          solar_reference_tdf: container.solarProof.solarReferenceTdf.toString(),
          spectral_index: container.solarProof.spectralIndex.toString(),
          solar_gematria_resonance: container.solarProof.solarGematriaResonance.toString(),
          fusion_sealed: container.solarProof.fusionSealed.toString(),
          score_spec: container.solarProof.scoreSpec,
          proposal_tdf: container.solarProof.proposalTdf.toString(),
        },
      } : {}),
    },
  })
}
