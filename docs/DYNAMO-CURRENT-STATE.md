# Dynamo — Current State

**Date:** 2026-06-03
**Version:** v5.2 (7D temporal box with numerological dimension + Trinitarium Moral Overlay)
**Origin:** Implements the [Blurrn Quantum Codex](blurrn-codex/) temporal physics framework — the Codex's TDF formula, Kuramoto coupling, isotopic vortex mechanics, Neural Quantum Realms, and gematria alphanumeric encoding, rendered in TypeScript against live NOAA solar data.

## What Dynamo Is

Dynamo is a solar-aligned wave resonance engine — a physical measurement apparatus that takes two signals (a proposal and the current sun), projects them through a 28-band temporal box (12 physical EM bands + 16 neural virtual bands), and measures their multi-dimensional structural alignment in real time. It produces deterministic, auditable PASS / NEEDS_REVISION / REJECT verdicts.

It is **not** a theoretical cosmology engine. It is a production system deployed at:

- **API:** `https://mcp-production-80e2.up.railway.app`
- **Frontend:** `https://dynamo.rippel.ai`
- **Docs:** `https://dynamo-docs.vercel.app`

## Contracts (Base mainnet, chain 8453)

Redeployed on 2026-12-02. The server and the UI use the current pair below. The legacy pair stays on chain as read-only history.

