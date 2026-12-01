# Reconciliation

The Blurrn Quantum Codex is the theory. `docs/identity.md` and `documentation/docs/formal-proofs.md` are the handwritten account of that theory. This Lean development is a checker for the mathematics the engine runs. It may model a sentence on the reals, on the rationals, or only as far as the TypeScript makes the sentence precise. A row below is a reading of one claim. It does not edit the claim, and it does not ask the Codex to adopt the checker's vocabulary.

Four statuses are used.

- **Proven exactly.** The checker proves the sentence in the form quoted.
- **Proven with a correction.** The checker proves a nearby exact form, named in the row. The gap is usually a printed rounding.
- **Open.** The checker has not formalized the sentence. No counterexample is claimed.
- **Disagrees.** The checker, or the claim's own arithmetic, supplies a counterexample. The why-line says whether that comes from the model, from rounding, or from the sentence as written.

## Engineering documents left corrected

These describe the running code. They are not Codex text. Each edit is listed so it can be read beside the code.

`documentation/docs/mathematical-reference.md` was compared with `main` and was not edited. `docs/identity.md`, `documentation/docs/formal-proofs.md`, `docs/reflections/`, and every file under `docs/blurrn-codex/` match `main` byte for byte.

`docs/DYNAMO-CURRENT-STATE.md` differs from `main` in these places:

| Place | On `main` | Left in this branch, because it matches the code |
| --- | --- | --- |
| Phase-alignment cell, first table | `1 − \|proposalCoherence − sunCoherence\|` | `max(0.15, min(0.99, R))`, the clamped Kuramoto order parameter |
| Spread column and the 99% orthogonality sentence | stated as findings | labeled as measurements on a private proposal set |
| Neural-absent 7D weights | "redistributes … proportionally" | the five surviving weights are rescaled so they sum to 1; an all-ones vector clamps to 0.98 and can pass |
| 7D feature bullet | spreads and `r = 0.080` stated as findings | those figures labeled as empirical notes; the redistribution sentence matches the code |
| Phase-alignment cell, second table | "Kuramoto oscillator coherence" | the same clamped order parameter |
| Second discrimination paragraph | "99% orthogonal" stated as a finding | labeled as an empirical note |
| `harmPotential` | `1 − concernScore × 1.5` | `max(0.05, min(1, 1 − concernScore × 1.5))`, which is the function in `trinitariumMoralOverlay.ts` and in Codex v5.2 |
| `proposalHash` | keccak256 | SHA-256 of the proposal text (`hashProposalText`) |
| `containerHash` | "Full integrity hash" | `sha256(abi.encode(proposalHash, timestamp, resonance7D, gematria, moral, fusion, photonFactorScaled, previousContainerHash))` |
| TypeScript mirror paragraph | names the two container files | names `mcp/lib/containerDigest.ts` as the one implementation, and says a pre-link JSON digest still verifies as `legacy` |
| Ambient sampling bullets | 10, 15, 5, and 20 minutes | storm 2, active 4, moderate 6, quiet 12, then up to 40% shorter, floored at 1 minute |
| Feature list, ambient item | "5–20 min" | "2–12 min before the momentum shortening, floored at 1 min" |

## Codex formulas

The quotations are the Codex's. Paths are relative to the repository root.

### φ printed to three places

> `φ = 1.666`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md` (and the same decimal in the v4.5, v4.6 overview, v4.7, and research-spec files)

**Status:** Disagrees.

**Lean:** `Dynamo.CodexClaims.phi_ne_decimal_1666`, `Dynamo.CodexClaims.phi_sub_1666`.

**Why:** The sentence is false as an equality. The engine's constant is `5/3`, and `5/3 − 1.666 = 1/1500`. The gap is rounding. The checker did not change the printed decimal.

### The two writings of `DD_pp`

> `DD_pp = (π/2) / (L × φ)` and `DD_pp=(π/4-(-π/4))/(L×φ)`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.5-to-v4.8-Complete-Research-Spec.md`, `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md`

