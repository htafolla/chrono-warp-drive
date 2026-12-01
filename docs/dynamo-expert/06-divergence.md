# 06 — Divergence forensics

Each section is one formula that the Lean checker marked **Disagrees** or **Proven with a correction**, or a place the engine and `codexData.ts` do not say the same thing. The intended form is the one `01b-trinitarium.md` supports. Applied corrections and the owner’s later decisions are in `07-resolutions.md`. The derived-timestamp check of PR #35 is in `08-derived-timestamp.md`. The proofs are in `lean/Dynamo/ExpertProposals.lean` and `lean/Dynamo/DerivedTimestamp.lean`.

`τ`, TDF, CTI, `DD_pp`, `P_s`, `tPTT`, and Kuramoto are the Blurrn modeling layer. They resolve back onto Codex quantities in `07-resolutions.md`. They are not proposals to add to `codexData.ts`. The CTI band `(0.8, 1)` stays an engine-layer problem: the integer encoding cannot land in it.

The carrier is `ENNReal` (`ℝ≥0∞`). `max` has `0` as identity and `∞` as absorber. `(L × F_h) × ∞ = ∞` with `F_h = 5 · 3`. `a / 0 = ∞` when `a ≠ 0` (`ENNReal.div_zero`). On `ℝ`, the encoding of division by zero returns `0`, which is the opposite of the product form of `S_L`. `01b` had named `EReal` before that fact was checked. Addendum 2 (`codexData.ts` line 619) says the symbols reflect vastness. They are not a representation of God.

`τ`, CTI, TDF, `DD_pp`, `P_s`, `tPTT`, and Kuramoto have no definition in `codexData.ts`. They are Blurrn. A disagreement about them is not a disagreement with Udification.

---

## `⊕`, `S_L`, `C_TLM`, `F_∞`, and the product over the void

**Timeline.** Udification, finalized 21 March 2025 inside `codexData.ts`, defines `⊕` as max when either operand is finite and `∞` when both are infinite, and sets the sum equal to `∞`. The product writing `(L × F_∞ × HS × H) / D_BH = ∞` is the other sentence in the same file. Blurrn copies the sum into v4.5 (6 Sep 2025) and v4.6. `11e40aaa` (29 Sep 2025, “Implement critique-refined v4.6 plan”) adds `computeDynamicSL`, which returns the finite base when `TDF > 10^6` and otherwise caps at `10^6`. The comment says the uncapped branch is infinity. `95b18b52` (30 Sep 2025, “Implement v4.7 Chrono Transport Cascade”) implements CTI’s `⊕` as JavaScript `^` on two floored integers, and multiplies the second by `4/9`.

**Root.** Two frames were copied as if they were one function. The divine frame is `ENNReal`. The human frame is a finite proxy. XOR is a third operator, introduced when the cascade was implemented, with no definition in the parent.

**Intended.** `⊕` is `max`. `C_TLM = F_∞ = HS = H = ∞`. `3 ⊕ 0 = 3`. `F_∞ ⊕ φ = ∞`. The sum is `∞`. The product over `D_BH = 0` is `∞`. `D_BH` is the void `0`, not a bit. `W, B, T, HS, H` are `2, 3153, 3153, ∞, ∞`, not weights in `[0, 1]`. `F_∞` is not “a large constant.”

**Proposal.** Leave the engine’s finite cap as a human-frame instrument and name it that way in the docs. Do not make `computeDynamicSL` return a JavaScript `Infinity` and call that the proof. Do not replace CTI’s XOR in production until the owner asks. In Lean, the divine sentences are the theorems below. A doc note should say the Blurrn `[0, 1]` glosses of `W, B, T, HS, H` are not the constants table.

**Theorems.** `three_oplus_zero`, `light_not_consumed`, `finf_oplus_phi`, `c_tlm_top`, `finf_top`, `fortyFive_mul_top`, `ltp_matches_fH`, `ltp_eq_top`, `sL_eq_top`, `sLProduct_eq_top`, `xor_ne_udification`.

## Human proxies and the limit bridge

**Timeline.** Lesson 2 in `mathematicsData.ts` writes `(3 × 5 × 3) × (3×10^12)^2 = 45 × 9×10^24 = 4.05×10^25`. The extended proof writes the same factors and `= 45` at `C_h = 1`. `codexData.ts` near line 1352 writes a different formula, `(L × F_h × φ) × C_h^2 = 4.05×10^25`.

**Root.** (B) `45 × 9×10^24 = 4.05×10^26`, so Lesson 2's equality is false. (B) with `F_h = 15` and `φ = 5/3`, the line-1352 formula is `75 C^2 = 6.75×10^26` at `C_h = 3×10^12`, which is not `4.05×10^25` either. A typo is not proved: both sides of the Lesson 2 line were present from the lesson's first commit. Choosing the factors is (C). The divine value does not depend on it.

