// Phase 1 witness: record an operator-attested NOAA observation.
// The band is a pure function of Kp, GOES X-ray flux/class, proton flux, and IMF Bz.
// Proposal text never enters that function. Signing fails closed when no key is configured.

import { createHash, createPrivateKey, createPublicKey, sign, verify, randomUUID, type KeyObject } from 'node:crypto'
import { getRedisClient } from '../pubsub.js'
import { solarDataFetcher, type SolarData } from './solarDataFetcher.js'
import { extractProposalText, isStructuredProposal } from './structuredProposal.js'

export const WITNESS_SCHEMA = 'witness-receipt-v1'
export const WITNESS_TRUST_DISCLOSURE =
  'Telemetry is an operator-attested TLS observation of NOAA SWPC. NOAA SWPC feeds are unsigned TLS. This receipt records that observation and does not claim safety authority.'

export const TELEMETRY_WINDOW_MS = 5 * 60 * 1000
export const WITNESS_REDIS_KEY = 'dynamo:witness'
export const WITNESS_WINDOW_PREFIX = 'witness:window:'
export const WITNESS_WINDOW_TTL_SECONDS = 24 * 60 * 60
export const WITNESS_WINDOW_CACHE_MAX = 512
export const WITNESS_BZ_PRIMARY_URL = 'https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json'
export const WITNESS_BZ_SUMMARY_URL = 'https://services.swpc.noaa.gov/products/summary/solar-wind-mag-field.json'
const REQUIRED_LIVE_CHANNELS = ['xray', 'kp', 'protons'] as const
const MAX_WITNESS_ENTRIES = 10_000
const MAX_ACTION_CHARS = 16_000

export const SOLAR_BAND_THRESHOLDS = {
  kp: { moderate: 3, active: 5, storm: 7 },
  xrayFlux: { moderate: 1e-6, active: 1e-5, storm: 1e-4 },
  protonFlux: { moderate: 10, active: 100, storm: 1000 },
  imfBz: { moderate: -5, active: -10, storm: -20 },
} as const

export const SOLAR_STABILITY_BANDS = ['QUIET', 'MODERATE', 'ACTIVE', 'STORM'] as const
export type SolarStabilityBand = (typeof SOLAR_STABILITY_BANDS)[number]

export const FLARE_CLASSES = ['A', 'B', 'C', 'M', 'X'] as const
export type FlareClass = (typeof FLARE_CLASSES)[number]

const BAND_RANK: Record<SolarStabilityBand, number> = {
  QUIET: 0,
  MODERATE: 1,
  ACTIVE: 2,
  STORM: 3,
}

const CLASS_BAND: Record<FlareClass, SolarStabilityBand> = {
  A: 'QUIET',
  B: 'QUIET',
  C: 'MODERATE',
  M: 'ACTIVE',
  X: 'STORM',
}

export class WitnessInputError extends Error {
  readonly code: string
  constructor(message: string, code = 'bad_input') {
    super(message)
    this.name = 'WitnessInputError'
    this.code = code
  }
}

export class WitnessWindowRejected extends WitnessInputError {
  constructor() {
    super('telemetryWindow does not match the NOAA observation window', 'invalid_telemetry_window')
    this.name = 'WitnessWindowRejected'
  }
}

export class WitnessSigningUnavailable extends Error {
  constructor() {
    super('Witness signing key is not configured')
    this.name = 'WitnessSigningUnavailable'
  }
}

export class WitnessTelemetryUnavailable extends Error {
  constructor() {
    super('Solar telemetry unavailable')
    this.name = 'WitnessTelemetryUnavailable'
  }
}

export interface PhysicalSolarReading {
  kpIndex: number
  xrayFlux: number
  xrayShort: number
  flareClass: FlareClass
  protonFlux: number
  imfBz: number
  observedAt: string
  bzSource?: string
  bzObservedAt?: string
}

export interface FrozenTelemetry {
  telemetryWindow: string
  observedAt: string
  kpIndex: number
  xrayFlux: number
  xrayShort: number
  flareClass: FlareClass
  protonFlux: number
  imfBz: number
  bzSource?: string
  bzObservedAt?: string
}

export interface WitnessSolarProvenance {
  snapshotHash: string
  source: 'NOAA_SWPC'
  transport: 'operator-attested-tls'
  signedBySource: false
  telemetryWindow: string
  observedAt: string
  bzSource?: string
  bzObservedAt?: string
  values: {
    kpIndex: number
    flareClass: FlareClass
    xrayFlux: number
    xrayShort: number
    protonFlux: number
    imfBz: number
  }
}

