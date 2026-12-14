import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { app } from '../../mcp/index'
import { BLACK_HOLE_N_MAX, blackHoleSequence as mcpBhs } from '../../mcp/lib/vortexMath'
import { blackHoleSequence as srcBhs } from '../../src/lib/vortexMath'
import { blackHoleSequence as calcBhs } from '../../src/lib/temporalCalculator'
import { computeBlackHoleSequence } from '../../src/lib/temporalDisplacementFactor'
import { isotopeIdFromTdf as mcpIsotope } from '../../mcp/lib/isotopeId'
import { isotopeIdFromTdf as srcIsotope } from '../../src/lib/isotopeId'
import { solarPowerSpectral as mcpPs } from '../../mcp/lib/solarGovernanceIntegration'
import { solarPowerSpectral as srcPs } from '../../src/lib/solarGovernanceIntegration'
import { StellarLibraryLoader as McpStars } from '../../mcp/lib/stellarLibraryLoader'
import { StellarLibraryLoader as SrcStars } from '../../src/lib/stellarLibraryLoader'
import { solarDataFetcher } from '../../mcp/lib/solarDataFetcher.js'
import * as wavePropagation from '../../mcp/lib/wavePropagation.js'
import {
  dynamoSolarGovernance,
  governanceHistoryWriteCount,
  resetGovernanceHistoryWriteCount,
} from '../../mcp/lib/dynamoSolarGovernance.js'

const SOLAR = {
  timestamp: '2026-05-10T23:55:00.000Z',
  source: 'NOAA_SWPC' as const,
  xray: { short: 1e-6, long: 2e-6, hardnessRatio: 0.5, flareClass: 'C' as const },
  particles: {
    protons: { ge1: 1, ge5: 1, ge10: 1, ge30: 0, ge50: 0, ge100: 0 },
    electrons: { ge2MeV: 1 },
    spectralIndex: 2.5,
  },
  magnetometer: { hp: 10, he: 10, hn: 10, total: 17, perturbation: 5 },
  solarWind: { speed: 400, density: 5, temperature: 1e5, bz: 0, bt: 5 },
  kpIndex: 3,
  activityLevel: 'moderate' as const,
  channelStatus: {
    xray: 'ok' as const, protons: 'ok' as const, electrons: 'ok' as const,
    mag: 'ok' as const, wind: 'ok' as const, kp: 'ok' as const,
  },
}

const ROOT = process.cwd()

function vortexBody(path: string): string {
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line, index) => index > 0 && !line.startsWith('import { L, PHI }'))
    .join('\n')
}

describe('BlackHole_Seq source of truth', () => {
  it('keeps the mcp and src vortex modules on one body', () => {
    expect(vortexBody(`${ROOT}/mcp/lib/vortexMath.ts`)).toBe(vortexBody(`${ROOT}/src/lib/vortexMath.ts`))
  })

  it('routes every copy through the exact reduction', () => {
    const index = readFileSync(`${ROOT}/mcp/index.ts`, 'utf8')
    expect(index).not.toContain('function blackHoleSequence')
    for (const n of [1, 3, 5, 33, 34, 100]) {
      const value = mcpBhs(7, n)
      expect(srcBhs(7, n)).toBe(value)
      expect(calcBhs(7, n)).toBe(value)
      expect(computeBlackHoleSequence(7, n)).toBe(value)
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(Math.PI)
    }
  })

  it('matches float64 inside the governance band and stays finite past overflow', () => {
    for (const n of [2, 3, 4, 5]) {
      const floatValue = ((3 * 7) * Math.pow(5 / 3, n)) % Math.PI
      expect(Math.abs(mcpBhs(7, n) - floatValue)).toBeLessThan(1e-12)
    }
    const drifted = ((3 * 7) * Math.pow(5 / 3, 34)) % Math.PI
    expect(Math.abs(mcpBhs(7, 34) - drifted)).toBeGreaterThan(1e-6)
    expect(Number.isFinite(mcpBhs(7, 1384))).toBe(true)
    expect(Number.isNaN(((3 * 7) * Math.pow(5 / 3, 1384)) % Math.PI)).toBe(true)
    expect(() => mcpBhs(7, BLACK_HOLE_N_MAX + 1)).toThrow(RangeError)
  })
})

