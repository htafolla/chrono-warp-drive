---
sidebar_position: 4
---

# API Reference

**Base URL:** `https://mcp-production-80e2.up.railway.app`

**Version:** v5.2 (Trinitarium Moral Overlay + 7D model)

Evaluation is open. `persistToChain` requires the operator key or an x402 exact USDC payment on Base. All requests and responses are JSON.

`POST /witness_with_solar` is the primary solar endpoint. `POST /govern_with_solar` remains live and is deprecated.

## POST /witness_with_solar

Witness, not judge. Binds `sha256(canonical_action)` to one NOAA telemetry window and returns a detached Ed25519 signature. The solar-stability band (`QUIET`, `MODERATE`, `ACTIVE`, `STORM`) is physical and advisory. This endpoint does not issue a safety verdict and does not gate persistence on one.

### Request

```json
{
  "proposal": "Hold the flare window open",
  "evaluatedAtMs": 1765732800000
}
```

`action` is an alias of `proposal`. `structuredProposal` is canonicalized before hashing. `telemetryWindow`, when sent, must match the server-derived NOAA window. The server does not adopt a caller-supplied window id.

### Companion routes

| Method | Path | Description |
|--------|------|-------------|
| GET | `/.well-known/witness-keys.json` | Ed25519 signing keys (JWKS) |
| POST | `/verify` | Check `{ receipt, signature }` |
| GET | `/witness_history` | Witness log, separate from `/history` |
| GET | `/.well-known/x402` | Payment discovery. `resource` is `POST /witness_with_solar` |

`persistToChain: true` records a paid witness entry for 0.01 USDC (operator bearer or x402 exact USDC on Base). It is not gated by the solar-stability band. `dryRun: true` signs the receipt and skips the witness log. Sending both `persistToChain` and `dryRun` is HTTP 400 before settlement.

## POST /govern_with_solar

**Deprecated — use `POST /witness_with_solar`.** This endpoint stays live and backward-compatible. Successful and error responses include `Deprecation: true` and `Link: </witness_with_solar>; rel="successor-version"`.

Submit a proposal for solar-resonance evaluation.

### Request

```json
{
  "proposal": "Deploy the new agent to production",
  "baseVoteWeight": 1.0,
  "sharePublicly": false,
  "spectralQuality": 0.82,
  "sunNeuralEmbedding": [0.127, 0.666, 0.591, 0.640, 0.931, 0.541, 0.066, 0.648, 0.563, 0.192, 0.195, 0.246, 0.592, 0.655, 0.026, 0.017]
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `proposal` | string | yes | Proposal text (min 10 chars) |
| `baseVoteWeight` | number | no | Vote weight, 0.5–1.5 (default 1.0) |
| `sharePublicly` | boolean | no | Add to public feed (default false) |
| `spectralQuality` | number | no | NeuralFusion quality 0–1. Activates 5D mode |
| `sunNeuralEmbedding` | number[] | no | 16-dim sun embedding from `/process-current-sun`. Auto-fetched if not provided |
| `persistToChain` | boolean | no | Persist a non-REJECT verdict and return `temporalContainer.containerId` |
| `x402Payment` | string | no | Base64 x402 v2 `PAYMENT-SIGNATURE` body. Alternative to the header |

### Agent path: persist a PASS citation

Groover `mint_suit` (factory-parity step 4) needs this `temporalContainer.containerId` as `dynamoCitation`. The Groover registry does not expose a public verify route for an apiKey or a DID-signed request — those checks run only inside `mint_suit` and `issue_sui_binding` — so Dynamo accepts an **x402 exact** USDC payment on Base instead of the shared operator key.

Either credential works:

1. Operator: `Authorization: Bearer <MCP_WRITE_API_KEY>`
2. Agent: header `PAYMENT-SIGNATURE` (or `X-PAYMENT`, or JSON `x402Payment`) carrying an x402 v2 exact payload

Payment requirements (the price is the cap):

| Field | Value |
|-------|--------|
| scheme | `exact` |
| network | `eip155:8453` (Base) |
| asset | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` (USDC, EIP-712 name `USD Coin`, version `2`) |
| amount | `10000` (0.01 USDC, 6 decimals) |
| payTo | vortex treasury `0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43` |
| method | EIP-3009 `transferWithAuthorization` |

`X402_FACILITATOR_URL` (https) is where Dynamo `POST`s `/verify` and `/settle`. Settlement runs only after a non-REJECT verdict, and only once per nonce. The signer must be able to pay `storeContainer` gas (`estimated gasLimit × maxFeePerGas`, plus headroom for the Base L1 data fee) before that settle; a low balance is **503** and does not charge. REJECT does not persist and is not charged. The 10s cooldown, proposal replay, and `VORTEX_SIGNING_KEY` rules are unchanged. No bearer and no payment, or a payment that fails verification, is **402** with an x402 v2 `PAYMENT-REQUIRED` header. An invalid operator bearer is **401**. The same `persistToChain` field and credentials work on the `govern_with_solar` MCP tool (`x402Payment` argument or the MCP HTTP `PAYMENT-SIGNATURE` header). The tool result includes `temporalContainer.containerId`.

