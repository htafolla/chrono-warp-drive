# 03 — The handwritten proofs

Source: `documentation/docs/formal-proofs.md` (theorems 1–17 and the two closing sections) and `docs/identity.md`. Identity’s sentence “backed by 16 formal theorems” points at theorems 1–16. Theorem 17 is a later “the vortex is data” statement. The six bullets under “We have proven” in `identity.md` are the public summary of those sixteen, not a second list.

These proofs are about the **human-frame engine**: the fingerprint TDF, the 6D weights, the Kuramoto step, the calibration functions. They do not discuss `S_L = ∞`, `C_TLM = ∞`, `F_∞`, or Udification’s `⊕`. That silence is a scope limit. It is not a finding that those sentences are false. Their meaning is in `01b-trinitarium.md`: `⊕` is max on the extended order, and the divine constants are `+∞`.

Definitions the proofs actually use (D1–D6): `L = 3`, `φ = 5/3`, `τ = 865/1000`, `c = 3×10^8`, `K = 1/2`, `N = 3`, `φ_dark = π/6`, `S = 1/10`, `FREQ = 528`. TDF is the engine map `5.781×10^12 + fingerprint(raw/10^9)`. The 6D score is `clamp(Σ w_i x_i, 0.15, 0.98)` with weights `(0.15, 0.20, 0.15, 0.15, 0.175, 0.175)`, or `(0.2375, 0.2875, 0.2375, 0.2375, 0, 0)` when both neural inputs are 0. Proximity is `exp(−(δ/10^6)^2)` with `δ = |(TDF mod 10^6) difference|`.

---

## Theorem 1 — TDF is defined and sits in a printed range

**Statement.** For `E_t > 0`, `δ_t > 0`, and the mapping-layer bounds (`T_c ≥ 0.5`, `P_s ≥ 0.1`, voids in `{3,4,5,6,7}`, `n` in `{2,3,4,5}`), `tPTT` and `rawTDF` are defined, and the produced TDF lies in `[5.781×10^12, 5.782×10^12]`.

**Assumptions.** `φ = 5/3` exactly, so `L · voids · φ^n` is rational. `π` is irrational, so that rational is not an integer multiple of `π`, so the real remainder is not 0. Fingerprint is `round(frac(raw/10^9) · 10^8) mod 10^8`, hence an integer in `0 .. 10^8 − 1`.

**Strong.** The positivity of `tPTT` under positive arguments is immediate. The fingerprint range is immediate, and it implies the produced TDF lies in `[5.781×10^12, 5.781×10^12 + 99999999]`, which is inside the printed interval and does not reach `5.782×10^12`. The irrationality argument that the real black-hole remainder is not zero is the right argument for the reals.

**Gap.** The printed upper end `5.782×10^12` is a loose enclosure, about ten times wider than the fingerprint window. Binary64 can still round a tiny remainder to 0; the real proof does not cover that, and the engine’s zero guard is a separate patch. The corollary (“fingerprints differ whenever the produced TDFs differ by `≥ 10^4`”) is true of the produced values, because those values are the base plus the fingerprint. It is not a probability.

## Theorem 2 — the 6D score is clamped

**Statement.** For `x` in `[0, 1]^6` and weights summing to 1, `clamp(Σ w_i x_i, 0.15, 0.98)` lies in `[0.15, 0.98]`.

**Assumptions.** The six weights sum to 1. Each coordinate is in `[0, 1]`. The clamp is `max(0.15, min(0.98, ·))`.

**Strong.** This is just the clamp. The unclamped sum is in `[0, 1]`, and the clamp cuts that interval to `[0.15, 0.98]`.

**Gap.** The corollary’s “spread of 0.83” is the width of the clamp, not the width of scores the engine actually produces. Calibration and the fingerprint map keep several coordinates in a much smaller band. Boundedness is not discrimination.

## Theorem 3 — 6D falls back to four weights that sum to 1

**Statement.** If both neural inputs are 0, each of the four physical weights gains `0.0875`, and those four sum to 1: `0.2375 + 0.2875 + 0.2375 + 0.2375`.

