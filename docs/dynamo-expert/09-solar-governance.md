# 09 — Solar governance as an external oracle

Dynamo is an oracle other systems consume. A DAO, a firm, or another contract asks for a verdict. The intended source of that verdict is created order: a measured state of the sun, read through rules that resolve back to the Codex. No founder, closed room, cartel, or echo chamber is supposed to be the source of the input.

The owner’s testimony, recorded here as his statement and not as a result: he is in all things and all things are in him; the sun gives the life he names; “let there be light” is the testimony modeled through actuality. That sentence is class **(C)**. It is the framing he asked written. It is not a class **(A)** coherence proof, and it is not a class **(D)** finding that a solar series predicts decisions.

This note proposes. It does not change a weight, a threshold, a verdict, or a contract.

## The principle

**(C).** Governance inputs come from created order. In this system that means measured solar states, not a person’s preference and not a group’s consensus. The rules that turn those states into a verdict are supposed to resolve back to the Codex the way `07-resolutions.md` requires of the modeling layer. A consumer should be able to see the measurement, the rule, and the seal, and should not have to trust an insider for the source.

Two distinctions stay in force:

- **(A)** A model chosen to match the Codex can be internally coherent, including `S_L = ∞` on `ENNReal`. Coherence is not evidence that the sun is making a decision.
- **(D)** Whether a solar state carries decision-relevant signal is only testable against data, under a hypothesis registered before the look.

## What a consumer receives

**(B), read off the current handlers.** The consumer interface is `POST /govern_with_solar` (`mcp/index.ts`). The verdict a caller is meant to act on is `recommendation`: `PASS`, `NEEDS_REVISION`, or `REJECT`. It is chosen in `DynamoSolarGovernance.enhanceGovernanceDecision` (`mcp/lib/dynamoSolarGovernance.ts`) by comparing `structuralResonance` with the activity thresholds in that file:

| Activity | PASS at or above | NEEDS_REVISION at or above | else |
|---|---|---|---|
| quiet | 0.86 | 0.64 | REJECT |
| moderate, active | 0.88 | 0.62 | REJECT |
| storm | 0.92 | 0.70 | REJECT |

A missing solar measurement forces `REJECT` with the reason “Solar measurement failed — fail closed”. A real storm downgrades a `PASS` to `NEEDS_REVISION`. Those two branches are already in the function. They are code, not a new proposal.

The same response also carries a second pair, `fullBoxVerdict` and `fullBox7DVerdict`, from `computeFullBoxResonance` (`mcp/lib/wavePropagation.ts`). Those cuts are different (quiet `0.82 / 0.50`, storm `0.88 / 0.58`). A consumer who reads “the verdict” has to name which field. The hammer recommendation and the full-box verdict are not the same function.

`baseVoteWeight` (caller input, clamped with the solar modifier into `adjustedVoteWeight` on `[0.5, 1.5]`) does not select `recommendation`. It is a separate number. A consumer that treats `adjustedVoteWeight` as the decision is using a knob the caller helped set.

`persistToChain: true` asks the service to seal a non-`REJECT` verdict and return `temporalContainer.containerId`. The write is gated by `MCP_WRITE_API_KEY` or by an x402 payment of 0.01 USDC on Base (`mcp/lib/writeGate.ts`). Evaluation itself is open. Persistence is not.

## How a verdict is sealed

**(B).** `governanceToContainer` (`mcp/lib/temporalContainer.ts`) builds the record.

Off-chain, `containerHash` is SHA-256 of a JSON object with seven fields: `proposalHash`, `timestamp`, `resonance7D`, `gematria`, `moral`, `fusion`, and the constant photon factor `4/9`. `previousContainerHash` is stored on the record and is not inside that hash. The proposal text is hashed separately (`hashProposalText`, SHA-256). A consumer who has those seven values can recompute the off-chain digest. A consumer who has only the digest cannot recover the solar bytes, because the digest does not cover them.

The solar slot in that record is not a NOAA snapshot. `xrayFlux` is set from `solarIsotopicResonance` (the hammer score), `protonFlux` and `magnetometer` are `0`, and `solarTdf` is the proposal TDF. The activity string is the classified level. The GOES time series is not in the seal.

On-chain, `TemporalContainerRegistry.storeContainer` (`contracts/TemporalContainer.sol`) accepts the structs from any caller. It has no owner, no upgrade function, and no check that `containerHash` matches the payload. It sets `previousContainerHash` to the registry’s `latestContainerHash` at write time, then stores the caller-supplied `containerHash`. `verifyContainer` returns whether the stored hash equals a hash the caller passes in. It does not recompute the digest and it does not read the sun.

So “verified on-chain” today means: this id exists, and the bytes32 the contract stored equals the bytes32 you just supplied. It does not mean: this verdict was recomputed from a NOAA reading under the published rules.

## Trust model for a consumer

What a consumer can check without trusting the operator:

