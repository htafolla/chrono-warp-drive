#!/usr/bin/env node
/**
 * backup-history.mjs — Save the permanent history without holding it all in memory.
 *
 * The live route streams NDJSON: a meta line, one entry line per record, then an
 * end line. This process writes those bytes straight to disk and checks the end
 * line. A legacy JSON body is still accepted.
 *
 *   node bin/backup-history.mjs
 *   MCP_URL=https://mcp-production-80e2.up.railway.app node bin/backup-history.mjs
 *
 * Environment:
 *   MCP_URL — MCP endpoint (default: https://mcp-production-80e2.up.railway.app)
 *   OUT_DIR — output directory (default: docs/backups)
 *   HISTORY_BACKUP_TIMEOUT_MS — whole-transfer timeout (default: 900000)
 */

import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { once } from 'node:events'

const MCP_URL = process.env.MCP_URL || 'https://mcp-production-80e2.up.railway.app'
const OUT_DIR = process.env.OUT_DIR || 'docs/backups'
const TIMEOUT_MS = Number(process.env.HISTORY_BACKUP_TIMEOUT_MS || 15 * 60 * 1000)

function writeOut(message) {
  process.stdout.write(`${message}\n`)
}

function writeErr(message) {
  process.stderr.write(`${message}\n`)
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

async function writeChunk(stream, chunk) {
  if (!stream.write(chunk)) await once(stream, 'drain')
}

async function finish(stream) {
  await new Promise((resolve, reject) => {
    stream.once('error', reject)
    stream.end(resolve)
  })
}

async function saveLegacy(response) {
  const data = await response.json()
  if (!data.success) {
    writeErr(`Backup failed: ${data.error}`)
    process.exit(1)
  }
  await mkdir(OUT_DIR, { recursive: true })
  const path = `${OUT_DIR}/history-${stamp()}.json`
  const { writeFile } = await import('node:fs/promises')
  await writeFile(path, JSON.stringify(data, null, 2))
  writeOut(`Backup saved: ${path}`)
  writeOut(`  total: ${data.total}, passing: ${data.passing}, rejected: ${data.rejected}`)
  writeOut(`  entries in archive: ${data.entries?.length ?? 0}`)
}

async function saveNdjson(response) {
  if (!response.body) {
    writeErr('Backup response had no body')
    process.exit(1)
  }
  await mkdir(OUT_DIR, { recursive: true })
  const finalPath = `${OUT_DIR}/history-${stamp()}.ndjson`
  const partialPath = `${finalPath}.partial`
  const file = createWriteStream(partialPath)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let meta = null
  let end = null
  let entries = 0
  try {
    for (;;) {
      const step = await reader.read()
      if (step.done) break
      await writeChunk(file, step.value)
      pending += decoder.decode(step.value, { stream: true })
      let splitAt = pending.indexOf('\n')
      while (splitAt >= 0) {
        const line = pending.slice(0, splitAt)
        pending = pending.slice(splitAt + 1)
        if (line) {
          const row = JSON.parse(line)
          if (row.kind === 'meta') meta = row
          else if (row.kind === 'end') end = row
          else if (row.kind === 'entry') entries += 1
        }
        splitAt = pending.indexOf('\n')
      }
    }
    pending += decoder.decode()
    if (pending.trim()) {
      const row = JSON.parse(pending)
      if (row.kind === 'end') end = row
      else if (row.kind === 'entry') entries += 1
    }
    await finish(file)
  } catch (err) {
    file.destroy()
    await rm(partialPath, { force: true })
    throw err
  }
  if (!meta?.success || !end?.ok || end.count !== entries || (meta.total != null && entries < meta.archived + meta.tail)) {
    await rm(partialPath, { force: true })
    writeErr('Backup stream was incomplete')
    process.exit(1)
  }
  await rename(partialPath, finalPath)
  writeOut(`Backup saved: ${finalPath}`)
  writeOut(`  total: ${meta.total}, passing: ${meta.passing}, rejected: ${meta.rejected}`)
  writeOut(`  entries in archive: ${entries}`)
}

async function main() {
  const timeout = Number.isFinite(TIMEOUT_MS) && TIMEOUT_MS > 0 ? TIMEOUT_MS : 15 * 60 * 1000
  const res = await fetch(`${MCP_URL}/history/backup`, { signal: AbortSignal.timeout(timeout) })
  if (!res.ok) {
    writeErr(`Backup endpoint returned ${res.status}`)
    process.exit(1)
  }
  const type = res.headers.get('content-type') || ''
  if (type.includes('ndjson')) await saveNdjson(res)
  else await saveLegacy(res)
}

main().catch((err) => {
  writeErr(`Fatal: ${err instanceof Error ? err.message : err}`)
  process.exit(1)
})