**Assumptions.** The vacated mass is `2 · 0.175 = 0.35`, split equally, so each physical weight gains `0.35/4 = 0.0875`. The proof text writes `0.175/2`, which is the same number.

**Strong.** The arithmetic is exact. Phase remains the largest of the four.

**Gap.** “Preserves system behavior” is not what was proved. What was proved is that the weights still sum to 1. The live hammer passes neural proximity and vortex as `0.5` when the sun embedding is missing, and `0.5 > 0`, so this branch does not run on that path. The 7D formula is a different weight vector. Theorem 3 does not speak about it. On `main`, 7D never rescales. On the Lean branch the 7D code does rescale when both neural inputs are 0; that edit is not this theorem.

## Theorem 4 — calibration shape

### 4a. `calVortex(x) = max(0.05, x)^(1/4)` is strictly increasing on `[0, 1]`

**Assumptions.** Real fourth root, which is strictly increasing on `(0, ∞)`.

**Strong.** On `[0.05, 1]` the function is `x^(1/4)`, strictly increasing, continuous at `0.05`, and `calVortex(1) = 1`.

**Gap.** The statement says “strictly” on the whole of `[0, 1]`. The proof’s own first case says the function is constant on `[0, 0.05)`. A constant function is not a strict increase. The repaired statement is the one the proof already gives: non-decreasing on `[0, 1]`, strictly increasing on `[0.05, 1]`.

### 4b. `calSync` is strictly increasing on `[0, 1]`

**Assumptions.** `calSync(x) = max(0.15, 0.15 + 0.85 · max(0.01, x)^0.35)`.

**Strong.** For `x ≥ 0.01` the outer `max(0.15, ·)` does not bind, because the inner value is already about `0.188` at `0.01` and increases with `x`. The derivative `0.85 · 0.35 · x^(−0.65)` is positive there.

**Gap.** On `[0, 0.01)` the function is constant. The statement’s “strictly” on the whole interval is false, and the proof says so. Also, nothing in the argument stops the function above 1 when `x > 1`. At `x = 1` the value is exactly 1. At `x = 2` it is greater than 1. The wave path feeds a sync already clamped to `[0.01, 0.99]`, so the engine path stays below 1. The function, unqualified, does not.

### 4c. Both maps send `[0, 1]` into `[0.15, 1]`

**Strong.** `calSync` on `[0, 1]` lands in about `[0.188, 1]`, hence in `(0.15, 1]`. `calVortex` on `[0, 1]` lands in about `[0.473, 1]`.

**Gap.** The `0.15` floor is the composite clamp, not a value `calVortex` attains. The enclosure is true but loose for the vortex map. The proof does not show `calVortex(x) ≥ 0.15` from the formula’s own floor; it shows a minimum near `0.47`, which happens to sit above `0.15`.

## Theorem 5 — Kuramoto

### 5a. `0 ≤ R ≤ 1`

**Statement.** `R = |(1/N) Σ e^{iθ_k}|`.

**Strong.** This is the triangle inequality, or Cauchy–Schwarz, on the average of unit complex numbers. `R = 1` exactly when every phase agrees. `R = 0` is possible: three phases at `120°` have mean zero. The line “`R ≈ 1/√N ≈ 0.577` for random phases” is a scale for the incoherent cloud, not a lower bound. The proof says “approximately” and cites a central-limit heuristic. It does not prove `R ≥ 1/√3`.

### 5b. `R` is within 1% of steady state in at most 15 steps, for every initial condition

**Assumptions named.** `N = 3`, `K = 1/2`, `φ_dark = π/6`, push/pull `±π/4`, `Δt = 0.05`, and the step `dθ_i/dt = ω_i + (K/(N−1)) Σ sin(θ_j − θ_i + φ_dark + φ_pushpull + S · isotope)`.

**What the argument actually does.** It bounds the coupling by `K = 1/2`. It quotes a critical coupling `K_c ≈ 0.42` for a frequency spread of 2 and says `K > K_c`, so the system is “in the synchronized regime.” It then estimates a continuous-time time of about 8 units, which is `8/0.05 = 160` steps, and the proof itself writes “Wait — this analysis is wrong.” The repaired claim is a Monte Carlo of 500 uniform initial phases: mean `R` after 20 steps about `0.892`, minimum `0.587`, and every sample above `0.50`. The “worst-case bound” then says `R ≥ 1/√N` “always holds after the floor clamp,” and that the production minimum observed was `0.587`.

