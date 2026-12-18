import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { privateKeyToAccount } from 'viem/accounts'
import { app } from '../../mcp/index'
import { solarDataFetcher, type SolarData } from '../../mcp/lib/solarDataFetcher.js'
import { getHistory } from '../../mcp/lib/dynamoSolarGovernance.js'
import {
  classifySolarStabilityBand,
  createWitness,
  flareClassFromFlux,
  resetWitnessForTests,
  setWitnessSolarForTests,
  SOLAR_BAND_THRESHOLDS,
  TELEMETRY_WINDOW_MS,
  telemetryWindowId,
  WITNESS_BZ_PRIMARY_URL,
  WITNESS_BZ_SUMMARY_URL,
  WITNESS_TRUST_DISCLOSURE,
  WITNESS_WINDOW_CACHE_MAX,
  WITNESS_WINDOW_TTL_SECONDS,
  formatNoaaUtc,
  getWitnessHistory,
  parseWitnessBzPayload,
  setWitnessBzFetchForTests,
  witnessWindowCacheSizeForTests,
  witnessWindowHasForTests,
  type FlareClass,
  type PhysicalSolarReading,
  type SolarStabilityBand,
} from '../../mcp/lib/witnessSolar.js'
import * as witnessModule from '../../mcp/lib/witnessSolar.js'
import { clearRedisClientForTests, setRedisClientForTests } from '../../mcp/redisTestHooks.js'
import {
  exactUsdcRequirements,
  PERSIST_USDC_ATOMIC,
  resetX402ForTests,
  setX402SettlerForTests,
  transferAuthorizationTypes,
  usdcDomain,
} from '../../mcp/lib/x402Exact.js'

const { privateKey } = generateKeyPairSync('ed25519')
const pem = privateKey.export({ format: 'pem', type: 'pkcs8' })
if (typeof pem !== 'string') throw new Error('expected a PEM signing key')
const privateJwk = privateKey.export({ format: 'jwk' })
const KEY_ID = 'witness-test-key'
const PAYER_KEY = `0x${'11'.repeat(32)}` as `0x${string}`
const FACILITATOR_TX = `0x${'ab'.repeat(32)}` as `0x${string}`
let paymentNonce = 0

const QUIET: PhysicalSolarReading = {
  kpIndex: 1,
  xrayFlux: 1e-8,
  xrayShort: 1e-9,
  flareClass: 'A',
  protonFlux: 0.4,
  imfBz: 2,
  observedAt: '2026-12-14T17:17:00.000Z',
}

const STORM: PhysicalSolarReading = {
  kpIndex: 9,
  xrayFlux: 2e-4,
  xrayShort: 3e-5,
  flareClass: 'X',
  protonFlux: 5000,
  imfBz: -30,
  observedAt: '2026-12-14T17:17:00.000Z',
}

function quietShift(patch: Partial<PhysicalSolarReading>): {
  kpIndex: number
  xrayFlux: number
  protonFlux: number
  imfBz: number
  flareClass?: FlareClass
} {
  return {
    kpIndex: patch.kpIndex ?? 1,
    xrayFlux: patch.xrayFlux ?? 1e-8,
    protonFlux: patch.protonFlux ?? 0.4,
    imfBz: patch.imfBz ?? 2,
    ...(patch.flareClass ? { flareClass: patch.flareClass } : {}),
  }
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  const json: unknown = await res.json()
  return { status: res.status, json, headers: res.headers }
}

async function exactPaymentHeader(): Promise<string> {
  paymentNonce += 1
  const account = privateKeyToAccount(PAYER_KEY)
  const now = Math.floor(Date.now() / 1000)
  const nonce = `0x${paymentNonce.toString(16).padStart(64, '0')}` as `0x${string}`
  const authorization = {
    from: account.address,
    to: exactUsdcRequirements().payTo,
    value: PERSIST_USDC_ATOMIC.toString(),
    validAfter: '0',
    validBefore: String(now + 30),
    nonce,
  }
  const signature = await account.signTypedData({
    domain: usdcDomain(),
    types: transferAuthorizationTypes,
    primaryType: 'TransferWithAuthorization',
    message: {
      from: authorization.from,
      to: authorization.to,
      value: BigInt(authorization.value),
      validAfter: 0n,
      validBefore: BigInt(authorization.validBefore),
      nonce,
    },
  })
  return Buffer.from(JSON.stringify({
    x402Version: 2,
    accepted: exactUsdcRequirements(),
    payload: { signature, authorization },
  }), 'utf8').toString('base64')
}

function keysOf(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) keysOf(item, found)
    return found
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      found.add(key)
      keysOf(item, found)
    }
  }
  return found
}

interface WitnessBody {
  success?: boolean
  error?: string
  code?: string
  observedAt?: string
  witness?: boolean
  signature?: string
  keyId?: string
  receipt?: {
    witnessId?: string
    canonicalAction?: string
    actionHash?: string
    telemetryWindow?: string
    solarStabilityBand?: string
    evaluatedAtMs?: number
    keyId?: string
    trust?: { disclosure?: string; safetyAuthority?: boolean; signedFeed?: boolean }
      solarProvenance?: {
        snapshotHash?: string
        observedAt?: string
        bzSource?: string
        bzObservedAt?: string
        values?: { kpIndex?: number; protonFlux?: number; imfBz?: number }
      }
  }
  persistence?: { verdictGate?: string; via?: string; amountAtomic?: string; settleTransaction?: string }
  verified?: boolean
  reason?: string
  keys?: Array<Record<string, string>>
}

