// mcp/lib/solarDataFetcher.ts
//
// Multi-channel NOAA SWPC ingestion + SolarFeatures derivation, ported from
// src/lib/solarDataFetcher.ts so the MCP backend speaks the same physics as
// the frontend neural pipeline.
//
// Backwards-compat: the legacy `fetchCurrentSolarData()` function and
// `SolarActivityData` shape are preserved so existing consumers
// (backend-server.ts /process-current-sun, solarGovernanceIntegration.ts)
// keep working without a rewrite.

import { createHash } from 'crypto'
import type { SpectrumData } from '../types/sdss.js'

// ---------- Types ---------------------------------------------------------

export type ActivityLevel = 'quiet' | 'moderate' | 'active' | 'storm'

/** The X-ray or Kp channel returned no measurement. Callers fail closed. */
export class SolarMeasurementMissing extends Error {
  readonly channel: 'xray' | 'kp'
  constructor(channel: 'xray' | 'kp') {
    super(`Solar measurement missing: ${channel}`)
    this.name = 'SolarMeasurementMissing'
    this.channel = channel
  }
}

export interface XrayChannel {
  short: number          // 0.05–0.4 nm  W/m^2
  long: number           // 0.1–0.8 nm   W/m^2
  hardnessRatio: number  // short / long
  flareClass: 'A' | 'B' | 'C' | 'M' | 'X'
}

export interface ParticleChannel {
  protons: { ge1: number; ge5: number; ge10: number; ge30: number; ge50: number; ge100: number }
  electrons: { ge2MeV: number }
  spectralIndex: number
}

export interface MagnetometerChannel {
  hp: number
  he: number
  hn: number
  total: number
  perturbation: number
}

export interface SolarWindChannel {
  speed: number
  density: number
  temperature: number
  bz: number
  bt: number
}

export interface SolarObservationTimes {
  xray: string | null
  protons: string | null
  electrons: string | null
  mag: string | null
  wind: string | null
  kp: string | null
}

/** Mean Earth-Sun light time. Arrival is the physical now; this is not a live range. */
export const MEAN_LIGHT_TIME_SECONDS = 499

export interface SolarProvenanceValues {
  xrayLong: number
  xrayShort: number
  kp: number
  spectralIndex: number
  activityLevel: ActivityLevel
}

export interface SolarProvenance {
  observationTime: string | null
  emissionTime: string | null
  fetchedAt: string
  dataAgeSeconds: number | null
  lightTimeSeconds: number
  sourceUrls: typeof ENDPOINTS
  channelStatus: SolarData['channelStatus']
  observationTimes: SolarObservationTimes
  values: SolarProvenanceValues
  snapshotHash: string
  pinned: boolean
}

export interface PinnedSolarSnapshot {
  observationTime?: string
  observationTimes?: Partial<SolarObservationTimes>
  values: SolarProvenanceValues
}

export interface SolarData {
  timestamp: string
  source: 'NOAA_SWPC'
  xray: XrayChannel
  particles: ParticleChannel
  magnetometer: MagnetometerChannel
  solarWind: SolarWindChannel
  kpIndex: number
  activityLevel: ActivityLevel
  channelStatus: Record<'xray' | 'protons' | 'electrons' | 'mag' | 'wind' | 'kp', 'ok' | 'fallback'>
  observationTimes?: SolarObservationTimes
  pinned?: boolean
}

export interface SolarFeatures {
  hardnessRatio: number    // 0..2
  xrayUVLift: number       // -0.3..1.0
  magPerturbation: number  // 0..1
  windBroadeningA: number  // Å sigma for H-α
  kpIndex: number          // 0..9
  activityLevel: ActivityLevel
}

// ---------- Endpoints -----------------------------------------------------

const SWPC = 'https://services.swpc.noaa.gov'

const ENDPOINTS = {
  xray:       `${SWPC}/json/goes/primary/xrays-6-hour.json`,
  protons:    `${SWPC}/json/goes/primary/integral-protons-6-hour.json`,
  electrons:  `${SWPC}/json/goes/primary/integral-electrons-6-hour.json`,
  mag:        `${SWPC}/json/goes/primary/magnetometers-6-hour.json`,
  windPlasma: `${SWPC}/products/solar-wind/plasma-5-minute.json`,
  windMag:    `${SWPC}/products/solar-wind/mag-5-minute.json`,
  kp:         `${SWPC}/json/planetary_k_index_1m.json`,
} as const