**Gap.** A sample of 500 is not every initial condition. The continuous-time estimate the proof discarded was 160 steps, not 15. The coupling has a constant phase offset, so the equilibrium is a twisted sync, and the Laplacian eigenvalue used (`K · (1 − cos(2π/3))`) is for a different graph than the all-to-all step in the code. The code integrates 20 steps, replaces `ω` with the derivative each step, and then clamps `R` into `[0.15, 0.99]`. The clamp’s floor is `0.15`, which is below `0.577`, so the implementation does not enforce the identity slogan. Identity’s “every time” is stronger than theorem 5b’s sample, and 5b is stronger than its own estimate. The honest residue is: one step changes a frequency by at most `1/2`, and twenty such steps drift a frequency by at most 10. That is a bound. It is not convergence.

## Theorem 6 — proximity

**Statement.** `proximity(δ) = exp(−(δ/10^6)^2)` equals 1 at 0, stays in `(0, 1]`, equals `1/e` at `δ = 10^6`, and is about `exp(−100)` at `δ = 10^7`.

**Strong.** These are properties of the exponential. The half-width `10^6 √(ln 2)` is correct for this Gaussian.

**Gap.** The corollary says a fingerprint difference of `10^7` makes proposals “orthogonal.” Produced TDFs differ by at most `10^8 − 1` in the fingerprint, and the proximity the hammer uses is the difference of `TDF mod 10^6`, which is at most `999999`. So `δ` never reaches `10^7` on the produced-TDF path. The interesting regime is `δ ≤ 10^6`, where proximity runs from 1 down to about `0.368`. The proof is right about the function and easy to over-read about the engine.

## Theorem 7 — one dimension moves the score by at most its weight

**Statement.** An adversary who sets `k` coordinates in `[0, 1]` can change the unclamped sum by at most the sum of the `k` largest weights. For `k = 1` that sum is `0.20` (the phase weight).

**Strong.** If the other coordinates are held fixed, raising one coordinate from 0 to 1 adds at most `w_i ≤ 0.20` before the clamp. The clamp can only shrink the change. The table of sums of the largest weights is the right table for these six numbers: `0.20`, `0.375`, `0.55`, `0.70`, `0.85`, `1`.

**Gap.** “Distort the final score by at most `W_k`” is true of the absolute change. It is not the same as “cannot cross a threshold.” A score `0.01` below a cut moves across it under a `0.20` shove. The neural corollary (both neural weights sum to `0.35`, and the two embeddings come from different pipelines) is a difficulty claim about the attack, not a theorem that the two neural maps are independent.

## Theorem 8 — fingerprints

**Statement.** If two produced TDFs differ by at least `10^4`, their fingerprints differ with probability at least `1 − 10^{-4}`.

**What is actually true.** Produced TDF is `5.781×10^12` plus an integer fingerprint in `0 .. 10^8 − 1`. If two such numbers differ by `≥ 10^4`, the integers differ. The probability is 1, not `1 − 10^{-4}`.

**Gap.** The proof then talks about fractional parts of the raw value and offers `P[collision] ≤ 1/(10^8 · BHS_min)` with `BHS_min ≈ 0.01`. That expression is not derived. A separate, exact fact sits next to it: a fractional part at least `1 − ½·10^{-8}` rounds to `10^8` and the following `mod 10^8` collapses it to `0`, the same fingerprint as a zero fraction. So the raw-to-fingerprint map is not injective. “97 proposals had distinct fingerprints” is a sample. The proof mixes three different claims (produced TDFs, raw fractional parts, and a probability) under one sentence.

## Theorem 9 — the 63% spread claim

**Statement.** The weight vector is not spread-maximal, every weight is at least `0.15`, and the vector achieves 63% of the maximum effective spread. Effective spread is `Σ w_i s_i` on a 100-sample table.

