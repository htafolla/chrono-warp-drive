// mcp/lib/wavePropagation.ts
// Phase 2 prototype: wave propagation layer for Dynamo governance.
// Ports wave() from temporalCalculator.ts, uses Kuramoto 20-timestep trajectory
// to compute proximity/vortexAlignment/synchronization from wave physics
// instead of external TDF math.
//
// A/B testable: runs in parallel, doesn't touch current formulas.

import { KuramotoResult, KuramotoTrajectoryPoint, PhaseType, Isotope, ISOTOPES } from './kuramotoOscillators.js'
import { PHI } from './tlmConstants.js'
const FREQ = 528
const G = 1.0

interface SpectrumBand {
  band: string
  lambda: number
}

const SPECTRUM_BANDS: SpectrumBand[] = [
  { band: 'UV-C', lambda: 0.250 },
  { band: 'UV-B', lambda: 0.280 },
  { band: 'UV-A', lambda: 0.350 },
  { band: 'Violet', lambda: 0.380 },
  { band: 'Blue', lambda: 0.450 },
  { band: 'Cyan', lambda: 0.490 },
  { band: 'Green', lambda: 0.530 },
  { band: 'Yellow', lambda: 0.580 },
  { band: 'Orange', lambda: 0.620 },
  { band: 'Red', lambda: 0.700 },
  { band: 'IR-A', lambda: 1.400 },
  { band: 'IR-B', lambda: 2.500 },
]

function wave(
  x: number,
  t: number,
  n: number,
  isotope: Isotope,
  lambda: number,
  phaseType: PhaseType,
): number {
  const phiDynamic = phaseType === 'push' ? Math.PI / 4 : -Math.PI / 4
  const amplitude = Math.min(phaseType === 'push' ? G * 1.2 : G * 0.8, G * 1.5)
  const mainWave = amplitude * Math.sin(
    (2 * Math.PI * x) / lambda -
    2 * Math.PI * FREQ * (t * Math.pow(PHI, n)) +
    phiDynamic,
  ) * isotope.factor
  return Math.min(mainWave + 0.1, 2.0)
}

function mod2pi(p: number): number {
  p = p % (2 * Math.PI)
  return p < 0 ? p + 2 * Math.PI : p
}

function crossCorrelate(a: number[], b: number[], centered = false): number {
  if (a.length < 2 || b.length < 2) return 0.5
  const n = Math.min(a.length, b.length)
  let sum = 0
  let sumA = 0, sumB = 0
  for (let i = 0; i < n; i++) {
    sumA += a[i]
    sumB += b[i]
  }
  const meanA = sumA / n
  const meanB = sumB / n
  let num = 0, denA = 0, denB = 0
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA
    const db = b[i] - meanB
    if (centered) {
      num += da * db
      denA += da * da
      denB += db * db
    } else {
      num += a[i] * b[i]
      denA += a[i] * a[i]
      denB += b[i] * b[i]
    }
  }
  if (denA === 0 || denB === 0) return 0.5
  return Math.max(0, Math.min(1, num / Math.sqrt(denA * denB)))
}

/** Derive a 16-dim neural embedding from proposal text using character-position-based
 *  FNV hashing. Each dimension captures a different character window of the text. */
export function textToEmbedding16(text: string): number[] {
  const emb: number[] = new Array(16).fill(0)
  const cleaned = text.toLowerCase().replace(/[^\w\s]/g, ' ').trim()
  if (!cleaned) return emb
  const segLen = Math.max(1, Math.ceil(cleaned.length / 16))
  for (let d = 0; d < 16; d++) {
    const start = d * segLen
    if (start >= cleaned.length) break
    const end = Math.min(start + segLen, cleaned.length)
    const seg = cleaned.slice(start, end)
    let h = 2166136261
    for (let j = 0; j < seg.length; j++) {
      h ^= seg.charCodeAt(j)
      h = Math.imul(h, 16777619)
    }
    emb[d] = ((h >>> 0) % 100000) / 100000
  }
  return emb
}