// ---------- Fetcher -------------------------------------------------------

export class SolarDataFetcher {
  private cache: { data: SolarData; expiresAt: number } | null = null
  private readonly TTL_MS = 60_000

  // Lightweight rolling history of real NOAA observations (for training the neural embedding)
  private recentObservations: SolarData[] = []
  private readonly MAX_HISTORY = 32

  async fetchCurrentSolarData(force = false): Promise<SolarData> {
    if (!force && this.cache && Date.now() < this.cache.expiresAt) {
      return this.cache.data
    }

    const status: SolarData['channelStatus'] = {
      xray: 'ok', protons: 'ok', electrons: 'ok', mag: 'ok', wind: 'ok', kp: 'ok',
    }

    const [xrayRaw, protonsRaw, electronsRaw, magRaw, plasmaRaw, windMagRaw, kpRaw] =
      await Promise.all([
        this.safeJson(ENDPOINTS.xray,       () => (status.xray = 'fallback')),
        this.safeJson(ENDPOINTS.protons,    () => (status.protons = 'fallback')),
        this.safeJson(ENDPOINTS.electrons,  () => (status.electrons = 'fallback')),
        this.safeJson(ENDPOINTS.mag,        () => (status.mag = 'fallback')),
        this.safeJson(ENDPOINTS.windPlasma, () => (status.wind = 'fallback')),
        this.safeJson(ENDPOINTS.windMag,    () => (status.wind = 'fallback')),
        this.safeJson(ENDPOINTS.kp,         () => (status.kp = 'fallback')),
      ])

    const xray = parseXray(xrayRaw)
    if (!xray) throw new SolarMeasurementMissing('xray')
    const particles = parseParticles(protonsRaw, electronsRaw)
    const magnetometer = parseMagnetometer(magRaw)
    const solarWind = parseSolarWind(plasmaRaw, windMagRaw)
    const kpIndex = parseKp(kpRaw)
    if (kpIndex === null) throw new SolarMeasurementMissing('kp')
    const measuredActivity = classifyActivity(xray, particles, kpIndex)
    const activityLevel = resolveActivityLevel(measuredActivity, status.xray, status.kp)

    const data: SolarData = {
      timestamp: new Date().toISOString(),
      source: 'NOAA_SWPC',
      xray, particles, magnetometer, solarWind, kpIndex,
      activityLevel,
      channelStatus: status,
      observationTimes: {
        xray: xrayObservedAt(xrayRaw),
        protons: channelObservedAt(protonsRaw, '>=10 MeV'),
        electrons: channelObservedAt(electronsRaw, '2 MeV'),
        mag: objectObservedAt(magRaw),
        wind: windObservedAt(plasmaRaw),
        kp: objectObservedAt(kpRaw),
      },
    }

    this.cache = { data, expiresAt: Date.now() + this.TTL_MS }

    // Lightweight history for neural training (only real-ish observations)
    this.addToHistory(data)

    return data
  }

  private addToHistory(data: SolarData) {
    // Simple dedup: only store if meaningfully different from the most recent entry
    const last = this.recentObservations[this.recentObservations.length - 1]
    if (last && !this.isSufficientlyDifferent(last, data)) {
      return
    }

    this.recentObservations.push(data)
    if (this.recentObservations.length > this.MAX_HISTORY) {
      this.recentObservations.shift()
    }
  }

  private isSufficientlyDifferent(a: SolarData, b: SolarData): boolean {
    const xrayDiff = Math.abs(Math.log10(b.xray.long + 1e-12) - Math.log10(a.xray.long + 1e-12))
    const kpDiff = Math.abs(b.kpIndex - a.kpIndex)
    const magDiff = Math.abs(b.magnetometer.perturbation - a.magnetometer.perturbation)
    const actChanged = a.activityLevel !== b.activityLevel

    // Thresholds are intentionally loose — we want regime changes, not tiny fluctuations
    return xrayDiff > 0.35 || kpDiff >= 1.5 || magDiff > 12 || actChanged
  }

  /** Returns the most recent real solar observations (newest last). Useful for neural training. */
  getRecentObservations(limit = 12): SolarData[] {
    return this.recentObservations.slice(-limit)
  }

