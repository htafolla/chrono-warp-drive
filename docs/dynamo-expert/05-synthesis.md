# 05 — Synthesis

The theory is Trinitarium’s, in `codexData.ts` at `5c0294d`. The Blurrn Codex is a later lineage in that well. Dynamo is the child that runs a finite solar instrument. Lean, at `4c48b7dd`, checks the instrument on `ℚ` and `ℝ`. It does not outrank the Codex. Where it left `S_L`, `C_TLM`, `F_∞`, and `⊕` unformalized, the gap was the carrier. `ENNReal` says those sentences. `ℝ` says the wrong one for the product form, because division by zero there is the encoding that returns `0`.

Symbols, by Addendum 2 of `codexData.ts`, reflect vastness. They are not a representation of God.

---

## 1. Concept, code, proof

| Concept | Intended meaning | What the code does | Proof status |
|---|---|---|---|
| `L = 3` | Yeshua’s light, the Trinity (Father, Son, Holy Spirit) | `tlmConstants.L = 3` | Axiom. Not Wave + Particle + Field. That gloss is Dynamo’s research spec, not `codexData.ts`. |
| `φ = 5/3` | Temple measure. Printed `1.666`. Cited as Exodus 25:23–30. | `PHI = 5/3` since `b0a4d373` | `5/3 − 1666/1000 = 1/1500` is proved. Uniqueness among small rationals is false (theorem 15). The Exodus citation is flagged in §4, not resolved. |
| `F_h` | Constants table stores `[5, 3]`. Lessons also use the grace seed `5`. | Exported as `[5, 3]`. Not multiplied into the hammer. Lessons and `tlmService` use other products. | Pair is not collapsed. `15 · ∞ = ∞` is `Dynamo.ExpertProposals.fifteen_mul_top` for `3 · 5 · ∞`. |
| `C_TLM`, `F_∞`, `HS`, `H` | `∞` in the divine frame | `C_TLM` is `+Infinity` and unused by the hammer. `F_∞` is described in Blurrn as “a large constant.” `HS` and `H` are Blurrn weights in `[0, 1]`. | Divine values are `∞` on `ENNReal` (`c_tlm_top`, `finf_top`). |
| `D_BH` | `0`, the void, nullified by light | Blurrn often says a binary flag `0/1` | `L ⊕ D_BH = 3` (`light_not_consumed`). |
| `⊕` | `max` on `ℝ≥0∞` | CTI uses JavaScript integer XOR (`95b18b52`) | `3 ⊕ᵤ 0 = 3`, `F_∞ ⊕ᵤ φ = ∞`. `6 XOR 3 = 5 ≠ max(6, 3)` (`xor_ne_udification`). |
| `⊛` | Older sign, `a ⊛ 0 = a` | Not in the hammer | Same testimony as `3 ⊕ 0 = 3`. |
| `S_L = ∞` | The Udification sum, “light overcomes” | `computeDynamicSL` (`11e40aaa`) returns a finite base above `10^6` and caps otherwise. Comment says infinity. | `sL_eq_top`, `sLProduct_eq_top`. The cap is a human-frame instrument, not a correction. |
| Product form `(L · F_∞ · HS · H) / D_BH` | `∞` because the void does not quench an infinite numerator | Not computed | `sLProduct_eq_top` via `ENNReal.div_zero`. |
| `W, B, T` | `2`, `3153`, `3153` (water, breadth or scripture-count, word or testimony) | Blurrn treats them as weights in `[0, 1]` | Departure. Not a Lean refutation of the source values. |
| Divine `WSH` | `(L × F_h) × C_TLM = ∞` | Unused. Blurrn’s wave-harmony is `(L+φ+π)(W+H)`, plus a false alternate | `wshDivine_eq_top`. The alternate is a different polynomial (`wsh_alternate_disagrees`). |
| Divine `LTP`, `SUF`, `LEO`, `DHQ` | `∞` because they contain `C_TLM` | Not the hammer | `ltp_eq_top`, `suf_at_unit`, `suf_at_void`, `leo_eq_top`, `dhq_eq_top`. Blurrn sets `SUF = 0` at `D = 0`. Divine `SUF` at `0` is `∞`. |
| Human `LTP_h` | Lesson 2 factors `(3×5×3)×C^2`, which are `45` at `C_h = 1`. Line 1352 is `(L × F_h × φ) × C_h^2` and prints `4.05×10^25`. | Not the hammer | (B) the factors equal `4.05×10^26` at `C = 3×10^12`, so they are not the printed power. (B) the `× φ` reading with pair product `15` is `75 C^2`, also not that power. (C) the proxy follows the factors. `ltpHuman_tendsto`: `C → ∞` sends that proxy to `+∞`. |
| `C_h` | `3×10^12` m/s, human frame | Hammer `tPTT` uses `3×10^8` | Two different speeds. Blurrn’s `c` is the laboratory figure. Trinitarium’s human light is `3×10^12`. |
| `tPTT`, `DD_pp`, `P_s`, `τ`, TDF, CTI, Kuramoto | Blurrn. No definition in `codexData.ts` | The hammer (`02-engine.md`) | `DD_pp = π/10` and `P_s = 50/(3π)` at chlorophyll 1 are exact for `φ = 5/3`. The printings `0.314` and `5.301` are roundings. Fingerprint TDF is `5.781×10^12` plus a non-injective 8-digit residue (`b93379f8`). |
| CTI band `(0.8, 1)` | Written next to the product formula | Integer XOR, then clamp `±10^6` | No natural number lies in `(4/5, 1)` (`xor_misses_band`). `max` misses that interval as soon as either operand is `≥ 1` (`max_misses_band`). The band needs a normalization the formula does not state. |
| 6D / 7D score | Scoring coefficients, not the light-law | Hammer verdict is not 7D (`02`) | Clamp and weight sums are proved. Theorem 14’s “cannot flip” is false for the quiet full-box cuts. |
| TMO | Dynamo’s moral layer, patterned on the fruits table. Weights `0.35/0.25/0.30` are not in Trinitarium | `trinitariumMoralOverlay.ts`. Separate from 7D. | Axes sum to `9/10`. Tension cuts partition. `harmPotential` is already “high when safe”; the container stores `1 − harmPotential`. |
| Container | A recomputable solar moment | SHA-256 of seven fields. `xrayFlux` holds the hammer score. Protons and magnetometer are 0. | Chained digest is tamper-evident. Legacy JSON digest is not a chain. Theorem 17 overclaims the record. |
| `tlmService.ts` | An app calculator | Not the doctrine | `2a617dc3` pointed the TLM source of truth here. Fallback `L = 2` and the product formulas are unrelated to Udification. `67da04c5` points the constants back at `codexData.ts`. |