describe('public TDF fields', () => {
  it('returns an exact raw string and a fingerprint for the default chain', async () => {
    const res = await app.request('/compute_tdf', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    const json = await res.json() as {
      success: boolean
      tdfValue: number
      tdfRaw: string
      tdfFingerprint: string
      BlackHole_Seq: number
    }
    expect(json.success).toBe(true)
    expect(json.tdfRaw).toBe('39841077928742645.775993964105737988')
    expect(json.tdfFingerprint).toBe('5781092874265')
    expect(json.BlackHole_Seq).toBe(2.974442614528425)
  })

  it('rejects an exponent past the exact cap and still answers n=34', async () => {
    const rejected = await app.request('/black_hole_sequence', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ voids: 7, n: BLACK_HOLE_N_MAX + 1 }),
    })
    const bad = await rejected.json() as { success: boolean }
    expect(bad.success).toBe(false)
    const live = await app.request('/black_hole_sequence?voids=7&n=34')
    const body = await live.json() as { success: boolean; BlackHole_Seq: number }
    expect(body.success).toBe(true)
    expect(mcpBhs(7, 34)).toBe(2.639726993139973)
    expect(body.BlackHole_Seq).toBe(2.639726993139973)
    expect(body.BlackHole_Seq).not.toBe(2.6397281175562917)
  })
})

describe('isotope id uses the full TDF', () => {
  it('splits fingerprint neighbors that floor(tdf/1e6) merges', () => {
    const base = 5_781_000_000_000
    expect(Math.floor(base / 1e6)).toBe(Math.floor((base + 1) / 1e6))
    for (const idOf of [mcpIsotope, srcIsotope]) {
      expect(idOf(base)).toBe('blurrn-core-5781000000000')
      expect(idOf(base + 1)).toBe('blurrn-core-5781000000001')
      expect(idOf(base)).not.toBe(idOf(base + 1))
    }
    const raw = 39841077928742320
    expect(Number.isSafeInteger(raw)).toBe(false)
    expect(mcpIsotope(raw)).toMatch(/^blurrn-core-[0-9a-f]{16}$/)
    expect(mcpIsotope(raw)).not.toBe(`blurrn-core-${Math.floor(raw / 1e6)}`)
  })
})

describe('solar P_s through X-class', () => {
  it('keeps C-class linear and separates M and X', () => {
    for (const ps of [mcpPs, srcPs]) {
      expect(ps(2e-6)).toBe(20)
      expect(ps(1e-5)).toBe(100)
      expect(ps(1e-4)).toBe(200)
      expect(ps(1e-3)).toBe(300)
      expect(ps(Number.NaN)).toBeNaN()
    }
  })
})

describe('sample stellar library', () => {
  it('loads 17 hardcoded samples and refuses a catalog name', async () => {
    for (const Loader of [McpStars, SrcStars]) {
      const loader = new Loader()
      await loader.loadLibrary()
      const spectra = loader.getAllSpectra()
      expect(spectra).toHaveLength(17)
      expect(spectra.every((spectrum) => spectrum.source === 'HARDCODED_SAMPLE')).toBe(true)
      await expect(loader.loadLibrary('PICKLES')).rejects.toThrow(/17 hardcoded sample/)
      await expect(loader.loadLibrary('SDSS_SAMPLE', '/tmp/no-catalog')).rejects.toThrow(/not wired/)
    }
  })
})

describe('govern history gate', () => {
  it('skips Redis when dry-run or GOVERN_REDIS_WRITE=0', async () => {
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(SOLAR)
    resetGovernanceHistoryWriteCount()
    await dynamoSolarGovernance.enhanceGovernanceDecision('hold the flare window open', 1, false, undefined, undefined, 'human', 1_700_000_000_000, false)
    expect(governanceHistoryWriteCount()).toBe(0)
    const previous = process.env.GOVERN_REDIS_WRITE
    process.env.GOVERN_REDIS_WRITE = '0'
    try {
      await dynamoSolarGovernance.enhanceGovernanceDecision('hold the flare window open', 1, false, undefined, undefined, 'human', 1_700_000_000_000, true)
      expect(governanceHistoryWriteCount()).toBe(0)
    } finally {
      if (previous === undefined) delete process.env.GOVERN_REDIS_WRITE
      else process.env.GOVERN_REDIS_WRITE = previous
    }
    await dynamoSolarGovernance.enhanceGovernanceDecision('hold the flare window open', 1, false, undefined, undefined, 'human', 1_700_000_000_000, true)
    expect(governanceHistoryWriteCount()).toBe(1)
  })
})

