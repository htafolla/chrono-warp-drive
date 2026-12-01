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

## What is proved

**Fingerprint (`computeFullTDF`).** The round-and-mod fingerprint is an integer in `0 .. 10^8 - 1`. Adding an integer number of billions to the raw TDF does not change it: only the fractional part of `rawTdf / 1e9` matters, so the map is a pure function of its input. The resulting TDF lies in `[5.781e12, 5.781e12 + 99999999]` and is strictly below `2^53`. For a nonnegative raw value the cascade index `floor((tdf % 10^6) / 10000) % 100` is below 100. `tPTT` is positive when every argument is positive.

**Black-hole sequence, over the reals.** For a positive rational void count and a natural exponent, `(3 · voids · (5/3)^n) mod π` lies in `[0, π)` and is not zero, because a positive rational is not an integer multiple of `π`. Proposal voids are fixed at 7, so this covers every proposal exponent.

**Kuramoto.** `mod2pi` lands in `[0, 2π)`, and it is the identity on that interval, so an initial phase built from a turn in `[0, 1)` is `2π` times that turn. The order parameter is the modulus of the mean of `e^{iθ}`, which equals the square root of summed cosines and sines written in `orderParameter`, and it lies in `[0, 1]` whenever there is at least one oscillator. Clamping it with `max(0.15, min(0.99, ·))` therefore lands in `[0.15, 0.99]`. Each `kuramotoStep` moves a frequency by at most `K = 1/2`, for every phase offset, so the bound does not depend on push versus pull, on the isotope, or on the fractal toggle. After the 20 simulated steps the frequency has drifted by at most 10. Every step wraps the phase, so phases stay in `[0, 2π)`. The coupling of oscillators 0 and 1 is symmetric: swapping the proposal turn with the solar turn swaps those two oscillators through one step. The pairwise residual is `sin(δ+φ) + sin(-δ+φ) = 2 sin φ cos δ`.

**Weights and verdicts.** The six neural-available weights sum to 1, and so does the seven-dimensional weight vector (`0.88` times the six weights, plus gematria `0.12`). With coordinates in `[0, 1]` the weighted sums lie in `[0, 1]`, and the clamp used by the composite sends every score into `[0.15, 0.98]`. The verdict is monotone in the score when the weak threshold is at most the strong threshold. Redistributing the neural weight onto the four physical weights (the `fullBox4DComposite` branch) still sums to 1, and an all-ones physical vector still passes the quiet threshold.

**Gematria.** The digital root is `1 + (n - 1) mod 9` for `n > 0`, so it lies in `1..9` and is congruent to `n` modulo 9. Non-letters do not contribute to the English-ordinal sum. `'A'` and `'a'` contribute the same ordinal. The resonance clamp lands in `[0.15, 0.98]`.

**Hash link.** For the implementation hash (payload only): changing a payload makes the stored digest fail the content check; repairing that digest breaks the next record's pointer; two valid chains can differ in the first payload and still share the second record's payload and content digest. `verifyContainer` is equality with a caller-supplied digest and does not read the payload. `storeContainer` really does set the pointer to the previous tip and then advances the tip. For a hash that *does* commit to the previous digest, changing any payload makes every recomputed digest from that record to the end of the chain differ.

## Findings

These are proved, not just observed.

- **The container hash is not a hash chain.** `containerHash` is the hash of `{proposalHash, timestamp, resonance7D, gematria, moral, fusion}`. `previousContainerHash` is stored beside it. Altering an earlier record and repairing its own digest does not change a later record's content hash. The strong suffix property holds for `specHash`, which is not what the code computes.
- **`verifyContainer` does not recompute a digest.** A payload substitution that leaves the stored digest in place still verifies.
- **`getAncestors` does not walk.** The loop copies `previousContainerHash` into every slot. On a chain of three links, asking for two ancestors returns the same hash twice, which is not the real ancestor list.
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