export interface WitnessReceipt {
  schema: typeof WITNESS_SCHEMA
  kind: 'witness'
  witnessId: string
  evaluatedAtMs: number
  evaluatedAt: string
  canonicalAction: string
  actionHash: string
  telemetryWindow: string
  solarStabilityBand: SolarStabilityBand
  solarProvenance: WitnessSolarProvenance
  trust: {
    kind: 'operator-attested-tls-observation'
    source: 'NOAA_SWPC'
    signedFeed: false
    safetyAuthority: false
    disclosure: typeof WITNESS_TRUST_DISCLOSURE
  }
  keyId: string
  alg: 'EdDSA'
}

export interface WitnessResult {
  witness: true
  receipt: WitnessReceipt
  signature: string
  keyId: string
}

export interface WitnessHistoryEntry {
  kind: 'witness'
  proposal: string
  timestamp: string
  evaluatedAtMs: number
  witnessId: string
  actionHash: string
  telemetryWindow: string
  solarStabilityBand: SolarStabilityBand
  snapshotHash: string
  trustDisclosure: string
  keyId: string
  signature: string
  persisted: boolean
  receipt: WitnessReceipt
}

export interface WitnessPublicJwk {
  kty: 'OKP'
  crv: 'Ed25519'
  x: string
  kid: string
  use: 'sig'
  alg: 'EdDSA'
}

export type WitnessVerifyResult =
  | {
      httpStatus: 200
      verified: true
      keyId: string
      witnessId: string
      actionHash: string
      snapshotHash: string
      solarStabilityBand: SolarStabilityBand
    }
  | {
      httpStatus: 200
      verified: false
      reason: 'tampered_action' | 'tampered_telemetry' | 'bad_signature' | 'unknown_key'
    }
  | {
      httpStatus: 400
      verified: false
      reason: 'malformed'
      error: string
    }

interface ActiveKey {
  privateKey: KeyObject
  publicKey: KeyObject
  keyId: string
  publicJwk: WitnessPublicJwk
}

interface RedisMulti {
  lpush(key: string, value: string): RedisMulti
  ltrim(key: string, start: number, stop: number): RedisMulti
  exec(): Promise<unknown>
}

interface WitnessRedis {
  multi(): RedisMulti
  lrange(key: string, start: number, stop: number): Promise<string[]>
  get?(key: string): Promise<string | null>
  set?(key: string, value: string, ...args: Array<string | number>): Promise<string | null>
}

const windowCache = new Map<string, FrozenTelemetry>()
const memoryLog: WitnessHistoryEntry[] = []
let keyCache: { material: string; keyIdEnv: string; key: ActiveKey } | null = null
let injectedSample: PhysicalSolarReading | null = null

export function resetWitnessForTests(): void {
  windowCache.clear()
  memoryLog.length = 0
  keyCache = null
  injectedSample = null
  bzFetchImpl = null
}

export function setWitnessSolarForTests(sample: PhysicalSolarReading | null): void {
  injectedSample = sample
}

export interface WitnessBzReading {
  imfBz: number
  observedAt: string
  source: string
}

/** Zone-less NOAA stamps are UTC. `2026-12-18T20:56:00` and `2026-12-18 20:56:00` both mean that UTC instant. */
export function parseNoaaUtc(value: string): number | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) return null
  const withT = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T')
  const zoned = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(withT) ? withT : `${withT}Z`
  const parsed = Date.parse(zoned)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatNoaaUtc(value: string): string | null {
  const parsed = parseNoaaUtc(value)
  return parsed === null ? null : new Date(parsed).toISOString()
}

type BzFetch = (url: string) => Promise<unknown>
let bzFetchImpl: BzFetch | null = null

export function setWitnessBzFetchForTests(fetchImpl: BzFetch | null): void {
  bzFetchImpl = fetchImpl
}

export function witnessWindowCacheSizeForTests(): number {
  return windowCache.size
}

export function witnessWindowHasForTests(windowId: string): boolean {
  return windowCache.has(windowId)
}

function rememberWindow(frozen: FrozenTelemetry): void {
  const id = frozen.telemetryWindow
  if (windowCache.has(id)) windowCache.delete(id)
  while (windowCache.size >= WITNESS_WINDOW_CACHE_MAX) {
    const oldest = windowCache.keys().next().value
    if (oldest === undefined) break
    windowCache.delete(oldest)
  }
  windowCache.set(id, frozen)
}

