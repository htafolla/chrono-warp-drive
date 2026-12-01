// One-shot archive of dynamo:history:permanent.
//
// Dry-run is the default. It reads the list, prints the plan, and does not
// upload or trim. --apply copies a full export into the bucket, verifies each
// chunk against Redis, and only then trims the archived prefix.
//
// Required on the host that runs this, names only:
//   REDIS_URL
//   AWS_ENDPOINT_URL or ENDPOINT
//   AWS_ACCESS_KEY_ID or ACCESS_KEY_ID
//   AWS_SECRET_ACCESS_KEY or SECRET_ACCESS_KEY
//   AWS_S3_BUCKET_NAME or BUCKET
//   AWS_DEFAULT_REGION or REGION          (defaults to auto)
//   AWS_S3_URL_STYLE                      (defaults to virtual)
//
//   npx tsx scripts/migrate-history-archive.ts
//   npx tsx scripts/migrate-history-archive.ts --apply
//   npx tsx scripts/migrate-history-archive.ts --apply --dump

import { pathToFileURL } from 'node:url'
import { openHistoryBucket } from '../lib/historyBucket.js'
import { runHistoryMigration, type HistoryRedis } from '../lib/historyArchive.js'

interface RedisClient extends HistoryRedis {
  on(event: 'error', listener: () => void): void
  quit(): Promise<unknown>
}

interface RedisConstructor {
  new (url: string, options: {
    maxRetriesPerRequest: number
    retryStrategy: (times: number) => number | null
  }): RedisClient
}

async function connectRedis(url: string): Promise<RedisClient> {
  const spec = 'ioredis'
  const loaded = await import(/* @vite-ignore */ spec) as { Redis?: RedisConstructor; default?: RedisConstructor }
  const Redis = loaded.Redis ?? loaded.default
  if (!Redis) throw new Error('ioredis did not load')
  return new Redis(url, {
    maxRetriesPerRequest: 2,
    retryStrategy(times: number) {
      if (times > 3) return null
      return Math.min(times * 200, 1000)
    },
  })
}

export function parseMigrationArgs(args: readonly string[]): { apply: boolean; includeDump: boolean } {
  let apply = false
  let includeDump = false
  for (const arg of args) {
    if (arg === '--apply') apply = true
    else if (arg === '--dump') includeDump = true
    else throw new Error(`unknown argument ${arg}`)
  }
  return { apply, includeDump }
}

export function redactMigrationError(err: unknown, env: NodeJS.ProcessEnv): string {
  const message = err instanceof Error ? err.message : 'migration failed'
  const secrets = [
    env.REDIS_URL,
    env.AWS_SECRET_ACCESS_KEY,
    env.SECRET_ACCESS_KEY,
    env.AWS_ACCESS_KEY_ID,
    env.ACCESS_KEY_ID,
    env.AWS_ENDPOINT_URL,
    env.ENDPOINT,
  ]
  let out = message
  const hidden = secrets.filter((value): value is string => typeof value === 'string' && value.length >= 4)
  hidden.sort((left, right) => right.length - left.length)
  for (const secret of hidden) {
    if (out.includes(secret)) out = out.split(secret).join('[redacted]')
  }
  return out
}

function fail(message: string): never {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

async function main(): Promise<void> {
  const { apply, includeDump } = parseMigrationArgs(process.argv.slice(2))
  const url = process.env.REDIS_URL
  if (!url || !url.trim()) fail('REDIS_URL is required')
  const redis = await connectRedis(url)
  redis.on('error', () => undefined)
  try {
    const report = await runHistoryMigration({
      redis,
      store: openHistoryBucket(process.env),
      apply,
      includeDump,
    })
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } finally {
    await redis.quit().catch(() => undefined)
  }
}

function invokedDirectly(): boolean {
  const entry = process.argv[1]
  if (!entry) return false
  if (import.meta.url === pathToFileURL(entry).href) return true
  return entry.split('\\').join('/').endsWith('mcp/scripts/migrate-history-archive.ts')
}

if (invokedDirectly()) {
  main().catch((err: unknown) => {
    fail(redactMigrationError(err, process.env))
  })
}