// Lazy-loaded sentence transformer pipeline for semantic embeddings.
// Model: MiniLM-L6-v2 (384-dim) → random projection to 16-dim.
// Falls back to textToEmbedding16 when transformer is unavailable.
let transformerPipe: any = null
let transformerLoading: boolean = false
let transformerPromise: Promise<any> | null = null

const PROJECTION_16: Float32Array | null = null
const TRANSFORMER_INIT_MS = process.env.VITEST === 'true' ? 40 : 20_000
const TRANSFORMER_RETRY_MS = process.env.VITEST === 'true' ? 60 : 30_000
let transformerInitMs = TRANSFORMER_INIT_MS
let transformerRetryMs = TRANSFORMER_RETRY_MS
let retryAt = 0
let loadGaveUp = false
let deadlinesMissed = 0
let loadGeneration = 0
let lastEmbedder: SentenceEmbedder = 'fnv'
let abandonCount = 0
let capRetryAt = 0
const HUNG_DEADLINES = 3
const MAX_ABANDONS = 3
const CAP_RETRY_MS = process.env.VITEST === 'true' ? 50 : 15 * 60 * 1000
let capRetryMs = CAP_RETRY_MS
let loading: Promise<SentencePipe> | null = null
let loaderOverride: (() => Promise<SentencePipe>) | null = null

type SentencePipe = (
  text: string,
  opts: { pooling: 'mean'; normalize: boolean },
) => Promise<{ data: ArrayLike<number> }>

export type SentenceEmbedder = 'minilm' | 'fnv'

function transformerDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`transformer init timed out after ${ms}ms`)), ms)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

function seededRandom(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff
    return (s >>> 0) / 0x100000000
  }
}

function buildProjectionMatrix(dimIn: number, dimOut: number, seed: number): Float32Array {
  const rng = seededRandom(seed)
  const mat = new Float32Array(dimIn * dimOut)
  for (let i = 0; i < mat.length; i++) {
    // Sparse random projection: +1 with p=0.5, -1 with p=0.5
    mat[i] = rng() > 0.5 ? 1 / Math.sqrt(dimOut) : -1 / Math.sqrt(dimOut)
  }
  return mat
}

let projectionCache: { dimIn: number; dimOut: number; mat: Float32Array } | null = null

function project16(vec: number[] | Float32Array): number[] {
  const dimIn = vec.length
  if (!projectionCache || projectionCache.dimIn !== dimIn) {
    projectionCache = {
      dimIn,
      dimOut: 16,
      mat: buildProjectionMatrix(dimIn, 16, 42),
    }
  }
  const { mat } = projectionCache
  const out = new Array(16).fill(0)
  for (let d = 0; d < 16; d++) {
    let sum = 0
    for (let i = 0; i < dimIn; i++) {
      sum += vec[i] * mat[i * 16 + d]
    }
    // Normalize to [0, 1] via sigmoid
    out[d] = 1 / (1 + Math.exp(-sum))
  }
  return out
}

export function sentenceEmbedder(): SentenceEmbedder {
  return lastEmbedder
}

export type SentenceEmbedderLoad = 'ready' | 'loading' | 'idle' | 'failed' | 'abandoned'

export function sentenceEmbedderLoad(): SentenceEmbedderLoad {
  if (transformerPipe) return 'ready'
  if (abandonCount >= MAX_ABANDONS) return 'abandoned'
  if (loading) return 'loading'
  if (retryAt > Date.now()) return 'failed'
  return 'idle'
}

export function sentenceEmbedderAbandons(): number {
  return abandonCount
}

export function setSentencePipeLoaderForTests(
  loader: (() => Promise<SentencePipe>) | null,
  timing?: { initMs?: number; retryMs?: number; capRetryMs?: number },
): void {
  loaderOverride = loader
  if (timing?.initMs !== undefined) transformerInitMs = timing.initMs
  if (timing?.retryMs !== undefined) transformerRetryMs = timing.retryMs
  if (timing?.capRetryMs !== undefined) capRetryMs = timing.capRetryMs
  transformerPipe = null
  transformerPromise = null
  loading = null
  loadGaveUp = false
  deadlinesMissed = 0
  loadGeneration += 1
  retryAt = 0
  lastEmbedder = 'fnv'
  abandonCount = 0
  capRetryAt = 0
}