  private async safeJson(url: string, onFail: () => void): Promise<any> {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`${url} -> ${r.status}`)
      return await r.json()
    } catch {
      onFail()
      return null
    }
  }

  /** Compact, physically-meaningful feature vector — see frontend twin for rationale. */
  deriveSolarFeatures(solar: SolarData): SolarFeatures {
    return {
      hardnessRatio: clamp(solar.xray.hardnessRatio, 0, 2),
      xrayUVLift: clamp(Math.log10(Math.max(solar.xray.long, 1e-9) / 1e-7) / 3, -0.3, 1.0),
      magPerturbation: clamp(solar.magnetometer.perturbation / 50, 0, 1),
      windBroadeningA: clamp(solar.solarWind.speed / 800, 0.4, 2.5) * 8,
      kpIndex: solar.kpIndex,
      activityLevel: solar.activityLevel,
    }
  }

  /** 3800–9200 Å spectrum compatible with NeuralFusion. */
  solarDataToSpectrum(solar: SolarData, points = 256): SpectrumData {
    const lambdaStartA = 3800
    const lambdaEndA = 9200
    const f = this.deriveSolarFeatures(solar)

    const wavelengths = new Array<number>(points)
    const intensities = new Array<number>(points)

    for (let i = 0; i < points; i++) {
      const lambdaA = lambdaStartA + (lambdaEndA - lambdaStartA) * (i / (points - 1))

      let I = planckNormalized(lambdaA, 5778)
      const tilt = 1 + 0.35 * f.hardnessRatio * (5500 - lambdaA) / 5500
      I *= clamp(tilt, 0.6, 1.6)
      const blueWeight = Math.exp(-Math.pow((lambdaA - 3900) / 400, 2))
      I += f.xrayUVLift * blueWeight * 0.6
      I -= absorptionLine(lambdaA, 6563, f.windBroadeningA, 0.45)

      wavelengths[i] = lambdaA
      intensities[i] = clamp(I, 0, 2)
    }

    return {
      wavelengths,
      intensities,
      granularity: (lambdaEndA - lambdaStartA) / points,
      source: 'STELLAR_LIBRARY',
      metadata: { class: `Sun (${solar.activityLevel})` },
    }
  }
}

export const solarDataFetcher = new SolarDataFetcher()

// ---------- Helpers -------------------------------------------------------

function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)) }

function planckNormalized(lambdaA: number, T: number) {
  const h = 6.626e-34, c = 3e8, k = 1.38e-23
  const l = lambdaA * 1e-10
  const val = (2 * h * c * c) / (Math.pow(l, 5) * (Math.exp((h * c) / (l * k * T)) - 1))
  return val / 1.5e13
}

function absorptionLine(l: number, center: number, sigma: number, depth: number) {
  return depth * Math.exp(-Math.pow(l - center, 2) / (2 * sigma * sigma))
}

function linearSlope(points: number[][]) {
  const n = points.length
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0
  for (const [x, y] of points) {
    sumX += x; sumY += y; sumXY += x * y; sumXX += x * x
  }
  return (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
}

function classifyFlare(long: number): XrayChannel['flareClass'] {
  if (long > 1e-4) return 'X'
  if (long > 1e-5) return 'M'
  if (long > 1e-6) return 'C'
  if (long > 1e-7) return 'B'
  return 'A'
}

export function resolveActivityLevel(
  measured: ActivityLevel,
  xrayStatus: 'ok' | 'fallback',
  kpStatus: 'ok' | 'fallback',
): ActivityLevel {
  if (xrayStatus === 'fallback' || kpStatus === 'fallback') return 'storm'
  return measured
}

function classifyActivity(x: XrayChannel, _p: ParticleChannel, kp: number): ActivityLevel {
  if (x.long > 1e-4 || kp >= 7) return 'storm'
  if (x.long > 1e-5 || kp >= 5) return 'active'
  if (x.long > 1e-6 || kp >= 3) return 'moderate'
  return 'quiet'
}

function timeTagOf(row: unknown): string | null {
  if (!row || typeof row !== 'object') return null
  const tag = (row as { time_tag?: unknown }).time_tag
  return typeof tag === 'string' && tag.length > 0 ? tag : null
}

function objectObservedAt(raw: unknown): string | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  return timeTagOf(raw[raw.length - 1])
}