**Strong.** The weights do sum to 1, and each is at least `0.15`. Putting all the mass on the widest sample column (sync, spread `0.98`) is the maximum of `Σ w_i s_i` on that table. The section’s own arithmetic in 9d is `0.5477 / 0.9800 = 55.9%`.

**Gap.** The theorem statement says 63%. The same file’s calculation says 55.9%. Section 9b’s weighted sum is about `0.5477`, while 9c says the spread of these weights is `0.43`. Those are not the same number. The “44% sacrificed” in the closing section is `1 − 0.56`, matching 55.9% rather than 63%. The Monte Carlo of 50,000 vectors and the Pareto table are a private sample with no listed seed. The honest sentence in 9e is the one to keep: the weights are a design choice, not an optimum. The 63% figure is false beside the file’s own division.

## Theorem 10 — three remarks about `φ = 5/3`

**Statement.** (1) BHS is never zero. (2) `φ^n` grows and “diverges from `π`.” (3) `φ/π = 5/(3π)` is irrational, “preventing periodic resonance artifacts.”

**Strong.** (1) is theorem 1’s irrationality argument, for a positive rational void count. (3) is immediate: if `5/(3π)` were rational then `π` would be rational.

**Gap.** “Diverges from `π`” is not a stated limit. Growth of `(5/3)^n` does not by itself keep a floating-point remainder away from zero; large `n` makes the float worse. “Preventing periodic artifacts” is a gloss on the irrationality, not a theorem about the engine’s outputs. None of this derives `5/3`. The temple measure is an axiom of the Codex (`01b`), witnessed there by Exodus 25:23–30, and printed both as the fraction and as `1.666`.

## Theorem 11 — BHS in `(0.01, π)` on a finite set

**Statement.** For voids in `{3,4,5,6,7}` and `n` in `{2,3,4,5}`, the real remainder lies in `(0.01, π)`.

**Strong.** The remainder lies in `[0, π)` by definition of the mathematical mod, and it is not zero by theorem 1, on a larger set than the one named here (any positive rational void count, any natural exponent).

**Gap.** The lower bound `0.01` is not proved. “At least the distance to the nearest multiple of `π`” does not produce a uniform `0.01`. A positive remainder can be arbitrarily small. The floating-point paragraph says IEEE mod “never returns 0” when the dividend is not an exact multiple. That is not true of a rounded evaluation: a tiny real remainder can print as 0. The engine’s later zero guard is an admission of that gap.

## Theorem 12 — neural proximity

**Statement.** `clamp(exp(−5 · MSE), 0.01, 0.99)` is `0.99` on identical series, is symmetric, and is at least `0.01`.

**Strong.** `MSE = 0` gives `exp(0) = 1`, clamped to `0.99`. The square is symmetric. The clamp enforces the floor. The note that this is not a metric (no triangle inequality) is right.

**Gap.** The formula is the engine’s neural metric only when both embeddings are present and the MSE is the per-dimension average over the trajectory. Absent embeddings, the code returns `0.5`, which is not this function. “A 10× difference in MSE changes proximity by `exp(−50)`” overstates: the factor is `exp(−5 · ΔMSE)`, so a change of `10` in the MSE, not a “10× difference,” produces `exp(−50)`.

## Theorem 13 — cosine vortex

**Statement.** Clamped cosine similarity is `0.99` on a vector with itself, is symmetric, lies in `[0.01, 0.99]` for nonzero vectors, and sends `v` and `−v` to the floor.

**Strong.** Cauchy–Schwarz. The clamp does the rest. Self-cosine is 1 before the clamp.

**Gap.** A zero embedding makes the expression undefined; the code returns `0.5` when the denominator is 0. Cosine can be negative; the clamp lifts it to `0.01`, so the stored number is not the cosine. The proof is about the clamped function, and it says so.

## Theorem 14 — a neural collision and the verdict

**Statement.** With both neural inputs set to 1, the other four weights still sum to `0.65`, the score moves by at most `0.35`, and that is not enough to turn a REJECT into a PASS.

**Strong.** `0.175 + 0.175 = 0.35` and `1 − 0.35 = 0.65`. If the other coordinates are held fixed, changing both neural inputs from their true values to 1 changes the unclamped sum by `0.35 · (1 − trueAverage)`, at most `0.35`. The four physical maps do not read the neural vectors. That part is the engine.