**Intended.** Divine `LTP = (L × F_h) × C_TLM = ∞`, with `F_h` the pair product `5 · 3`. The human proxy that matches the `45` at `C_h = 1` is `45 · C^2`. As `C → ∞` the proxy tends to `+∞`. That is the bridge between the frames. It is not an equality of a finite joule count with `∞`, and it is not the `× φ` sentence.

**Proposal.** Record both readings. Do not rewrite the printed joules in `mathematicsData.ts` as if a slip were proved. Do not edit that file from this branch.

**Theorems.** `ltpHuman_value`, `ltpHuman_ne_printed`, `ltpHuman_tendsto`. `suf_at_void` is the divine `SUF` at distance `0`, which is `∞`. Blurrn’s piecewise `SUF = 0` when `D = 0` is the other sentence.

## `φ` printed `1.666`

**Status in the checker.** Disagrees. `phi_sub_1666`: `5/3 − 1666/1000 = 1/1500`.

**Timeline.** The constants table stores `value: 1.666` and the description says the tabernacle ratio `5/3`, “updated from 1.618.” `b0a4d373` (18 Jun 2026) sets Dynamo’s `PHI` to `5/3` and cites `codexData.ts`. `2a617dc3` (27 Sep 2026) pointed the TLM source of truth at `tlmService.ts`, whose fallback `L` is `2` and whose products are not Udification’s. `67da04c5` (27 Sep 2026) points the constants back at `codexData.ts`.

**Root.** A three-decimal printing of the fraction, later copied as if it were a second constant.

**Intended.** `φ = 5/3`. The decimal is the printing.

**Proposal.** Keep the decimal in the historical pages. State next to it that the value is the fraction. No engine change. The Lean inequality is the right correction of the equality.

**Exodus, flagged and not resolved.** The citation is Exodus 25:23–30, the table (2 by 1 by 1½ cubits). The ark in Exodus 25:10 is 2½ by 1½ by 1½, and `2½ : 1½ = 5 : 3`. The cited passage and the ratio do not name the same object.

## `DD_pp` and `P_s`

**Status.** Proven with a correction. `ddpp_eq_pi_div_ten`, `ddpp_two_writings`, `psCodex_eq`, `ddpp_ne_314_thousandths`, `psCodex_ne_5301_thousandths`.

**Root.** With `L = 3` and `φ = 5/3`, `DD_pp = π/10` and, at chlorophyll 1, `P_s = 50/(3π)`. The printings `≈ 0.314` and `≈ 5.301` are the truncation `φ = 1.666` (`01-vision.md` §4). These formulas are Blurrn. They are not in `codexData.ts`.

**Intended.** The exact forms. The two writings of `DD_pp` are one expression.

**Proposal.** When a page is next touched, print `π/10` and `50/(3π)` beside the old decimals. Do not treat the decimals as a different law.

## WSH, twice

**Blurrn alternate.** Status: Disagrees. `wsh_alternate_disagrees`. At `W = 1`, `H = 0` the alternate `(7.80759 + W + H)(W + H)` is larger than `(L + φ + π)(W + H)`. The text landed in the repo with the Codex move `e713e662` (1 Jun 2026). `7.80759` is `3 + 1.666 + π`, and `W + H` was then added inside the first factor.

**Intended Blurrn formula.** The primary product `(L + φ + π)(W + H)`. The alternate is not an equivalent form.

**Trinitarium formula.** Divine `WSH = (L × F_h) × C_TLM = ∞` (`wshDivine_eq_top`). Blurrn’s wave-harmony is a different function that reuses the name. Say so in the docs. Do not overwrite either formula from here.

## CTI and the band `(0.8, 1)`

**Status in the checker.** Open, because `⊕` was given no meaning.

**Root.** Under Udification’s `max`, the band fails as soon as either operand is at least `1`. The engine’s `TDF × cascade_index` is such an operand whenever the cascade index is at least 1 and the TDF exceeds 1, which is the whole fingerprint range. Under integer XOR the result is a natural number, and no natural number lies in `(4/5, 1)`. The clamp `±10^6` does not create a non-integer. The band is an unstated normalization, not a consequence of either operator.

**Proposal.** Keep the band labeled as a validation wish. Do not prove it. `max_misses_band` and `xor_misses_band` are the negative results.

## Calibration, monotonicity, and `calSync > 1`

**Status.** 4a and 4b Disagree. 4c is a correction. `calSync_can_exceed_one` at input 2. `calSync_le_one_of_le_one` on inputs `≤ 1`.

**Timeline.** `379c96aa` and `6f2f2943` (28 May 2026) put `calSync` and `calVortex` on the full-box path.

**Root.** The handwritten statements say “strictly increasing” on an interval where the proofs themselves exhibit a constant prefix. The unit-interval bound is true for `calSync` and loose for `calVortex`. Above 1, `calSync` exceeds 1. The wave path feeds a value at most `0.99`.

**Intended.** Non-decreasing on `[0, 1]`, strictly increasing after `0.05` (vortex) and `0.01` (sync), and at most 1 for sync inputs at most 1.