**Status:** Proven exactly.

**Lean:** `Dynamo.CodexClaims.ddpp_two_writings`.

**Why:** With the symbols read as real arithmetic, the two writings are the same expression. No correction.

### `DD_pp ≈ 0.314`

> `DD_pp = (π/2) / (L × φ) ≈ 0.314`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.5-to-v4.8-Complete-Research-Spec.md`

**Status:** Proven with a correction.

**Lean:** `Dynamo.CodexClaims.ddpp_eq_pi_div_ten`, `Dynamo.CodexClaims.ddpp_ne_314_thousandths`.

**Why:** When `L = 3` and `φ = 5/3`, the exact value is `π/10`. The printed `0.314` is a rounding of that value, and it is not equal to it. The gap is precision, not a different formula.

### `P_s ≈ 5.301`

> `P_s = (chlorophyll_abs × φ) / DD_pp ≈ 5.301`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.5-to-v4.8-Complete-Research-Spec.md`

**Status:** Proven with a correction.

**Lean:** `Dynamo.CodexClaims.psCodex_eq`, `Dynamo.CodexClaims.psCodex_ne_5301_thousandths`.

**Why:** When chlorophyll absorption is 1, `φ / DD_pp = 50/(3π)`. The printed four-decimal value is a rounding of that quotient, and it is not equal to it.

### The alternate wave-harmony formula

> `WSH=(L+φ+π)×(W+H)` … `Alternative: WSH=(7.80759+W+H)(W+H)`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md`

**Status:** Disagrees.

**Lean:** `Dynamo.CodexClaims.wsh_alternate_disagrees`.

**Why:** The alternate is not the same formula. At `W = 1`, `H = 0`, `L + φ + π = 14/3 + π`, and `π < 4`, so the alternate is strictly larger. The sentence is false as a claim of equivalence. The main formula is untouched.

### `S_L = ∞` and `⊕`

> `S_L=(L⊕D_BH)+(F_∞⊕φ)+π+W+B+T+HS+H+LTP+SUF+LEO+DHQ+WSH+DD_pp+tPTT=∞`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md`

**Status:** Open.

**Lean:** none.

**Why:** The checker did not give `⊕` a meaning on a mixture of a binary flag and a real, and it did not treat a sum of reals as equal to infinity. That is a choice of model. It is not a counterexample.

### `C_TLM = ∞` in `LTP`, `SUF`, `LEO`, and `DHQ`

> `LTP=(L×F_h)×C_TLM` with `C_TLM=∞`, and the same constant in `SUF`, `LEO`, and `DHQ`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md`

**Status:** Open.

**Lean:** none.

**Why:** Same choice of model. An infinite constant in a product or a quotient was left unformalized rather than replaced by a real.

### `CTI` and the band `0.8 < CTI < 1.0`

> `CTI = (TDF × cascade_index) ⊕ (τ × φ^n)` and `CTI Value: 0.8 < CTI < 1.0`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.7-Chrono-Transport-Cascade.md`

**Status:** Open.

**Lean:** none.

**Why:** `⊕` is not defined on those two real terms in the checker, so the band has no object yet on which it could be proved or refuted.

### Harm potential

> `harmPotential = max(0.05, min(1, 1 − concernScore × 1.5))`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v5.2-Trinitarium-Moral-Overlay.md`

**Status:** Proven exactly.

**Lean:** `Dynamo.CodexClaims.harmPotential_nonneg`, `Dynamo.CodexClaims.harmPotential_le_one`. `Dynamo.CodexClaims.harm_unclamped_can_be_negative` records why the clamp is there: the inner expression is negative at concern 1.

**Why:** The checker uses the formula as written. The result lies in `[0.05, 1]`.

### `BlackHole_Seq`

> `BlackHole_Seq=(L×voids)×φ^n mod π`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.6-Full-Spec.md`