export function flareClassFromFlux(long: number): FlareClass {
  if (long >= 1e-4) return 'X'
  if (long >= 1e-5) return 'M'
  if (long >= 1e-6) return 'C'
  if (long >= 1e-7) return 'B'
  return 'A'
}

function isFlareClass(value: string): value is FlareClass {
  return (FLARE_CLASSES as readonly string[]).includes(value)
}

function bandAtLeast(value: number, moderate: number, active: number, storm: number): SolarStabilityBand {
  if (value >= storm) return 'STORM'
  if (value >= active) return 'ACTIVE'
  if (value >= moderate) return 'MODERATE'
  return 'QUIET'
}

function bandAtMost(value: number, moderate: number, active: number, storm: number): SolarStabilityBand {
  if (value <= storm) return 'STORM'
  if (value <= active) return 'ACTIVE'
  if (value <= moderate) return 'MODERATE'
  return 'QUIET'
}

function stronger(left: SolarStabilityBand, right: SolarStabilityBand): SolarStabilityBand {
  return BAND_RANK[right] > BAND_RANK[left] ? right : left
}

/** Advisory physical band. Text, hashes, and clocks are not inputs. */
export function classifySolarStabilityBand(reading: {
  kpIndex: number
  xrayFlux: number
  flareClass?: FlareClass
  protonFlux: number
  imfBz: number
}): SolarStabilityBand {
  const kp = SOLAR_BAND_THRESHOLDS.kp
  const flux = SOLAR_BAND_THRESHOLDS.xrayFlux
  const proton = SOLAR_BAND_THRESHOLDS.protonFlux
  const bz = SOLAR_BAND_THRESHOLDS.imfBz
  let band = bandAtLeast(reading.kpIndex, kp.moderate, kp.active, kp.storm)
  band = stronger(band, bandAtLeast(reading.xrayFlux, flux.moderate, flux.active, flux.storm))
  if (reading.flareClass) band = stronger(band, CLASS_BAND[reading.flareClass])
  band = stronger(band, bandAtLeast(reading.protonFlux, proton.moderate, proton.active, proton.storm))
  band = stronger(band, bandAtMost(reading.imfBz, bz.moderate, bz.active, bz.storm))
  return band
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

export function normalizeActionText(text: string): string {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function canonicalActionFromInput(input: Record<string, unknown>): string {
  const structured = input.structuredProposal
  if (isStructuredProposal(structured)) {
    const summary = normalizeActionText(extractProposalText(structured))
    const intent = typeof structured.intent === 'string' ? normalizeActionText(structured.intent) : ''
    const source = typeof structured.source === 'string' ? structured.source : ''
    const canonical = canonicalJson({ intent, source, summary })
    if (canonical.length > MAX_ACTION_CHARS) throw new WitnessInputError('proposal text is too long')
    return canonical
  }
  const raw = input.proposal ?? input.action ?? input.canonicalAction
  if (typeof raw !== 'string') throw new WitnessInputError('proposal or structuredProposal is required')
  const action = normalizeActionText(raw)
  if (action.length === 0) throw new WitnessInputError('proposal text cannot be empty')
  if (action.length > MAX_ACTION_CHARS) throw new WitnessInputError('proposal text is too long')
  return action
}

export function telemetryWindowId(observedAtMs: number): string {
  if (!Number.isFinite(observedAtMs)) throw new WitnessInputError('observation time is not a timestamp')
  const start = Math.floor(observedAtMs / TELEMETRY_WINDOW_MS) * TELEMETRY_WINDOW_MS
  return new Date(start).toISOString()
}

function explicitWindow(input: Record<string, unknown>): string | null {
  const raw = input.telemetryWindow ?? input.telemetry_window
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw !== 'string') throw new WitnessInputError('telemetryWindow must be a string')
  const trimmed = raw.trim()
  if (!/^[A-Za-z0-9:._+-]{1,80}$/.test(trimmed)) throw new WitnessInputError('telemetryWindow is malformed')
  return trimmed
}

function readEvaluatedAtMs(input: Record<string, unknown>): number {
  const raw = input.evaluatedAtMs ?? input.timestamp
  if (raw === undefined || raw === null || raw === '') return Date.now()
  const numeric = typeof raw === 'number' ? raw : typeof raw === 'string' && /^-?\d+$/.test(raw) ? Number(raw) : Number.NaN
  if (!Number.isInteger(numeric) || numeric < Date.UTC(1990, 0, 1) || numeric > Date.now() + 24 * 60 * 60 * 1000) {
    throw new WitnessInputError('evaluatedAtMs must be a millisecond timestamp')
  }
  return numeric
}

function snapshotValues(frozen: FrozenTelemetry): WitnessSolarProvenance['values'] {
  return {
    kpIndex: frozen.kpIndex,
    flareClass: frozen.flareClass,
    xrayFlux: frozen.xrayFlux,
    xrayShort: frozen.xrayShort,
    protonFlux: frozen.protonFlux,
    imfBz: frozen.imfBz,
  }
}

export function snapshotHashFor(frozen: FrozenTelemetry): string {
  const body: Record<string, unknown> = {
    observedAt: frozen.observedAt,
    telemetryWindow: frozen.telemetryWindow,
    values: snapshotValues(frozen),
  }
  if (typeof frozen.bzObservedAt === 'string') body.bzObservedAt = frozen.bzObservedAt
  if (typeof frozen.bzSource === 'string') body.bzSource = frozen.bzSource
  return sha256Hex(canonicalJson(body))
}

function provenanceFor(frozen: FrozenTelemetry): WitnessSolarProvenance {
  return {
    snapshotHash: snapshotHashFor(frozen),
    source: 'NOAA_SWPC',
    transport: 'operator-attested-tls',
    signedBySource: false,
    telemetryWindow: frozen.telemetryWindow,
    observedAt: frozen.observedAt,
    ...(typeof frozen.bzSource === 'string' ? { bzSource: frozen.bzSource } : {}),
    ...(typeof frozen.bzObservedAt === 'string' ? { bzObservedAt: frozen.bzObservedAt } : {}),
    values: snapshotValues(frozen),
  }
}

function b64url(bytes: Buffer): string {
  return bytes.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function b64urlDecode(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4))
  const buf = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64')
  return buf.length > 0 ? buf : null
}