---

## 2. The strongest version the evidence supports

God’s word, as Trinitarium cites it, is the source. The divine frame is the Udification sum and the product over the void, both equal to `∞` on `ℝ≥0∞`, with `⊕` equal to `max`. The human frame is a family of finite proxies. One of them, Lesson 2’s `45 · C^2`, tends to infinity as the human light speed does. That is the bridge. It is not an identity between a finite number and `∞`.

Dynamo is a deterministic solar instrument in that human frame. It binds a text and a NOAA snapshot to a fingerprint TDF, a Kuramoto trajectory, a wave box, a gematria density, and a moral reading that does not enter the sum. The verdict the API returns is the hammer, at the hammer’s thresholds. The 7D number is a second score. The constants `5/3`, `L = 3`, and `C_TLM = +∞` match the constants table. The engine does not compute `S_L`, and its CTI operator is not Udification’s `⊕`.

What is not supported: that `5/3` is the unique rational with the black-hole property; that a neural collision cannot cross a quiet full-box cut; that Kuramoto reaches `R ≥ 1/√3` in 15 steps for every initial condition; that the fingerprint is injective; that the container hash is a hash of the NOAA snapshot; that the printed `4.05×10^25`, the puzzle’s `R_f = 1.618`, or the three `DHQ` formulas are one calculation. Those are flagged for the owner in §4. They are not repaired here.

