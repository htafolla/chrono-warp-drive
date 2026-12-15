# Dynamo core, in Lean 4

This folder is a parallel checker. The Blurrn Quantum Codex, `docs/identity.md`, and `documentation/docs/formal-proofs.md` remain the theory, in their own words. Lean models the mathematics the engine actually runs, and [RECONCILIATION.md](RECONCILIATION.md) records, claim by claim, where that model agrees, where it uses a more exact form, where it has not formalized the statement, and where it found a counterexample. A gap there is a statement about the checker. It does not replace the Codex.

The development itself is a self-contained Lean 4 package for the engine's core arithmetic and the container digest. The models follow the TypeScript and the container contract. Where a property suggested by a comment does not hold of that model, the development proves the counter-statement instead of weakening the model.

Toolchain: Lean `v4.36.0`, Mathlib `v4.36.0` (see `lean-toolchain` and `lakefile.toml`). Mathlib is used for the real-analytic facts: irrationality of `π`, bounds on `π`, sine and cosine, complex modulus, and real powers. The hash chain, the fingerprint arithmetic, FNV-1a, gematria, and the weight algebra do not need it, but they live in the same package.

## Build

From this directory:

```sh
lake build
```

`lake` reads `lean-toolchain` and fetches that Lean if `elan` is installed. The first build downloads the Mathlib cache. A successful build includes `Dynamo.AxiomAudit`, which rejects any declaration under the `Dynamo` namespace that depends on an axiom other than `propext`, `Classical.choice`, and `Quot.sound`. That rules out `sorry` and `native_decide`.

## Modelling assumptions

Two idealizations are used, and they are not hidden inside the proofs.

**Reals and rationals, not IEEE-754.** JavaScript `number` is binary64. The Lean development uses `Rat` for the decimal literals in the source (`5/3`, `0.865`, `0.15`, `0.175`, …) and `Real` for `π`, `sin`, `cos`, and real powers. Those decimals are not all dyadic, so the binary64 value is the nearest float, not the rational. `Math.sin`, `Math.cos`, `Math.pow`, and `Math.PI` are likewise approximations of the real functions. Integer steps that stay inside the safe range (FNV-1a via `Math.imul`, gematria letter sums, the fingerprint remainder, `5.781e12 + fingerprint`) match the model exactly: every integer below `2^53` is a binary64 value, and `fullTdf_lt_two_pow_53` puts the fingerprint TDF strictly below that line.

**Assumption (A): distinct preimages have distinct digests.** `Digest` is an inductive type. `implHash_injective` is the `Digest.linked` constructor, so it is injective by construction. The payload includes `photonFactorScaled`. This is not a proof that the SHA-256 compression function is injective. A collision on the ABI preimage would be an assumption failure of this model, not a theorem. `legacyHash` drops a per-record `photonFactorScaled` and writes the constant the historical JSON uses.

`mod2pi` is the mathematical remainder in `[0, 2π)`, which is what `p % (2π)` followed by a correction when the remainder is negative computes, again ignoring float rounding.

## Where the definitions live