async function initTransformer(): Promise<any> {
  if (transformerPipe) return transformerPipe
  if (abandonCount >= MAX_ABANDONS) {
    if (Date.now() < capRetryAt) return null
    abandonCount = 0
    deadlinesMissed = 0
    loadGaveUp = false
  }
  if (loading) {
    const abandon = notePendingDeadline()
    if (!abandon) {
      if (loadGaveUp) return null
      try {
        return await transformerDeadline(loading, transformerInitMs)
      } catch {
        loadGaveUp = true
        return null
      }
    }
    abandonPending()
    if (abandonCount >= MAX_ABANDONS) return null
  }
  if (Date.now() < retryAt) return null
  const attempt = beginSentencePipe()
  const generation = loadGeneration
  loading = attempt
  transformerPromise = attempt
  loadGaveUp = false
  transformerLoading = true
  attempt.then(
    (loaded) => {
      if (!loaded || transformerPipe) return
      transformerPipe = loaded
      retryAt = 0
      capRetryAt = 0
      abandonCount = 0
      deadlinesMissed = 0
      loadGaveUp = false
      if (loading === attempt) {
        loading = null
        transformerPromise = null
        transformerLoading = false
      }
    },
    (err: unknown) => {
      if (generation !== loadGeneration || loading !== attempt) return
      loading = null
      transformerPromise = null
      transformerLoading = false
      loadGaveUp = false
      deadlinesMissed = 0
      retryAt = Date.now() + transformerRetryMs
      const message = err instanceof Error ? err.message : String(err)
      if (!message.includes('skipped under vitest')) {
        process.stderr.write(`[sentenceToEmbedding16] Transformer init failed, using FNV fallback: ${message}\n`)
      }
    },
  )
  try {
    const loaded = await transformerDeadline(attempt, transformerInitMs)
    transformerPipe = loaded
    retryAt = 0
    return loaded
  } catch {
    // Stop waiting. The load keeps running until it settles or until
    // HUNG_DEADLINES misses, when a new load is allowed to start.
    // A synchronous block inside the loader cannot be interrupted.
    loadGaveUp = true
    deadlinesMissed += 1
    return null
  }
}

function notePendingDeadline(): boolean {
  if (!loadGaveUp) return false
  deadlinesMissed += 1
  return deadlinesMissed >= HUNG_DEADLINES
}

function abandonPending(): void {
  loadGeneration += 1
  loading = null
  transformerPromise = null
  transformerLoading = false
  loadGaveUp = false
  deadlinesMissed = 0
  abandonCount += 1
  if (abandonCount === MAX_ABANDONS) {
    capRetryAt = Date.now() + capRetryMs
    const until = new Date(capRetryAt).toISOString()
    process.stderr.write(`[sentenceToEmbedding16] MiniLM hit ${abandonCount} abandoned loads. Staying on FNV until ${until}.\n`)
  }
}

async function beginSentencePipe(): Promise<SentencePipe> {
  if (loaderOverride) return loaderOverride()
  if (process.env.VITEST === 'true') throw new Error('transformer skipped under vitest')
  const loaded = await import(/* @vite-ignore */ '@xenova/transformers') as {
    pipeline: (task: string, model: string, opts: { quantized: boolean }) => Promise<SentencePipe>
    env?: { backends?: { onnx?: { wasm?: { numThreads?: number; proxy?: boolean } } } }
  }
  const wasm = loaded.env?.backends?.onnx?.wasm
  if (wasm) {
    wasm.numThreads = 1
    wasm.proxy = false
  }
  return loaded.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { quantized: true })
}