function channelObservedAt(raw: unknown, energy: string): string | null {
  if (!Array.isArray(raw)) return null
  const rows = raw.filter((row) => row && typeof row === 'object' && String((row as { energy?: unknown }).energy ?? '').includes(energy))
  return timeTagOf(rows[rows.length - 1])
}

function xrayObservedAt(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null
  const rows = raw.filter((row) => row && typeof row === 'object' && typeof (row as { energy?: unknown }).energy === 'string' && /0\.1-0\.8/.test(String((row as { energy: string }).energy)))
  return timeTagOf(rows[rows.length - 1])
}

function windObservedAt(raw: unknown): string | null {
  if (!Array.isArray(raw) || raw.length < 2) return null
  const last = raw[raw.length - 1]
  if (Array.isArray(last) && typeof last[0] === 'string' && last[0].length > 0) return last[0]
  return timeTagOf(last)
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

const MAX_STORED_SNAPSHOTS = 128
const snapshotsByHash = new Map<string, SolarProvenance>()

export function rememberSolarSnapshot(provenance: SolarProvenance): void {
  if (snapshotsByHash.has(provenance.snapshotHash)) return
  if (snapshotsByHash.size >= MAX_STORED_SNAPSHOTS) {
    const oldestPinned = [...snapshotsByHash.entries()].find(([, stored]) => stored.pinned)
    if (oldestPinned) snapshotsByHash.delete(oldestPinned[0])
    else if (!provenance.pinned) {
      const oldest = snapshotsByHash.keys().next().value
      if (oldest) snapshotsByHash.delete(oldest)
    }
  }
  if (snapshotsByHash.size >= MAX_STORED_SNAPSHOTS) return
  snapshotsByHash.set(provenance.snapshotHash, provenance)
}

export function lookupSolarSnapshot(hash: string): SolarProvenance | undefined {
  return snapshotsByHash.get(hash)
}

export function solarProvenance(data: SolarData, evaluatedAtMs: number): SolarProvenance {
  const observationTimes = data.observationTimes ?? {
    xray: null, protons: null, electrons: null, mag: null, wind: null, kp: null,
  }
  const observationTime = observationTimes.xray
  const observedMs = observationTime ? parseObservationMs(observationTime) : Number.NaN
  const emissionTime = Number.isFinite(observedMs)
    ? new Date(observedMs - MEAN_LIGHT_TIME_SECONDS * 1000).toISOString()
    : null
  const dataAgeSeconds = Number.isFinite(observedMs)
    ? Math.round((evaluatedAtMs - observedMs) / 1000)
    : null
  const values: SolarProvenanceValues = {
    xrayLong: data.xray.long,
    xrayShort: data.xray.short,
    kp: data.kpIndex,
    spectralIndex: data.particles.spectralIndex,
    activityLevel: data.activityLevel,
  }
  // Hash input is canonical JSON of { observationTimes, values } with sorted keys.
  // Numbers use JSON.stringify, which is JavaScript's shortest round-trip format.
  const snapshotHash = createHash('sha256').update(canonicalJson({ observationTimes, values })).digest('hex')
  return {
    observationTime,
    emissionTime,
    fetchedAt: data.timestamp,
    dataAgeSeconds,
    lightTimeSeconds: MEAN_LIGHT_TIME_SECONDS,
    sourceUrls: ENDPOINTS,
    channelStatus: data.channelStatus,
    observationTimes,
    values,
    snapshotHash,
    pinned: data.pinned === true,
  }
}

export class SolarSnapshotRejected extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SolarSnapshotRejected'
  }
}

function parseObservationMs(value: string): number {
  const trimmed = value.trim()
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return Date.parse(trimmed)
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T')
  return Date.parse(`${normalized}Z`)
}

function requireObservationTime(label: string, value: string | null | undefined): string | null {
  if (value == null || value === '') return null
  if (typeof value !== 'string') throw new SolarSnapshotRejected(`${label} is not a timestamp`)
  const parsed = parseObservationMs(value)
  if (!Number.isFinite(parsed)) throw new SolarSnapshotRejected(`${label} is not a timestamp`)
  if (parsed < Date.UTC(1990, 0, 1)) throw new SolarSnapshotRejected(`${label} is before 1990`)
  if (parsed > Date.now() + 24 * 60 * 60 * 1000) throw new SolarSnapshotRejected(`${label} is in the future`)
  return value
}