| Role | Address | Status |
|------|---------|--------|
| TemporalContainerRegistry (chained `storeContainer`, selector `0xb6e98127`) | [`0xd078f53e5EE578CE1c2Bc04209a6d29448358f91`](https://basescan.org/address/0xd078f53e5EE578CE1c2Bc04209a6d29448358f91) | **Current** |
| VortexTokenV41 (VRTX) | [`0x7ab38D352A21d8c3B57d440BbC14d72707f463bd`](https://basescan.org/address/0x7ab38D352A21d8c3B57d440BbC14d72707f463bd) | **Current**, bound to the current registry |
| Registry, first mainnet deploy (selector `0x7e789762`) | [`0xCB418F081D4fDAD6B2b17027294865B26cb26855`](https://basescan.org/address/0xCB418F081D4fDAD6B2b17027294865B26cb26855) | Legacy, read-only history (933 containers) |
| VortexToken bound to that registry | [`0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9`](https://basescan.org/address/0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9) | Legacy, read-only history (56 VRTX) |
| VortexToken v1 | [`0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C`](https://basescan.org/address/0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C) | Unused. The old deploy script picked this token by mistake; the server mints on V41. |

The current registry recomputes and checks the container hash on chain. Deployer and vortex treasury: [`0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43`](https://basescan.org/address/0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43), which holds the admin and minter roles on V41. Redis state is keyed by contract: the legacy contracts keep the un-suffixed keys and every other address gets `:<lowercase address>`.

Proof of the redeploy:

| Step | Transaction |
|------|-------------|
| Registry deployed | [`0xe05c8a26e153c85c1f7249a1feebb25baf05cc6a0c8d675322cd6f286cac0e8f`](https://basescan.org/tx/0xe05c8a26e153c85c1f7249a1feebb25baf05cc6a0c8d675322cd6f286cac0e8f) |
| VortexTokenV41 deployed | [`0x48a9a40aeac0fcaa690dde2b1f4186ca3958f9e670598cbca27f73c7c47f165c`](https://basescan.org/tx/0x48a9a40aeac0fcaa690dde2b1f4186ca3958f9e670598cbca27f73c7c47f165c) |
| Test container stored (container `0xaf92b714a98c96b1e4c2aea50bf4b25a4183cde5a29d3d22968277f3b6f67dc6`) | [`0x331bf7ebcb8a4ce0d3c100ba1e01cf563b7328ffda7df9bcba4377a4411795e4`](https://basescan.org/tx/0x331bf7ebcb8a4ce0d3c100ba1e01cf563b7328ffda7df9bcba4377a4411795e4) |
| VRTX #1 minted for that container | [`0x13557927a534dc5075a784b4fb9d923e1c39d474b09ecc6c4c15a600c943333f`](https://basescan.org/tx/0x13557927a534dc5075a784b4fb9d923e1c39d474b09ecc6c4c15a600c943333f) |

After the test the current registry has `containerCount` 1 and V41 has `totalSupply` 1. The legacy registry still reports 933 containers and the legacy token 56.

## How It Works

```
proposal → Codex TDF formula (tPTT × TAU × 1/BHS) → cross-correlate with sun TDF → 7D resonance formula → adaptive thresholds → verdict
```

### The Seven Dimensions (Full Box 7D)

Four orthogonal resonance axes:

| Axis | Dimensions | Weight |
|------|-----------|--------|
| **Physical** (solar TDF + wave propagation) | Wave Proximity, Calibrated Vortex, Calibrated Sync | 0.396 |
| **Temporal** (Kuramoto phase + ordering) | Phase Alignment | 0.176 |
| **Neural** (learned embeddings) | Neural Proximity, Neural Vortex | 0.308 |
| **Numerological** (gematria encoding) | Gematria Resonance | 0.120 |

| Dimension | Weight | Method | Spread |
|-----------|--------|--------|--------|
| Wave Proximity | 0.132 | exp(-MSE) across 3 active EM bands | ~0.00 (compressed) |
| Phase Alignment | 0.176 | clamped Kuramoto order parameter, max(0.15, min(0.99, R)) | 0.30 |
| Calibrated Vortex | 0.132 | pow(waveVortexAlignment, 0.25) | ~0.13 (compressed) |
| Calibrated Sync | 0.132 | 0.15 + 0.85 × pow(deltaDiff, 0.35) | ~0.13 (compressed) |
| Neural Proximity | 0.154 | Per-dim MSE across 16 neural bands, exp(−MSE×5) | 0.31 |
| Neural Vortex | 0.154 | Cosine similarity of raw 16-dim embeddings | 0.25 |
| Gematria Resonance | 0.120 | EO/FR/RO density similarity + DR distance smoothing | 0.10 |

The Spread column, the claim that gematria is 99% orthogonal to the 6D composite (r = 0.080 on an 83-proposal set), and the “11–12% effective new discrimination” figure are measurements on a private proposal set. They are empirical notes, not theorems.

Neural inputs count only when both are strictly positive. If either is ≤ 0, the 30.8% neural weight redistributes across the other five weights in proportion to those weights, so the five sum to 1. An all-ones vector then clamps to 0.98 and can pass.

### Adaptive Thresholds (7D Full Box)

Same thresholds used for both 6D and 7D composites:

| Activity | PASS | NEEDS_REVISION | REJECT |
|----------|------|----------------|--------|
| Quiet | ≥0.82 | ≥0.72 | ≥0.50 | <0.50 |
| Moderate | ≥0.85 | ≥0.75 | ≥0.52 | <0.52 |
| Active | ≥0.85 | ≥0.75 | ≥0.52 | <0.52 |
| Storm | ≥0.88 | ≥0.80 | ≥0.58 | <0.58 |

Thresholds were lowered from the 4D model (moderate was 0.88) because the 6D/7D model's wider spread means scores distribute lower. The neural dimensions pull scores down for poorly-aligned proposals.

## Architecture

### Backend (MCP Server)

- **Stack:** Node.js, Express, TypeScript
- **Hosting:** Railway (`mcp/` directory)
- **Port:** 3000
- **Entry:** `mcp/server.ts`

### Frontend

- **Stack:** React 18, Vite, TypeScript, Tailwind CSS, shadcn/ui
- **Hosting:** Vercel (dynamo.rippel.ai)
- **Entry:** `src/components/DynamoDeploy.tsx`

### Documentation

- **Stack:** Docusaurus 3.10
- **Hosting:** Vercel (dynamo-docs.vercel.app)
- **Location:** `documentation/`

## Key Files

| File | Purpose |
|------|---------|
| `mcp/lib/solarGovernanceIntegration.ts` | Solar hammer, 4D/5D formulas, deltaDiff sync, auto-fetch sun embedding |
| `src/lib/solarGovernanceIntegration.ts` | Frontend mirror |
| `mcp/lib/dynamoSolarGovernance.ts` | Adaptive thresholds, momentum, ring buffers, Redis history |
| `mcp/pubsub.ts` | Redis client (getRedisClient) |
| `mcp/index.ts` | Tool definitions, POST /govern_with_solar, GET /history, auto-fetch sun embedding |
| `src/components/DynamoDeploy.tsx` | UI — resonance breakdown, sparkline, trend, 7D display |
| `mcp/lib/wavePropagation.ts` | Phase 2 wave propagation, hybrid & 6D full box models, `textToEmbedding16()`, NQR |
| `src/lib/wavePropagation.ts` | Frontend mirror of wave propagation & NQR |
| `mcp/scripts/test-wave-propagation.ts` | Phase 2 A/B test harness |

## Key Design Decisions

- **NeuralFusion directly influences governance** — `spectralQuality` feeds into 5D hammer mode with 10% weight. The `neuralContextUsed` flag tracks whether 5D mode is active.
- **Full Box 7D model** — the primary composite includes 4 physical dimensions + 2 neural dimensions + 1 numerological (gematria) dimension. The 0.31 and 0.25 neural spreads, and the claim that gematria is 99% orthogonal to 6D (r=0.080), are empirical notes from a private proposal set, not theorems. Graceful degradation: if either neural input is ≤ 0, 30.8% redistributes to the remaining five dimensions proportionally.
- **Sync uses deltaDiff linear decay**, not cascade-index-based lag (fixed a critical bug where cascade indices produced ~13% noise floor instead of real temporal alignment)
- **Redis-backed history** stores all governance calls (capped at 10k), with graceful fallback to in-memory
- **Three sync'd entry points**: MCP tool handler, POST /govern_with_solar, mcp/backend-server.ts Express route
- **TDF values stay below 2^53** (JS float64 safe integer range)
- **Kuramoto oscillators** (N=3, K=0.5) with push-pull dynamics (±π/4 offset) and fractal toggle for isotopic modulation

## Phase 2 — Wave Propagation & 7D Model

**Status:** Production. The 7D Full Box model is the primary composite, incorporating 2 neural dimensions + 1 numerological dimension alongside 4 physical wave dimensions.

### What It Is

The wave propagation layer ports the `wave()` function from `src/lib/temporalCalculator.ts` into a standalone module (`mcp/lib/wavePropagation.ts`). It uses the Kuramoto 20-timestep trajectory to compute resonance from wave interference patterns inside the temporal box — instead of from external TDF math. As of v5.2, the Full Box composite is a **7D model** including 2 neural dimensions + 1 numerological dimension, with a separate **Trinitarium Moral Overlay** interpretive axis.

### Seven Dimensions (Full Box 7D)

| Dimension | Weight | Source | Spread |
|-----------|--------|--------|--------|
| Wave Proximity | 0.132 | exp(-MSE) across 3 active bands | ~0.00 (compressed, always ~0.99) |
| Phase Alignment | 0.176 | clamped Kuramoto order parameter, max(0.15, min(0.99, R)) | 0.30 (3rd best) |
| Calibrated Vortex | 0.132 | pow(waveVortex, 0.25) | ~0.13 (compressed) |
| Calibrated Sync | 0.132 | 0.15 + 0.85 × pow(deltaDiff, 0.35) | ~0.13 (compressed) |
| Neural Proximity | 0.154 | Per-dim MSE, exp(−MSE×5) | 0.31 (best discriminator) |
| Neural Vortex | 0.154 | Cosine similarity, raw 16-dim | 0.25 (2nd best) |
| Gematria Resonance | 0.120 | EO/FR/RO density similarity + DR distance smoothing | 0.10 |

The three compressed physical dimensions (proximity, vortex, sync) contribute ~0.40 of floor regardless of proposal. The discrimination figures in this table, including “99% orthogonal” and “11–12% effective new discrimination,” are empirical notes from a private proposal set, not theorems.

**Graceful degradation:** If either neural input is ≤ 0 (the pair is not both strictly positive), the 30.8% neural weight redistributes to the remaining five dimensions proportionally.

### Spectrum Bands

12 bands from UV-C (250nm) to IR-B (2500nm): UV-C, UV-B, UV-A, Violet, Blue, Cyan, Green, Yellow, Orange, Red, IR-A, IR-B. Wave proximity uses 3 active bands (Blue, Green, Red). Vortex alignment uses all 12.

### Neural Quantum Realms

16 virtual spectrum bands from NeuralFusion's 16-dim bottleneck embedding. Sun embedding from `/process-current-sun` (real TF.js autoencoder). Proposal embedding via `textToEmbedding16(proposal)` — character-position FNV hashing producing 12–16 active dims. All 28 total bands (12 physical + 16 neural) participate in wave computations.

### Files

- `mcp/lib/wavePropagation.ts` — Canonical: `computeWaveResonance()`, `computeHybridResonance()`, `computeFullBoxResonance()` (7D), `textToEmbedding16()`, `sentenceToEmbedding16()`. `tdfToEmbedding16` is not exported.
- `mcp/lib/gematriaEngine.ts` — Canonical: `computeGematria()`, `computeGematriaResonance()` (density-normalized), `computeGematriaVortex()`
- `src/lib/wavePropagation.ts` — Frontend mirror
- `mcp/scripts/test-wave-propagation.ts` — A/B test harness

### Known Issues

- waveSynchronization drops to ~0.01 for non-identical proposals — `cos(θ₁−θ₀)` metric may need recalibration (mitigated by calibration exponent 0.35)
- Wave proximity always ~0.99 for governance-scale TDFs (mitigated by 13.2% weight in 7D model, not relying on it for discrimination)
- Thresholds may need further calibration across different solar conditions

## Phase 3 — Trinitarium Moral Overlay (TMO)

**Status:** Production. A separate moral discernment axis that evaluates proposals against virtue and concern patterns, producing a moral score, gematria fusion, and tension label — without mixing into the 7D resonance formula.

### What It Is

The TMO is a deterministic, local, auditable moral alignment layer. It does NOT modify the 7D composite. Instead, it produces an interpretive signal that downstream consumers (UI, 0xRay agents, Temporal Container) can use to filter or flag proposals.

**Key principle:** High 7D + low TMO = "proceed with extreme caution" — productive tension, not a blended score.

### TMO Formula

```
virtueAlignment × 0.35 + harmPotential × 0.25 + intentAlignment × 0.30 + sacredBonus + gematriaBonus − riskPenalty
```

Where:
- **virtueAlignment**: proportion of 9 virtue pillars matched (group-based scoring)
- **harmPotential**: `max(0.05, min(1, 1 − concernScore × 1.5))`, so the value stays in `[0.05, 1]`
- **intentAlignment**: boosted by detected virtues, reduced by detected concerns
- **Negation awareness**: phrases like "protect against", "prevent", "defend from" reduce concern score by 75%

### Tension Labels

Based on TMO score alone (not fusion):
- **Aligned** (≥0.60): moral alignment confirmed
- **Mild** (≥0.40): some moral signal, proceed
- **Significant** (≥0.25): moral concern, downgrade PASS → NEEDS_REVISION
- **Critical** (<0.25): moral violation, force REJECT

### 0xRay Integration

TMO flows through 0xRay governance via `DecisionMatrixInput.moralTension`:
- `Critical` → force REJECT (weight 1.6, confidence 0.92)
- `Significant` → downgrade PASS to NEEDS_REVISION (weight ×0.85)
- `Aligned` → slight confidence boost (+0.03, weight ×1.05)

Audit trail: `GovernanceResult.moralOverride` = `'rejected_critical'` | `'downgraded_significant'` | `'none'`

### Files

- `mcp/lib/trinitariumMoralOverlay.ts` — Canonical: `computeTrinitariumOverlay()`, `computeTrinitariumGematriaFusion()`
- `src/lib/trinitariumMoralOverlay.ts` — Frontend mirror
- `stringray/src/governance/governance-core.ts` — `applyDecisionMatrix()` with moral override
- `stringray/src/integrations/governance/types.ts` — `SolarGovernanceCheckResponse` with TMO fields
- `stringray/src/integrations/governance/governance-client.ts` — Extracts TMO from Dynamo response

## Phase 4 — Temporal Containers + Ambient Field Momentum

**Status:** Deployable. Contract compiles and all 12 Foundry tests pass.

### TemporalContainerRegistry (Solidity)

`contracts/TemporalContainer.sol` — deployable on Base Sepolia or Base mainnet. Stores every governance decision as a permanent, verifiable on-chain record:

| Field | Purpose |
|-------|---------|
| `containerId` | SHA-256 identity |
| `proposalHash` | SHA-256 of the proposal text (`hashProposalText`) |
| `SolarSnapshot` | Timestamp, activity level, NOAA data, solar TDF |
| `ResonanceProfile` | 7D composite + verdict (all 7 dimensions) |
| `MoralOverlay` | TMO score, virtue alignment, moral safety, fusion, tension |
| `previousContainerHash` | Chain link to previous vortex |
| `containerHash` | `sha256(abi.encode(proposalHash, timestamp, resonance7D, gematria, moral, fusion, photonFactorScaled, previousContainerHash))` |
| `source` | `"human" | "agent" | "ambient"` |

**Key features:**
- Chain linking via `previousContainerHash` + `latestContainerHash` — each new container auto-links to the latest
- `getAncestors()` — traverse N steps back in the temporal chain
- `verifyContainer()` — cryptographically verify integrity
- Paginated `listContainers()` + `containerCount()`

### TypeScript Mirror

`mcp/lib/containerDigest.ts` is the one digest implementation. `mcp/lib/temporalContainer.ts` and `src/lib/temporalContainer.ts` both call it, and the bytes match `TemporalContainerRegistry.computeContainerHash` on a registry that recomputes the digest. A record minted before the link was committed is still SHA-256 of the old JSON object, and `verifyContainerRecord` accepts that digest as scheme `legacy`.

On-chain persist reads `latestContainerHash` from the registry and commits the new digest to that head. A container that was saved only in Redis does not move the on-chain head. The legacy registry at `0xCB418F081D4fDAD6B2b17027294865B26cb26855` was deployed without `_photonOverlay` on `storeContainer` and without `PHOTON_FACTOR_SCALED`, so newer calldata (a different function selector) reverts there. It was replaced on 2026-12-02 by the registry at `0xd078f53e5EE578CE1c2Bc04209a6d29448358f91` (see Contracts above), which has the chained `storeContainer` and checks the hash on chain. The legacy registry stays as read-only history.

- `governanceToContainer()` — converts `EnhancedGovernanceDecision` into `ContainerVortex`
- `containerToContractParams()` — formats container for on-chain submission
- `determineSource()` — extracts source from structured proposals

### persistToChain Flag

`POST /govern_with_solar` now accepts `persistToChain: true`. When set:
1. Governance decision computed normally
2. Formatted into a `ContainerVortex` via `governanceToContainer()`
3. Stored in in-memory container store (on-chain integration via ethers/viem is next)
4. Response includes `temporalContainer.containerId`, `containerHash`, `source`, `timestamp`

### Container Endpoints

- `GET /containers?offset=0&limit=50` — paginated list of all stored containers
- `GET /containers/:id` — single container by ID

### Ambient Field Momentum

`mcp/lib/ambientField.ts` now tracks field momentum — the seed for Level 3+ self-cascading:

```
FieldMomentum = meanResonance × 0.5 + meanMoralScore × 0.3 + density × 0.2
```

- `recentVortexDensity`: number of vortices in last hour
- `meanResonance`: rolling average of recent 7D composites
- `meanMoralScore`: rolling average of recent TMO scores
- `momentum`: composite metric driving interval adjustment

The daemon self-adjusts its sampling interval:
- storm activity → 2 min
- active activity, or momentum > 0.7 → 4 min
- moderate activity, or momentum > 0.5 → 6 min
- otherwise → 12 min

Momentum then shortens that base by up to 40%, and the result is never below 1 min.

`GET /ambient/status` — exposes `isRunning`, `totalVortices`, `momentum`

### The Cascade Seed

The momentum metric is the first feedback loop: higher resonance + higher moral alignment → denser sampling → richer temporal fabric → better detection. This is Level 1.5 of the 6-level cascade:

- **Level 0** (Reactive): human/agent submits proposal → engine responds
- **Level 1** (Ambient): daemon samples solar state → creates vortices
- **Level 1.5** (Self-adjusting): field momentum drives sampling rate
- **Level 2** (Containers): on-chain persistence → permanent memory (deployable, needs deployment)
- **Level 3** (Manifold): queryable field F(t) → 7D vector, interpolation, similarity search
- **Level 4** (Self-cascading): field influences its own sampling focus
- **Level 5** (Synchronicity): emergent surfacing of meaningful coincidences

## Relationship to the Blurrn Quantum Codex

The Codex (v4.5→v4.7) is the cosmological foundation — it defines TLM (L=3, φ=5/3). This markdown file cannot import the TypeScript constants module, temporal displacement theory, and the broader "light flows time" framework. Dynamo extracts one concept — the Temporal Displacement Factor — and operationalizes it into a working governance system.

| Codex Concept | Dynamo Implementation |
|---------------|----------------------|
| Temporal Displacement Factor | Real Codex formula: `tPTT × TAU × (1/BHS)` with 6-parameter mapping layer |
| 4D resonance (hammer) | Proximity, phase, vortex, sync (deterministic, 5D with spectralQuality) |
| 7D Full Box | 4 physical wave dims + 2 neural dims + 1 numerological dim (gematria 12%) |
| Spectral quality (5D) | NeuralFusion spectral reconstruction |
| Cascade cross-correlation | Signal timing (leading/trailing/synced) |
| Adaptive thresholds | Solar activity modulation |

The core Codex TDF formula — `tPTT × TAU × (1/BlackHole_Seq)` — is now **fully implemented** in Dynamo via a mapping layer that derives `T_c`, `P_s`, `E_t`, `delta_t`, `voids`, and `bhs_n` from proposal text and NOAA solar data. The previous FNV-1a hash has been replaced. The remaining Codex formulas (S_L, PTT, E_t_growth) remain theoretical inspiration.

## Deploy

```bash
# Backend
cd mcp && railway up

# Frontend
vercel --prod

# Docs
cd documentation && vercel --prod
```

## The Story So Far

Dynamo started as a theoretical temporal physics experiment and evolved into a production AI governance layer. Along the way:

- Cascade sync bug diagnosed and fixed (deltaDiff replaced cascade-index lag)
- Redis-backed durable history added
- Docusaurus documentation site built and deployed
- 0xRay (formerly StringRay) integration audited and corrected
- Adaptive thresholds calibrated to NOAA solar activity levels
- Frontend UI rebuilt with 3-column resonance breakdown + sparkline
- Deployed to Railway + Vercel with three sync'd endpoints
- Real Codex TDF formula implemented — `tPTT × TAU × (1/BHS)` with mapping layer replaces FNV-1a hash
- Phase 2 wave propagation prototype built — `wave()` function ported from temporalCalculator.ts, A/B wired into governance responses
- Hybrid resonance model deployed — replaces dead `vortexAlignment` (0% spread, always ~1.0) with calibrated wave vortex (28.7% spread). 71% win rate on 35 real proposals vs current model
- Neural Quantum Realms integrated — 16-dim TF.js embedding as virtual spectrum bands inside the temporal box. Proposal embedding upgraded from TDF-derived base-1000 (3/16 varying dims) → prime-modulo (16/16 dense) → text-based FNV hashing (12–16/16 semantic). 28 total bands (12 physical + 16 neural). Neural proximity uses per-dim MSE with 5× decay. Neural vortex uses cosine similarity of raw embedding vectors. One-step `/govern_with_solar` auto-fetches sun embedding.
- **7D Full Box model** — replaces 6D with 7 dimensions including gematria resonance (12%). Gematria is 99% orthogonal to 6D (r=0.080). 83-proposal gambit validated across 6 categories. Thresholds shared with 6D.
- Gematria engine with density normalization and DR distance smoothing.
- TemporalContainer contract updated to 7D/gematria schema.
- Codex v5.1 spec written.

The biggest milestone: the Codex TDF formula (`tPTT × TAU × 1/BHS`) is now the production formula — replacing the original FNV-1a hash with the real temporal physics. The mapping layer bridges Codex parameters and NOAA solar data, making Dynamo the first system to operationalize the Blurrn formula against live satellite feeds.

The Codex lives on as the deep foundation. Dynamo is what it became when the theory met real-world data — a solar-aligned wave resonance engine that answers proposals with the Sun's current state.

**Codex version lineage:** v4.5 (Trinitarium) → v4.6 (TDF breakthrough) → v4.7 (CTI) → v4.8 (Isotopic Temporal Vortex) → v4.9 (6D + NQR, production) → v5.0 (Temporal Displacement Field, draft spec) → v5.1 (7D + numerological axis) → v5.2 (Trinitarium Moral Overlay + 0xRay integration + Temporal Containers + Field Momentum, current)

### v5.2 Complete Feature Set

1. **TMO** — Trinitarium Moral Overlay with negation-aware scoring, group-based virtue/concern detection, tension labels
2. **0xRay integration** — moral override pipeline (Critical→REJECT, Significant→downgrade, Aligned→boost)
3. **UI chips** — solar activity emojis, moral tension color badges, ambient waypoints with Radix Tooltips
4. **Temporal Container contract** — v5.2 schema with TMO fields, chain linking via `previousContainerHash`, source tracking, `getAncestors()`
5. **12 Foundry tests** — all passing, covering chain linking, moral overlay, source types, 7D fields
6. **`persistToChain` flag** — `/govern_with_solar` creates permanent containers
7. **`/containers` endpoint** — paginated container store with detail lookup
8. **Ambient field momentum** — self-cascading feedback loop: `FieldMomentum = resonance×0.5 + moral×0.3 + density×0.2`, driving automatic interval adjustment (2–12 min before the momentum shortening, floored at 1 min)
9. **`/ambient/status` endpoint** — exposes daemon state, vortex count, momentum
10. **Self-adjusting sampling** — momentum + solar activity combine to shorten interval automatically
11. **Codex v5.1 and v5.2 specs** — published to `docs/blurrn-codex/` and linked in Docusaurus
12. **Docusaurus docs updated** — v5.1/v5.2 entries on codex page, deployed to dynamo-docs.vercel.app

### Next Steps

1. **Deploy TemporalContainer to Base Sepolia** — requires wallet with testnet ETH and env vars
2. **Wire ethers/viem into MCP** — `persistToChain: true` should actually call `storeContainer()` on-chain
3. **Momentum-triggered persistence** — ambient daemon auto-persists when momentum crosses threshold
4. **Structured Derivative Proposals as primary input** — `stateDelta` enables "memory of change"
5. **Temporal Manifold spec** — interpolation + similarity search for Level 3
6. **Input validation** — empty `{}` returns 400 with descriptive error

---

**Docusaurus documentation site:** [dynamo-docs.vercel.app](https://dynamo-docs.vercel.app) — user-friendly guides, API reference, and architecture overview