beforeEach(() => {
  process.env.WITNESS_SIGNING_KEY = pem
  process.env.WITNESS_KEY_ID = KEY_ID
  resetWitnessForTests()
  resetX402ForTests()
  setWitnessSolarForTests(QUIET)
})

afterEach(() => {
  delete process.env.WITNESS_SIGNING_KEY
  delete process.env.WITNESS_KEY_ID
  delete process.env.MCP_WRITE_API_KEY
  resetWitnessForTests()
  resetX402ForTests()
  setX402SettlerForTests(null)
  clearRedisClientForTests()
  vi.restoreAllMocks()
})

describe('physical solar-stability band', () => {
  it('classifies Kp, flare flux, proton flux, and southward Bz at each boundary', () => {
    const kp = SOLAR_BAND_THRESHOLDS.kp
    const flux = SOLAR_BAND_THRESHOLDS.xrayFlux
    const proton = SOLAR_BAND_THRESHOLDS.protonFlux
    const bz = SOLAR_BAND_THRESHOLDS.imfBz
    const cases: Array<[Partial<PhysicalSolarReading>, SolarStabilityBand]> = [
      [{ kpIndex: kp.moderate - 0.001 }, 'QUIET'],
      [{ kpIndex: kp.moderate }, 'MODERATE'],
      [{ kpIndex: kp.active - 0.001 }, 'MODERATE'],
      [{ kpIndex: kp.active }, 'ACTIVE'],
      [{ kpIndex: kp.storm - 0.001 }, 'ACTIVE'],
      [{ kpIndex: kp.storm }, 'STORM'],
      [{ kpIndex: 9 }, 'STORM'],
      [{ xrayFlux: flux.moderate / 10 }, 'QUIET'],
      [{ xrayFlux: flux.moderate }, 'MODERATE'],
      [{ xrayFlux: flux.active * 0.999 }, 'MODERATE'],
      [{ xrayFlux: flux.active }, 'ACTIVE'],
      [{ xrayFlux: flux.storm * 0.999 }, 'ACTIVE'],
      [{ xrayFlux: flux.storm }, 'STORM'],
      [{ flareClass: 'A' }, 'QUIET'],
      [{ flareClass: 'B' }, 'QUIET'],
      [{ flareClass: 'C' }, 'MODERATE'],
      [{ flareClass: 'M' }, 'ACTIVE'],
      [{ flareClass: 'X' }, 'STORM'],
      [{ protonFlux: proton.moderate - 0.001 }, 'QUIET'],
      [{ protonFlux: proton.moderate }, 'MODERATE'],
      [{ protonFlux: proton.active - 0.001 }, 'MODERATE'],
      [{ protonFlux: proton.active }, 'ACTIVE'],
      [{ protonFlux: proton.storm - 0.001 }, 'ACTIVE'],
      [{ protonFlux: proton.storm }, 'STORM'],
      [{ imfBz: bz.moderate + 0.001 }, 'QUIET'],
      [{ imfBz: bz.moderate }, 'MODERATE'],
      [{ imfBz: bz.active + 0.001 }, 'MODERATE'],
      [{ imfBz: bz.active }, 'ACTIVE'],
      [{ imfBz: bz.storm + 0.001 }, 'ACTIVE'],
      [{ imfBz: bz.storm }, 'STORM'],
    ]
    for (const [patch, band] of cases) {
      expect(classifySolarStabilityBand(quietShift(patch)), JSON.stringify(patch)).toBe(band)
    }
  })

  it('keeps the stronger physical channel and ignores proposal text', () => {
    const stormBz = classifySolarStabilityBand(quietShift({ imfBz: -20 }))
    expect(stormBz).toBe('STORM')
    expect(classifySolarStabilityBand(quietShift({}))).toBe('QUIET')
    expect(flareClassFromFlux(1e-4)).toBe('X')
    expect(flareClassFromFlux(1e-6)).toBe('C')
    const texts = ['a quiet picnic', 'REJECT the entire observatory', 'zzzzzzzzzzzz different prompt']
    const bands = texts.map(() => classifySolarStabilityBand(quietShift({ kpIndex: 4 })))
    expect(new Set(bands)).toEqual(new Set<SolarStabilityBand>(['MODERATE']))
  })

  it('parses a zone-less NOAA timestamp as UTC', () => {
    expect(formatNoaaUtc('2026-12-18T20:56:00')).toBe('2026-12-18T20:56:00.000Z')
    expect(formatNoaaUtc('2026-12-18 20:56:00')).toBe('2026-12-18T20:56:00.000Z')
    expect(parseWitnessBzPayload(
      { Bz: -4.25, TimeStamp: '2026-12-18T20:56:00' },
      WITNESS_BZ_SUMMARY_URL,
    )).toEqual({
      imfBz: -4.25,
      observedAt: '2026-12-18T20:56:00.000Z',
      source: WITNESS_BZ_SUMMARY_URL,
    })
  })

  it('prefers an active spacecraft row over a newer inactive row', () => {
    expect(parseWitnessBzPayload([
      { time_tag: '2026-12-18T20:58:00', bz_gsm: -9.1, active: false },
      { time_tag: '2026-12-18T20:56:00', bz_gsm: -4.4, active: true },
      { time_tag: '2026-12-18T20:57:00', bz_gsm: -8.2, active: false },
    ], WITNESS_BZ_PRIMARY_URL)).toEqual({
      imfBz: -4.4,
      observedAt: '2026-12-18T20:56:00.000Z',
      source: WITNESS_BZ_PRIMARY_URL,
    })
    expect(parseWitnessBzPayload([
      { time_tag: '2026-12-18T20:55:00', bz_gsm: -1.1, active: false },
      { time_tag: '2026-12-18T20:59:00', bz_gsm: null, active: true },
      { time_tag: '2026-12-18T20:57:00', bz_gsm: -2.5, active: false },
    ], WITNESS_BZ_PRIMARY_URL)).toEqual({
      imfBz: -2.5,
      observedAt: '2026-12-18T20:57:00.000Z',
      source: WITNESS_BZ_PRIMARY_URL,
    })
  })

  it('floors an observation into a 5-minute telemetry window', () => {
    expect(telemetryWindowId(Date.parse('2026-12-14T17:17:00.000Z'))).toBe('2026-12-14T17:15:00.000Z')
    expect(telemetryWindowId(Date.parse('2026-12-14T17:20:00.000Z'))).toBe('2026-12-14T17:20:00.000Z')
  })

  it('does not hash proposal text or wrap measurements', () => {
    const source = [
      readFileSync('mcp/lib/witnessSolar.ts', 'utf8'),
      readFileSync('mcp/lib/witnessHttp.ts', 'utf8'),
    ].join('\n')
    expect(source).not.toMatch(/fnvHash/)
    expect(source).not.toMatch(/16777619/)
    expect(source).not.toMatch(/1e6/)
    expect(source).not.toMatch(/trinitariumHarmPotential/)
    expect(source).not.toMatch(/\bREJECT\b/)
    expect(source).not.toMatch(/\bPASS\b/)
    expect(source).not.toMatch(/NEEDS_REVISION/)
    expect(source).not.toContain('solarGovernanceIntegration')
  })
})

