import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { clearRedisClientForTests, setRedisClientForTests } from '../../mcp/redisTestHooks'
import { getHistoryStats } from '../../mcp/lib/dynamoSolarGovernance'
import {
  HISTORY_ARCHIVED_KEY,
  HISTORY_PASSING_KEY,
  HISTORY_REJECTED_KEY,
  HISTORY_TOTAL_KEY,
  REDIS_HISTORY_KEY,
  REDIS_HISTORY_PERMANENT_KEY,
  RELEASE_LOCK_LUA,
  REFRESH_LOCK_LUA,
  chainSha256,
  commitHistoryPush,
  maintainPermanentTail,
  openHistoryBackup,
  runHistoryMigration,
  type HistoryMulti,
  type HistoryRedis,
  type ObjectStore,
} from '../../mcp/lib/historyArchive'
import { historyBackupResponse, historyMigrateResponse } from '../../mcp/lib/historyHttp'
import {
  createHistoryObjectStore,
  historyObjectUrl,
  readHistoryBucketConfig,
  type HistoryBucketConfig,
} from '../../mcp/lib/historyBucket'
import { parseMigrationArgs, redactMigrationError } from '../../mcp/scripts/migrate-history-archive'

const NOW = () => new Date('2026-12-01T00:00:00.000Z')

function record(id: number, recommendation = 'PASS'): string {
  return JSON.stringify({
    proposal: id === 3 ? `record ${id} φ` : `record ${id}`,
    timestamp: '2026-12-01T00:00:00.000Z',
    response: { recommendation },
  })
}

class FakeRedis implements HistoryRedis {
  lists = new Map<string, string[]>()
  kv = new Map<string, string>()
  expiry = new Map<string, number>()
  private versions = new Map<string, number>()
  private watched = new Map<string, number>()
  fullReads = 0

  bump(key: string): void {
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1)
  }

  private live(key: string): boolean {
    const expires = this.expiry.get(key)
    if (expires != null && expires <= Date.now()) {
      this.kv.delete(key)
      this.expiry.delete(key)
      return false
    }
    return this.kv.has(key)
  }

  private list(key: string): string[] {
    const current = this.lists.get(key)
    if (current) return current
    const created: string[] = []
    this.lists.set(key, created)
    return created
  }

  async watch(...keys: string[]): Promise<void> {
    for (const key of keys) this.watched.set(key, this.versions.get(key) ?? 0)
  }

  async unwatch(): Promise<void> {
    this.watched.clear()
  }

  async llen(key: string): Promise<number> {
    return this.list(key).length
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    if (stop === -1) this.fullReads += 1
    const values = this.list(key)
    const end = stop < 0 ? values.length + stop : stop
    return values.slice(start, end + 1)
  }

  async get(key: string): Promise<string | null> {
    if (!this.live(key)) return null
    return this.kv.get(key) ?? null
  }

  async set(key: string, value: string, expiry?: string | number, ttl?: string | number, nx?: string | number): Promise<string | null> {
    this.live(key)
    if (nx === 'NX' && this.kv.has(key)) return null
    this.kv.set(key, value)
    this.bump(key)
    if (expiry === 'PX' && typeof ttl === 'number') this.expiry.set(key, Date.now() + ttl)
    else this.expiry.delete(key)
    return 'OK'
  }

  async rpush(key: string, value: string): Promise<number> {
    const values = this.list(key)
    values.push(value)
    this.bump(key)
    return values.length
  }

  async eval(script: string, numKeys: number, ...args: Array<string | number>): Promise<number> {
    const flat = args.map(String)
    const keys = flat.slice(0, numKeys)
    const argv = flat.slice(numKeys)
    const key = keys[0] ?? ''
    if (script === RELEASE_LOCK_LUA) {
      if (this.live(key) && this.kv.get(key) === argv[0]) {
        this.kv.delete(key)
        this.expiry.delete(key)
        this.bump(key)
        return 1
      }
      return 0
    }
    if (script === REFRESH_LOCK_LUA) {
      if (this.live(key) && this.kv.get(key) === argv[0]) {
        this.expiry.set(key, Date.now() + Number(argv[1]))
        return 1
      }
      return 0
    }
    throw new Error('unexpected redis script')
  }

  dump = async (): Promise<Buffer> => Buffer.from(this.list(REDIS_HISTORY_PERMANENT_KEY).join('\n'), 'utf8')

  multi(): HistoryMulti {
    const ops: Array<() => void> = []
    const api: HistoryMulti = {
      lpush: (key: string, value: string) => {
        ops.push(() => {
          this.list(key).unshift(value)
          this.bump(key)
        })
        return api
      },
      rpush: (key: string, value: string) => {
        ops.push(() => {
          this.list(key).push(value)
          this.bump(key)
        })
        return api
      },
      ltrim: (key: string, start: number, stop: number) => {
        ops.push(() => {
          const values = this.list(key)
          const norm = (index: number) => index < 0 ? Math.max(values.length + index, 0) : Math.min(index, values.length)
          const from = norm(start)
          const to = norm(stop)
          const next = to < from ? [] : values.slice(from, to + 1)
          values.length = 0
          values.push(...next)
          this.bump(key)
        })
        return api
      },
      set: (key: string, value: string) => {
        ops.push(() => {
          this.kv.set(key, value)
          this.expiry.delete(key)
          this.bump(key)
        })
        return api
      },
      incr: (key: string) => {
        ops.push(() => {
          const next = Number(this.kv.get(key) ?? '0') + 1
          this.kv.set(key, String(next))
          this.bump(key)
        })
        return api
      },
      exec: async () => {
        for (const [key, version] of this.watched) {
          if ((this.versions.get(key) ?? 0) !== version) {
            await this.unwatch()
            return null
          }
        }
        for (const op of ops) op()
        await this.unwatch()
        return ops.map(() => [null, 'OK'] as [null, string])
      },
    }
    return api
  }
}

