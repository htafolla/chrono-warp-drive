import { Hono, type Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import {
  authorizePersist,
  encodePaymentRequiredHeader,
  exactUsdcRequirements,
  facilitatorConfigError,
  notePaymentFulfilled,
  paymentRequiredChallenge,
  settleExactPayment,
  type ExactPayment,
} from './x402Exact.js'
import {
  createWitness,
  getWitnessHistory,
  recordWitnessEntry,
  verifyWitnessReceipt,
  witnessJwks,
  WitnessInputError,
  WitnessSigningUnavailable,
  WitnessTelemetryUnavailable,
  type WitnessResult,
} from './witnessSolar.js'

const HAMMER = 'https://hammer.rippel.ai'
const WITNESS_PERSIST_DESCRIPTION = 'Persist a witness_with_solar observation receipt for 0.01 USDC'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function witnessDocs() {
  return {
    name: 'witness_with_solar',
    description: 'Witness a canonical action against a live NOAA GOES telemetry window. Returns an Ed25519 detached signature over a receipt. The solar-stability band is advisory and physical. This endpoint does not issue a safety verdict.',
    method: 'POST',
    url: `${HAMMER}/witness_with_solar`,
    parameters: {
      proposal: { type: 'string', required: false, description: 'Action or proposal text. Alternative to action or structuredProposal.' },
      action: { type: 'string', required: false, description: 'Alias of proposal. Canonical action text when proposal is omitted.' },
      structuredProposal: { type: 'object', required: false, description: 'Structured action with summary. Canonicalized before hashing.' },
      telemetryWindow: { type: 'string', required: false, description: 'Optional check of the server-derived 5-minute NOAA observation window. A value that does not match that window is rejected. The server never adopts a caller-supplied window id.' },
      evaluatedAtMs: { type: 'number', required: false, description: 'Evaluation time in ms. Defaults to now. Bound into the receipt for downstream dedupe.' },
      persistToChain: { type: 'boolean', required: false, default: false, description: 'Record the receipt as a paid witness entry. Operator Bearer MCP_WRITE_API_KEY, or x402 exact USDC on Base at 0.01 USDC. Not gated by a solar band. Rejected with HTTP 400 when dryRun is also true, before any payment is settled.' },
      x402Payment: { type: 'string', required: false, description: 'Base64 x402 v2 exact payment. Alternative to the PAYMENT-SIGNATURE header.' },
      dryRun: { type: 'boolean', required: false, default: false, description: 'Sign and return the receipt without writing the witness log. Cannot be combined with persistToChain.' },
    },
    trust: {
      disclosure: 'Telemetry is an operator-attested TLS observation of NOAA SWPC. NOAA SWPC feeds are unsigned TLS. This receipt records that observation and does not claim safety authority.',
    },
    example: {
      request: {
        proposal: 'Hold the flare window open',
        telemetryWindow: '2026-12-14T17:15:00.000Z',
        evaluatedAtMs: 1765732800000,
      },
      response: {
        success: true,
        witness: true,
        keyId: 'witness-key',
        signature: '<detached-base64url>',
        receipt: {
          schema: 'witness-receipt-v1',
          kind: 'witness',
          solarStabilityBand: 'QUIET',
          actionHash: '<sha256 hex of canonical action>',
          telemetryWindow: '2026-12-14T17:15:00.000Z',
        },
      },
    },
  }
}

async function readJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await c.req.json()
    return isRecord(body) ? body : null
  } catch {
    return null
  }
}