describe('dead embedding and sample labels', () => {
  it('does not export tdfToEmbedding16', () => {
    for (const path of [`${ROOT}/mcp/lib/wavePropagation.ts`, `${ROOT}/src/lib/wavePropagation.ts`]) {
      expect(readFileSync(path, 'utf8')).not.toContain('function tdfToEmbedding16')
    }
  })

  it('does not tag bundled samples as a stellar catalog', () => {
    const backend = readFileSync(`${ROOT}/mcp/backend-server.ts`, 'utf8')
    const fusion = readFileSync(`${ROOT}/backend/neural-fusion-server.ts`, 'utf8')
    expect(backend).toContain("source: 'HARDCODED_SAMPLE'")
    expect(backend).not.toMatch(/source:\s*'STELLAR_LIBRARY'/)
    expect(fusion).not.toMatch(/source:\s*'STELLAR_LIBRARY'/)
    expect(fusion).toContain("source: 'user-upload'")
  })
})

describe('neural fusion has no dead default', () => {
  it('leaves NEURAL_FUSION_URL empty unless the env is set', () => {
    const index = readFileSync(`${ROOT}/mcp/index.ts`, 'utf8')
    const platform = readFileSync(`${ROOT}/src/config/platform-env.ts`, 'utf8')
    const mcpJson = readFileSync(`${ROOT}/.mcp.json`, 'utf8')
    expect(index).toContain("const NEURAL_FUSION_URL = process.env.NEURAL_FUSION_URL?.trim() ?? ''")
    expect(index).not.toContain('neural-fusion-backend-production.up.railway.app')
    expect(platform).not.toContain('neural-fusion-backend-production.up.railway.app')
    expect(mcpJson).not.toContain('neural-fusion-backend-production.up.railway.app')
  })
})

describe('JSON-RPC exponent matches REST', () => {
  async function callTool(name: string, args: Record<string, number>) {
    const res = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    })
    return res.json() as Promise<{ error?: { code?: number; message?: string }; result?: { content?: Array<{ text?: string }> } }>
  }

  it('rejects n=0 and n above 4096 without an internal error', async () => {
    for (const n of [0, BLACK_HOLE_N_MAX + 1]) {
      const json = await callTool('black_hole_sequence', { voids: 7, n })
      expect(json.result).toBeUndefined()
      expect(json.error?.code).toBe(-32602)
      expect(json.error?.message).toContain('n must be an integer from 1 to 4096')
    }
    const proxied = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'call_connected_tool',
          arguments: { tool_name: 'black_hole_sequence', params: { voids: 7, n: 0 } },
        },
      }),
    })
    const wrapped = await proxied.json() as { error?: { code?: number; message?: string }; result?: unknown }
    expect(wrapped.result).toBeUndefined()
    expect(wrapped.error?.code).toBe(-32602)
    expect(wrapped.error?.message).toContain('n must be an integer from 1 to 4096')
  })

  it('returns the pinned n=34 value', async () => {
    const json = await callTool('black_hole_sequence', { voids: 7, n: 34 })
    const text = json.result?.content?.[0]?.text ?? ''
    expect(text).toContain('2.639726993139973')
  })
})