**Status:** Proven exactly.

**Lean:** `Dynamo.BlackHole.bhs_mem`, `Dynamo.BlackHole.bhs_ne_zero`, `Dynamo.BlackHole.proposal_bhs_ne_zero`.

**Why:** Over the reals, a positive rational void count gives a remainder in `[0, π)` that is not zero, because a positive rational is not an integer multiple of `π`. A binary64 evaluation can still round a tiny remainder to zero. That is a precision gap beside the theorem, and the engine now returns 0 when the computed sequence is an exact zero (`Dynamo.Fingerprint.guards_agree_at_zero`).

### `tPTT`

> `tPTT = T_c × (P_s / E_t) × φ × (c / Δt)`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.5-to-v4.8-Complete-Research-Spec.md`

**Status:** Proven exactly.

**Lean:** `Dynamo.Fingerprint.tPTT_pos`.

**Why:** On the rationals, every positive argument makes `tPTT` positive. The checker does not model the IEEE-754 evaluation of the same expression.

### Field momentum

> `FieldMomentum = resonance×0.5 + moral×0.3 + density×0.2`  
> `docs/DYNAMO-CURRENT-STATE.md` (the coefficients; the Codex narrative does not restate them)

**Status:** Proven exactly.

**Lean:** `Dynamo.CodexClaims.momentum_weights_sum`, `Dynamo.CodexClaims.momentum_bounds`.

**Why:** The three coefficients sum to 1, and the score stays in `[0, 1]` when the three inputs do.

### TMO axis weights

> `virtueAlignment × 0.35 + harmPotential × 0.25 + intentAlignment × 0.30`  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v5.2-Trinitarium-Moral-Overlay.md`

**Status:** Proven exactly.

**Lean:** `Dynamo.CodexClaims.tmo_axis_weights`.

**Why:** Those three coefficients sum to `9/10`. The sacred and gematria bonuses in the same section sit outside this sum, and the implemented score is then clamped to `[0.08, 0.98]` (`Dynamo.CodexClaims.tmo_clamp_bounds`).

### Tension labels

> Aligned at `≥ 0.60`, Mild at `≥ 0.40`, Significant at `≥ 0.25`, Critical below that  
> `docs/blurrn-codex/Blurrn-Quantum-Codex-v5.2-Trinitarium-Moral-Overlay.md` (the same cuts are in the current-state note)

**Status:** Proven exactly.

**Lean:** `Dynamo.CodexClaims.tension_aligned`, `Dynamo.CodexClaims.tension_mild`, `Dynamo.CodexClaims.tension_significant`, `Dynamo.CodexClaims.tension_critical`.

**Why:** The four predicates partition the score. The checker uses the cuts as written.

## Handwritten proofs

Source: `documentation/docs/formal-proofs.md`. Theorems 1 through 16 are the "16 verified theorems" named in `docs/identity.md`. Theorem 17 is the later "vortex as data" statement. The identity bullets are listed again after this table, because they are the public summary of those sixteen.

### Theorem 1

> "For all valid Codex parameter inputs … the TDF computation is well-defined (no division by zero) and produces a value in the range [5.781 × 10¹², 5.782 × 10¹²]."

**Status:** Proven with a correction.

**Lean:** `Dynamo.Fingerprint.tPTT_pos`, `Dynamo.Fingerprint.fullTdf_bounds`, `Dynamo.Fingerprint.fullTdf_lt_two_pow_53`, `Dynamo.BlackHole.bhs_ne_zero`, `Dynamo.Fingerprint.guards_agree_at_zero`.

**Why:** The produced value lies in `[5.781×10¹², 5.781×10¹² + 99999999]`, which sits inside the printed interval and does not reach `5.782×10¹²`. Over the reals the black-hole sequence is not zero, so the division is defined. A binary64 remainder can still be zero; that is rounding, and the engine now guards an exact zero.