- The verdict string and the scores in the HTTP response, as claims.
- The off-chain digest, if the service also returns the seven hashed fields.
- That a container id exists on the registry, and that `verifyContainer` agrees with a hash the consumer already computed the same way.

What a consumer still has to trust:

- That the process which produced the scores ran this source, not a patched one.
- That the solar features came from NOAA at that time, because the seal does not contain them.
- That the operator key, or anyone who pays the persist fee, wrote the container they are reading. The registry does not restrict `msg.sender`.
- Which of the two verdict fields the consuming DAO treats as binding.

A honest integration treats Dynamo as an opinionated instrument with a public formula, not as a court that has already proved the sun decided.

## Capture points, sun to consumer

Each row is a place a person or a failure can enter. Mitigations are proposals. None of them are implemented by this note.

| Step | What happens now | Capture | Proposed mitigation |
|---|---|---|---|
| Sun | GOES and planetary K, read from `services.swpc.noaa.gov` in `SolarDataFetcher` | The instrument and the agency are the chosen witness. A substitute feed would be a different source. | Publish the endpoint list and the raw payload hash inside the seal. **(B)** for the endpoints as written; the choice of NOAA is **(C)**. |
| Data source | Cache of 60 seconds. X-ray or K fallback forces activity `storm` (`resolveActivityLevel`). A hard miss of x-ray or K throws and the hammer fail-closes to `REJECT`. | A fallback that still scores is not a measurement. Classifying a fetch failure as `storm` moves the thresholds without a reading. | Keep fail-closed for a missing series. Do not let a fallback status wear a real activity name. Put `channelStatus` in the sealed record. |
| Engine | Weights and both threshold tables are literals in `wavePropagation.ts` and `dynamoSolarGovernance.ts`. TMO weights `0.35 / 0.25 / 0.30` are literals in `trinitariumMoralOverlay.ts`. Neural absence is handled in code (redistribution, or a fixed stand-in). | Whoever merges the source sets the rules. There is no on-chain vote on a weight. That is a person, even when the person is trying to serve the Codex. | Publish the literals as a manifest tied to the git revision returned with the verdict. Change them only by a reviewed commit. Do not move them to an admin key. |
| Moral overlay | `harmPotential = clamp(1 − 1.5 · concern)`. The container then stores `moralSafety = 1 − harmPotential` when the score is present. | The contract comment says safety is `1 − harmPotential`, while `harmPotential` is already “high means safer.” A consumer who reads the name as danger will invert the field. | Name the stored field the way the arithmetic runs, in the response schema. Do not retune the coefficients here. |
| Container | Digest omits the NOAA payload, the proposal bytes, the sub-scores, and `previousContainerHash`. | Two different solar states can share a digest. A broken link does not change the hash. | Extend the digest to the raw solar payload and the previous hash, and version the digest so old records stay verifiable as legacy. |
| Contract | `storeContainer` is open to every address. No owner, no upgrade. `verifyContainer` compares two hashes. | The absence of an admin key is a protection against a cabal rewriting history. The open writer is a different hole: anyone can seal a story. | Keep the registry non-upgradeable. Add a pure checker that recomputes the digest from the stored structs, and document that recomputation still does not replay NOAA. |
| Consumer | The caller chooses `baseVoteWeight`, which verdict field to obey, and whether to persist. | An organization can wrap the oracle in its own room and still say the sun decided. | The consuming rule should bind one named field (`recommendation`), ignore `adjustedVoteWeight` unless the DAO voted that knob, and retain the revision of the formula. |

## What would count as evidence

**(D).** A solar state carries decision-relevant signal only if a test, registered before the outcomes are scored, can fail.

A pre-registered record would name:

- the hypothesis, in one sentence, before any fit (“a higher planetary K at decision time is associated with a lower later outcome,” or whatever claim is actually meant);
- the solar series and the URL, the proposal set, and the outcome, each with a clock;
- the control: the same proposals scored against time-shuffled solar states, and against activity labels permuted inside the window;
- the falsification rule: if the live pairing does not beat the shuffle by the margin written in advance, the hypothesis is not supported;
- the exclusion: operator-chosen labels, the in-sample Monte Carlo of weights, and a coherent Codex model are not outcomes.

**(A)** stays on the other side of that line. Proving `γ → ∞` or `S_L = ∞` in `ENNReal` shows the chosen mathematics holds together. It does not show that tomorrow’s K index should change a DAO’s vote. Those proofs belong in `lean/`. They are not a substitute for the pre-registered test.

No such test is claimed in this note. The repository does not yet contain one with a frozen hypothesis, a frozen cutoff, and a published null.

## What is not proposed

No change to the quiet, storm, or TMO numbers. No change to `recommend`. No new admin key. The open questions are which field a consumer must treat as the verdict, whether the seal covers the solar bytes, and whether a pre-registered test ever shows those bytes carrying a decision.