describe('govern dryRun is the HTTP flag', () => {
  it('does not write history when the request says dryRun', async () => {
    vi.spyOn(solarDataFetcher, 'fetchCurrentSolarData').mockResolvedValue(SOLAR)
    resetGovernanceHistoryWriteCount()
    const skipped = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ proposal: 'hold the flare window open', dryRun: true, timestamp: 1_700_000_000_000 }),
    })
    expect(skipped.status).toBe(200)
    const skippedBody = await skipped.json() as { embedder?: string }
    expect(skippedBody.embedder).toBe('fnv')
    expect(governanceHistoryWriteCount()).toBe(0)
    const recorded = await app.request('/govern_with_solar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ proposal: 'hold the flare window open', timestamp: 1_700_000_000_000 }),
    })
    expect(recorded.status).toBe(200)
    expect(governanceHistoryWriteCount()).toBe(1)
  })
})

describe('MiniLM init does not hang', () => {
  it('stops waiting on a stalled load and does not start a second one', async () => {
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise(() => {})
    }, { initMs: 30, retryMs: 10_000 })
    try {
      const started = Date.now()
      const first = await wavePropagation.embedSentence('surge pivot chrono')
      const waited = Date.now() - started
      expect(first.embedder).toBe('fnv')
      expect(first.vector).toHaveLength(16)
      expect(waited).toBeGreaterThanOrEqual(25)
      expect(waited).toBeLessThan(500)
      expect(calls).toBe(1)
      const again = Date.now()
      const second = await wavePropagation.embedSentence('surge pivot chrono again')
      expect(Date.now() - again).toBeLessThan(50)
      expect(second.embedder).toBe('fnv')
      expect(calls).toBe(1)
      expect(wavePropagation.sentenceEmbedder()).toBe('fnv')
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('retries after the cooldown instead of latching the fallback', async () => {
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      if (calls === 1) return Promise.reject(new Error('blip'))
      return Promise.resolve(async () => ({ data: new Float32Array(8).fill(0.2) }))
    }, { initMs: 200, retryMs: 40 })
    try {
      const first = await wavePropagation.embedSentence('surge pivot chrono')
      expect(first.embedder).toBe('fnv')
      expect(calls).toBe(1)
      const during = await wavePropagation.embedSentence('surge pivot chrono')
      expect(during.embedder).toBe('fnv')
      expect(calls).toBe(1)
      await new Promise((resolve) => setTimeout(resolve, 50))
      const retried = await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(2)
      expect(retried.embedder).toBe('minilm')
      expect(wavePropagation.sentenceEmbedder()).toBe('minilm')
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('adopts a load that succeeds after the deadline', async () => {
    let resolveLoad: (pipe: () => Promise<{ data: Float32Array }>) => void = () => {}
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise((resolve) => {
        resolveLoad = resolve
      })
    }, { initMs: 20, retryMs: 10_000 })
    try {
      const first = await wavePropagation.embedSentence('surge pivot chrono')
      expect(first.embedder).toBe('fnv')
      expect(calls).toBe(1)
      const health = await (await app.request('/health')).json() as { embedder: string; embedderLoad: string }
      expect(health.embedder).toBe('fnv')
      expect(health.embedderLoad).toBe('loading')
      resolveLoad(async () => ({ data: new Float32Array(4).fill(0.1) }))
      await new Promise((resolve) => setTimeout(resolve, 15))
      const second = await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(1)
      expect(second.embedder).toBe('minilm')
      expect(wavePropagation.sentenceEmbedder()).toBe('minilm')
      expect(wavePropagation.sentenceEmbedderLoad()).toBe('ready')
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('labels an inference failure as fnv and starts a fresh load after repeated deadlines', async () => {
    const failed = await wavePropagation.embedSentence('surge pivot chrono')
    expect(failed.embedder).toBe('fnv')
    wavePropagation.setSentencePipeLoaderForTests(
      () => Promise.resolve(async () => {
        throw new Error('infer')
      }),
      { initMs: 200, retryMs: 10_000 },
    )
    try {
      const inferred = await wavePropagation.embedSentence('surge pivot chrono')
      expect(inferred.embedder).toBe('fnv')
      expect(wavePropagation.sentenceEmbedder()).toBe('fnv')
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }

    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise(() => {})
    }, { initMs: 20, retryMs: 10_000 })
    try {
      await wavePropagation.embedSentence('surge pivot chrono')
      await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(1)
      const started = Date.now()
      const fresh = await wavePropagation.embedSentence('surge pivot chrono')
      expect(fresh.embedder).toBe('fnv')
      expect(calls).toBe(2)
      expect(Date.now() - started).toBeGreaterThanOrEqual(15)
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('stops starting new loads after three abandoned hangs', async () => {
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise(() => {})
    }, { initMs: 15, retryMs: 10_000 })
    try {
      let guard = 0
      while (wavePropagation.sentenceEmbedderAbandons() < 3 && guard < 20) {
        await wavePropagation.embedSentence('surge pivot chrono')
        guard += 1
      }
      expect(wavePropagation.sentenceEmbedderAbandons()).toBe(3)
      const callsAtCap = calls
      await wavePropagation.embedSentence('surge pivot chrono')
      await wavePropagation.embedSentence('surge pivot chrono again')
      expect(calls).toBe(callsAtCap)
      const health = await (await app.request('/health')).json() as { embedder: string; embedderLoad: string; embedderAbandons: number }
      expect(health.embedder).toBe('fnv')
      expect(health.embedderLoad).toBe('abandoned')
      expect(health.embedderAbandons).toBe(3)
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('adopts a late success after the cap and logs the stop', async () => {
    const notes: string[] = []
    const write = process.stderr.write.bind(process.stderr)
    process.stderr.write = ((chunk: string | Uint8Array) => {
      notes.push(String(chunk))
      return true
    }) as typeof process.stderr.write
    const resolvers: Array<(pipe: () => Promise<{ data: Float32Array }>) => void> = []
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise((resolve) => {
        resolvers.push(resolve)
      })
    }, { initMs: 15, retryMs: 10_000, capRetryMs: 10_000 })
    try {
      let guard = 0
      while (wavePropagation.sentenceEmbedderAbandons() < 3 && guard < 20) {
        await wavePropagation.embedSentence('surge pivot chrono')
        guard += 1
      }
      expect(notes.some((line) => line.includes('abandoned loads'))).toBe(true)
      const callsAtCap = calls
      resolvers[0](async () => ({ data: new Float32Array(4).fill(0.1) }))
      await new Promise((resolve) => setTimeout(resolve, 15))
      const adopted = await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(callsAtCap)
      expect(adopted.embedder).toBe('minilm')
      expect(wavePropagation.sentenceEmbedderLoad()).toBe('ready')
    } finally {
      process.stderr.write = write
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })

  it('starts a new load after the cap backoff', async () => {
    let calls = 0
    wavePropagation.setSentencePipeLoaderForTests(() => {
      calls += 1
      return new Promise(() => {})
    }, { initMs: 15, retryMs: 10_000, capRetryMs: 30 })
    try {
      let guard = 0
      while (wavePropagation.sentenceEmbedderAbandons() < 3 && guard < 20) {
        await wavePropagation.embedSentence('surge pivot chrono')
        guard += 1
      }
      const callsAtCap = calls
      await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(callsAtCap)
      await new Promise((resolve) => setTimeout(resolve, 40))
      await wavePropagation.embedSentence('surge pivot chrono')
      expect(calls).toBe(callsAtCap + 1)
    } finally {
      wavePropagation.setSentencePipeLoaderForTests(null)
    }
  })
})

describe('health commit', () => {
  it('reports the deploy SHA and which embedder is ready', async () => {
    wavePropagation.setSentencePipeLoaderForTests(null)
    const previous = process.env.RAILWAY_GIT_COMMIT_SHA
    process.env.RAILWAY_GIT_COMMIT_SHA = 'abc123def'
    try {
      const res = await app.request('/health')
      const json = await res.json() as { status: string; commit: string | null; embedder: string; embedderLoad: string; embedderAbandons: number }
      expect(json.status).toBe('ok')
      expect(json.commit).toBe('abc123def')
      expect(json.embedder).toBe('fnv')
      expect(json.embedderLoad).toBe('idle')
      expect(json.embedderAbandons).toBe(0)
    } finally {
      if (previous === undefined) delete process.env.RAILWAY_GIT_COMMIT_SHA
      else process.env.RAILWAY_GIT_COMMIT_SHA = previous
    }
  })
})