### Theorem 2

> "For any 6-dimensional input vector (x₁,...,x₆) ∈ [0,1]⁶, the 6D composite score S = clamp(Σᵢ wᵢxᵢ, 0.15, 0.98) satisfies S ∈ [0.15, 0.98]."

**Status:** Proven exactly.

**Lean:** `Dynamo.Weights.dot6_bounds`, `Dynamo.Weights.clampScore_bounds`, `Dynamo.Weights.dot6_weights_sum`.

**Why:** The weights sum to 1, the weighted sum of a unit-interval vector lies in `[0, 1]`, and the clamp lands in `[0.15, 0.98]`.

### Theorem 3

> "When neural embeddings are unavailable … the four physical dimension weights sum to exactly 1.0, and each physical weight equals the original weight plus 8.75 percentage points."

**Status:** Proven exactly.

**Lean:** `Dynamo.Weights.dot6Physical_weights_sum`, `Dynamo.Weights.dot6Physical_all_one`.

**Why:** This is the six-term branch. Each of the four physical weights gains `0.0875`, and those four then sum to 1. The seven-term branch is a separate formula. It rescales its five surviving weights when either neural input is ≤ 0, which includes both being absent (`Dynamo.Weights.sevenD_absent_can_pass` is the all-zero case). Theorem 3 does not claim that seven-term fact.

### Theorem 4a

> "The function calVortex(x) = max(0.05, x)^(1/4) is strictly monotonically increasing on its domain [0, 1]."

**Status:** Disagrees.

**Lean:** none for monotonicity. The function is `Dynamo.Calibration.calVortex`.

**Why:** The sentence is false as written. On `[0, 0.05)` the expression is constant, which the same section's first case already says. Two inputs in that interval are a counterexample to a strict increase. The corrected statement is the one that case gives: non-decreasing on `[0, 1]`, strictly increasing on `[0.05, 1]`. The checker has not formalized that monotonicity.

### Theorem 4b

> "The function calSync(x) = max(0.15, 0.15 + 0.85 × max(0.01, x)^(0.35)) is strictly monotonically increasing on [0, 1]."

**Status:** Disagrees.

**Lean:** none for monotonicity. The function is `Dynamo.Calibration.calSync`.

**Why:** Same shape. On `[0, 0.01)` the inner base is constant, so the function is not a strict increase on the whole interval. The section's own proof says this. The checker proves a different fact: the value is always strictly above `0.15` (`calSync_gt_floor`), at most 1 when the input is at most 1 (`calSync_le_one_of_le_one`), and greater than 1 at input 2 (`calSync_can_exceed_one`).

### Theorem 4c

> "Both calVortex and calSync map [0, 1] → [0.15, 1]."

**Status:** Proven with a correction.

**Lean:** `Dynamo.Calibration.calSync_gt_floor`, `Dynamo.Calibration.calSync_le_one_of_le_one`, `Dynamo.Calibration.calVortex_pos`, `Dynamo.Calibration.calVortex_le_one`.

**Why:** For inputs in `[0, 1]`, `calSync` lands in `(0.15, 1]`. `calVortex` is proved only to land in `(0, 1]`. The `0.15` floor is the composite clamp, not a minimum the checker proved for `calVortex`. The enclosure `[0.15, 1]` for `calVortex` is therefore still open; the part that is proved is the weaker interval.

### Theorem 5a

> "The Kuramoto order parameter R … satisfies 0 ≤ R ≤ 1 for all phase configurations."

**Status:** Proven exactly.

**Lean:** `Dynamo.Kuramoto.orderParameter_nonneg`, `Dynamo.Kuramoto.orderParameter_le_one`, `Dynamo.Kuramoto.orderParameter_eq_sincos`.

**Why:** `R` is the modulus of the mean of `e^{iθ}`, which is the formula in the section, and it lies in `[0, 1]` when there is at least one oscillator.

