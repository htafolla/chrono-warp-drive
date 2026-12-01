# Dynamo core, in Lean 4

A self-contained Lean 4 development of the mathematics actually implemented by Dynamo's core engine. The models follow the TypeScript and the container contract. Where a property that the comments suggest turned out not to hold, the development proves the counter-statement instead of weakening the model.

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

**SHA-256 is a perfect hash.** `Digest` is an inductive type. `implHash` and `specHash` are injective because different payloads are different constructors. The proofs use injectivity and nothing else about SHA-256. A collision on the JSON encoding of a payload would be an assumption failure of this model, not a theorem.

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
| `Dynamo.HashChain.implHash`, `verifyContainer`, `storeContainer`, `getAncestors` | `governanceToContainer` in `src/lib/temporalContainer.ts`; `storeContainer`, `verifyContainer`, `getAncestors` in `contracts/TemporalContainer.sol` |

## Doc claims

`Dynamo/CodexClaims.lean` checks the formulas that have a precise meaning.

Proved as stated, or as the exact form of a printed approximation:

- `DD_pp = (π/2) / (L · φ) = π/10` when `L = 3` and `φ = 5/3`. The two codex writings, `(π/2)/(Lφ)` and `(π/4 − (−π/4))/(Lφ)`, are the same expression.
- Field-momentum weights `1/2 + 3/10 + 1/5 = 1`, and the score stays in `[0, 1]` when resonance, moral score, and the capped density are in `[0, 1]`.
- The three TMO axis weights sum to `9/10`. The implemented score is then clamped to `[0.08, 0.98]`.
- Tension labels partition the score at `0.60`, `0.40`, and `0.25`, matching the current-state note and `computeTrinitariumGematriaFusion`.

Proved false, or proved to be a different number from the one printed:

- The three-place decimal the codex prints for φ is not `5/3`. The difference is `1/1500`.
- `DD_pp ≈ 0.314` is not exact: `π/10 ≠ 0.314`.
- `P_s ≈ 5.301` is not `50/(3π)`, which is `φ / DD_pp` for absorption 1.
- The alternate wave-harmony formula `(7.80759 + W + H)(W + H)` is not `(L + φ + π)(W + H)`. At `W = 1`, `H = 0` the alternate is larger.
- The current-state note says a missing neural embedding redistributes `30.8%` inside the 7D score. `Dynamo.Weights.sevenD_quiet_cannot_pass` shows the 7D sum does not do that: with neural inputs at 0 the score stays below the quiet pass line. The redistribution is the six-term branch.
- The same note's phase-alignment cell, `1 − |proposalCoherence − sunCoherence|`, is not the implementation. `phaseAlignment` is the clamped Kuramoto order parameter (`Dynamo.Kuramoto.phaseAlignment`).
- `proposalHash` is described as keccak256. `hashProposalText` is SHA-256 of the proposal text.
- Ambient intervals are described as 10, 15, 5, and 20 minutes. `ambientField.ts` uses 4, 6, 2, and 12 minutes.
- Unclamped harm `1 − 1.5 · concern` is negative at concern `1`. The code floors it at `0.05`.

Not given a formal meaning, because the text does not fix one:

- `S_L = ∞`, and every formula that adds or divides by `C_TLM = ∞` or `F_∞` (`LTP`, `SUF`, `LEO`, `DHQ`).
- `⊕` applied to real TDF values, including `CTI = (TDF × cascade_index) ⊕ (τ × φ^n)`.
- Empirical fit numbers that come from a private proposal set (`r = 0.080`, “99% orthogonal”, spreads, win rates).
- Learned neural embeddings, “light flows time”, and the rest of the temple narrative.
- The printed CTI band `0.8 < CTI < 1` as a theorem. There is no definition of `CTI` on which it could be proved.

The division-by-zero guard, the negative sync-efficiency value, the fingerprint collision at the top of a bin, and the clock inside proposal parameters are recorded in the sections above. This change does not alter those functions.

## What is proved

**Fingerprint (`computeFullTDF`).** The round-and-mod fingerprint is an integer in `0 .. 10^8 - 1`. Adding an integer number of billions to the raw TDF does not change it: only the fractional part of `rawTdf / 1e9` matters, so the map is a pure function of its input. The resulting TDF lies in `[5.781e12, 5.781e12 + 99999999]` and is strictly below `2^53`. For a nonnegative raw value the cascade index `floor((tdf % 10^6) / 10000) % 100` is below 100. `tPTT` is positive when every argument is positive.

**Black-hole sequence, over the reals.** For a positive rational void count and a natural exponent, `(3 · voids · (5/3)^n) mod π` lies in `[0, π)` and is not zero, because a positive rational is not an integer multiple of `π`. Proposal voids are fixed at 7, so this covers every proposal exponent.

**Kuramoto.** `mod2pi` lands in `[0, 2π)`, and it is the identity on that interval, so an initial phase built from a turn in `[0, 1)` is `2π` times that turn. The order parameter is the modulus of the mean of `e^{iθ}`, which equals the square root of summed cosines and sines written in `orderParameter`, and it lies in `[0, 1]` whenever there is at least one oscillator. Clamping it with `max(0.15, min(0.99, ·))` therefore lands in `[0.15, 0.99]`. Each `kuramotoStep` moves a frequency by at most `K = 1/2`, for every phase offset, so the bound does not depend on push versus pull, on the isotope, or on the fractal toggle. After the 20 simulated steps the frequency has drifted by at most 10. Every step wraps the phase, so phases stay in `[0, 2π)`. The coupling of oscillators 0 and 1 is symmetric: swapping the proposal turn with the solar turn swaps those two oscillators through one step. The pairwise residual is `sin(δ+φ) + sin(-δ+φ) = 2 sin φ cos δ`.