class MemoryStore implements ObjectStore {
  objects = new Map<string, Buffer>()
  puts: string[] = []

  async put(key: string, body: Uint8Array): Promise<void> {
    this.puts.push(key)
    this.objects.set(key, Buffer.from(body))
  }

  async get(key: string): Promise<Uint8Array | null> {
    const body = this.objects.get(key)
    return body ? Buffer.from(body) : null
  }
}

function proposal(line: { kind?: string; entry?: { proposal?: string } }): string {
  return line.entry?.proposal ?? ''
}

async function readStream(stream: AsyncIterable<Uint8Array>): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

async function readBackup(redis: FakeRedis, store: ObjectStore | null, pageSize = 2) {
  const stream = await openHistoryBackup(redis, store, { pageSize, now: NOW })
  const text = await readStream(stream)
  return text.split('\n').filter((line) => line.length > 0).map((line) => JSON.parse(line) as {
    kind: string
    ok?: boolean
    count?: number
    total?: number
    entry?: { proposal?: string }
    success?: boolean
  })
}

async function seed(redis: FakeRedis, count: number): Promise<void> {
  for (let id = 0; id < count; id += 1) await redis.rpush(REDIS_HISTORY_PERMANENT_KEY, record(id))
}

const small = { chunkSize: 3, tailMax: 4, backupWindow: 2, now: NOW }

afterEach(() => {
  clearRedisClientForTests()
})