function thumbprint(x: string): string {
  const canonical = `{"crv":"Ed25519","kty":"OKP","x":${JSON.stringify(x)}}`
  return b64url(createHash('sha256').update(canonical, 'utf8').digest())
}

function configuredKeyId(): string | null {
  const raw = process.env.WITNESS_KEY_ID
  if (!raw) return null
  const trimmed = raw.trim()
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(trimmed)) return null
  return trimmed
}

function privateKeyFromSeed(seed: Buffer): KeyObject {
  const pkcs8 = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed])
  return createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
}

function parseSigningMaterial(material: string): KeyObject {
  const trimmed = material.trim()
  if (trimmed.startsWith('{')) {
    const parsed: unknown = JSON.parse(trimmed)
    return createPrivateKey({ key: parsed as never, format: 'jwk' })
  }
  if (trimmed.includes('BEGIN')) return createPrivateKey(trimmed)
  const hex = trimmed.replace(/^0x/i, '')
  if (/^[0-9a-fA-F]{64}$/.test(hex)) return privateKeyFromSeed(Buffer.from(hex, 'hex'))
  const decoded = Buffer.from(trimmed, 'base64')
  if (decoded.length === 32) return privateKeyFromSeed(decoded)
  throw new Error('unrecognized signing material')
}

function loadActiveKey(): ActiveKey | null {
  const material = process.env.WITNESS_SIGNING_KEY
  if (typeof material !== 'string' || material.trim() === '') return null
  const keyIdEnv = process.env.WITNESS_KEY_ID ?? ''
  if (keyCache && keyCache.material === material && keyCache.keyIdEnv === keyIdEnv) return keyCache.key
  try {
    const privateKey = parseSigningMaterial(material)
    if (privateKey.asymmetricKeyType !== 'ed25519') return null
    const publicKey = createPublicKey(privateKey)
    const exported: unknown = publicKey.export({ format: 'jwk' })
    const x = exported && typeof exported === 'object' && 'x' in exported ? (exported as { x?: unknown }).x : undefined
    if (typeof x !== 'string' || x.length === 0) return null
    const keyId = configuredKeyId() ?? thumbprint(x)
    const key: ActiveKey = {
      privateKey,
      publicKey,
      keyId,
      publicJwk: { kty: 'OKP', crv: 'Ed25519', x, kid: keyId, use: 'sig', alg: 'EdDSA' },
    }
    keyCache = { material, keyIdEnv, key }
    return key
  } catch {
    keyCache = null
    return null
  }
}

export function witnessJwks(): { keys: WitnessPublicJwk[] } {
  const key = loadActiveKey()
  if (!key) return { keys: [] }
  return { keys: [key.publicJwk] }
}