**Weights and verdicts.** The six neural-available weights sum to 1, and so does the seven-dimensional weight vector (`0.88` times the six weights, plus gematria `0.12`). With coordinates in `[0, 1]` the weighted sums lie in `[0, 1]`, and the clamp used by the composite sends every score into `[0.15, 0.98]`. The verdict is monotone in the score when the weak threshold is at most the strong threshold. Redistributing the neural weight onto the four physical weights (the `fullBox4DComposite` branch) still sums to 1, and an all-ones physical vector still passes the quiet threshold.

**Gematria.** The digital root is `1 + (n - 1) mod 9` for `n > 0`, so it lies in `1..9` and is congruent to `n` modulo 9. Non-letters do not contribute to the English-ordinal sum. `'A'` and `'a'` contribute the same ordinal. The resonance clamp lands in `[0.15, 0.98]`.

**Hash link.** `implHash` is the chained digest: payload and previous digest. Changing the head payload makes every recomputed digest from that record through the tip differ (`tamper_breaks_suffix`). `verifyContainer` compares the expected digest with that recomputation. The legacy JSON digest still ignores the link, and a later legacy digest can stay valid after an earlier payload edit. The ancestor walk follows `Digest.linked`; the old loop that repeated one hash does not.

## Findings

These are proved, not just observed.

- **Legacy containers are not a hash chain.** Records minted before this change use SHA-256 of a JSON object that omits `previousContainerHash`. `verifyContainerRecord` still accepts that digest and labels it `legacy`. A new record uses `chainedContainerHash`, and `tamper_breaks_suffix` is the property of that digest. On-chain, `verifyContainer` recomputes the chained digest, and `getAncestors` follows `_previousOfHash`. Containers already stored by the previous bytecode stay on that deployment; this contract does not rewrite them.
- **`computeFullTDF` has no zero-divisor guard.** `computeTDF` returns 0 when the black-hole sequence is 0 and then clamps to `±10^15`. `computeFullTDF` divides directly. The real-valued sequence is nonzero for positive voids; a binary64 remainder can still be zero.
- **The fingerprint is not injective on fractional parts.** A fraction at least `1 - 1/2·10^{-8}` rounds to `10^8` and the following `%` collapses it to `0`, the same fingerprint as a zero fraction.
- **Proposal parameters depend on the clock.** `deriveProposalCodexParams` folds `Date.now()` into the FNV input. The strings `"ab0"` and `"ab1"` (text plus two nonces) produce `bhs_n` 4 and 3. `computeFullTDF` itself is pure; this derivation is not a function of the proposal text.
- **Push coupling is not equal-and-opposite.** At equal phases both directed forces are `sin(π/6 + π/4)`, which is positive. The same offset is what `kuramotoStep` adds for `phaseType === "push"`.
- **`calculatePhaseCoherence` is not the order parameter for a single phase.** It returns 0 when fewer than two phases are supplied. One oscillator has order parameter 1. The governance path calls `orderParameter` on three phases and does not use this guard.
- **The 7D composite does not redistribute a missing neural embedding.** With both neural inputs at 0 and every other coordinate in `[0, 1]`, the clamped score is at most `173/250 = 0.692`, which is below the quiet pass threshold `0.82` and below the moderate and storm thresholds. The documented redistribution is the six-term branch, which can still pass.
- **`calSync` is not bounded by 1 for every input.** It exceeds 1 at raw value 2. On `(−∞, 1]` it is at most 1, and the outer `max(0.15, _)` never binds: the inner term is already strictly above `0.15`.
- **`syncEfficiency` can be negative.** The comment on `computeDualBlackHoleSync` describes a value in `[0, 1]`. The formula only caps the top at 1. A gap of 4, which fits under the modulus `π · 5/3`, gives a negative result.
- **Density "similarity" is not bounded below by 0.** English-ordinal densities 26 and 1 (a single `z` against a single `a`) give a negative term, and the clamped resonance of that pair sits on the floor `0.15`.

## Left for later

- A proof that binary64 evaluation of `blackHoleSequence` stays off zero, or an explicit interval bound between the float and the real value.
- The SHA-256 compression function, as opposed to injectivity of an abstract digest.
- Carrying the proposal/sun symmetry from one step to all 20 steps. One step commutes with the swap; the iteration is the same function, but the development stops at one step.
- The wave-proximity `exp(−mse)` term and the neural embedding hash. They sit on top of the pieces proved here.
- Repairing `getAncestors`, the missing 7D redistribution, and the content hash so that it commits to the previous digest. Those are code changes; this development does not make them.

## CI

`.github/workflows/ci.yml` builds this package on every push and pull request. The job is not a dependency of `deploy`. The version bump still runs only on `main`, only after the Node `build` job, and only through `bin/version-manager.mjs --from-commit`.