describe('permanent history archive', () => {
  it('seeds the exact total from the existing list and then increments it', async () => {
    const redis = new FakeRedis()
    await seed(redis, 5)
    await commitHistoryPush(redis, record(5, 'PASS'), 'PASS', 3)
    await commitHistoryPush(redis, record(6, 'REJECT'), 'REJECT', 3)
    await commitHistoryPush(redis, record(7, 'NEEDS_REVISION'), 'NEEDS_REVISION', 3)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('8')
    expect(await redis.get(HISTORY_PASSING_KEY)).toBe('1')
    expect(await redis.get(HISTORY_REJECTED_KEY)).toBe('1')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(8)
    expect(await redis.llen(REDIS_HISTORY_KEY)).toBe(3)
    expect((await redis.lrange(REDIS_HISTORY_KEY, 0, 0))[0]).toContain('record 7')
  })

  it('retries a push when the watched counter changes', async () => {
    const redis = new FakeRedis()
    await seed(redis, 2)
    let tripped = false
    const original = redis.get.bind(redis)
    redis.get = async (key: string) => {
      const value = await original(key)
      if (!tripped && key === HISTORY_TOTAL_KEY) {
        tripped = true
        redis.bump(HISTORY_TOTAL_KEY)
      }
      return value
    }
    await commitHistoryPush(redis, record(2), 'PASS')
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('3')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(3)
  })

  it('dry-run plans the archive and writes nothing', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    const report = await runHistoryMigration({ redis, store, apply: false, ...small })
    expect(report.apply).toBe(false)
    expect(report.counterAction).toBe('would-set')
    expect(report.exactTotal).toBe(10)
    expect(report.recordsToArchive).toBe(6)
    expect(report.chunks.map((chunk) => chunk.count)).toEqual([3, 3])
    expect(report.objectsWritten).toBe(0)
    expect(store.puts).toEqual([])
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBeNull()
    expect(redis.fullReads).toBe(0)
  })

  it('backs up, verifies, trims, and keeps the counter exact', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    const dry = await runHistoryMigration({ redis, store, apply: false, ...small })
    const report = await runHistoryMigration({ redis, store, apply: true, ...small })
    expect(report.counterAction).toBe('set')
    expect(report.exactTotal).toBe(10)
    expect(report.trimmed).toBe(6)
    expect(report.tailAfter).toBe(4)
    expect(report.backupRunId).toBe('20261201T000000Z')
    expect(report.chunks.map((chunk) => chunk.sha256)).toEqual(dry.chunks.map((chunk) => chunk.sha256))
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('10')
    expect(await redis.get(HISTORY_ARCHIVED_KEY)).toBe('6')
    const backupParts = [...store.objects.keys()].filter((key) => key.includes('/backups/') && key.endsWith('.ndjson'))
    expect(backupParts.length).toBe(5)
    expect(redis.fullReads).toBe(0)
    const lines = await readBackup(redis, store)
    const entries = lines.filter((line) => line.kind === 'entry').map(proposal)
    expect(entries).toEqual(Array.from({ length: 10 }, (_, id) => id === 3 ? 'record 3 φ' : `record ${id}`))
    expect(lines[0]?.kind).toBe('meta')
    expect(lines[0]?.total).toBe(10)
    expect(lines.at(-1)?.ok).toBe(true)
    expect(lines.at(-1)?.count).toBe(10)
    setRedisClientForTests(redis)
    const stats = await getHistoryStats()
    expect(stats.total).toBe(10)
    expect(stats.tail).toBe(4)
    expect(stats.archived).toBe(6)
    expect(stats.passing).toBe(0)
  })

  it('is a no-op the second time', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    await runHistoryMigration({ redis, store, apply: true, ...small })
    const before = [...store.objects.entries()].map(([key, body]) => [key, body.toString('utf8')])
    const again = await runHistoryMigration({ redis, store, apply: true, ...small })
    expect(again.alreadyComplete).toBe(true)
    expect(again.objectsWritten).toBe(0)
    expect(again.trimmed).toBe(0)
    expect(again.backupRunId).toBeNull()
    expect([...store.objects.entries()].map(([key, body]) => [key, body.toString('utf8')])).toEqual(before)
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('10')
  })

  it('finishes a verified chunk after a trim failure without uploading it again', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    let failures = 1
    const original = redis.multi.bind(redis)
    redis.multi = () => {
      const tx = original()
      let trimming = false
      const ltrim = tx.ltrim.bind(tx)
      tx.ltrim = (key: string, start: number, stop: number) => {
        trimming = true
        return ltrim(key, start, stop)
      }
      const exec = tx.exec.bind(tx)
      tx.exec = async () => {
        if (trimming && failures > 0) {
          failures -= 1
          throw new Error('trim failed')
        }
        return exec()
      }
      return tx
    }
    await expect(runHistoryMigration({ redis, store, apply: true, ...small })).rejects.toThrow('trim failed')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    const firstChunk = 'dynamo/history/permanent/chunks/000001.ndjson'
    expect(store.puts.filter((key) => key === firstChunk)).toEqual([firstChunk])
    await runHistoryMigration({ redis, store, apply: true, ...small })
    expect(store.puts.filter((key) => key === firstChunk)).toEqual([firstChunk])
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('10')
    const lines = await readBackup(redis, store)
    expect(lines.filter((line) => line.kind === 'entry').map(proposal)).toEqual(
      Array.from({ length: 10 }, (_, id) => id === 3 ? 'record 3 φ' : `record ${id}`),
    )
  })

  it('does not trim when the backup or the chunk cannot be verified', async () => {
    const redis = new FakeRedis()
    const brokenBackup = new MemoryStore()
    await seed(redis, 10)
    brokenBackup.put = async () => {
      throw new Error('backup upload failed')
    }
    await expect(runHistoryMigration({ redis, store: brokenBackup, apply: true, ...small })).rejects.toThrow('backup upload failed')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBeNull()

    const corrupt = new MemoryStore()
    corrupt.get = async (key: string) => {
      const body = await MemoryStore.prototype.get.call(corrupt, key)
      if (!body || !key.includes('/chunks/')) return body
      const copy = Buffer.from(body)
      copy[copy.length - 1] ^= 0xff
      return copy
    }
    await expect(runHistoryMigration({ redis, store: corrupt, apply: true, ...small })).rejects.toThrow('verification failed')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)

    const occupied = new MemoryStore()
    await occupied.put('dynamo/history/permanent/chunks/000001.ndjson', Buffer.from('different\n', 'utf8'))
    const replaced = await runHistoryMigration({ redis, store: occupied, apply: true, ...small })
    expect(replaced.tailAfter).toBe(4)
    const saved = Buffer.from(await occupied.get('dynamo/history/permanent/chunks/000001.ndjson') ?? []).toString('utf8')
    expect(saved).not.toContain('different')
    expect(saved.startsWith('{"proposal":"record 0"')).toBe(true)
  })

  it('stores a DUMP only after it succeeds, and a DUMP failure leaves Redis unchanged', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    redis.dump = async () => {
      throw new Error('dump failed')
    }
    await expect(runHistoryMigration({ redis, store, apply: true, includeDump: true, ...small })).rejects.toThrow('dump failed')
    expect(store.puts).toEqual([])
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBeNull()
    redis.dump = async () => Buffer.from('RDB-bytes', 'utf8')
    const report = await runHistoryMigration({ redis, store, apply: true, includeDump: true, ...small })
    expect(report.dumpKey).toBe('dynamo/history/permanent/backups/20261201T000000Z/key.dump')
    expect(Buffer.from(await store.get(report.dumpKey) ?? []).toString('utf8')).toBe('RDB-bytes')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
  })

  it('rejects a manifest whose chain hash was edited', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    await runHistoryMigration({ redis, store, apply: true, ...small })
    const key = 'dynamo/history/permanent/manifest.json'
    const parsed = JSON.parse(Buffer.from(await store.get(key) ?? []).toString('utf8')) as { chainSha256: string }
    parsed.chainSha256 = '0'.repeat(64)
    await store.put(key, Buffer.from(JSON.stringify(parsed), 'utf8'))
    await expect(openHistoryBackup(redis, store)).rejects.toThrow('chain hash')
  })

  it('refuses a record that would break the NDJSON framing', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await redis.rpush(REDIS_HISTORY_PERMANENT_KEY, '{"proposal":"has\na break"}')
    await expect(runHistoryMigration({ redis, store, apply: true, ...small })).rejects.toThrow('line break')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(1)
  })

  it('uses a short final chunk so the tail lands on the bound', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 25)
    const report = await runHistoryMigration({
      redis,
      store,
      apply: true,
      chunkSize: 10,
      tailMax: 10,
      backupWindow: 8,
      now: NOW,
    })
    expect(report.chunks.map((chunk) => chunk.count)).toEqual([10, 5])
    expect(report.exactTotal).toBe(25)
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    const lines = await readBackup(redis, store, 4)
    expect(lines.filter((line) => line.kind === 'entry')).toHaveLength(25)
    expect(lines.at(-1)?.ok).toBe(true)
  })

  it('archives the next full chunk after migration without losing the counter', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    await runHistoryMigration({ redis, store, apply: true, ...small })
    for (let id = 10; id < 13; id += 1) await commitHistoryPush(redis, record(id, 'PASS'), 'PASS')
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('13')
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(7)
    await maintainPermanentTail(redis, store, { chunkSize: 3, tailMax: 4 })
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBe('13')
    const lines = await readBackup(redis, store)
    expect(lines.filter((line) => line.kind === 'entry').map(proposal)).toEqual([
      ...Array.from({ length: 10 }, (_, id) => id === 3 ? 'record 3 φ' : `record ${id}`),
      'record 10',
      'record 11',
      'record 12',
    ])
    await maintainPermanentTail(redis, null, { chunkSize: 3, tailMax: 4 })
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(4)
  })

  it('streams the whole list in pages before any archive exists', async () => {
    const redis = new FakeRedis()
    await seed(redis, 5)
    const lines = await readBackup(redis, null)
    expect(redis.fullReads).toBe(0)
    expect(lines.filter((line) => line.kind === 'entry').map(proposal)).toEqual(
      Array.from({ length: 5 }, (_, id) => id === 3 ? 'record 3 φ' : `record ${id}`),
    )
    expect(lines.at(-1)?.ok).toBe(true)
  })

  it('does not present a trimmed tail as the complete record when the bucket is missing', async () => {
    const redis = new FakeRedis()
    const store = new MemoryStore()
    await seed(redis, 10)
    await runHistoryMigration({ redis, store, apply: true, ...small })
    await expect(openHistoryBackup(redis, null)).rejects.toThrow('does not account')
  })

  it('locks and unlocks only the holder', async () => {
    const redis = new FakeRedis()
    expect(await redis.eval(RELEASE_LOCK_LUA, 1, 'lock', 'a')).toBe(0)
    await redis.set('lock', 'a', 'PX', 1000, 'NX')
    expect(await redis.eval(RELEASE_LOCK_LUA, 1, 'lock', 'b')).toBe(0)
    expect(await redis.get('lock')).toBe('a')
    expect(await redis.eval(REFRESH_LOCK_LUA, 1, 'lock', 'a', '5000')).toBe(1)
    expect(await redis.eval(RELEASE_LOCK_LUA, 1, 'lock', 'a')).toBe(1)
    expect(await redis.get('lock')).toBeNull()
  })

  it('chains chunk hashes in order', () => {
    const first = chainSha256([{ seq: 1, count: 2, sha256: 'aa' }])
    const swapped = chainSha256([
      { seq: 2, count: 2, sha256: 'bb' },
      { seq: 1, count: 2, sha256: 'aa' },
    ])
    const ordered = chainSha256([
      { seq: 1, count: 2, sha256: 'aa' },
      { seq: 2, count: 2, sha256: 'bb' },
    ])
    expect(ordered).not.toBe(swapped)
    expect(ordered).not.toBe(first)
  })
})

