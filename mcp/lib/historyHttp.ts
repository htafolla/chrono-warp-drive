import { openHistoryBackup, runHistoryMigration, type HistoryRedis } from './historyArchive.js'
import { openHistoryBucket } from './historyBucket.js'
import { Readable } from 'node:stream'

export async function historyBackupResponse(
  redis: HistoryRedis,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Response> {
  const stream = await openHistoryBackup(redis, openHistoryBucket(env))
  return new Response(Readable.toWeb(stream), {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export async function historyMigrateResponse(
  redis: HistoryRedis,
  body: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const record = body && typeof body === 'object' ? body as Record<string, unknown> : {}
  const apply = record.apply === true
  const includeDump = record.dump === true
  try {
    const report = await runHistoryMigration({
      redis,
      store: openHistoryBucket(env),
      apply,
      includeDump,
    })
    return { status: 200, body: { success: true, ...report } }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'migration failed'
    return { status: 409, body: { success: false, error: message } }
  }
}