/** Which embedder produced the latest successful session. `fnv` until MiniLM is ready. */
export async function embedSentence(text: string): Promise<{ vector: number[]; embedder: SentenceEmbedder }> {
  const cleaned = text.toLowerCase().replace(/[^\w\s]/g, ' ').trim()
  if (!cleaned) return rememberEmbedder('fnv', new Array(16).fill(0))
  try {
    const pipe = await initTransformer()
    if (!pipe) return rememberEmbedder('fnv', textToEmbedding16(text))
    const result = await pipe(cleaned, { pooling: 'mean', normalize: true })
    const data = result.data
    const vec = data instanceof Float32Array ? data : Float32Array.from(Array.from(data))
    return rememberEmbedder('minilm', project16(vec))
  } catch {
    return rememberEmbedder('fnv', textToEmbedding16(text))
  }
}

function rememberEmbedder(embedder: SentenceEmbedder, vector: number[]): { vector: number[]; embedder: SentenceEmbedder } {
  lastEmbedder = embedder
  return { vector, embedder }
}

/** Derive a 16-dim semantic embedding from proposal text using MiniLM sentence-transformer.
 *  Falls back to textToEmbedding16 when the model is unavailable. */
export async function sentenceToEmbedding16(text: string): Promise<number[]> {
  return (await embedSentence(text)).vector
}

const NEURAL_DIMS = 16

/** Modulated amplitude for a neural embedding dimension at a given phase angle. */
function neuralAmplitude(embedding: number[], dim: number, theta: number): number {
  return embedding[dim] * (0.5 + 0.5 * Math.sin(theta + dim * Math.PI / 8))
}

export interface WaveResonanceResult {
  waveProximity: number
  waveVortexAlignment: number
  waveSynchronization: number
  neuralSunAmpSeries: number[]
  neuralPropAmpSeries: number[]
  neuralWaveProximity: number
  neuralWaveVortexAlignment: number
}

export interface HybridResonanceResult {
  hybridVortexAlignment: number
  hybrid4DComposite: number
  hybridVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
  fullWave4DComposite: number
  calibratedWave4DComposite: number
}

export interface FullBoxResonanceResult {
  fullBoxProximity: number
  fullBoxVortexAlignment: number
  fullBoxSynchronization: number
  fullBoxNeuralProximity: number
  fullBoxNeuralVortex: number
  fullBox4DComposite: number
  fullBoxVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
  fullBoxThresholds: { strong: number; good: number; weak: number }
  fullBoxGematriaResonance: number
  fullBox7DComposite: number
  fullBox7DVerdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT'
  signalPurity: number
}

export function computeCalibratedWaveSync(rawSync: number): number {
  const clamped = Math.max(0.01, rawSync)
  return Math.max(0.15, 0.15 + 0.85 * Math.pow(clamped, 0.35))
}

export function computeCalibratedWaveVortex(rawVortex: number): number {
  return Math.pow(Math.max(0.05, rawVortex), 0.25)
}