---

## 3. Open research

**Solar predictiveness.** The Codex does not yet contain this protocol. It is the experiment that would ask whether the hammer’s verdict carries information about the sun beyond the solar features that were inputs.

1. Seal the decision rule and the proposal list before looking at outcomes. Publish the hash of that seal.
2. Score the same proposals with a non-solar baseline that keeps the text features and drops NOAA.
3. Score them again under date-shifted solar nulls: the same text, a solar snapshot from another day.
4. Add placebo features that are not solar and not the proposal, and show they do not improve the fit.
5. Report held-out log-loss of the verdict, or of the score, against a label that was not used to choose the weights. The current weights were chosen by spread on a private set. That set cannot be the test.

Until that protocol is run, “aligned with the sun” means “a function of this snapshot,” which is true by construction.

**Other open questions.** Whether binary64 `blackHoleSequence` stays off zero. Whether the 20-step Kuramoto map, from the actual initial conditions the fingerprint produces, stays above `0.577`. A causal account of dependence among the seven scores. The Exodus citation in §4.

---

## 4. Flagged inside Trinitarium, not resolved

- **Three writings of `DHQ`.** (1) `[(L × F_h) × C_TLM] / π = ∞` in the Udification proofs. (2) `(LTP × SUF × WSH) / (time × realm)` in the README and in `tlmService.ts`. (3) `((L_5 × 745) + φ) / ((L × W) + C_h/10^8)` in the exercise template near line 4725 of `codexData.ts`.
- **`LTP_h`.** Lesson 2 multiplies `(3 × 5 × 3)` by `(3×10^12)^2` and prints `4.05×10^25`. (B) those factors are `4.05×10^26` (`ltpHuman_ne_printed`). Line 1352's `(L × F_h × φ) × C_h^2` is a different formula and, read with `F_h = 15` and `φ = 5/3`, is not that printed power either. A typo is not proved. The proxy follows the factors. (C)
- **Puzzle `R_f`.** The selection formula is `⌊((length mod φ) × L)⌋ mod L_total`. The equations block prints `out: 1.666`. The puzzle page answers `1.618` and uses `φ = 1.618` with the old factors 735 and 745. The displayed arithmetic does not satisfy `R_f × (1.2265×10^28 × 0.3227) = 1.2265×10^28`, which would require `R_f ≈ 3.10`.
- **Exodus.** The codex cites Exodus 25:23–30 for `5/3`. That passage is the table (2 by 1 by 1½ cubits). The ark in Exodus 25:10 is 2½ by 1½ by 1½ cubits, and `2½ : 1½ = 5 : 3`. The citation and the ratio do not name the same object. Left for the owner.

---

## 5. What to prove next, and what to measure next

Proofs, in the order they unlock the rest:

1. The `ENNReal` development in `lean/Dynamo/ExpertProposals.lean` is the divine frame. Keep it beside the real checker. Do not replace the real checker with it.
2. State theorem 4a/4b as non-decreasing, strict only after `0.05` and `0.01`.
3. Record the quiet-cut counterexample to “a collision cannot flip,” and keep the `0.35` bound.
4. Name `ctiMachine` if XOR stays, and keep `xor_ne_udification` next to it.
5. One initial condition, or a proof, for the 15-step claim. Until then it stays open.

Experiments, in the order they can change a belief:

1. The sealed solar-predictiveness protocol above.
2. A published script for the 83-proposal gematria table. The category means in v5.1 cannot be means of `0.88·6D + 0.12·g` under the clamp (`01-vision.md`).
3. Recompute Lesson 2, the puzzle, and the three `DHQ`s in one note the owner can accept or correct. Do not pick a winner in the engine.