describe('history bucket configuration', () => {
  const aws: NodeJS.ProcessEnv = {
    AWS_ENDPOINT_URL: 'https://t3.storageapi.dev',
    AWS_ACCESS_KEY_ID: 'aws-key',
    AWS_SECRET_ACCESS_KEY: 'aws-secret',
    AWS_S3_BUCKET_NAME: 'chrono-redis-backups-suffix',
    AWS_DEFAULT_REGION: 'auto',
    AWS_S3_URL_STYLE: 'virtual',
    ENDPOINT: 'https://ignored.example',
    BUCKET: 'ignored-bucket',
  }

  it('reads the Railway credential names and prefers the AWS set', () => {
    expect(readHistoryBucketConfig({})).toBeNull()
    expect(readHistoryBucketConfig(aws)?.bucket).toBe('chrono-redis-backups-suffix')
    expect(readHistoryBucketConfig(aws)?.endpoint).toBe('https://t3.storageapi.dev')
    expect(readHistoryBucketConfig({
      ENDPOINT: 'https://t3.storageapi.dev',
      ACCESS_KEY_ID: 'rail-key',
      SECRET_ACCESS_KEY: 'rail-secret',
      BUCKET: 'chrono-redis-backups-suffix',
      REGION: 'auto',
    })?.urlStyle).toBe('virtual')
    expect(() => readHistoryBucketConfig({ AWS_ENDPOINT_URL: 'https://t3.storageapi.dev' })).toThrow('missing')
    expect(() => readHistoryBucketConfig({ ...aws, AWS_S3_URL_STYLE: 'signed' })).toThrow('virtual or path')
  })

  it('builds virtual and path URLs without putting the secret in the URL', () => {
    const config = readHistoryBucketConfig(aws) as HistoryBucketConfig
    expect(historyObjectUrl(config, 'dynamo/history/permanent/chunks/000001.ndjson').href)
      .toBe('https://chrono-redis-backups-suffix.t3.storageapi.dev/dynamo/history/permanent/chunks/000001.ndjson')
    expect(historyObjectUrl({ ...config, urlStyle: 'path' }, 'dynamo/history/permanent/chunks/000001.ndjson').href)
      .toBe('https://t3.storageapi.dev/chrono-redis-backups-suffix/dynamo/history/permanent/chunks/000001.ndjson')
  })

  it('stores and reads an object through the signed client', async () => {
    const saved: Array<{ url: string; method: string; body: string }> = []
    const objects = new Map<string, Buffer>()
    const client = {
      async fetch(url: URL, init?: RequestInit) {
        const method = init?.method ?? 'GET'
        const body = init?.body ? Buffer.from(init.body as Uint8Array).toString('utf8') : ''
        saved.push({ url: url.href, method, body })
        if (method === 'PUT') {
          objects.set(url.pathname, Buffer.from(body))
          return new Response(null, { status: 200 })
        }
        const found = objects.get(url.pathname)
        if (!found) return new Response('<?xml version="1.0"?><Error><Code>NoSuchKey</Code></Error>', { status: 404 })
        return new Response(found, { status: 200 })
      },
    }
    const store = createHistoryObjectStore(readHistoryBucketConfig(aws) as HistoryBucketConfig, client)
    expect(await store.get('dynamo/history/permanent/missing.ndjson')).toBeNull()
    await store.put('dynamo/history/permanent/chunks/000001.ndjson', Buffer.from('{"a":1}\n'), 'application/x-ndjson')
    const round = await store.get('dynamo/history/permanent/chunks/000001.ndjson')
    expect(Buffer.from(round ?? []).toString('utf8')).toBe('{"a":1}\n')
    expect(saved[1]?.url).toBe('https://chrono-redis-backups-suffix.t3.storageapi.dev/dynamo/history/permanent/chunks/000001.ndjson')
    expect(saved.every((call) => !call.url.includes('aws-secret'))).toBe(true)
  })
})