export function computeFullBoxResonance(
  waveProximity: number,
  phaseAlignment: number,
  waveVortexAlignment: number,
  waveSynchronization: number,
  activityLevel: string,
  neuralProximity: number = 0,
  neuralVortex: number = 0,
  gematriaResonance: number = 0.80,
): FullBoxResonanceResult {
  const calVortex = computeCalibratedWaveVortex(waveVortexAlignment)
  const calSync = computeCalibratedWaveSync(waveSynchronization)

  // 6D model: 4 physical dims + 2 neural dims
  const neuralWeight = (neuralProximity > 0 && neuralVortex > 0) ? 0.175 : 0
  const physRedistribute = neuralWeight === 0 ? 0.0875 : 0
  const fullBox4DComposite = Math.max(0.15, Math.min(0.98,
    waveProximity * (0.15 + physRedistribute) +
    phaseAlignment * (0.20 + physRedistribute) +
    calVortex * (0.15 + physRedistribute) +
    calSync * (0.15 + physRedistribute) +
    neuralProximity * neuralWeight +
    neuralVortex * neuralWeight
  ))

  // 7D model: 4 physical + 2 neural + 1 numerological dimension.
  // Gematria weight is 0.12; the six other weights are the 6D weights times 0.88.
  // Neural counts only when both inputs are strictly positive. If either is
  // ≤ 0, including when both are absent, the 0.308 mass is spread across the
  // other five weights in proportion, so those five sum to 1.
  const gematriaWeight = 0.12
  const reduce6D = 1 - gematriaWeight
  let wProx = 0.15 * reduce6D
  let wPhase = 0.20 * reduce6D
  let wVortex = 0.15 * reduce6D
  let wSync = 0.15 * reduce6D
  let wNeural = 0.175 * reduce6D
  let wGem = gematriaWeight
  const neuralAvailable = neuralProximity > 0 && neuralVortex > 0
  if (!neuralAvailable) {
    const kept = wProx + wPhase + wVortex + wSync + wGem
    const scale = kept > 0 ? 1 / kept : 1
    wProx *= scale
    wPhase *= scale
    wVortex *= scale
    wSync *= scale
    wGem *= scale
    wNeural = 0
  }
  const fullBox7DComposite = Math.max(0.15, Math.min(0.98,
    waveProximity * wProx +
    phaseAlignment * wPhase +
    calVortex * wVortex +
    calSync * wSync +
    neuralProximity * wNeural +
    neuralVortex * wNeural +
    gematriaResonance * wGem
  ))

  // Diagnostic: signal purity = how consistently the 7 axes agree (low variance = clean signal)
  const sevenComponents = [waveProximity, phaseAlignment, calVortex, calSync, neuralProximity, neuralVortex, gematriaResonance]
  const mean = sevenComponents.reduce((a, b) => a + b, 0) / sevenComponents.length
  const variance = sevenComponents.reduce((a, b) => a + (b - mean) ** 2, 0) / sevenComponents.length
  const signalPurity = Math.max(0.05, 1 - variance * 2.5)

  const thresholds: Record<string, { strong: number; good: number; weak: number }> = {
    quiet:    { strong: 0.82, good: 0.72, weak: 0.50 },
    moderate: { strong: 0.85, good: 0.75, weak: 0.52 },
    active:   { strong: 0.85, good: 0.75, weak: 0.52 },
    storm:    { strong: 0.88, good: 0.80, weak: 0.58 },
  }
  const t = thresholds[activityLevel] || thresholds.moderate
  const verdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT' =
    fullBox4DComposite >= t.strong ? 'PASS' :
    fullBox4DComposite >= t.weak ? 'NEEDS_REVISION' :
    'REJECT'

  const verdict7D: 'PASS' | 'NEEDS_REVISION' | 'REJECT' =
    fullBox7DComposite >= t.strong ? 'PASS' :
    fullBox7DComposite >= t.weak ? 'NEEDS_REVISION' :
    'REJECT'

  return {
    fullBoxProximity: waveProximity,
    fullBoxVortexAlignment: calVortex,
    fullBoxSynchronization: calSync,
    fullBoxNeuralProximity: neuralProximity,
    fullBoxNeuralVortex: neuralVortex,
    fullBox4DComposite,
    fullBoxVerdict: verdict,
    fullBoxThresholds: t,
    fullBoxGematriaResonance: gematriaResonance,
    fullBox7DComposite,
    fullBox7DVerdict: verdict7D,
    signalPurity,
  }
}