function signReceipt(receipt: WitnessReceipt, key: ActiveKey): string {
  const payload = Buffer.from(canonicalJson(receipt), 'utf8')
  return b64url(sign(null, payload, key.privateKey))
}

function verifyDetached(receipt: WitnessReceipt, signature: string, key: ActiveKey): boolean {
  const raw = b64urlDecode(signature)
  if (!raw || raw.length !== 64) return false
  const payload = Buffer.from(canonicalJson(receipt), 'utf8')
  try {
    return verify(null, payload, key.publicKey, raw)
  } catch {
    return false
  }
}

function finiteIn(value: number, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function assertReading(reading: PhysicalSolarReading): void {
  if (!finiteIn(reading.kpIndex, 0, 9)) throw new WitnessTelemetryUnavailable()
  if (!finiteIn(reading.xrayFlux, 0, 1e-2)) throw new WitnessTelemetryUnavailable()
  if (!finiteIn(reading.xrayShort, 0, 1e-2)) throw new WitnessTelemetryUnavailable()
  if (!finiteIn(reading.protonFlux, 0, 1e12)) throw new WitnessTelemetryUnavailable()
  if (!finiteIn(reading.imfBz, -500, 500)) throw new WitnessTelemetryUnavailable()
  if (!isFlareClass(reading.flareClass)) throw new WitnessTelemetryUnavailable()
  if (!Number.isFinite(Date.parse(reading.observedAt))) throw new WitnessTelemetryUnavailable()
}

function resolveFlareClass(xrayFlux: number, explicit: string | undefined): FlareClass {
  const fromFlux = flareClassFromFlux(xrayFlux)
  if (explicit && isFlareClass(explicit)) {
    return stronger(CLASS_BAND[explicit], CLASS_BAND[fromFlux]) === CLASS_BAND[explicit] ? explicit : fromFlux
  }
  return fromFlux
}

function assertLiveChannels(data: SolarData): void {
  const status = data.channelStatus
  if (!status) throw new WitnessTelemetryUnavailable()
  for (const channel of REQUIRED_LIVE_CHANNELS) {
    if (status[channel] !== 'ok') throw new WitnessTelemetryUnavailable()
  }
}

function bandStamp(value: string | null | undefined): string {
  if (typeof value !== 'string') throw new WitnessTelemetryUnavailable()
  const formatted = formatNoaaUtc(value)
  if (!formatted) throw new WitnessTelemetryUnavailable()
  return formatted
}

function latestBandObservedAt(stamps: readonly string[]): string {
  let best = Number.NEGATIVE_INFINITY
  for (const stamp of stamps) {
    const parsed = parseNoaaUtc(stamp)
    if (parsed === null) throw new WitnessTelemetryUnavailable()
    if (parsed > best) best = parsed
  }
  if (!Number.isFinite(best)) throw new WitnessTelemetryUnavailable()
  return new Date(best).toISOString()
}

function finiteBz(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

export function parseWitnessBzPayload(payload: unknown, source: string): WitnessBzReading | null {
  const rows = Array.isArray(payload) ? payload : payload && typeof payload === 'object' ? [payload] : []
  let bestActive: { at: number; bz: number; observedAt: string } | null = null
  let bestInactive: { at: number; bz: number; observedAt: string } | null = null
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const record = row as Record<string, unknown>
    const bz = finiteBz(record.bz_gsm ?? record.Bz ?? record.bz)
    const stamp = record.time_tag ?? record.TimeStamp ?? record.timestamp
    if (bz === null || typeof stamp !== 'string') continue
    const at = parseNoaaUtc(stamp)
    if (at === null) continue
    const reading = { at, bz, observedAt: new Date(at).toISOString() }
    if (record.active === true) {
      if (!bestActive || at > bestActive.at) bestActive = reading
    } else if (!bestInactive || at > bestInactive.at) {
      bestInactive = reading
    }
  }
  const best = bestActive ?? bestInactive
  if (!best) return null
  return { imfBz: best.bz, observedAt: best.observedAt, source }
}

async function defaultBzFetch(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new WitnessTelemetryUnavailable()
  return response.json() as Promise<unknown>
}

async function fetchWitnessBz(): Promise<WitnessBzReading> {
  const load = bzFetchImpl ?? defaultBzFetch
  for (const url of [WITNESS_BZ_PRIMARY_URL, WITNESS_BZ_SUMMARY_URL]) {
    try {
      const parsed = parseWitnessBzPayload(await load(url), url)
      if (parsed) return parsed
    } catch {
      // The other feed may still have a finite bz_gsm.
    }
  }
  throw new WitnessTelemetryUnavailable()
}

async function resolveImfBz(data: SolarData): Promise<{ imfBz: number; observedAt: string; source?: string }> {
  if (data.channelStatus?.wind === 'ok') {
    const measured = data.solarWind?.bz
    const observedAt = typeof data.observationTimes?.wind === 'string' ? formatNoaaUtc(data.observationTimes.wind) : null
    if (typeof measured === 'number' && Number.isFinite(measured) && observedAt) {
      return { imfBz: measured, observedAt }
    }
  }
  const live = await fetchWitnessBz()
  return { imfBz: live.imfBz, observedAt: live.observedAt, source: live.source }
}

async function readingFromSolar(data: SolarData): Promise<PhysicalSolarReading> {
  assertLiveChannels(data)
  const protonFlux = data.particles?.protons?.ge10
  if (typeof protonFlux !== 'number' || !Number.isFinite(protonFlux)) throw new WitnessTelemetryUnavailable()
  const xrayAt = bandStamp(data.observationTimes?.xray)
  const kpAt = bandStamp(data.observationTimes?.kp)
  const protonAt = bandStamp(data.observationTimes?.protons)
  const bz = await resolveImfBz(data)
  const reading: PhysicalSolarReading = {
    kpIndex: data.kpIndex,
    xrayFlux: data.xray.long,
    xrayShort: data.xray.short,
    flareClass: resolveFlareClass(data.xray.long, data.xray.flareClass),
    protonFlux,
    imfBz: bz.imfBz,
    observedAt: latestBandObservedAt([xrayAt, kpAt, protonAt, bz.observedAt]),
    ...(bz.source ? { bzSource: bz.source, bzObservedAt: bz.observedAt } : {}),
  }
  assertReading(reading)
  return reading
}

async function loadReading(): Promise<PhysicalSolarReading> {
  if (injectedSample) {
    assertReading(injectedSample)
    return injectedSample
  }
  try {
    const data = await solarDataFetcher.fetchCurrentSolarData()
    return await readingFromSolar(data)
  } catch (err) {
    if (err instanceof WitnessTelemetryUnavailable) throw err
    throw new WitnessTelemetryUnavailable()
  }
}

function frozenFromReading(telemetryWindow: string, reading: PhysicalSolarReading): FrozenTelemetry {
  return {
    telemetryWindow,
    observedAt: reading.observedAt,
    kpIndex: reading.kpIndex,
    xrayFlux: reading.xrayFlux,
    xrayShort: reading.xrayShort,
    flareClass: reading.flareClass,
    protonFlux: reading.protonFlux,
    imfBz: reading.imfBz,
    ...(reading.bzSource ? { bzSource: reading.bzSource } : {}),
    ...(reading.bzObservedAt ? { bzObservedAt: reading.bzObservedAt } : {}),
  }
}

function isFrozen(value: unknown): value is FrozenTelemetry {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<FrozenTelemetry>
  return typeof row.telemetryWindow === 'string'
    && typeof row.observedAt === 'string'
    && typeof row.kpIndex === 'number'
    && typeof row.xrayFlux === 'number'
    && typeof row.xrayShort === 'number'
    && typeof row.flareClass === 'string'
    && isFlareClass(row.flareClass)
    && typeof row.protonFlux === 'number'
    && typeof row.imfBz === 'number'
}

async function redisClient(): Promise<WitnessRedis | null> {
  try {
    const client: unknown = await getRedisClient()
    if (!client || typeof client !== 'object') return null
    const candidate = client as WitnessRedis
    if (typeof candidate.multi !== 'function' || typeof candidate.lrange !== 'function') return null
    return candidate
  } catch {
    return null
  }
}

async function readFrozen(windowId: string): Promise<FrozenTelemetry | null> {
  const cached = windowCache.get(windowId)
  if (cached) return cached
  const client = await redisClient()
  if (!client || typeof client.get !== 'function') return null
  try {
    const raw = await client.get(`${WITNESS_WINDOW_PREFIX}${windowId}`)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isFrozen(parsed) || parsed.telemetryWindow !== windowId) return null
    rememberWindow(parsed)
    return parsed
  } catch {
    return null
  }
}