### Theorem 5b

> "… the order parameter R reaches within 1% of its steady-state value within τ_c ≤ 15 timesteps (Δt = 0.05) for any initial phase configuration."

**Status:** Open.

**Lean:** `Dynamo.Kuramoto.deriv_within_K`, `Dynamo.Kuramoto.drift_after_twenty`. These bound one step and twenty steps of frequency drift. They are not a convergence theorem.

**Why:** The checker models the differential and a drift bound. It does not model the 500-run sample in the section. The section's own continuous-time estimate is much longer than 15 steps, and the 15-step sentence then rests on that sample. No counterexample was computed here, so the sentence stays open.

### Theorem 6

> "The Gaussian proximity function proximity(δ) = exp(−(δ/10⁶)²) satisfies [proximity(0) = 1, the value in (0, 1], decay to 1/e at δ = 10⁶, and a value near 0 at δ = 10⁷]."

**Status:** Open.

**Lean:** none.

**Why:** The checker has not formalized this Gaussian. The four properties are ordinary facts about `exp`. Leaving them unformalized is a choice of scope, not a disagreement.

### Theorem 7

> "An adversary who controls k out of 6 dimensions … can distort the final score by at most W_k, where W_k is the sum of the k largest weights."

**Status:** Open.

**Lean:** `Dynamo.Weights.dot6_weights_sum` proves the six weights sum to 1. It does not prove the distortion bound. The phase coefficient in `dot6` is `1/5`, which is the `k = 1` entry in the section's table.

**Why:** The bound is a short argument from the weighted sum and the clamp, and the checker has not written it down. No counterexample is claimed.

### Theorem 8

> "For two proposals producing TDF values T₁ and T₂, if |T₁ − T₂| ≥ 10⁴, then their fingerprints differ with probability ≥ 1 − 10⁻⁴."

**Status:** Proven with a correction.

**Lean:** `Dynamo.Fingerprint.fullTdf_bounds`, `Dynamo.Fingerprint.fingerprint_range`, `Dynamo.Fingerprint.fingerprint_collides_near_one`.

**Why:** Under the implementation, the produced TDF is `5.781×10¹²` plus an integer fingerprint in `0 .. 10⁸ − 1`. If two produced values differ by at least `10⁴`, their fingerprints differ with certainty, not with a probability. Separately, two different raw values can share a fingerprint when a fractional part sits close enough to 1 that the round-and-mod step collapses (`fingerprint_collides_near_one`). That collision is about the raw value, which the probability sentence was also reaching for. The gap is the model: the checker proves a deterministic statement about the produced TDF, and a deterministic collision about the raw value, rather than a probability.

### Theorem 9

> "The 6D weight vector w = (0.15, 0.20, 0.15, 0.15, 0.175, 0.175) … achieves 63% of the theoretical maximum effective spread."

**Status:** Disagrees.

**Lean:** `Dynamo.Weights.dot6_weights_sum` confirms the six weights sum to 1. There is no Lean theorem about the spread percentage.

**Why:** The sentence is false as written beside its own arithmetic. Section 9d of the same file computes `0.5477 / 0.9800 = 55.9%`, not 63%. The 63% figure is the disagreement. The Monte Carlo Pareto story is a private sample; the checker did not rerun it, so that part stays unformalized rather than refuted.

### Theorem 10

> "The Codex constant φ = 5/3 satisfies [BHS is never zero; φⁿ diverges from π; φ/π = 5/(3π) is irrational]."

**Status:** Proven with a correction.

**Lean:** `Dynamo.BlackHole.bhs_ne_zero` for the first property. No theorem is named for the other two glosses.

**Why:** "BHS is never zero" is proved for a positive rational void count over the reals. The growth sentence and the "preventing periodic artifacts" gloss are interpretations the checker did not formalize. The irrationality of `5/(3π)` is the usual consequence of the irrationality of `π`, and it is not written as its own declaration.