A settle that lands and then fails the chain write is **502** `{ "error": "Chain persist failed", "settleTransaction": "0x…" }`. The cause is logged, not returned. Finish that persist with the same proposal, `paymentId` (the EIP-3009 nonce), and `payer`. Dynamo claims the server-side record once. A caller-supplied `settleTransaction` is not a credential. The record is stored in Redis. An operator can seed one lost record with `POST /govern_with_solar/paid-unfulfilled` after the settle tx is shown to have paid 0.01 USDC from that payer to the vortex treasury. That seed can be used once.

### Full Response

```json
{
  "success": true,
  "originalRecommendation": "Deploy the new agent to production",
  "solarContext": {
    "solarActivityLevel": "quiet",
    "solarActivityModifier": 0.05,
    "recommendation": "Calm solar conditions - high decision stability",
    "solarIsotopicResonance": 0.76,
    "proposalTdf": 5781000001234,
    "solarReferenceTdf": 5781000005678
  },
  "adjustedVoteWeight": 1.05,
  "finalRecommendation": "Deploy the new agent to production [SOLAR HAMMER: PASS @ 76%]",
  "confidenceAdjustment": 0.05,
  "resonanceScore": 0.76,
  "structuralResonance": 0.76,
  "proximity": 0.81,
  "phaseAlignment": 0.37,
  "vortexAlignment": 0.53,
  "crossCorrelationLag": 2,
  "signalTiming": "leading",
  "synchronization": 0.91,
  "waveProximity": 0.89,
  "waveVortexAlignment": 0.28,
  "waveSynchronization": 0.06,
  "smoothedResonance": 0.74,
  "trend": "rising",
  "momentum": 0.02,
  "peakForecast": {
    "estimatedPeakResonance": 0.88,
    "minutesToPeak": 7,
    "windowQuality": "optimal"
  },
  "adaptiveThresholds": {
    "strong": 0.82,
    "good": 0.72,
    "weak": 0.58
  },
  "recommendation": "PASS",
  "confidence": 0.85,
  "isSolarHammer": true,
  "hammerReason": "Good alignment with solar field",
  "resonanceHistory": [
    { "score": 0.76, "timestamp": "2026-05-28T18:25:20.894Z" }
  ],
  "spectralQuality": 0.82,
  "neuralContextUsed": true
}
```

### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `originalRecommendation` | string | Echo of the input proposal |
| `solarContext.solarActivityLevel` | string | quiet \| moderate \| active \| storm |
| `solarContext.solarIsotopicResonance` | number | Composite resonance in solar context (0–1) |
| `adjustedVoteWeight` | number | Vote weight after solar modulation |
| `finalRecommendation` | string | Proposal tagged with hammer verdict |
| `confidenceAdjustment` | number | -0.15 to +0.05 based on activity |
| `resonanceScore` | number | Composite resonance (same as structuralResonance) |
| `structuralResonance` | number | Same as resonanceScore |
| `proximity` | number | TDF Gaussian similarity (0–1) |
| `phaseAlignment` | number | Structural coherence match (0–1) |
| `vortexAlignment` | number | Log-space volume fit (0.15–1) |
| `crossCorrelationLag` | number | Cascade cross-correlation lag |
| `signalTiming` | string | leading \| trailing \| synced |
| `synchronization` | number | DeltaDiff linear decay (0.15–1) |
| `waveProximity` | number | Phase 2 wave-modulated proximity with Gaussian decay on wave-amplitude mismatch (0–1) |
| `waveVortexAlignment` | number | Phase 2 isotopic vortex alignment via C-12/C-14 cross-correlation across 12 spectrum bands (0–1) |
| `waveSynchronization` | number | Phase 2 wave synchronization via mean trajectory phase coherence cos(θ₁−θ₀) (0–1) |
| `hybridVortexAlignment` | number | Calibrated wave vortex used in hybrid model. `pow(rawVortex, 0.25)` with floor 0.05 (0.41–0.96) |
| `hybrid4DComposite` | number | Hybrid model 4D score: proximity×0.20 + phase×0.20 + hybridVortex×0.30 + sync×0.30 (0.15–0.98) |
| `hybridVerdict` | string | Hybrid model verdict: PASS \| NEEDS_REVISION \| REJECT (uses adjusted REJECT threshold −0.08) |
| `fullWave4DComposite` | number | Full wave model 4D score using raw wave dimensions (A/B comparison) |
| `calibratedWave4DComposite` | number | Full wave model 4D score with calibrated sync (A/B comparison) |
| `smoothedResonance` | number | 3-min rolling average (optional) |
| `trend` | string | rising \| falling \| stable (optional) |
| `momentum` | number | dR/dt per minute (optional) |
| `peakForecast` | object | Estimated peak, minutes to peak, window quality |
| `adaptiveThresholds` | object | Strong/good/weak thresholds for current activity |
| `recommendation` | string | PASS \| NEEDS_REVISION \| REJECT |
| `confidence` | number | Verdict confidence (0.60–0.93) |
| `hammerReason` | string | Human-readable verdict explanation |
| `spectralQuality` | number | NeuralFusion quality (present in 5D mode) |
| `neuralContextUsed` | boolean | Whether 5D mode was active |
| `fullBoxProximity` | number | Full Box model wave proximity (0–1) |
| `fullBoxVortexAlignment` | number | Full Box calibrated wave vortex (0–1) |
| `fullBoxSynchronization` | number | Full Box calibrated wave sync (0–1) |
| `fullBoxNeuralProximity` | number | Full Box neural proximity (per-dim MSE, 0–1). 0 when neural embeddings unavailable |
| `fullBoxNeuralVortex` | number | Full Box neural vortex (cosine similarity, 0–1). 0 when neural embeddings unavailable |
| `fullBox4DComposite` | number | Full Box 6D composite: proximity×0.15 + phase×0.20 + calVortex×0.15 + calSync×0.15 + neuralProx×0.175 + neuralVortex×0.175 |
| `fullBoxVerdict` | string | PASS \| NEEDS_REVISION \| REJECT |
| `fullBox7DComposite` | number | Full Box 7D composite: 6D×0.88 + gematria×0.12, clamped [0.15, 0.98] |
| `fullBox7DVerdict` | string | PASS \| NEEDS_REVISION \| REJECT |
| `fullBoxGematriaResonance` | number | Numerological density similarity (0.15–0.98) |
| `trinitariumMoralScore` | number | Overall moral alignment (0.08–0.98) |
| `trinitariumVirtueAlignment` | number | Proportion of 9 virtue pillars matched (0–1) |
| `trinitariumHarmPotential` | number | Raw harm potential (0.05–1). Moral Safety = 1 − harmPotential |
| `trinitariumIntentAlignment` | number | Intent alignment with virtue/concern patterns (0.25–0.94) |
| `trinitariumSacredTextAffinity` | number | Similarity to sacred text patterns (0–1) |
| `trinitariumGematriaFusion` | number | moralScore × gematriaResonance — interpretive fusion signal |
| `moralNumerologicalTension` | string | Aligned \| Mild \| Significant \| Critical |
| `trinitariumDetectedVirtues` | string[] | Matched virtue pillars (love, truth, stewardship, etc.) |
| `trinitariumDetectedConcerns` | string[] | Matched concern pillars (destruction, deception, harm, exploitation, selfishness) |
| `neuralSunEmbedding` | number[] | 16-dim sun neural embedding (from `/process-current-sun`) |
| `neuralProposalEmbedding` | number[] | 16-dim proposal embedding (from `textToEmbedding16`) |
| `neuralWaveProximity` | number | Neural-only per-dim MSE proximity (0–1). Steeper decay amplifies embedding differences |
| `neuralWaveVortexAlignment` | number | Neural-only cosine similarity of 16-dim embedding vectors (0–1) |

## GET /public_feed

Returns proposals shared with `sharePublicly: true`.

```json
{
  "success": true,
  "entries": [
    {
      "proposal": "Deploy the new agent to production",
      "resonanceScore": 0.76,
      "recommendation": "PASS",
      "activityLevel": "quiet",
      "timestamp": "2026-05-28T18:25:20.894Z"
    }
  ]
}
```

## GET /history

Returns full query history (all `govern_with_solar` calls with complete response data). Used for inference and analytics.

```
GET /history?n=100
```

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `n` | number | 100 | Entries to return (max 1000) |

```json
{
  "success": true,
  "entries": [
    {
      "proposal": "Deploy the new agent to production",
      "timestamp": "2026-05-28T18:25:20.894Z",
      "response": { }
    }
  ],
  "count": 1
}
```

Each entry contains the complete `EnhancedGovernanceDecision` object.

## GET /health

Server health check.

```json
{
  "status": "ok",
  "name": "blurrn-mcp",
  "version": "5.2.0",
  "tools": 20,
  "storedSignals": 1
}
```

## POST /call_connected_tool

Universal proxy — calls any MCP tool by name.

```json
{
  "tool_name": "govern_with_solar",
  "params": {
    "proposal": "Deploy the new agent to production",
    "sharePublicly": true
  }
}
```

Response:

```json
{
  "success": true,
  "tool": "govern_with_solar",
  "result": { }
}
```

## Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| POST | `/witness_with_solar` | Primary non-gating Ed25519 witness |
| GET | `/.well-known/witness-keys.json` | Witness signing keys |
| POST | `/verify` | Check a witness receipt |
| POST | `/govern_with_solar` | Deprecated legacy solar-resonance verdict. Still live |
| GET | `/public_feed` | Public proposals feed |
| GET | `/history` | Full query history with complete response data |
| GET | `/health` | Server health check |
| POST | `/call_connected_tool` | Universal MCP tool proxy |

## Further Reading

- [DYNAMO-CURRENT-STATE.md](https://github.com/htafolla/chrono-warp-drive/blob/main/docs/DYNAMO-CURRENT-STATE.md) — authoritative current-state document with all design decisions and deployment notes
- [Architecture](/docs/architecture) — system data flow and governance pipeline