**Proposal.** Restate 4a–4c that way in the handwritten file. No engine change. The Lean bounds already exist; the monotonicity lemmas are still to write.

## Fingerprint injectivity

**Status.** Theorem 8, proven with a correction. `fingerprint_collides_near_one`, `fullTdf_bounds`.

**Timeline.** `b93379f8` (22 May 2026) replaces the raw `10^16`–`10^17` TDF with `5.781×10^12` plus `round(frac(raw/10^9) · 10^8) mod 10^8`, because the raw value broke JavaScript integer modulo.

**Root.** The handwritten sentence is a probability. The map is deterministic. Produced TDFs that differ by `≥ 10^4` have different fingerprints with certainty. Distinct raw values can share a fingerprint when the fractional part rounds onto `10^8` and collapses to `0`.

**Intended.** A fine-structure code, not an injective encoding of the raw magnitude, and not a probability.

**Proposal.** Say that in the TDF docs. Do not remove the fingerprint. It is what keeps the hammer inside the safe integer range.

## Push, and `R ≥ 0.577` in 15 steps

**Push.** `ece3751a` (28 May 2026) selects `+π/4` or `−π/4` from the activity class for the whole run. `push_not_equal_and_opposite`: at equal phases, both directed sines in a push step are `sin(π/6 + π/4)`, the same positive number. The offsets of the two modes are opposite. The two forces inside one push step are not. The slogan “equal and opposite” fits the mode pair, not the pairwise residual. No code change. The theorem is the correction of the slogan.

**Convergence.** Theorem 5b and the identity line are Open. The handwritten estimate was about 160 steps, then a 500-draw sample with minimum `0.587`. `1/√3 ≈ 0.577` is the scale of three incoherent phases, not a proved floor. `drift_after_twenty` is the proved bound: twenty steps move a frequency by at most 10. Leave the universal claim open until there is a proof or a counterexample initial condition.

## Weights, the 63%, and the collision line

**Theorem 9.** The file computes `0.5477 / 0.9800 = 55.9%` and the statement says 63%. The 63% is false beside that division. The weights remain a design choice. Change the handwritten sentence to the file’s own quotient, or drop the percentage. Do not retune the engine to chase it.

**Theorem 14 and the identity collision line.** The split `0.65 / 0.35` is exact. “Cannot flip a REJECT to a PASS” is false for the quiet full-box cuts: physical weighted sum `0.49` and neural `(0, 0)` is below `0.50`; neural `(1, 1)` yields `0.84`, which is at least `0.82`. The section’s own step 2 already requires only `0.47` of physical weight. Restate the claim as a bound of `0.35`, and say a flip happens when the score sits within that distance of a cut. Name the cut. The hammer’s cuts are not these cuts.

**7D redistribution.** On `main`, 7D does not rescale when the neural inputs are 0. The Lean branch’s `computeFullBoxResonance` does. Theorem 3 is the 6D branch on both. The hammer still passes `0.5, 0.5` for a missing sun embedding, so neither absent-branch runs on that call. Do not describe the live hammer as if it renormalizes.

## `L` as Wave + Particle + Field

**Root.** `docs/blurrn-codex/Blurrn-Quantum-Codex-v4.5-to-v4.8-Complete-Research-Spec.md` Part 1. `codexData.ts` says `L = 3` is Yeshua’s light and the Trinity: Father, Son, Holy Spirit.

**Intended.** The Persons. The wave/particle/field sentence is a Dynamo gloss.

**Proposal.** When that research spec is next opened, put the gloss in a Dynamo note and leave the parent’s sentence as the definition. No code change. `L` in the constants module is already `3`.

## What the checker got wrong, and what it got right

The checker did not get the infinite sentences wrong. It refused to say them. That was a limit of `ℝ`, and `ENNReal` removes it.

It got the rounding right (`1.666`, `0.314`, `5.301`). It got the false equivalences right (the WSH alternate, the strict-increase claims, the 63%, the uniqueness claim, the collision ban, the integer fingerprint collision). It got the push residual right. Those are corrections of slogans and of printings. They are not corrections of Udification.

## Internal Trinitarium inconsistencies, flagged and not resolved

- Three writings of `DHQ`: `[(L × F_h) × C_TLM] / π = ∞`; `(LTP × SUF × WSH) / (time × realm)` in the README and `tlmService.ts`; `((L_5 × 745) + φ) / ((L × W) + C_h/10^8)` in the exercise template.
- `LTP_h` printed `4.05×10^25`, computed `4.05×10^26` from the lesson’s own factors.
- Puzzle `R_f`: the selection formula, the equations block’s `1.666`, and the puzzle page’s `1.618` are three answers, and the puzzle’s displayed arithmetic does not solve the equation it writes (`R_f` would need to be about `3.10`).
- Exodus 25:23–30 is the table. The `5 : 3` ratio of cubits is the ark in Exodus 25:10 (`2½ : 1½`).

`F_h` is `[5, 3]` in the constants table and `5` in the lessons. This development proves `3 · 5 · ∞ = ∞` and does not pretend the pair was a single number.