async function writeFrozen(frozen: FrozenTelemetry): Promise<void> {
  rememberWindow(frozen)
  const client = await redisClient()
  if (!client || typeof client.set !== 'function') return
  try {
    await client.set(
      `${WITNESS_WINDOW_PREFIX}${frozen.telemetryWindow}`,
      JSON.stringify(frozen),
      'EX',
      WITNESS_WINDOW_TTL_SECONDS,
      'NX',
    )
    const stored = typeof client.get === 'function' ? await client.get(`${WITNESS_WINDOW_PREFIX}${frozen.telemetryWindow}`) : null
    if (!stored) return
    const parsed: unknown = JSON.parse(stored)
    if (isFrozen(parsed) && parsed.telemetryWindow === frozen.telemetryWindow) rememberWindow(parsed)
  } catch {
    // The in-process window remains the binding for this process.
  }
}

async function freezeWindow(windowId: string, reading: PhysicalSolarReading): Promise<FrozenTelemetry> {
  const existing = await readFrozen(windowId)
  if (existing) return existing
  const frozen = frozenFromReading(windowId, reading)
  await writeFrozen(frozen)
  return windowCache.get(windowId) ?? frozen
}

export async function createWitness(input: Record<string, unknown>): Promise<WitnessResult> {
  const key = loadActiveKey()
  if (!key) throw new WitnessSigningUnavailable()
  const canonicalAction = canonicalActionFromInput(input)
  if (canonicalAction.length === 0) {
    throw new WitnessInputError('proposal text cannot be empty')
  }
  if (canonicalAction.length > MAX_ACTION_CHARS) {
    throw new WitnessInputError('proposal text is too long')
  }
  const evaluatedAtMs = readEvaluatedAtMs(input)
  const reading = await loadReading()
  const telemetryWindow = telemetryWindowId(Date.parse(reading.observedAt))
  const explicit = explicitWindow(input)
  if (explicit !== null && explicit !== telemetryWindow) throw new WitnessWindowRejected()
  const frozen = await freezeWindow(telemetryWindow, reading)
  const solarProvenance = provenanceFor(frozen)
  const receipt: WitnessReceipt = {
    schema: WITNESS_SCHEMA,
    kind: 'witness',
    witnessId: `wtn_${randomUUID()}`,
    evaluatedAtMs,
    evaluatedAt: new Date(evaluatedAtMs).toISOString(),
    canonicalAction,
    actionHash: sha256Hex(canonicalAction),
    telemetryWindow: frozen.telemetryWindow,
    solarStabilityBand: classifySolarStabilityBand(frozen),
    solarProvenance,
    trust: {
      kind: 'operator-attested-tls-observation',
      source: 'NOAA_SWPC',
      signedFeed: false,
      safetyAuthority: false,
      disclosure: WITNESS_TRUST_DISCLOSURE,
    },
    keyId: key.keyId,
    alg: 'EdDSA',
  }
  return {
    witness: true,
    receipt,
    signature: signReceipt(receipt, key),
    keyId: key.keyId,
  }
}