### Theorem 11

> "For all valid inputs (voids ∈ {3,4,5,6,7}, n ∈ {2,3,4,5}), BHS ∈ (0.01, π) and BHS > 0."

**Status:** Proven with a correction.

**Lean:** `Dynamo.BlackHole.bhs_mem`, `Dynamo.BlackHole.bhs_ne_zero`.

**Why:** The proved interval is `(0, π)`, for every positive rational void count and every natural exponent, which includes the finite set named here. The checker does not prove the lower bound `0.01`. That bound is a stronger claim, and it was left open. The gap is the model, not a computed counterexample.

### Theorem 12

> "neuralProx(eₐ, e_b) = clamp(exp(−5 × MSE), 0.01, 0.99) …"

**Status:** Open.

**Lean:** none.

**Why:** A neural embedding is a learned map. The checker did not formalize the clamp or the mean-square error. The three listed properties are plausible readings of that formula, and they are not yet theorems here.

### Theorem 13

> "v(eₐ, e_b) = clamp(cos(eₐ, e_b), 0.01, 0.99) …"

**Status:** Open.

**Lean:** none. `Dynamo.Kuramoto` proves facts about the order parameter, which is a different cosine average.

**Why:** Cosine similarity of embeddings is outside the model. No counterexample is claimed.

### Theorem 14

> "… the four physical dimensions … contribute 65% of the total weight … A collision in both neural dimensions can distort the composite score by at most 0.35, which is insufficient to flip a REJECT verdict to PASS."

**Status:** Disagrees.

**Lean:** `Dynamo.Weights.dot6_weights_sum`. The four physical coefficients sum to `0.65` and the two neural coefficients sum to `0.35`.

**Why:** The weight split is exact. The flip sentence is false as written against the quiet thresholds in the current-state note (REJECT below `0.50`, PASS at or above `0.82`). Physical weighted sum `0.49` and both neural inputs `0` is a quiet REJECT. Setting both neural inputs to `1` adds `0.35` and yields `0.84`, a quiet PASS. The section's own step 2 already requires only `0.47` of physical weight to reach `0.82` once the neural mass is `0.35`.

### Theorem 15

> "Among all rational numbers in (1.5, 2.0) with denominator ≤ 3, φ = 5/3 is the unique value that guarantees BHS > 0 …"

**Status:** Disagrees.

**Lean:** `Dynamo.BlackHole.bhs_ne_zero`, stated for `φ = 5/3`. The same irrationality argument applies to any positive rational in that role.

**Why:** The sentence is false as a uniqueness claim. Any positive rational base keeps a positive rational multiple off the integer multiples of `π`. The section's own conclusion says this: other candidates "could satisfy the BHS > 0 constraint." What remains is the Codex's choice of `5/3` as the temple measure, which the checker takes as an axiom rather than a uniqueness theorem.

### Theorem 16

> "Changing any single weight wᵢ by Δ (where |Δ| ≤ 0.02) changes the composite score by at most |Δ| … The verdict changes only if the original score is within |Δ| of a threshold boundary."

**Status:** Open.

**Lean:** none.

**Why:** The inequality is the weighted-sum estimate `|Δ| · |xₖ| ≤ |Δ|` for `xₖ` in `[0, 1]`, before the clamp, which can only make the change smaller. The checker has not written that lemma. No counterexample is claimed.

### Theorem 17

> "The Dynamo vortex is a well-defined, finite-dimensional data structure whose state is computable, deterministic, and verifiable … and cryptographic hash chain."

**Status:** Open.

**Lean:** `Dynamo.HashChain.tamper_breaks_suffix`, `Dynamo.HashChain.verifyContainer_iff`, `Dynamo.HashChain.walk_follows_the_link` cover the digest, not the whole record.