describe('witness_with_solar receipt', () => {
  it('signs a receipt, publishes an Ed25519 JWKS, and verifies it', async () => {
    const witnessed = await post('/witness_with_solar', {
      proposal: 'Hold the flare window open',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(witnessed.status).toBe(200)
    const body = witnessed.json as WitnessBody
    expect(body.witness).toBe(true)
    expect(body.keyId).toBe(KEY_ID)
    expect(body.receipt?.trust?.disclosure).toBe(WITNESS_TRUST_DISCLOSURE)
    expect(body.receipt?.trust?.safetyAuthority).toBe(false)
    expect(body.receipt?.trust?.signedFeed).toBe(false)
    expect(body.receipt?.solarStabilityBand).toBe('QUIET')
    expect(body.receipt?.solarProvenance?.snapshotHash).toMatch(/^[0-9a-f]{64}$/)
    expect(body.receipt?.actionHash).toMatch(/^[0-9a-f]{64}$/)
    expect(body.signature).toBeTruthy()

    const names = keysOf(body)
    expect(names.has('recommendation')).toBe(false)
    expect(names.has('trinitariumHarmPotential')).toBe(false)
    expect(names.has('concerns')).toBe(false)
    expect(JSON.stringify(body)).not.toMatch(/\b(PASS|NEEDS_REVISION|REJECT)\b/)
    expect(JSON.stringify(body)).not.toContain(pem)

    const jwksRes = await app.request('/.well-known/witness-keys.json')
    expect(jwksRes.status).toBe(200)
    const jwks = await jwksRes.json() as WitnessBody
    expect(jwks.keys).toHaveLength(1)
    expect(jwks.keys?.[0]).toMatchObject({
      kty: 'OKP',
      crv: 'Ed25519',
      kid: KEY_ID,
      use: 'sig',
      alg: 'EdDSA',
    })
    expect(jwks.keys?.[0]?.x).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(jwks.keys?.[0]?.d).toBeUndefined()

    const verified = await post('/verify', { receipt: body.receipt, signature: body.signature })
    expect(verified.status).toBe(200)
    expect((verified.json as WitnessBody).verified).toBe(true)
  })

  it('rejects a tampered action, tampered telemetry, a bad signature, an unknown key, and malformed input', async () => {
    const witnessed = await post('/witness_with_solar', {
      proposal: 'Hold the flare window open',
      evaluatedAtMs: Date.now() - 1000,
    })
    const body = witnessed.json as WitnessBody
    const receipt = body.receipt
    if (!receipt) throw new Error('missing receipt')

    const tamperedAction = { ...receipt, canonicalAction: 'Hold the flare window shut' }
    const action = await post('/verify', { receipt: tamperedAction, signature: body.signature })
    expect(action.status).toBe(200)
    expect((action.json as WitnessBody).verified).toBe(false)
    expect((action.json as WitnessBody).reason).toBe('tampered_action')

    const tamperedTelemetry = {
      ...receipt,
      solarProvenance: {
        ...receipt.solarProvenance,
        values: { ...receipt.solarProvenance?.values, kpIndex: 9 },
      },
    }
    const telemetry = await post('/verify', { receipt: tamperedTelemetry, signature: body.signature })
    expect((telemetry.json as WitnessBody).verified).toBe(false)
    expect((telemetry.json as WitnessBody).reason).toBe('tampered_telemetry')

    const signatureChars = (body.signature ?? '').split('')
    signatureChars[8] = signatureChars[8] === 'A' ? 'B' : 'A'
    const badSignature = signatureChars.join('')
    const signature = await post('/verify', { receipt, signature: badSignature })
    expect((signature.json as WitnessBody).verified).toBe(false)
    expect((signature.json as WitnessBody).reason).toBe('bad_signature')

    const unknown = await post('/verify', {
      receipt: { ...receipt, keyId: 'missing-key' },
      signature: body.signature,
      keyId: 'missing-key',
    })
    expect((unknown.json as WitnessBody).verified).toBe(false)
    expect((unknown.json as WitnessBody).reason).toBe('unknown_key')

    const malformed = await post('/verify', { receipt: { kind: 'witness' } })
    expect(malformed.status).toBe(400)
    expect((malformed.json as WitnessBody).reason).toBe('malformed')
  })

  it('repeats the same band and snapshot for one window, including a reworded action', async () => {
    const evaluatedAtMs = Date.now() - 5000
    const first = await post('/witness_with_solar', {
      proposal: 'Hold the flare window open',
      telemetryWindow: '2026-12-14T17:15:00.000Z',
      evaluatedAtMs,
    })
    const second = await post('/witness_with_solar', {
      proposal: 'Hold   the\tflare window open',
      evaluatedAtMs,
    })
    const third = await post('/witness_with_solar', {
      proposal: 'Completely different wording about parking orbits',
      evaluatedAtMs,
    })
    const a = first.json as WitnessBody
    const b = second.json as WitnessBody
    const c = third.json as WitnessBody
    expect(a.receipt?.solarStabilityBand).toBe('QUIET')
    expect(b.receipt?.solarStabilityBand).toBe(a.receipt?.solarStabilityBand)
    expect(c.receipt?.solarStabilityBand).toBe(a.receipt?.solarStabilityBand)
    expect(b.receipt?.solarProvenance?.snapshotHash).toBe(a.receipt?.solarProvenance?.snapshotHash)
    expect(c.receipt?.solarProvenance?.snapshotHash).toBe(a.receipt?.solarProvenance?.snapshotHash)
    expect(b.receipt?.telemetryWindow).toBe('2026-12-14T17:15:00.000Z')
    expect(a.receipt?.solarProvenance?.observedAt).toBe('2026-12-14T17:17:00.000Z')
    expect(b.receipt?.actionHash).toBe(a.receipt?.actionHash)
    expect(c.receipt?.actionHash).not.toBe(a.receipt?.actionHash)
    expect(b.receipt?.witnessId).not.toBe(a.receipt?.witnessId)
    expect(b.receipt?.evaluatedAtMs).toBe(evaluatedAtMs)

    setWitnessSolarForTests(STORM)
    const frozen = await post('/witness_with_solar', {
      proposal: 'A later retry in the same window',
      evaluatedAtMs,
    })
    const frozenBody = frozen.json as WitnessBody
    expect(frozenBody.receipt?.solarStabilityBand).toBe('QUIET')
    expect(frozenBody.receipt?.solarProvenance?.snapshotHash).toBe(a.receipt?.solarProvenance?.snapshotHash)
  })

  it('derives the telemetry window from the observation and keeps that snapshot', async () => {
    const witnessed = await post('/witness_with_solar', {
      proposal: 'Watch the same five minutes',
      evaluatedAtMs: Date.now() - 1000,
    })
    const body = witnessed.json as WitnessBody
    expect(body.receipt?.telemetryWindow).toBe('2026-12-14T17:15:00.000Z')
    const again = await post('/witness_with_solar', {
      proposal: 'Watch the same five minutes again',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect((again.json as WitnessBody).receipt?.solarProvenance?.snapshotHash).toBe(body.receipt?.solarProvenance?.snapshotHash)
    expect((again.json as WitnessBody).receipt?.solarStabilityBand).toBe('QUIET')
  })

  it('accepts a hex seed and a JWK without printing the private key', async () => {
    process.env.WITNESS_SIGNING_KEY = randomBytes(32).toString('hex')
    delete process.env.WITNESS_KEY_ID
    resetWitnessForTests()
    setWitnessSolarForTests(QUIET)
    const hexSigned = await post('/witness_with_solar', {
      proposal: 'Sign with a hex seed',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(hexSigned.status).toBe(200)
    const hexBody = hexSigned.json as WitnessBody
    expect(hexBody.keyId).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(JSON.stringify(hexBody)).not.toContain(process.env.WITNESS_SIGNING_KEY)
    const hexVerify = await post('/verify', { receipt: hexBody.receipt, signature: hexBody.signature })
    expect((hexVerify.json as WitnessBody).verified).toBe(true)

    process.env.WITNESS_SIGNING_KEY = JSON.stringify(privateJwk)
    resetWitnessForTests()
    setWitnessSolarForTests(QUIET)
    const jwkSigned = await post('/witness_with_solar', {
      proposal: 'Sign with a JWK',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(jwkSigned.status).toBe(200)
    expect(JSON.stringify(jwkSigned.json)).not.toContain('"d"')
    const jwkVerify = await post('/verify', {
      receipt: (jwkSigned.json as WitnessBody).receipt,
      signature: (jwkSigned.json as WitnessBody).signature,
    })
    expect((jwkVerify.json as WitnessBody).verified).toBe(true)
  })

  it('fails closed when the signing key is missing and leaves health and govern intact', async () => {
    delete process.env.WITNESS_SIGNING_KEY
    resetWitnessForTests()
    const health = await app.request('/health')
    expect(health.status).toBe(200)
    const healthBody = await health.json() as { status?: string }
    expect(healthBody.status).toBe('ok')
    const jwks = await (await app.request('/.well-known/witness-keys.json')).json() as WitnessBody
    expect(jwks.keys).toEqual([])
    const missing = await post('/witness_with_solar', { proposal: 'No key is configured' })
    expect(missing.status).toBe(503)
    expect((missing.json as WitnessBody).code).toBe('signing_key_missing')
    expect(JSON.stringify(missing.json)).not.toContain('BEGIN')

    const { privateKey: p256 } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const p256Pem = p256.export({ format: 'pem', type: 'pkcs8' })
    process.env.WITNESS_SIGNING_KEY = typeof p256Pem === 'string' ? p256Pem : ''
    resetWitnessForTests()
    setWitnessSolarForTests(QUIET)
    const wrongType = await (await app.request('/.well-known/witness-keys.json')).json() as WitnessBody
    expect(wrongType.keys).toEqual([])
    const rejectedKey = await post('/witness_with_solar', { proposal: 'A P-256 key is not a witness key' })
    expect(rejectedKey.status).toBe(503)
    expect((rejectedKey.json as WitnessBody).code).toBe('signing_key_missing')
    expect(JSON.stringify(rejectedKey.json)).not.toContain('BEGIN')
    expect(JSON.stringify(rejectedKey.json)).not.toContain('Ed25519')

    const solar = {
      timestamp: '2026-12-14T17:17:00.000Z',
      source: 'NOAA_SWPC' as const,
      xray: { short: 1e-8, long: 1e-8, hardnessRatio: 1, flareClass: 'A' as const },
      particles: {
        protons: { ge1: 0, ge5: 0, ge10: 0.2, ge30: 0, ge50: 0, ge100: 0 },
        electrons: { ge2MeV: 0 },
        spectralIndex: 2,
      },
      magnetometer: { hp: 1, he: 1, hn: 1, total: 1, perturbation: 1 },
      solarWind: { speed: 400, density: 3, temperature: 1e5, bz: 1, bt: 4 },
      kpIndex: 1,
      activityLevel: 'quiet' as const,
      channelStatus: { xray: 'ok' as const, protons: 'ok' as const, electrons: 'ok' as const, mag: 'ok' as const, wind: 'ok' as const, kp: 'ok' as const },
      observationTimes: { xray: QUIET.observedAt, protons: null, electrons: null, mag: null, wind: null, kp: QUIET.observedAt },
    } satisfies SolarData
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(solar)
    const governed = await post('/govern_with_solar', {
      proposal: 'Existing governance still judges this proposal',
      sunNeuralEmbedding: [0.2],
      dryRun: true,
    })
    expect(governed.status).toBe(200)
    const decision = governed.json as { recommendation?: string }
    expect(['PASS', 'NEEDS_REVISION', 'REJECT']).toContain(decision.recommendation)
  })
})

describe('witness persistence', () => {
  it('settles x402 for a storm window and never consults a safety verdict', async () => {
    setWitnessSolarForTests(STORM)
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    const unpaid = await post('/witness_with_solar', {
      proposal: 'Persist the storm observation',
      persistToChain: true,
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(unpaid.status).toBe(402)
    expect((unpaid.json as { accepts?: Array<{ amount?: string }> }).accepts?.[0]?.amount).toBe('10000')
    expect(settlements).toBe(0)

    const header = await exactPaymentHeader()
    const paid = await post('/witness_with_solar', {
      proposal: 'Persist the storm observation',
      persistToChain: true,
      evaluatedAtMs: Date.now() - 1000,
    }, { 'payment-signature': header })
    expect(paid.status).toBe(200)
    const body = paid.json as WitnessBody
    expect(body.receipt?.solarStabilityBand).toBe('STORM')
    expect(body.persistence?.verdictGate).toBe('none')
    expect(body.persistence?.via).toBe('x402')
    expect(body.persistence?.amountAtomic).toBe('10000')
    expect(body.persistence?.settleTransaction).toBe(FACILITATOR_TX)
    expect(settlements).toBe(1)
    expect(JSON.stringify(body)).not.toMatch(/\b(PASS|NEEDS_REVISION|REJECT)\b/)
    expect(JSON.stringify(body)).not.toContain(header)

    const log = await (await app.request('/witness_history?n=10')).json() as { entries?: Array<{ witnessId?: string; persisted?: boolean; kind?: string }> }
    expect(log.entries?.some((entry) => entry.witnessId === body.receipt?.witnessId && entry.persisted === true && entry.kind === 'witness')).toBe(true)
    const history = await getHistory(20)
    expect(JSON.stringify(history)).not.toContain(body.receipt?.witnessId)
  })

  it('does not settle when the signing key is missing', async () => {
    delete process.env.WITNESS_SIGNING_KEY
    resetWitnessForTests()
    setWitnessSolarForTests(STORM)
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    const header = await exactPaymentHeader()
    const denied = await post('/witness_with_solar', {
      proposal: 'Cannot sign this storm observation',
      persistToChain: true,
    }, { 'payment-signature': header })
    expect(denied.status).toBe(503)
    expect(settlements).toBe(0)
  })

  it('rejects persistToChain with dryRun before settlement or a witness log write', async () => {
    const recordSpy = vi.spyOn(witnessModule, 'recordWitnessEntry')
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    const recorded = await post('/witness_with_solar', {
      proposal: 'Record a real observation first',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(recorded.status).toBe(200)
    expect(recordSpy).toHaveBeenCalledTimes(1)
    const before = await (await app.request('/witness_history?n=10')).json() as { count?: number }

    const header = await exactPaymentHeader()
    const denied = await post('/witness_with_solar', {
      proposal: 'Paid dry run probe',
      persistToChain: true,
      dryRun: true,
      evaluatedAtMs: Date.now() - 1000,
    }, { 'payment-signature': header })
    expect(denied.status).toBe(400)
    const body = denied.json as WitnessBody
    expect(body.code).toBe('invalid_dry_run')
    expect(body.error).toBe('persistToChain and dryRun cannot both be true')
    expect(body.persistence).toBeUndefined()
    expect(body.receipt).toBeUndefined()
    expect(body.signature).toBeUndefined()
    expect(settlements).toBe(0)
    expect(recordSpy).toHaveBeenCalledTimes(1)

    const tool = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 67,
        method: 'tools/call',
        params: {
          name: 'witness_with_solar',
          arguments: {
            proposal: 'Paid dry run probe from the tool',
            persistToChain: true,
            dryRun: true,
            x402Payment: header,
            evaluatedAtMs: Date.now() - 1000,
          },
        },
      }),
    })
    expect(tool.status).toBe(200)
    const rpc = await tool.json() as { result?: { content?: Array<{ text?: string }> } }
    const toolBody = JSON.parse(rpc.result?.content?.[0]?.text ?? '{}') as WitnessBody & { status?: number }
    expect(toolBody.success).toBe(false)
    expect(toolBody.status).toBe(400)
    expect(toolBody.code).toBe('invalid_dry_run')
    expect(settlements).toBe(0)
    expect(recordSpy).toHaveBeenCalledTimes(1)

    const after = await (await app.request('/witness_history?n=10')).json() as { count?: number; entries?: Array<{ proposal?: string }> }
    expect(after.count).toBe(before.count)
    expect(after.entries?.some((entry) => entry.proposal === 'Paid dry run probe')).toBe(false)
    expect(after.entries?.some((entry) => entry.proposal === 'Paid dry run probe from the tool')).toBe(false)
  })

  it('records an operator-paid witness without a settler call', async () => {
    process.env.MCP_WRITE_API_KEY = 'witness-operator-key'
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    const paid = await post('/witness_with_solar', {
      proposal: 'Operator records the observation',
      persistToChain: true,
      evaluatedAtMs: Date.now() - 1000,
    }, { authorization: 'Bearer witness-operator-key' })
    expect(paid.status).toBe(200)
    expect((paid.json as WitnessBody).persistence?.via).toBe('operator')
    expect(settlements).toBe(0)
  })

  it('is callable as an MCP tool', async () => {
    const res = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: {
          name: 'witness_with_solar',
          arguments: {
            proposal: 'Witness from the MCP tool',
            action: 'Witness from the MCP tool',
            evaluatedAtMs: Date.now() - 1000,
            dryRun: true,
          },
        },
      }),
    })
    expect(res.status).toBe(200)
    const rpc = await res.json() as { result?: { content?: Array<{ text?: string }> } }
    const text = JSON.parse(rpc.result?.content?.[0]?.text ?? '{}') as WitnessBody
    expect(text.success).toBe(true)
    expect(text.receipt?.solarStabilityBand).toBe('QUIET')
    expect(text.receipt?.trust?.disclosure).toBe(WITNESS_TRUST_DISCLOSURE)
  })
})

function liveSolar(patch: {
  channelStatus?: Partial<SolarData['channelStatus']>
  timestamp?: string
  observedAt?: string | null
  protonFlux?: number
  imfBz?: number
} = {}): SolarData {
  const observed = patch.observedAt === undefined ? '2026-12-10T12:00:00.000Z' : patch.observedAt
  return {
    timestamp: patch.timestamp ?? '2026-12-18T21:35:00.000Z',
    source: 'NOAA_SWPC',
    xray: { short: 1e-9, long: 1e-8, hardnessRatio: 0.1, flareClass: 'A' },
    particles: {
      protons: { ge1: 1, ge5: 1, ge10: patch.protonFlux ?? 0.4, ge30: 0, ge50: 0, ge100: 0 },
      electrons: { ge2MeV: 1 },
      spectralIndex: 2,
    },
    magnetometer: { hp: 1, he: 1, hn: 1, total: 2, perturbation: 1 },
    solarWind: { speed: 420, density: 4, temperature: 1e5, bz: patch.imfBz ?? 2, bt: 5 },
    kpIndex: 1,
    activityLevel: 'quiet',
    channelStatus: {
      xray: 'ok', protons: 'ok', electrons: 'ok', mag: 'ok', wind: 'ok', kp: 'ok',
      ...patch.channelStatus,
    },
    observationTimes: {
      xray: observed,
      protons: observed,
      electrons: observed,
      mag: observed,
      wind: observed,
      kp: observed,
    },
  }
}

function fakeRedis() {
  const sets: Array<{ key: string; args: unknown[] }> = []
  const store = new Map<string, string>()
  const lists = new Map<string, string[]>()
  const chain = {
    lpush(key: string, value: string) {
      const list = lists.get(key) ?? []
      list.unshift(value)
      lists.set(key, list)
      return chain
    },
    ltrim() {
      return chain
    },
    async exec() {
      return []
    },
  }
  const client = {
    multi() {
      return chain
    },
    async lrange(key: string, start: number, stop: number) {
      return (lists.get(key) ?? []).slice(start, stop + 1)
    },
    async get(key: string) {
      return store.get(key) ?? null
    },
    async set(key: string, _value: string, ...args: unknown[]) {
      sets.push({ key, args })
      if (args.includes('NX') && store.has(key)) return null
      store.set(key, _value)
      return 'OK'
    },
  }
  return { client, sets }
}

describe('witness telemetry fail-closed', () => {
  it('refuses a fallback proton channel before signing or settling', async () => {
    setWitnessSolarForTests(null)
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    const header = await exactPaymentHeader()
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(liveSolar({
      channelStatus: { protons: 'fallback' },
      protonFlux: 0,
      imfBz: 0,
    }))
    const denied = await post('/witness_with_solar', {
      proposal: 'Do not sign a proton fallback',
      persistToChain: true,
      evaluatedAtMs: Date.now() - 1000,
    }, { 'payment-signature': header })
    expect(denied.status).toBe(503)
    const body = denied.json as WitnessBody
    expect(body.code).toBe('telemetry_unavailable')
    expect(body.signature).toBeUndefined()
    expect(body.receipt).toBeUndefined()
    expect(JSON.stringify(body)).not.toContain('protonFlux')
    expect(settlements).toBe(0)
  })

  it('uses the witness Bz feed when the wind channel is fallback', async () => {
    setWitnessSolarForTests(null)
    const calls: string[] = []
    setWitnessBzFetchForTests(async (url) => {
      calls.push(url)
      if (url !== WITNESS_BZ_PRIMARY_URL) throw new Error('summary should not be required')
      return [
        { time_tag: '2026-12-18T20:55:00', bz_gsm: -1.2, active: false },
        { time_tag: '2026-12-18T20:56:00', bz_gsm: -7.5, active: true },
        { time_tag: '2026-12-18T20:56:00', bz_gsm: -3, active: false },
      ]
    })
    const solar = liveSolar({
      timestamp: '2026-12-18T21:35:00.000Z',
      observedAt: '2026-12-18T20:50:00',
      channelStatus: { xray: 'ok', kp: 'ok', protons: 'ok', wind: 'fallback' },
      protonFlux: 0.4,
      imfBz: 0,
    })
    if (solar.observationTimes) {
      solar.observationTimes.mag = '2026-12-18T21:35:00.000Z'
      solar.observationTimes.electrons = '2026-12-18T21:35:00.000Z'
    }
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(solar)
    const witnessed = await post('/witness_with_solar', {
      proposal: 'Sign the live IMF Bz',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(witnessed.status).toBe(200)
    const body = witnessed.json as WitnessBody
    expect(body.receipt?.solarProvenance?.values?.imfBz).toBe(-7.5)
    expect(body.receipt?.solarProvenance?.bzSource).toBe(WITNESS_BZ_PRIMARY_URL)
    expect(body.receipt?.solarProvenance?.bzObservedAt).toBe('2026-12-18T20:56:00.000Z')
    expect(body.receipt?.solarProvenance?.observedAt).toBe('2026-12-18T20:56:00.000Z')
    expect(body.receipt?.telemetryWindow).toBe('2026-12-18T20:55:00.000Z')
    expect(calls).toEqual([WITNESS_BZ_PRIMARY_URL])
    const verified = await post('/verify', { receipt: body.receipt, signature: body.signature })
    expect((verified.json as WitnessBody).verified).toBe(true)
  })

  it('fails closed before settlement when wind and the witness Bz feeds are both down', async () => {
    setWitnessSolarForTests(null)
    let settlements = 0
    setX402SettlerForTests(async () => {
      settlements += 1
      return { ok: true, transaction: FACILITATOR_TX }
    })
    setWitnessBzFetchForTests(async (url) => {
      if (url === WITNESS_BZ_SUMMARY_URL) return { Bz: null, TimeStamp: '' }
      throw new Error('rtsw unavailable')
    })
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(liveSolar({
      channelStatus: { xray: 'ok', kp: 'ok', protons: 'ok', wind: 'fallback' },
      imfBz: 0,
      protonFlux: 0.4,
    }))
    const header = await exactPaymentHeader()
    const denied = await post('/witness_with_solar', {
      proposal: 'Do not sign a synthetic Bz',
      persistToChain: true,
      evaluatedAtMs: Date.now() - 1000,
    }, { 'payment-signature': header })
    expect(denied.status).toBe(503)
    const body = denied.json as WitnessBody
    expect(body.code).toBe('telemetry_unavailable')
    expect(body.signature).toBeUndefined()
    expect(JSON.stringify(body)).not.toContain('"imfBz":0')
    expect(settlements).toBe(0)
  })

  it('signs the NOAA observation time and not the server fetch time', async () => {
    setWitnessSolarForTests(null)
    const fetchTime = '2026-12-18T21:35:00.000Z'
    const noaaTime = '2026-12-10T12:04:00.000Z'
    const solar = liveSolar({
      timestamp: fetchTime,
      observedAt: noaaTime,
      protonFlux: 0.4,
      imfBz: 2,
    })
    if (solar.observationTimes) {
      solar.observationTimes.mag = fetchTime
      solar.observationTimes.electrons = fetchTime
    }
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(solar)
    const witnessed = await post('/witness_with_solar', {
      proposal: 'Stamp the NOAA observation',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(witnessed.status).toBe(200)
    const body = witnessed.json as WitnessBody
    expect(body.receipt?.solarProvenance?.observedAt).toBe(noaaTime)
    expect(body.receipt?.solarProvenance?.observedAt).not.toBe(fetchTime)
    expect(body.receipt?.telemetryWindow).toBe('2026-12-10T12:00:00.000Z')
    const verified = await post('/verify', { receipt: body.receipt, signature: body.signature })
    expect((verified.json as WitnessBody).verified).toBe(true)
    const tampered = {
      ...body.receipt,
      solarProvenance: { ...body.receipt?.solarProvenance, observedAt: fetchTime },
    }
    const rejected = await post('/verify', { receipt: tampered, signature: body.signature })
    expect((rejected.json as WitnessBody).verified).toBe(false)
    expect((rejected.json as WitnessBody).reason).toBe('tampered_telemetry')
  })

  it('fails closed when NOAA sent no observation timestamp', async () => {
    setWitnessSolarForTests(null)
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(liveSolar({
      timestamp: '2026-12-18T21:35:00.000Z',
      observedAt: null,
    }))
    const denied = await post('/witness_with_solar', { proposal: 'No NOAA clock' })
    expect(denied.status).toBe(503)
    expect((denied.json as WitnessBody).code).toBe('telemetry_unavailable')
    expect((denied.json as WitnessBody).signature).toBeUndefined()
  })

  it('rejects a spoofed telemetry window and stores the derived window with a finite TTL', async () => {
    const redis = fakeRedis()
    setRedisClientForTests(redis.client)
    const spoofed = await post('/witness_with_solar', {
      proposal: 'Bind today to an old window',
      telemetryWindow: '2020-01-01T00:00:00.000Z',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(spoofed.status).toBe(400)
    expect((spoofed.json as WitnessBody).code).toBe('invalid_telemetry_window')
    expect(witnessWindowHasForTests('2020-01-01T00:00:00.000Z')).toBe(false)
    expect(redis.sets.some((call) => call.key.includes('2020-01-01'))).toBe(false)

    const accepted = await post('/witness_with_solar', {
      proposal: 'Bind today to an old window',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(accepted.status).toBe(200)
    const body = accepted.json as WitnessBody
    expect(body.receipt?.telemetryWindow).toBe('2026-12-14T17:15:00.000Z')
    expect(body.receipt?.solarProvenance?.observedAt).toBe(QUIET.observedAt)
    expect(witnessWindowHasForTests('2020-01-01T00:00:00.000Z')).toBe(false)
    expect(witnessWindowHasForTests('2026-12-14T17:15:00.000Z')).toBe(true)
    const write = redis.sets.find((call) => call.key.endsWith('2026-12-14T17:15:00.000Z'))
    expect(write?.args).toContain('NX')
    expect(write?.args).toContain('EX')
    expect(write?.args).toContain(WITNESS_WINDOW_TTL_SECONDS)
    expect(WITNESS_WINDOW_TTL_SECONDS).toBe(86400)
  })

  it('evicts the oldest in-memory window once the cache reaches its cap', async () => {
    const start = Date.parse('2020-06-01T00:00:00.000Z')
    for (let i = 0; i <= WITNESS_WINDOW_CACHE_MAX; i += 1) {
      const observedAt = new Date(start + i * TELEMETRY_WINDOW_MS).toISOString()
      setWitnessSolarForTests({ ...QUIET, observedAt })
      await createWitness({ proposal: 'Fill the window cache', evaluatedAtMs: Date.now() - 1000 })
    }
    expect(witnessWindowCacheSizeForTests()).toBe(WITNESS_WINDOW_CACHE_MAX)
    expect(witnessWindowHasForTests(telemetryWindowId(start))).toBe(false)
    const newest = telemetryWindowId(start + WITNESS_WINDOW_CACHE_MAX * TELEMETRY_WINDOW_MS)
    expect(witnessWindowHasForTests(newest)).toBe(true)
  })

  it('documents the action alias on the HTTP docs and the MCP tool', async () => {
    const docs = await (await app.request('/witness_with_solar')).json() as {
      parameters?: { action?: { description?: string }; proposal?: { description?: string } }
    }
    expect(docs.parameters?.action?.description).toContain('Alias of proposal')
    expect(docs.parameters?.proposal?.description).toContain('action')
    const listed = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    })
    const rpc = await listed.json() as { result?: { tools?: Array<{ name?: string; inputSchema?: { properties?: { action?: { description?: string } } } }> } }
    const tool = rpc.result?.tools?.find((entry) => entry.name === 'witness_with_solar')
    expect(tool?.inputSchema?.properties?.action?.description).toContain('Alias of proposal')
    const docsPage = await (await app.request('/docs')).json() as { docs?: string }
    const documentation = docsPage.docs ?? ''
    const toolHeading = documentation.indexOf('### 21. witness_with_solar')
    const httpHeading = documentation.indexOf('## HTTP Endpoints (non-tool)')
    expect(toolHeading).toBeGreaterThan(-1)
    expect(httpHeading).toBeGreaterThan(toolHeading)
    expect(documentation.slice(httpHeading)).not.toContain('### 21. witness_with_solar')
    const aliased = await post('/witness_with_solar', {
      action: 'Alias without a proposal field',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(aliased.status).toBe(200)
    expect((aliased.json as WitnessBody).receipt?.canonicalAction).toBe('Alias without a proposal field')
  })

  it('returns no witness history rows when the limit is not positive', async () => {
    const redis = fakeRedis()
    setRedisClientForTests(redis.client)
    const witnessed = await post('/witness_with_solar', {
      proposal: 'One recorded observation',
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(witnessed.status).toBe(200)
    const positive = await (await app.request('/witness_history?n=10')).json() as { count?: number }
    expect(positive.count).toBeGreaterThan(0)
    for (const query of ['-1', '0']) {
      const page = await (await app.request(`/witness_history?n=${query}`)).json() as { entries?: unknown[]; count?: number }
      expect(page.entries).toEqual([])
      expect(page.count).toBe(0)
    }
    expect(await getWitnessHistory(-1)).toEqual([])
    expect(await getWitnessHistory(0)).toEqual([])
    expect(await getWitnessHistory(Number.NaN)).toEqual([])
  })

  it('reports a size limit when a structured proposal is too long', async () => {
    const denied = await post('/witness_with_solar', {
      structuredProposal: {
        summary: 's'.repeat(16_001),
        source: 'human',
        intent: 'observe',
      },
      evaluatedAtMs: Date.now() - 1000,
    })
    expect(denied.status).toBe(400)
    const body = denied.json as WitnessBody
    expect(body.error).toBe('proposal text is too long')
    expect(body.code).toBe('bad_input')
  })
})