function isReceipt(value: unknown): value is WitnessReceipt {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<WitnessReceipt>
  const provenance = row.solarProvenance
  const trust = row.trust
  return row.schema === WITNESS_SCHEMA
    && row.kind === 'witness'
    && typeof row.witnessId === 'string'
    && typeof row.evaluatedAtMs === 'number'
    && typeof row.evaluatedAt === 'string'
    && typeof row.canonicalAction === 'string'
    && typeof row.actionHash === 'string'
    && typeof row.telemetryWindow === 'string'
    && typeof row.solarStabilityBand === 'string'
    && (SOLAR_STABILITY_BANDS as readonly string[]).includes(row.solarStabilityBand)
    && typeof row.keyId === 'string'
    && row.alg === 'EdDSA'
    && !!provenance
    && typeof provenance.snapshotHash === 'string'
    && typeof provenance.observedAt === 'string'
    && !!provenance.values
    && !!trust
    && trust.disclosure === WITNESS_TRUST_DISCLOSURE
    && trust.safetyAuthority === false
    && trust.signedFeed === false
}

export function verifyWitnessReceipt(input: unknown): WitnessVerifyResult {
  const body = input && typeof input === 'object' ? input as Record<string, unknown> : null
  if (!body || !isReceipt(body.receipt) || typeof body.signature !== 'string' || body.signature.length === 0) {
    return { httpStatus: 400, verified: false, reason: 'malformed', error: 'receipt and signature are required' }
  }
  const receipt = body.receipt
  const presentedKey = typeof body.keyId === 'string' && body.keyId.length > 0 ? body.keyId : receipt.keyId
  if (sha256Hex(receipt.canonicalAction) !== receipt.actionHash) {
    return { httpStatus: 200, verified: false, reason: 'tampered_action' }
  }
  const values = receipt.solarProvenance.values
  const observedAtMs = Date.parse(receipt.solarProvenance.observedAt)
  const numbers = [values.kpIndex, values.xrayFlux, values.xrayShort, values.protonFlux, values.imfBz]
  if (!isFlareClass(values.flareClass) || !Number.isFinite(observedAtMs) || numbers.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
    return { httpStatus: 400, verified: false, reason: 'malformed', error: 'telemetry values are incomplete' }
  }
  const bzSource = receipt.solarProvenance.bzSource
  const bzObservedAt = receipt.solarProvenance.bzObservedAt
  if ((bzSource !== undefined && typeof bzSource !== 'string') || (bzObservedAt !== undefined && typeof bzObservedAt !== 'string')) {
    return { httpStatus: 400, verified: false, reason: 'malformed', error: 'telemetry values are incomplete' }
  }
  const recomputed = snapshotHashFor({
    telemetryWindow: receipt.telemetryWindow,
    observedAt: receipt.solarProvenance.observedAt,
    kpIndex: values.kpIndex,
    xrayFlux: values.xrayFlux,
    xrayShort: values.xrayShort,
    flareClass: values.flareClass,
    protonFlux: values.protonFlux,
    imfBz: values.imfBz,
    ...(typeof bzSource === 'string' ? { bzSource } : {}),
    ...(typeof bzObservedAt === 'string' ? { bzObservedAt } : {}),
  })
  const windowMatchesObservation = telemetryWindowId(observedAtMs) === receipt.telemetryWindow
  if (!windowMatchesObservation || recomputed !== receipt.solarProvenance.snapshotHash || receipt.solarProvenance.telemetryWindow !== receipt.telemetryWindow) {
    return { httpStatus: 200, verified: false, reason: 'tampered_telemetry' }
  }
  const key = loadActiveKey()
  if (!key || presentedKey !== key.keyId || receipt.keyId !== key.keyId) {
    return { httpStatus: 200, verified: false, reason: 'unknown_key' }
  }
  if (!verifyDetached(receipt, body.signature, key)) {
    return { httpStatus: 200, verified: false, reason: 'bad_signature' }
  }
  return {
    httpStatus: 200,
    verified: true,
    keyId: key.keyId,
    witnessId: receipt.witnessId,
    actionHash: receipt.actionHash,
    snapshotHash: receipt.solarProvenance.snapshotHash,
    solarStabilityBand: receipt.solarStabilityBand,
  }
}

