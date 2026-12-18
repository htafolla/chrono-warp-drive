---
description: >-
  Use Dynamo to get AI-powered governance verdicts on proposals, informed by
  real-time solar activity, neural resonance analysis, Kuramoto coupling,
  and temporal vortex anchoring. Includes 20 MCP tools and VortexToken NFT
  minting on Base.
---

# Dynamo Governance

Use Dynamo to get AI-powered governance verdicts on proposals, informed by real-time solar activity, neural resonance analysis, and temporal field computation.

## `source` — All Callers Must Identify Themselves

Every proposal submitted to Dynamo governance must declare its origin. Set `source` to one of:

| Source | When to Use |
|--------|-------------|
| `"human"` | A person submitted this proposal |
| `"agent"` | An AI agent submitted this proposal (always declare `"agent"` — never default to `"human"`) |
| `"ambient"` | The temporal field generated this autonomously |
| `"system"` | Infrastructure or governance system submitted this |

**Agents must set `structuredProposal.source` to `"agent"`.** Proposals without a source will be rejected with a 400 error.

## Tools

### `governance`
Analyze a proposal and return a verdict (PASS / NEEDS_REVISION / FAIL) with resonance scores.

```json
{
  "proposalId": "ui-1712345678",
  "proposalText": "Should we deploy to production?",
  "agentReviews": ["UI submission"],
  "source": "human"
}
```

### `witness_with_solar` (primary)

Non-gating Ed25519 witness of a canonical action against one NOAA telemetry window. This is the solar endpoint to use. It does not issue a PASS / NEEDS_REVISION / REJECT verdict.

- `POST /witness_with_solar`
- Keys: `GET /.well-known/witness-keys.json`
- Check: `POST /verify` with `{ receipt, signature }`
- `persistToChain` records the receipt for 0.01 USDC and is not gated by a solar band

### `govern_with_solar` (deprecated)

**Deprecated — use `witness_with_solar`.** The tool and `POST /govern_with_solar` stay live. Schema and verdict behavior are unchanged. The MCP description is marked `[DEPRECATED — use witness_with_solar]`. HTTP responses send `Deprecation: true` and `Link: </witness_with_solar>; rel="successor-version"`.

Same as `governance`, but includes solar activity modulation (TDF, Kp index, x-ray flux) for solar-aware verdicts.

**Simple (string proposal, implicitly human):**
```json
{
  "proposal": "Should we deploy to production?",
  "baseVoteWeight": 1,
  "sharePublicly": true,
  "persistToChain": false
}
```

**Persist a PASS citation (factory-parity step 4).** Groover `mint_suit` needs `temporalContainer.containerId`. The Groover registry does not publish a verify API for an apiKey or a DID-signed request, so set `persistToChain: true` and either:

- `Authorization: Bearer <MCP_WRITE_API_KEY>` (operator), or
- an x402 v2 **exact** payment on Base: `PAYMENT-SIGNATURE` header, or `x402Payment` on the MCP tool. Network `eip155:8453`, asset Base USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`, amount `10000` (0.01 USDC, the cap), payTo `0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43`, EIP-3009 `transferWithAuthorization` (domain name `USD Coin`, version `2`). Settlement uses `X402_FACILITATOR_URL`.

REJECT does not persist and is not charged. Cooldown, replay, and the vortex signing key stay as they are. No bearer and no payment, or a payment that fails verification, is **402 Payment Required** (`PAYMENT-REQUIRED` header, x402 v2 `accepts`). An invalid operator bearer is **401**. A low deployer gas balance is **503** and is checked before settle. If settle succeeded and the chain write failed, the **502** body is `{ "error", "settleTransaction" }`. Finish it with the same proposal plus `paymentId` and `payer`. A settle tx hash alone is refused. The operator can seed one lost record at `POST /govern_with_solar/paid-unfulfilled`.

**Structured (must include `source`):**
```json
{
  "structuredProposal": {
    "summary": "Should we deploy to production?",
    "source": "agent",
    "intent": "Release v3.2 to mainnet",
    "tags": ["deploy", "mainnet"]
  },
  "baseVoteWeight": 1,
  "sharePublicly": true
}
```

### Vortex (container + minting)
- `vortex.info` — total supply, donations, treasury
- `vortex.container` — single container status + on-chain data by containerId
- `vortex.statuses` — batch claimed/unclaimed for all containers
- `vortex.mint` — mint a container as a VortexToken on Base
- `vortex.persist` — save an offchain container to the on-chain registry

## Concepts

| Concept | Description |
|---------|-------------|
| **Isotope** | A temporal signal emitted by a proposal, carrying its semantic fingerprint |
| **TDF** | Temporal Displacement Factor — how far the proposal shifts from baseline |
| **Kuramoto Coupling** | Synchronization of oscillators representing different resonance dimensions |
| **Wave Propagation** | How the proposal's signal propagates through the temporal field |
| **Verdict** | PASS, NEEDS_REVISION, or FAIL based on resonance + moral alignment |
| **7D Resonance** | 7 dimensions of temporal resonance (wave proximity, phase alignment, calibrated vortex, etc.) |
| **TMO** | Trinitarium Moral Overlay — virtue, safety, intent, fusion alignment |
| **VortexToken** | ERC-721 token minted on Base representing an anchored container |
| **Celestial/Resonant/Unstable/Dissonant** | Rarity tiers based on composite score thresholds |