export function computeHybridResonance(
  currentProximity: number,
  phaseAlignment: number,
  currentSync: number,
  waveVortexAlignment: number,
  waveSynchronization: number,
  activityLevel: string,
): HybridResonanceResult {
  const calibratedSync = computeCalibratedWaveSync(waveSynchronization)
  const calibratedVortex = computeCalibratedWaveVortex(waveVortexAlignment)

  const hybrid4DComposite = Math.max(0.15, Math.min(0.98,
    currentProximity * 0.20 + phaseAlignment * 0.20 + calibratedVortex * 0.30 + currentSync * 0.30
  ))

  const fullWave4DComposite = Math.max(0.15, Math.min(0.98,
    currentProximity * 0.20 + phaseAlignment * 0.20 + waveVortexAlignment * 0.30 + waveSynchronization * 0.30
  ))

  const calibratedWave4DComposite = Math.max(0.15, Math.min(0.98,
    currentProximity * 0.20 + phaseAlignment * 0.20 + calibratedVortex * 0.30 + calibratedSync * 0.30
  ))

  const thresholds: Record<string, { strong: number; good: number; weak: number }> = {
    quiet:    { strong: 0.82, good: 0.72, weak: 0.50 },
    moderate: { strong: 0.88, good: 0.78, weak: 0.54 },
    active:   { strong: 0.88, good: 0.78, weak: 0.54 },
    storm:    { strong: 0.92, good: 0.84, weak: 0.62 },
  }
  const t = thresholds[activityLevel] || thresholds.moderate
  const verdict: 'PASS' | 'NEEDS_REVISION' | 'REJECT' =
    hybrid4DComposite >= t.strong ? 'PASS' :
    hybrid4DComposite >= t.weak ? 'NEEDS_REVISION' :
    'REJECT'

  return {
    hybridVortexAlignment: calibratedVortex,
    hybrid4DComposite,
    hybridVerdict: verdict,
    fullWave4DComposite,
    calibratedWave4DComposite,
  }
}