export async function recordWitnessEntry(result: WitnessResult, persisted: boolean): Promise<void> {
  const entry: WitnessHistoryEntry = {
    kind: 'witness',
    proposal: result.receipt.canonicalAction,
    timestamp: result.receipt.evaluatedAt,
    evaluatedAtMs: result.receipt.evaluatedAtMs,
    witnessId: result.receipt.witnessId,
    actionHash: result.receipt.actionHash,
    telemetryWindow: result.receipt.telemetryWindow,
    solarStabilityBand: result.receipt.solarStabilityBand,
    snapshotHash: result.receipt.solarProvenance.snapshotHash,
    trustDisclosure: result.receipt.trust.disclosure,
    keyId: result.keyId,
    signature: result.signature,
    persisted,
    receipt: result.receipt,
  }
  memoryLog.unshift(entry)
  if (memoryLog.length > MAX_WITNESS_ENTRIES) memoryLog.pop()
  const client = await redisClient()
  if (!client) return
  try {
    const raw = JSON.stringify(entry)
    if (raw.includes('\n') || raw.includes('\r')) return
    await client.multi().lpush(WITNESS_REDIS_KEY, raw).ltrim(WITNESS_REDIS_KEY, 0, MAX_WITNESS_ENTRIES - 1).exec()
  } catch {
    // The in-memory copy remains readable for this process.
  }
}

export async function getWitnessHistory(n: number): Promise<WitnessHistoryEntry[]> {
  if (!Number.isFinite(n) || n <= 0) return []
  const limit = Math.min(Math.floor(n), 1000)
  if (limit <= 0) return []
  const client = await redisClient()
  if (client) {
    try {
      const rows = await client.lrange(WITNESS_REDIS_KEY, 0, limit - 1)
      const parsed = rows.flatMap((raw) => {
        try {
          const entry = JSON.parse(raw) as WitnessHistoryEntry
          return entry && entry.kind === 'witness' ? [entry] : []
        } catch {
          return []
        }
      })
      if (parsed.length > 0) return parsed
    } catch {
      // Fall through to process memory.
    }
  }
  return memoryLog.slice(0, limit)
}