export function createWitnessRouter(): Hono {
  const router = new Hono()

  router.get('/.well-known/witness-keys.json', (c: Context) => {
    return c.json(witnessJwks())
  })

  router.get('/witness_with_solar', (c: Context) => {
    return c.json(witnessDocs())
  })

  router.get('/witness_history', async (c: Context) => {
    const raw = c.req.query('n')
    const parsed = raw === undefined || raw.trim() === '' ? 100 : Number.parseInt(raw, 10)
    const requested = Number.isFinite(parsed) ? parsed : 100
    const n = Math.min(requested, 1000)
    const entries = await getWitnessHistory(n)
    return c.json({ success: true, entries, count: entries.length })
  })

  router.post('/verify', async (c: Context) => {
    const body = await readJson(c)
    if (!body) return c.json({ verified: false, reason: 'malformed', error: 'invalid JSON' }, 400)
    const result = verifyWitnessReceipt(body)
    const status = result.httpStatus as ContentfulStatusCode
    return c.json(result, status)
  })

  router.post('/witness_with_solar', async (c: Context) => {
    const body = await readJson(c)
    if (!body) return c.json({ success: false, error: 'invalid JSON' }, 400)
    if (body.persistToChain === true && body.dryRun === true) {
      return c.json({
        success: false,
        error: 'persistToChain and dryRun cannot both be true',
        code: 'invalid_dry_run',
      }, 400)
    }
    const persist = body.persistToChain === true
    let payment: ExactPayment | null = null
    if (persist) {
      const headerPayment = c.req.header('payment-signature') ?? c.req.header('x-payment')
      const bodyPayment = typeof body.x402Payment === 'string' ? body.x402Payment : undefined
      const presented = headerPayment && headerPayment.trim() !== '' ? headerPayment.trim() : bodyPayment
      const grant = await authorizePersist({
        authorizationHeader: c.req.header('authorization'),
        payment: presented,
      })
      if (!grant.ok) {
        const status = 'status' in grant ? grant.status : 401
        const error = 'error' in grant ? grant.error : 'Unauthorized'
        if (status === 402) {
          const challenge = paymentRequiredChallenge(`${HAMMER}/witness_with_solar`, error, WITNESS_PERSIST_DESCRIPTION)
          c.header('PAYMENT-REQUIRED', encodePaymentRequiredHeader(challenge))
          return c.json({ success: false, ...challenge }, 402)
        }
        if (status === 401) return c.json({ success: false, error, accepts: [exactUsdcRequirements()] }, 401)
        return c.json({ success: false, error }, status as ContentfulStatusCode)
      }
      if (grant.via === 'x402') {
        const configError = facilitatorConfigError()
        if (configError) return c.json({ success: false, error: configError }, 503)
        payment = grant.payment
      }
    }

    let result: WitnessResult
    try {
      result = await createWitness(body)
    } catch (err) {
      if (err instanceof WitnessSigningUnavailable) {
        return c.json({ success: false, error: err.message, code: 'signing_key_missing' }, 503)
      }
      if (err instanceof WitnessTelemetryUnavailable) {
        return c.json({ success: false, error: err.message, code: 'telemetry_unavailable' }, 503)
      }
      if (err instanceof WitnessInputError) return c.json({ success: false, error: err.message, code: err.code }, 400)
      throw err
    }

    let settleTransaction: string | undefined
    if (payment) {
      const settled = await settleExactPayment(payment)
      if (!settled.ok) {
        const status = 'status' in settled ? settled.status : 401
        const error = 'error' in settled ? settled.error : 'Unauthorized'
        return c.json({ success: false, error }, status as ContentfulStatusCode)
      }
      settleTransaction = settled.transaction
      notePaymentFulfilled(payment)
    }

    if (body.dryRun !== true) await recordWitnessEntry(result, persist)
    return c.json({
      success: true,
      ...result,
      ...(persist
        ? {
            persistence: {
              recorded: body.dryRun !== true,
              persistToChain: true,
              verdictGate: 'none',
              via: payment ? 'x402' : 'operator',
              amountAtomic: '10000',
              asset: exactUsdcRequirements().asset,
              network: exactUsdcRequirements().network,
              store: 'dynamo:witness',
              ...(settleTransaction ? { settleTransaction } : {}),
            },
          }
        : {}),
    })
  })

  return router
}