describe('history routes and the migration command', () => {
  it('treats the migration as a dry-run unless apply is strictly true', async () => {
    const redis = new FakeRedis()
    await seed(redis, 10)
    const dry = await historyMigrateResponse(redis, {}, {})
    expect(dry.status).toBe(200)
    expect(dry.body.apply).toBe(false)
    expect(dry.body.objectsWritten).toBe(0)
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    const text = await historyMigrateResponse(redis, { apply: 'true' }, {})
    expect(text.body.apply).toBe(false)
    const missing = await historyMigrateResponse(redis, { apply: true }, {})
    expect(missing.status).toBe(409)
    expect(await redis.llen(REDIS_HISTORY_PERMANENT_KEY)).toBe(10)
    expect(await redis.get(HISTORY_TOTAL_KEY)).toBeNull()
  })

  it('streams the backup response', async () => {
    const redis = new FakeRedis()
    await seed(redis, 2)
    const response = await historyBackupResponse(redis, {})
    expect(response.headers.get('content-type')).toContain('application/x-ndjson')
    const text = Buffer.from(await response.arrayBuffer()).toString('utf8')
    const lines = text.split('\n').filter(Boolean).map((line) => JSON.parse(line) as { kind: string; ok?: boolean })
    expect(lines.map((line) => line.kind)).toEqual(['meta', 'entry', 'entry', 'end'])
    expect(lines.at(-1)?.ok).toBe(true)
  })

  it('parses the command flags and redacts secrets', () => {
    expect(parseMigrationArgs([])).toEqual({ apply: false, includeDump: false })
    expect(parseMigrationArgs(['--apply', '--dump'])).toEqual({ apply: true, includeDump: true })
    expect(() => parseMigrationArgs(['--yes'])).toThrow('unknown argument')
    const secret = 'redis://default:super-secret-password@example:6379'
    const redacted = redactMigrationError(new Error(`connect failed ${secret}`), { REDIS_URL: secret })
    expect(redacted).not.toContain('super-secret-password')
    expect(redacted).toContain('[redacted]')
  })

  it('wires the live routes to the streaming archive', () => {
    const source = readFileSync('mcp/index.ts', 'utf8')
    expect(source).toContain('historyBackupResponse')
    expect(source).toContain('historyMigrateResponse')
    expect(source).not.toContain('lrange(REDIS_HISTORY_PERMANENT_KEY, 0, -1)')
  })
})