export function solarDataFromPin(pin: PinnedSolarSnapshot): SolarData {
  const values = pin.values
  const levels: ActivityLevel[] = ['quiet', 'moderate', 'active', 'storm']
  if (!values || !Number.isFinite(values.xrayLong) || values.xrayLong < 0 || values.xrayLong > 1e-2 || !Number.isFinite(values.xrayShort) || values.xrayShort < 0 || values.xrayShort > 1e-2 || !Number.isFinite(values.kp) || values.kp < 0 || values.kp > 9 || !Number.isFinite(values.spectralIndex) || values.spectralIndex < -2 || values.spectralIndex > 15 || !levels.includes(values.activityLevel)) {
    throw new SolarSnapshotRejected('pinned solar snapshot needs a real X-ray flux, kp from 0 to 9, spectralIndex, and activityLevel')
  }
  const observationTimes: SolarObservationTimes = {
    xray: requireObservationTime('xray time', pin.observationTimes?.xray ?? pin.observationTime),
    protons: requireObservationTime('proton time', pin.observationTimes?.protons),
    electrons: requireObservationTime('electron time', pin.observationTimes?.electrons),
    mag: requireObservationTime('magnetometer time', pin.observationTimes?.mag),
    wind: requireObservationTime('wind time', pin.observationTimes?.wind),
    kp: requireObservationTime('kp time', pin.observationTimes?.kp),
  }
  return {
    timestamp: new Date().toISOString(),
    source: 'NOAA_SWPC',
    xray: {
      short: values.xrayShort,
      long: values.xrayLong,
      hardnessRatio: values.xrayLong > 0 ? values.xrayShort / values.xrayLong : 0,
      flareClass: classifyFlare(values.xrayLong),
    },
    particles: {
      protons: { ge1: 0, ge5: 0, ge10: 0, ge30: 0, ge50: 0, ge100: 0 },
      electrons: { ge2MeV: 0 },
      spectralIndex: values.spectralIndex,
    },
    magnetometer: { hp: 0, he: 0, hn: 0, total: 0, perturbation: 0 },
    solarWind: { speed: 0, density: 0, temperature: 0, bz: 0, bt: 0 },
    kpIndex: values.kp,
    activityLevel: values.activityLevel,
    channelStatus: { xray: 'ok', protons: 'ok', electrons: 'ok', mag: 'ok', wind: 'ok', kp: 'ok' },
    observationTimes,
    pinned: true,
  }
}

export function solarDataFromProvenance(provenance: SolarProvenance): SolarData {
  return solarDataFromPin({
    observationTime: provenance.observationTime ?? undefined,
    observationTimes: provenance.observationTimes,
    values: provenance.values,
  })
}

function finiteReading(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function parseXray(raw: unknown): XrayChannel | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const rows = raw.filter((row): row is { energy?: string; flux?: unknown } => typeof row === 'object' && row !== null)
  const shortRows = rows.filter((row) => typeof row.energy === 'string' && /0\.05/.test(row.energy))
  const longRows = rows.filter((row) => typeof row.energy === 'string' && /0\.1-0\.8/.test(row.energy))
  const short = finiteReading(shortRows[shortRows.length - 1]?.flux)
  const long = finiteReading(longRows[longRows.length - 1]?.flux)
  if (short === null || long === null) return null
  return { short, long, hardnessRatio: long > 0 ? short / long : 0, flareClass: classifyFlare(long) }
}