**Gap.** “Insufficient to flip REJECT to PASS” is false for the quiet full-box cuts the same section writes down: REJECT below `0.50`, PASS at or above `0.82`. A physical weighted sum of `0.49` with neural inputs `0` is `0.49`, a quiet REJECT. Setting both neural inputs to `1` yields `0.84`, a quiet PASS. The section’s own step 2 already computes that only `0.47` of physical weight is required once `0.35` is in hand (`0.82 − 0.35 = 0.47`). Step 2 and the conclusion disagree. The identity slogan “cannot flip verdicts” inherits the conclusion, not step 2. The hammer’s quiet cut is different (`0.64` for NEEDS_REVISION, `0.86` for the strong PASS). A flip claim has to name which threshold. This one names the full-box quiet cuts and then denies a crossing those cuts allow.

## Theorem 15 — `5/3` is not unique

**Statement.** Among rationals in `(1.5, 2)` with denominator at most 3, `5/3` is the unique value that keeps BHS nonzero.

**What the proof itself concludes.** Any positive rational base keeps a positive rational multiple off the integer multiples of `π`. The candidates `2`, `3/2`, and `5/3` all do. The last step retreats to “the unique non-integer, non-half-integer in that interval,” which is a description of the filter, not a derivation. The Codex’s reason for `5/3` is the temple measure (`01b`), not this uniqueness claim.

**Gap.** The theorem sentence and the proof’s conclusion contradict each other. The conclusion is the one that matches the mathematics. Denominator `≤ 3` is an assumption that creates the uniqueness, and the proof does not justify the bound.

## Theorem 16 — a small weight change

**Statement.** Changing one weight by `Δ` with `|Δ| ≤ 0.02` changes the score by at most `|Δ|`, and the verdict changes only if the old score is within `|Δ|` of a cut.

**Strong.** Before the clamp, the change is `Δ · x_k` with `|x_k| ≤ 1`. The clamp cannot increase the absolute change. So the score moves by at most `0.02`.

**Gap.** “Thresholds are separated by at least `0.02`” is the wrong lemma for the verdict sentence. Quiet full-box cuts `0.82` and `0.50` are far apart, but a score at `0.819` crosses `0.82` under a `+0.02` move. The proof’s own second sentence already says this. Identity’s “absorbed without destabilizing verdicts” drops that sentence. Also, if the weights are perturbed and not re-normalized, they no longer sum to 1. The bound still holds. The interpretation “the ranking is stable” does not.

## Theorem 17 — the vortex as a record

**Statement.** A vortex record is a finite, deterministic, recomputable package: proposal text, a 6D profile along a trajectory, the solar snapshot, isotope, embeddings, and a SHA-256 chain. Same proposal and same sun give the same record. An auditor can recompute it.

**What is solid as a wish.** A record with typed fields and a hash of those fields is a well-defined data type. SHA-256 of a stored payload detects a change to that payload if the hash is recomputed the same way. Redis can store JSON. None of that needs a new physical law.

**Gaps, against the engine in `02-engine.md`.**

- Lemma 17.2 says phase alignment is `1 − |R_prop − R_sun|` and that proximity uses `|TDF_prop − TDF_sun| mod 10^6` inside the square. The composite’s phase alignment is the order parameter of the three phases, clamped. The proximity’s `δ` is the absolute difference of the two residues `TDF mod 10^6`, not a single mod of the difference. The Jacobian remark (“the four physical coordinates are functions of one TDF”) is false of the wave vortex and the wave sync, which read the trajectory.
- Lemma 17.3 invents coupling and decoupling thresholds (`R > 0.72`, `R < 0.65`) that are not in `kuramotoOscillators.ts`. The step always runs 20 times. Lipschitz continuity is asserted by pointing at theorem 5b, which did not prove it.
- Lemma 17.4’s field list gives `xrayFlux` as a GOES reading and `protonFlux` as a GOES reading. The container mapper writes the hammer score into `xrayFlux` and writes `0` for protons and the magnetometer (`02-engine.md` §10). The hash is not “SHA-256 of each of 20 timesteps.”
- Lemma 17.5 says timestamps are strictly increasing so two calls cannot share a timestamp. Two calls in the same second can. The evaluation clock and the container’s `Date.now` are not even the same call.
- Lemma 17.7 says re-running on `proposal_text` with `solar_snapshot.solarTdf` as the solar reference reproduces the record. The stored `solarTdf` is the proposal TDF, not the solar reference, and the proposal nonce on `main` still mixes the clock with `xray.long`. Determinism needs the timestamp and the solar snapshot as inputs. It is not a function of the proposal text and the stored `solarTdf` alone.
- The size “~2.3 KB” and “~160 effective bits” are counting arguments, not theorems. `2^32` as the number of float32 values overcounts and undercounts at once (not every bit pattern is a number; the engine uses float64).