export function computeWaveResonance(
  kuramoto: KuramotoResult,
  proposalTdf: number,
  solarRefTdf: number,
  neuralSunEmbedding?: number[],
  neuralProposalEmbedding?: number[],
): WaveResonanceResult {
  const trajectory = kuramoto.trajectories
  const phaseType = kuramoto.phaseType
  const isotope = ISOTOPES[kuramoto.isotope] || ISOTOPES['C-12']

  if (trajectory.length < 2) {
    return {
      waveProximity: 0.5, waveVortexAlignment: 0.5, waveSynchronization: 0.5,
      neuralSunAmpSeries: [], neuralPropAmpSeries: [],
      neuralWaveProximity: 0.5, neuralWaveVortexAlignment: 0.5,
    }
  }

  const activeBands = SPECTRUM_BANDS.filter(b =>
    b.band === 'Blue' || b.band === 'Green' || b.band === 'Red'
  )
  let sumSqDiff = 0
  const proposalWaveSeries: number[] = []
  const sunWaveSeries: number[] = []

  for (let step = 0; step < trajectory.length; step++) {
    const pt = trajectory[step]
    const t = step * 0.05
    let propSum = 0
    let sunSum = 0
    for (let bi = 0; bi < activeBands.length; bi++) {
      propSum += wave(pt.theta[0], t, bi, isotope, activeBands[bi].lambda, phaseType)
      sunSum += wave(pt.theta[1], t, bi, isotope, activeBands[bi].lambda, phaseType)
    }
    // Add neural embedding bands alongside physical spectrum bands
    if (neuralSunEmbedding && neuralProposalEmbedding) {
      for (let d = 0; d < NEURAL_DIMS; d++) {
        propSum += neuralAmplitude(neuralProposalEmbedding, d, pt.theta[0])
        sunSum += neuralAmplitude(neuralSunEmbedding, d, pt.theta[1])
      }
    }
    const propAvg = propSum / (activeBands.length + (neuralSunEmbedding ? NEURAL_DIMS : 0))
    const sunAvg = sunSum / (activeBands.length + (neuralSunEmbedding ? NEURAL_DIMS : 0))
    sumSqDiff += (propAvg - sunAvg) ** 2
    proposalWaveSeries.push(propAvg)
    sunWaveSeries.push(sunAvg)
  }

  const mse = sumSqDiff / trajectory.length
  const waveProximity = Math.max(0.01, Math.min(0.99, Math.exp(-mse * 0.5)))

  const isotopeC12 = ISOTOPES['C-12']
  const isotopeC14 = ISOTOPES['C-14']
  const c12Series: number[] = []
  const c14Series: number[] = []

  for (let step = 0; step < trajectory.length; step++) {
    const pt = trajectory[step]
    const t = step * 0.05
    let c12Sum = 0
    let c14Sum = 0
    for (let bi = 0; bi < SPECTRUM_BANDS.length; bi++) {
      c12Sum += wave(pt.theta[0], t, bi, isotopeC12, SPECTRUM_BANDS[bi].lambda, phaseType)
      c14Sum += wave(pt.theta[1], t, bi, isotopeC14, SPECTRUM_BANDS[bi].lambda, phaseType)
    }
    // Add neural embedding bands to vortex alignment via C-12 vs C-14 isotopic comparison
    if (neuralSunEmbedding && neuralProposalEmbedding) {
      for (let d = 0; d < NEURAL_DIMS; d++) {
        c12Sum += neuralAmplitude(neuralProposalEmbedding, d, pt.theta[0]) * ISOTOPES['C-12'].factor
        c14Sum += neuralAmplitude(neuralSunEmbedding, d, pt.theta[1]) * ISOTOPES['C-14'].factor
      }
    }
    c12Series.push(c12Sum / (SPECTRUM_BANDS.length + (neuralSunEmbedding ? NEURAL_DIMS : 0)))
    c14Series.push(c14Sum / (SPECTRUM_BANDS.length + (neuralSunEmbedding ? NEURAL_DIMS : 0)))
  }

  const waveVortexAlignment = Math.max(0.01, Math.min(0.99, crossCorrelate(c12Series, c14Series)))

  let syncSum = 0
  for (const pt of trajectory) {
    syncSum += Math.cos(pt.theta[1] - pt.theta[0])
  }
  const waveSynchronization = Math.max(0.01, Math.min(0.99, syncSum / trajectory.length))

  // Neural-only proximity and vortex from the neural bands alone.
  // Per-dimension comparison: compute amplitude difference for each of 16 dims
  // at each timestep, then aggregate. This preserves inter-dimension variation
  // instead of averaging it away.
  let neuralSumSqDiff = 0
  const neuralPropSeries: number[] = []
  const neuralSunSeries: number[] = []
  if (neuralSunEmbedding && neuralProposalEmbedding) {
    for (let step = 0; step < trajectory.length; step++) {
      const pt = trajectory[step]
      let propTotal = 0
      let sunTotal = 0
      for (let d = 0; d < NEURAL_DIMS; d++) {
        const propAmp = neuralAmplitude(neuralProposalEmbedding, d, pt.theta[0])
        const sunAmp = neuralAmplitude(neuralSunEmbedding, d, pt.theta[1])
        neuralSumSqDiff += (propAmp - sunAmp) ** 2
        propTotal += propAmp
        sunTotal += sunAmp
      }
      neuralPropSeries.push(propTotal / NEURAL_DIMS)
      neuralSunSeries.push(sunTotal / NEURAL_DIMS)
    }
  }
  // Total MSE: sum of per-dim squared differences / (trajectory steps * dims)
  const neuralMse = neuralSunEmbedding ? neuralSumSqDiff / (trajectory.length * NEURAL_DIMS) : 0.15
  // Steeper decay (5x) to amplify embedding differences
  const neuralWaveProximity = neuralSunEmbedding
    ? Math.max(0.01, Math.min(0.99, Math.exp(-neuralMse * 5)))
    : 0.5
  // Neural vortex: cosine similarity of raw embedding vectors.
  // Measures whether the embedding dimensions align between sun and proposal,
  // independent of time-series averaging that collapses discrimination.
  let neuralWaveVortexAlignment = 0.5
  if (neuralSunEmbedding && neuralProposalEmbedding) {
    let dotProd = 0, normA = 0, normB = 0
    for (let d = 0; d < NEURAL_DIMS; d++) {
      dotProd += neuralSunEmbedding[d] * neuralProposalEmbedding[d]
      normA += neuralSunEmbedding[d] ** 2
      normB += neuralProposalEmbedding[d] ** 2
    }
    const denom = Math.sqrt(normA) * Math.sqrt(normB)
    neuralWaveVortexAlignment = denom > 0 ? Math.max(0.01, Math.min(0.99, dotProd / denom)) : 0.5
  }

  return {
    waveProximity,
    waveVortexAlignment,
    waveSynchronization,
    neuralSunAmpSeries: neuralSunSeries,
    neuralPropAmpSeries: neuralPropSeries,
    neuralWaveProximity,
    neuralWaveVortexAlignment,
  }
}