| Lean | TypeScript / Solidity |
| --- | --- |
| `Dynamo.Fingerprint.tPTT`, `fingerprint`, `fullTdf` | `tPTT`, `computeFullTDF` in `src/lib/vortexMath.ts` |
| `Dynamo.Fingerprint.computeTDF`, `clampTDF` | `computeTDF`, `clampTDF` in `src/lib/temporalDisplacementFactor.ts` |
| `Dynamo.BlackHole.bhs` | `blackHoleSequence` in `src/lib/vortexMath.ts` |
| `Dynamo.BlackHole.syncEfficiency` | `computeDualBlackHoleSync` in `src/lib/temporalDisplacementFactor.ts` |
| `Dynamo.Fnv.fnv1a`, `proposalBhsN`, `proposalPs`, `proposalTc` | `fnvHash`, `deriveProposalCodexParams` in `src/lib/solarGovernanceIntegration.ts` |
| `Dynamo.Kuramoto.mod2pi`, `orderParameter`, `kuramotoDeriv`, `stepState` | `mod2pi`, `orderParameter`, `kuramotoStep`, `runKuramotoCoupling` in `src/lib/kuramotoOscillators.ts` (the same step is `kuramoto` in `src/lib/temporalCalculator.ts`) |
| `Dynamo.Calibration.calSync`, `calVortex`, `waveValue` | `computeCalibratedWaveSync`, `computeCalibratedWaveVortex` in `src/lib/wavePropagation.ts`; `wave` in `src/lib/temporalCalculator.ts` |
| `Dynamo.Weights.dot6`, `dot6Physical`, `dot7`, `verdictOf` | `computeFullBoxResonance` in `src/lib/wavePropagation.ts` |
| `Dynamo.Gematria.digitalRoot`, `eoSum`, `densitySim`, `clampResonance` | `digitalRoot`, `computeGematria`, `computeGematriaResonance` in `src/lib/gematriaEngine.ts` |
| `Dynamo.HashChain.implHash`, `verifyContainer`, `storeContainer`, `getAncestors` | `chainedContainerHash` in `mcp/lib/containerDigest.ts`, called by `governanceToContainer` in both `src/lib/temporalContainer.ts` and `mcp/lib/temporalContainer.ts`; `computeContainerHash`, `storeContainer`, `verifyContainer`, `getAncestors` in `contracts/TemporalContainer.sol` |

## Doc claims

The claim-by-claim reading is [RECONCILIATION.md](RECONCILIATION.md). `Dynamo/CodexClaims.lean` checks the formulas that have a precise real or rational meaning. The Codex files are unchanged.

Proved as stated, or as the exact form of a printed approximation:

- `DD_pp = (π/2) / (L · φ) = π/10` when `L = 3` and `φ = 5/3`. The two codex writings, `(π/2)/(Lφ)` and `(π/4 − (−π/4))/(Lφ)`, are the same expression.
- Field-momentum weights `1/2 + 3/10 + 1/5 = 1`, and the score stays in `[0, 1]` when resonance, moral score, and the capped density are in `[0, 1]`.
- The three TMO axis weights sum to `9/10`. The implemented score is then clamped to `[0.08, 0.98]`.
- Tension labels partition the score at `0.60`, `0.40`, and `0.25`, matching the current-state note and `computeTrinitariumGematriaFusion`.

The Codex still prints its own approximations. Lean proves those approximations are not the exact forms:

- The three-place decimal the Codex prints for φ is not `5/3`. The difference is `1/1500`.
- `π/10` is not `0.314`.
- `50/(3π)` is not the four-decimal photon scale printed beside `P_s`.
- The alternate wave-harmony formula in the Codex is not `(L + φ + π)(W + H)`. At `W = 1`, `H = 0` the alternate is larger.
- Harm is `max(0.05, min(1, 1 − 1.5 · concern))`, which is non-negative (`harmPotential_nonneg`). The unclamped expression is negative at concern 1.

Phase alignment in the current-state note is the clamped Kuramoto order parameter. `proposalHash` is SHA-256. Ambient base intervals are 2, 4, 6, and 12 minutes. If either 7D neural input is ≤ 0, the other five weights are rescaled so they sum to 1.

Given a formal meaning on `ENNReal` in `Dynamo.ExpertProposals`. These are class (A): the carrier was chosen to match the Codex, so the theorems show coherence, not an independent confirmation.

- `⊕` is `max`. `S_L = ∞`. `C_TLM`, `F_∞`, `HS`, and `H` are `∞`. `LTP`, `SUF` (including at distance 0), `LEO`, `DHQ`, and Codex `WSH` are `∞`.
- The CTI numeric pipeline is not that operator. It is bitwise XOR, clamped, and it is not called `⊕`. Neither XOR nor `max` lands in the open interval `(4/5, 1)` under the hypotheses in `xor_misses_band` and `max_misses_band` (class (B)).

Still not a formal confirmation of a measurement:

- Empirical fit numbers that come from a private proposal set (`r = 0.080`, “99% orthogonal”, spreads, win rates).
- Learned neural embeddings, “light flows time”, and the rest of the temple narrative.
- Solar predictiveness of a score. That is class (D). The CTI band `(0.8, 1)` is not in this list: under XOR, and under `max` once an operand is at least 1, the band is empty (class (B)).

`computeFullTDF` now returns 0 when the black-hole sequence is 0. Sync efficiency is clamped to `[0, 1]`. The proposal fingerprint no longer reads the clock. The fingerprint collision at the top of a bin is unchanged.

## What is proved

**Fingerprint (`computeFullTDF`).** The round-and-mod fingerprint is an integer in `0 .. 10^8 - 1`. Adding an integer number of billions to the raw TDF does not change it: only the fractional part of `rawTdf / 1e9` matters, so the map is a pure function of its input. The resulting TDF lies in `[5.781e12, 5.781e12 + 99999999]` and is strictly below `2^53`. For a nonnegative raw value the cascade index `floor((tdf % 10^6) / 10000) % 100` is below 100. `tPTT` is positive when every argument is positive.

**Black-hole sequence, over the reals.** For a positive rational void count and a natural exponent, `(3 · voids · (5/3)^n) mod π` lies in `[0, π)` and is not zero, because a positive rational is not an integer multiple of `π`. Proposal voids are fixed at 7, so this covers every proposal exponent.

**Kuramoto.** `mod2pi` lands in `[0, 2π)`, and it is the identity on that interval, so an initial phase built from a turn in `[0, 1)` is `2π` times that turn. The order parameter is the modulus of the mean of `e^{iθ}`, which equals the square root of summed cosines and sines written in `orderParameter`, and it lies in `[0, 1]` whenever there is at least one oscillator. Clamping it with `max(0.15, min(0.99, ·))` therefore lands in `[0.15, 0.99]`. Each `kuramotoStep` moves a frequency by at most `K = 1/2`, for every phase offset, so the bound does not depend on push versus pull, on the isotope, or on the fractal toggle. After the 20 simulated steps the frequency has drifted by at most 10. Every step wraps the phase, so phases stay in `[0, 2π)`. The coupling of oscillators 0 and 1 is symmetric: swapping the proposal turn with the solar turn swaps those two oscillators through one step. The pairwise residual is `sin(δ+φ) + sin(-δ+φ) = 2 sin φ cos δ`.

**Weights and verdicts.** The six neural-available weights sum to 1, and so does the seven-dimensional weight vector (`0.88` times the six weights, plus gematria `0.12`). With coordinates in `[0, 1]` the weighted sums lie in `[0, 1]`, and the clamp used by the composite sends every score into `[0.15, 0.98]`. The verdict is monotone in the score when the weak threshold is at most the strong threshold. Redistributing the neural weight onto the four physical weights (the `fullBox4DComposite` branch) still sums to 1, and an all-ones physical vector still passes the quiet threshold.

**Gematria.** The digital root is `1 + (n - 1) mod 9` for `n > 0`, so it lies in `1..9` and is congruent to `n` modulo 9. Non-letters do not contribute to the English-ordinal sum. `'A'` and `'a'` contribute the same ordinal. The resonance clamp lands in `[0.15, 0.98]`.

**Hash link.** `implHash` is the chained digest: payload and previous digest. The TypeScript and the contract both compute it as `sha256` of the ABI encoding of proposal hash, timestamp, resonance, gematria, moral score, fusion, the scaled photon factor, and the previous digest. Changing the head payload makes every recomputed digest from that record through the tip differ (`tamper_breaks_suffix`). `verifyContainer` compares the expected digest with that recomputation. The legacy JSON digest still ignores the link, and a later legacy digest can stay valid after an earlier payload edit. The ancestor walk follows `Digest.linked`; the old loop that repeated one hash does not.

## Findings

These are proved, not just observed.