The piece that can be made exact, and that the later Lean track does make exact, is a chained digest: changing a payload changes every recomputed digest from that record to the tip, if the digest includes the previous digest. The legacy JSON digest, which omits the link, does not have that property.

## Section A — constants the proofs refuse to derive

The file is right, and it matches `01b` and the triangulation note. `φ = 5/3`, `τ = 0.865`, `L = 3`, `K = 1/2`, `φ_dark = π/6`, `S = 0.1`, `FREQ = 528`, and the calibration exponents are axioms or design choices. `K_c = 2/(Nπ) ≈ 0.212` is the infinite-N mean-field threshold, then mis-applied as a reason that `K = 0.5` forces synchronization for `N = 3`. The ranking-invariance paragraph says a monotone map of the raw TDF preserves order. The hammer’s proximity and the oscillators read `TDF mod 10^6` after the fingerprint has thrown the magnitude away. Scaling `τ` by 10% scales the raw value, not necessarily the fingerprint. The “rankings preserved” step does not survive that map.

## Section B — what the file still calls open

Global optimality of the weights, stability of the thresholds across a solar cycle, a causal independence proof, and a derivation of `φ = 5/3` from a deeper law. Those four are honestly open. The “resolved” subsection is not. It cites 5b for a universal `R ≥ 0.577`, 14 for an impossible verdict flip, and 9 for a 63% figure the same file computes as 55.9%.

## Identity’s six sentences

| Identity sentence | Which theorem | Reading |
|---|---|---|
| Every score has bounded, provable meaning | 1, 2, 5a | The clamp, the fingerprint window, and `R ∈ [0, 1]` are real. “Every score” also covers a live NOAA feed, which these proofs do not model. |
| No single dimension moves the score by more than `0.20` | 7, `k = 1` | True of the 6D weights before you ask about a threshold. The largest 6D weight is `0.20`. The 7D phase weight is `0.176`. |
| 6D falls back to 4D and the behavior is preserved | 3 | The weights sum to 1. “Behavior” is not proved, and the live missing-embedding path does not take the branch. |
| Embedding collisions cannot flip a verdict, because physical weight is 65% | 14 | The `65%` is exact. The flip ban is false for the quiet full-box cuts, by the section’s own arithmetic. |
| A `±0.02` weight change is absorbed | 16 | The score moves by at most `0.02`. A verdict on the cut is not absorbed. Identity drops that clause. |
| Kuramoto reaches `R ≥ 0.577` within 15 steps, every time | 5b | `0.577` is `1/√3`, the incoherent scale. The proof’s estimate was ~160 steps, then a 500-draw sample whose minimum was `0.587`. “Every time” is not in the argument. |

## What these proofs do not decide

They do not define `⊕`, and they do not set `S_L`, `C_TLM`, or `F_∞`. A later checker that leaves those sentences unformalized has not refuted them. A checker that models `⊕` as bitwise XOR has chosen a different operator from Udification. The repaired statements worth keeping from this file are the clamp, the weight sums, `R ∈ [0, 1]`, the real black-hole remainder being nonzero for a positive rational void count, the exact photon identities under `φ = 5/3` (those are Codex arithmetic, proved in the same spirit as theorem 1’s rational step), and the frank admission in Section A that the temple measure is an axiom.