**Why:** The checker proves that editing a chained record changes every recomputed digest from that record to the tip, and that verification recomputes the digest. It does not formalize Redis, the NOAA fetch, or the claim that the vortex is the data. The fingerprint no longer reads the clock, so the same text and the same solar snapshot repeat; a live sun still changes the snapshot. That is a smaller deterministic fact sitting inside a sentence the checker has not taken as a whole.

## `docs/identity.md`, the sixteen theorems in public form

The line "backed by 16 formal theorems" points at Theorems 1–16 above. The six sentences under "We have proven" are the summary a reader meets first.

### Deterministic and measurable

> "Every score has bounded, provable meaning."

**Status:** Proven with a correction.

**Lean:** `Dynamo.Weights.clampScore_bounds`, `Dynamo.Fingerprint.fullTdf_bounds`, `Dynamo.Kuramoto.orderParameter_le_one`.

**Why:** The composite, the produced TDF, and the order parameter have the bounds named in Theorems 1, 2, and 5a. "Every score" also covers live solar input. The checker proves the pure maps. It does not prove that a live feed is a function of the proposal text alone.

### Adversarial resistance

> "No single dimension can dominate (max 0.20 distortion per dimension)."

**Status:** Open.

**Lean:** the phase coefficient in `Dynamo.Weights.dot6` is `1/5`.

**Why:** This is the `k = 1` case of Theorem 7, which is unformalized. The `0.20` figure matches that coefficient. No counterexample is claimed.

### Graceful degradation

> "6D → 4D transition preserves system behavior."

**Status:** Proven exactly.

**Lean:** `Dynamo.Weights.dot6Physical_weights_sum`, `Dynamo.Weights.sixD_physical_can_pass`.

**Why:** This is Theorem 3. The four physical weights sum to 1, and an all-ones physical vector still passes the quiet threshold.

### Collision firewall

> "Embedding collisions cannot flip verdicts (65% physical weight)."

**Status:** Disagrees.

**Lean:** `Dynamo.Weights.dot6_weights_sum`.

**Why:** The `65%` is the four physical coefficients, and it is exact. "Cannot flip verdicts" is the flip sentence of Theorem 14, and the same counterexample applies: a quiet REJECT at physical sum `0.49` with neural inputs at `0` becomes a quiet PASS when both neural inputs become `1`.

### Perturbation stability

> "±0.02 weight changes are absorbed without destabilizing verdicts."

**Status:** Open.

**Lean:** none.

**Why:** This is Theorem 16. The handwritten sentence already allows a verdict change within `0.02` of a threshold, so "without destabilizing" is a gloss on that lemma. The lemma is unformalized.

### Convergence guarantee

> "Kuramoto reaches R ≥ 0.577 within 15 timesteps, every time."

**Status:** Open.

**Lean:** `Dynamo.Kuramoto.orderParameter_le_one`, `Dynamo.Kuramoto.drift_after_twenty`.

**Why:** This is the public form of Theorem 5b. `1/√3 ≈ 0.577` is the scale of three random phases in that section, not a minimum the checker proved after 15 steps. The per-step frequency change is at most `1/2`. A 15-step arrival at `0.577` for every initial condition is not a theorem here, and no counterexample was computed.

## Count

Forty rows: fourteen Codex formulas, twenty handwritten statements (Theorems 1–17, with 4a, 4b, and 4c counted separately), and six identity sentences.

| Status | Codex | Handwritten | Identity | Total |
| --- | ---: | ---: | ---: | ---: |
| Proven exactly | 7 | 3 | 1 | 11 |
| Proven with a correction | 2 | 5 | 1 | 8 |
| Disagrees | 2 | 5 | 1 | 8 |
| Open | 3 | 7 | 3 | 13 |
| **Total** | **14** | **20** | **6** | **40** |

The identity sentences restate Theorems 1–16, so the six are not a second body of theory. They are counted because a reader of `docs/identity.md` meets them as the sixteen theorems' public form.