- **Legacy containers are not a hash chain.** Records minted before the link was committed use SHA-256 of a JSON object that omits `previousContainerHash`. `verifyContainerRecord` still accepts that digest and labels it `legacy`. A new record, including one built by `src/lib/temporalContainer.ts`, uses `chainedContainerHash` from `mcp/lib/containerDigest.ts`. `tamper_breaks_suffix` is the property of that digest. On-chain, `verifyContainer` recomputes it, and `getAncestors` follows `_previousOfHash`. Containers already stored by the previous bytecode stay on that deployment; this contract does not rewrite them.
- **`computeFullTDF` guards a zero divisor.** `guardedRawTdf` and `computeTDF` both return 0 when the black-hole sequence is 0 (`guards_agree_at_zero`). A binary64 remainder can still be zero even when the real value is not.
- **The fingerprint is not injective on fractional parts.** A fraction at least `1 - 1/2·10^{-8}` rounds to `10^8` and the following `%` collapses it to `0`, the same fingerprint as a zero fraction.
- **The proposal fingerprint no longer reads the clock.** `deriveProposalCodexParams` hashes the text and the solar x-ray micro-variation. FNV still changes `bhs_n` if a suffix changes (`nonce_changes_bhsN`); that suffix is not a timestamp anymore.
- **Push coupling is not equal-and-opposite.** At equal phases both directed forces are `sin(π/6 + π/4)`, which is positive. The same offset is what `kuramotoStep` adds for `phaseType === "push"`.
- **`calculatePhaseCoherence` is not the order parameter for a single phase.** It returns 0 when fewer than two phases are supplied. One oscillator has order parameter 1. The governance path calls `orderParameter` on three phases and does not use this guard.
- **Neural-absent 7D weights are renormalized.** The unredistributed sum is still at most `173/250` (`dot7_without_neural_le`). The code divides the five surviving weights by that mass. An all-ones vector then scores 1 and passes quiet after the clamp (`sevenD_absent_can_pass`).
- **`calSync` is not bounded by 1 for every input.** It exceeds 1 at raw value 2. On `(−∞, 1]` it is at most 1, and the outer `max(0.15, _)` never binds: the inner term is already strictly above `0.15`.
- **Sync efficiency is clamped to `[0, 1]`.** The unclamped gap term is still negative for a gap of 4 (`syncEfficiency_raw_can_be_negative`). `syncEfficiency` applies `max(0, min(1, ·))`.
- **Density "similarity" is not bounded below by 0.** English-ordinal densities 26 and 1 (a single `z` against a single `a`) give a negative term, and the clamped resonance of that pair sits on the floor `0.15`.

## Left for later

- A proof that binary64 evaluation of `blackHoleSequence` stays off zero, or an explicit interval bound between the float and the real value.
- The SHA-256 compression function, as opposed to injectivity of an abstract digest.
- Carrying the proposal/sun symmetry from one step to all 20 steps. One step commutes with the swap; the iteration is the same function, but the development stops at one step.
- The wave-proximity `exp(−mse)` term and the neural embedding hash. They sit on top of the pieces proved here.
- Interval bounds between the binary64 black-hole remainder and the real value. The zero guard covers an exact zero, not a rounded near-zero.

## Riemann bridge

[`RiemannBridge`](RiemannBridge/README.md) is not this package and does not use Lean `v4.36.0`. It is the limit-frame bridge. The community edition was checked on 15 Dec 2026 in Lean `v4.37.0-rc1`: `lake build Main` finished, and `#print axioms` reported only `propext`, `Classical.choice`, and `Quot.sound`. The original edition was checked from the prebuilt cache on 14 Dec 2026. The receipts are [`RiemannBridge/check/2026-12-15`](RiemannBridge/check/2026-12-15/RECEIPT.md) and [`RiemannBridge/check/original-v4.33.1`](RiemannBridge/check/original-v4.33.1/README.md). The live service does not call it.

## CI

`.github/workflows/ci.yml` builds this package on every push and pull request. The job is not a dependency of `deploy`. The version bump still runs only on `main`, only after the Node `build` job, and only through `bin/version-manager.mjs --from-commit`.