function parseParticles(protonRaw: any, electronRaw: any): ParticleChannel {
  const protons = { ge1: 0, ge5: 0, ge10: 0, ge30: 0, ge50: 0, ge100: 0 }
  if (Array.isArray(protonRaw)) {
    const energyMap: Record<string, keyof typeof protons> = { '>=1 MeV': 'ge1', '>=5 MeV': 'ge5', '>=10 MeV': 'ge10', '>=30 MeV': 'ge30', '>=50 MeV': 'ge50', '>=100 MeV': 'ge100' }
    for (const key of Object.keys(energyMap)) {
      const rows = protonRaw.filter((r: any) => r.energy === key)
      const last = rows[rows.length - 1]
      if (last?.flux != null) protons[energyMap[key]] = Number(last.flux)
    }
  }
  const electronRows = Array.isArray(electronRaw) ? electronRaw.filter((r: any) => /2 MeV/.test(r.energy)) : []
  const ge2MeV = Number(electronRows[electronRows.length - 1]?.flux ?? 0)
  const energies = [1, 5, 10, 30, 50, 100]
  const fluxes = [protons.ge1, protons.ge5, protons.ge10, protons.ge30, protons.ge50, protons.ge100]
  const valid = energies.map((e, i) => [Math.log10(e), Math.log10(Math.max(fluxes[i], 1e-6))])
  const spectralIndex = -linearSlope(valid)
  return { protons, electrons: { ge2MeV }, spectralIndex }
}

function parseMagnetometer(raw: any): MagnetometerChannel {
  if (!Array.isArray(raw) || raw.length === 0) return { hp: 0, he: 0, hn: 0, total: 0, perturbation: 0 }
  const last = raw[raw.length - 1]
  const prev = raw[Math.max(0, raw.length - 6)] ?? last
  const hp = Number(last.Hp ?? 0), he = Number(last.He ?? 0), hn = Number(last.Hn ?? 0)
  const total = Math.sqrt(hp*hp + he*he + hn*hn)
  const dHp = hp - Number(prev.Hp ?? hp)
  const dHe = he - Number(prev.He ?? he)
  const dHn = hn - Number(prev.Hn ?? hn)
  const perturbation = Math.sqrt(dHp*dHp + dHe*dHe + dHn*dHn)
  return { hp, he, hn, total, perturbation }
}

function parseSolarWind(plasmaRaw: any, windMagRaw: any): SolarWindChannel {
  let speed = 400, density = 5, temperature = 1e5, bz = 0, bt = 0
  if (Array.isArray(plasmaRaw) && plasmaRaw.length > 1) {
    const last = plasmaRaw[plasmaRaw.length - 1]
    density = Number(last[1]) || density
    speed = Number(last[2]) || speed
    temperature = Number(last[3]) || temperature
  }
  if (Array.isArray(windMagRaw) && windMagRaw.length > 1) {
    const last = windMagRaw[windMagRaw.length - 1]
    bz = Number(last[3]) || 0
    bt = Number(last[6]) || Math.abs(bz)
  }
  return { speed, density, temperature, bz, bt }
}

function parseKp(raw: unknown): number | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const last = raw[raw.length - 1]
  if (typeof last !== 'object' || last === null) return null
  const kp = finiteReading((last as { kp_index?: unknown }).kp_index)
  if (kp === null || kp < 0 || kp > 9) return null
  return kp
}

// ---------- Legacy compat shim -------------------------------------------
// Old call sites expected a flat SolarActivityData with synthetic 50-pt
// 300–1300 nm spectrum. Keep them working by delegating to the new fetcher
// and reshaping the output.

export interface SolarActivityData {
  timestamp: string
  xrayFlux: number
  xrayFluxString: string
  activityLevel: ActivityLevel
  wavelengths: number[]  // nm (legacy)
  flux: number[]
  source: 'NOAA-GOES' | 'NOAA-GOES (fallback)'
  metadata: { satellite: string; dataType: string; url: string }
}

export async function fetchCurrentSolarData(): Promise<SolarActivityData> {
  try {
    const solar = await solarDataFetcher.fetchCurrentSolarData()
    const spec = solarDataFetcher.solarDataToSpectrum(solar, 50)
    return {
      timestamp: solar.timestamp,
      xrayFlux: solar.xray.long,
      xrayFluxString: solar.xray.long.toExponential(2),
      activityLevel: solar.activityLevel,
      // Convert Å → nm for legacy consumers
      wavelengths: spec.wavelengths.map((a) => a / 10),
      flux: spec.intensities,
      source: solar.channelStatus.xray === 'ok' ? 'NOAA-GOES' : 'NOAA-GOES (fallback)',
      metadata: {
        satellite: 'GOES-16',
        dataType: 'synthetic fallback',
        url: 'https://services.swpc.noaa.gov',
      },
    }
  } catch (error: unknown) {
    throw error
  }
}
