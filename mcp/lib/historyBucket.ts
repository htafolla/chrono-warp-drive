// Railway exposes bucket credentials under two names.
// `railway bucket credentials` prints the AWS SDK set. A bucket variable
// reference prints ENDPOINT, ACCESS_KEY_ID, SECRET_ACCESS_KEY, BUCKET, and
// REGION. The S3 API name is BUCKET, not the canvas display name.

import { AwsClient } from 'aws4fetch'
import { HistoryArchiveError, type ObjectStore } from './historyArchive.js'

export interface HistoryBucketConfig {
  endpoint: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  region: string
  urlStyle: 'virtual' | 'path'
}

const AWS_ENDPOINT = 'AWS_ENDPOINT_URL'
const AWS_ACCESS_KEY = 'AWS_ACCESS_KEY_ID'
const AWS_SECRET = 'AWS_SECRET_ACCESS_KEY'
const AWS_BUCKET = 'AWS_S3_BUCKET_NAME'
const AWS_REGION = 'AWS_DEFAULT_REGION'
const AWS_URL_STYLE = 'AWS_S3_URL_STYLE'

const RAILWAY_ENDPOINT = 'ENDPOINT'
const RAILWAY_ACCESS_KEY = 'ACCESS_KEY_ID'
const RAILWAY_SECRET = 'SECRET_ACCESS_KEY'
const RAILWAY_BUCKET = 'BUCKET'
const RAILWAY_REGION = 'REGION'

function present(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]
  return typeof value === 'string' ? value.trim() : ''
}

function pick(env: NodeJS.ProcessEnv, awsName: string, railwayName: string): string {
  return present(env, awsName) || present(env, railwayName)
}

export function historyBucketEnvNames(): { aws: string[]; railway: string[] } {
  return {
    aws: [AWS_ENDPOINT, AWS_ACCESS_KEY, AWS_SECRET, AWS_BUCKET, AWS_REGION, AWS_URL_STYLE],
    railway: [RAILWAY_ENDPOINT, RAILWAY_ACCESS_KEY, RAILWAY_SECRET, RAILWAY_BUCKET, RAILWAY_REGION],
  }
}

export function readHistoryBucketConfig(env: NodeJS.ProcessEnv = process.env): HistoryBucketConfig | null {
  const endpoint = pick(env, AWS_ENDPOINT, RAILWAY_ENDPOINT)
  const accessKeyId = pick(env, AWS_ACCESS_KEY, RAILWAY_ACCESS_KEY)
  const secretAccessKey = pick(env, AWS_SECRET, RAILWAY_SECRET)
  const bucket = pick(env, AWS_BUCKET, RAILWAY_BUCKET)
  const region = pick(env, AWS_REGION, RAILWAY_REGION) || 'auto'
  const urlStyle = present(env, AWS_URL_STYLE) || 'virtual'
  const anySet = endpoint || accessKeyId || secretAccessKey || bucket
    || present(env, AWS_REGION) || present(env, RAILWAY_REGION) || present(env, AWS_URL_STYLE)
  if (!anySet) return null
  const missing: string[] = []
  if (!endpoint) missing.push(`${AWS_ENDPOINT} or ${RAILWAY_ENDPOINT}`)
  if (!accessKeyId) missing.push(`${AWS_ACCESS_KEY} or ${RAILWAY_ACCESS_KEY}`)
  if (!secretAccessKey) missing.push(`${AWS_SECRET} or ${RAILWAY_SECRET}`)
  if (!bucket) missing.push(`${AWS_BUCKET} or ${RAILWAY_BUCKET}`)
  if (missing.length > 0) {
    throw new HistoryArchiveError(`history archive bucket is missing ${missing.join(', ')}`)
  }
  if (urlStyle !== 'virtual' && urlStyle !== 'path') {
    throw new HistoryArchiveError('AWS_S3_URL_STYLE must be virtual or path')
  }
  return { endpoint, accessKeyId, secretAccessKey, bucket, region, urlStyle }
}

export function historyObjectUrl(config: HistoryBucketConfig, key: string): URL {
  const endpoint = config.endpoint.includes('://') ? config.endpoint : `https://${config.endpoint}`
  const base = new URL(endpoint)
  const segments = key.split('/').filter((part) => part.length > 0).map((part) => encodeURIComponent(part)).join('/')
  if (segments.includes('..')) throw new HistoryArchiveError('refusing an object key that escapes the archive')
  if (config.urlStyle === 'path') {
    const url = new URL(base.toString())
    url.pathname = `/${encodeURIComponent(config.bucket)}/${segments}`
    url.search = ''
    url.hash = ''
    return url
  }
  const host = base.hostname.startsWith(`${config.bucket}.`) ? base.host : `${config.bucket}.${base.host}`
  return new URL(`${base.protocol}//${host}/${segments}`)
}

interface SignedFetch {
  fetch(input: URL, init?: RequestInit): Promise<Response>
}

async function defaultClient(config: HistoryBucketConfig): Promise<SignedFetch> {
  return new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    region: config.region,
    service: 's3',
    retries: 2,
  })
}

function errorCode(xml: string): string {
  return /<Code>([^<]*)<\/Code>/.exec(xml)?.[1] ?? 'Error'
}

export function createHistoryObjectStore(config: HistoryBucketConfig, client?: SignedFetch): ObjectStore {
  let cached: Promise<SignedFetch> | null = client ? Promise.resolve(client) : null
  const load = () => {
    if (!cached) cached = defaultClient(config)
    return cached
  }
  const request = async (method: 'GET' | 'PUT', key: string, body?: Uint8Array, contentType?: string): Promise<Response> => {
    const aws = await load()
    const headers: Record<string, string> = {}
    if (contentType) headers['content-type'] = contentType
    const response = await aws.fetch(historyObjectUrl(config, key), {
      method,
      headers,
      body: body ? Buffer.from(body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(5 * 60 * 1000),
    })
    if (response.status >= 300 && response.status < 400) {
      throw new HistoryArchiveError(`S3 refused to follow a redirect (${response.status})`)
    }
    return response
  }
  return {
    async put(key, body, contentType) {
      const response = await request('PUT', key, body, contentType)
      if (!response.ok) {
        const code = errorCode(await response.text())
        throw new HistoryArchiveError(`S3 PUT failed (${response.status} ${code})`)
      }
    },
    async get(key) {
      const response = await request('GET', key)
      if (response.status === 404) return null
      if (!response.ok) {
        const code = errorCode(await response.text())
        throw new HistoryArchiveError(`S3 GET failed (${response.status} ${code})`)
      }
      return new Uint8Array(await response.arrayBuffer())
    },
  }
}

export function openHistoryBucket(env: NodeJS.ProcessEnv = process.env): ObjectStore | null {
  const config = readHistoryBucketConfig(env)
  if (!config) return null
  return createHistoryObjectStore(config)
}
