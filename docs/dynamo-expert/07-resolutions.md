# 07 — Resolutions

Owner decisions through 1 Dec 2026. Classes are defined in `00-INDEX.md`. (A) and (C) are not independent confirmation. Nothing here adds `τ`, TDF, CTI, `DD_pp`, `P_s`, `tPTT`, or Kuramoto to `codexData.ts`.

| Item | Class | Evidence | Resolution | Lean |
|---|---|---|---|---|
| `⊕` is max, `∞` absorbs | (A) | `codexData.ts` Udification: max if either is finite; `∞` if both are | `udification` in `src/lib/udification.ts`. CTI’s XOR is `ctiFiniteEncoding`, not `⊕`. CTI numbers unchanged. | `udification_absorbs_top`, `three_oplus_zero`, `ctiFiniteEncoding_not_udification` |
| Divine frame vs human proxies | (A) for `∞`; (B) for the numerals | Constants table: `F_∞, HS, H, C_TLM = ∞`; `C_h = 3e12`, `F_h = [5, 3]`, `W = 2`, `B = T = 3153` | Those values are in both `tlmConstants` copies. v4.6 `S_L` is `+∞`. `S_L_human_display` is the `10⁶` cap. `divineSUF(0) = ∞`. | `divine_frame_constants`, `human_frame_proxies`, `suf_at_void_ne_zero`, `human_display_cap_ne_top` |
| Codex `WSH` | (A) divine; (B) the polynomial is finite | Equations block: `(L × F_h) × C_TLM` | `divineWSH` is `∞`. `(L+φ+π)(wave+harmony)` is `blurrnWaveHarmony`. | `wshDivine_eq_top`, `blurrn_wsh_at_unit_ne_top` |
| `L` and `F_h` | (C) gloss; (A) the pair | `codexData`: Yeshua’s Light, the Holy Trinity. `F_h` is `[5, 3]` | Engineering docs use that gloss. The pair is not `[5]`. | `fH_pair`, `fH_not_singleton` |
| `S_L = ∞` on `ENNReal` | (A) | The sum contains `∞` | Proved in the model chosen to match the Codex. | `sL_eq_top` |
| DHQ | (C) owner-confirmed | Three writings. `67da04c5` names `codexData` the source. Equations block and extended proofs: `DHQ = LTP/π`. README and `tlmService` use `(LTP·SUF·WSH)/(time·realm)`. `compute_dhq` is the exercise `((L_5·745)+φ)/((L·W)+(C_h/10^8))`. The product formula is the older app calculator (file present by 2025-03-15). The equations block is the doctrinal line. | Canonical form is `LTP/π`. Divine value `∞`. Finite proxy at `C_h = 1` is `45/π`, strictly between `14.323` and `14.324` (truncation, not a rounding up to `14.324`). `tlmService` is deprecated in `trinitarium-patches/`. | `dhq_eq_top` (A), `dhqHuman_bounds` (B) |
| `LTP_h` power of ten | (B), and (C) that the printing is a typo | `mathematicsData.ts` from `dfc0ae2e` (2025-03-24), the lesson’s first commit, already writes `C_h = 3e12` and `45 * 9e24 = 4.05e25`. No other `C_h` appears in that line. `45 · 9e24 = 4.05e26`. | Keep `C_h = 3e12`. The printed exponent is one decade low. Patch, not a push to Trinitarium. | `ltpHuman_value`, `ltpHuman_ne_printed` |
| Puzzle `R_f` | (B) the algebra; (C) which answer | `mathematicsData` says `1.666`. `Puzzle.tsx` fallback says `1.618`. The written product `R · ((LTP/φ)·(WSH/LEO))` does not return `SUF` at either number (`printed_resonance_misses`: `1.618 · 0.3227 ≠ 1`). The equation that yields `5/3` is `R_f = LTP_h / SUF_h(D=φ)` with `SUF = LTP/D` and `D = φ`. | Fix the equation. Keep `1.666`. The `1.618` fallback is the ratio the Codex says it updated away from. | `temple_resonance_solves`, `printed_resonance_misses` |
| Exodus `5/3` | (B) the ratios; (C) the verses | ESV: Ex 25:10 ark `2½ × 1½ × 1½`. Ex 25:17 mercy seat `2½ × 1½`. Ex 25:23 table `2 × 1 × 1½`. Gen 6:15 Noah `300 × 50 × 30`. Ex 37:1 and 37:6 repeat the ark and the mercy seat. | `2½/1½ = 5/3`. The table is not. Two witnesses for the tabernacle ratio: Ex 25:10 and Ex 37:1. The mercy seat is the same ratio again (Ex 25:17, Ex 37:6). Gen 6:15 is a second object, breadth to height `50/30 = 5/3`. | `ark_ratio`, `table_ratio_ne`, `noah_breadth_over_height` |
| Strict increase on a constant prefix | (B) | `calVortex` uses `max(0.05, x)`. `calSync` uses `max(0.01, x)`. | Not strictly increasing on `[0, 1]`. Non-decreasing on `[0, 1]`, strict only after the floor. | `vortex_floor_not_strict`, `sync_floor_not_strict` |
| 63% vs 55.9% | (B); the Monte Carlo is (D) | The file divides `0.5477 / 0.9800`. | `5477/9800 ≠ 63/100`. Replace 63% with that quotient. Do not retune weights. The 50,000-vector sample was not rerun. | `spread_not_63` |
| Neural collision vs quiet REJECT | (B) | Quiet cuts `0.50` and `0.82`. Live weights: neural `> 0` keeps `0.175 + 0.175`. Exact `0` redistributes `+0.0875` and is a different function. | `0.49 + 0.35·0.001 < 0.50` and `0.49 + 0.35 = 0.84 ≥ 0.82`. A tiny positive neural pair can cross. The slogan is false for those cuts. Hammer thresholds were not changed. | `quiet_flip_at_live_weights` |
| 160 steps vs 500 samples | (B) for the count; (D) for “every initial condition” | The discarded estimate is `8 / 0.05 = 160`, not 15. Five hundred draws are a sample. | Drop “every time” and “15 steps.” Keep the sample labeled as a sample. | `estimate_was_160_steps`, `fifteen_ne_one_sixty` |

## Modeling layer, resolved back to the Codex

Owner decision, 1 Dec 2026, clarified the same day: these terms are engine extensions and must map back onto a Codex quantity. They are not doctrine and are not to be inserted into `codexData.ts`.

| Term | Codex quantity | Finite form | Limit | Class | If it does not reach `∞` |
|---|---|---|---|---|---|
| `tPTT` | `LTP`’s energy side | `scale · speed`. The engine speed is `3×10⁸`, linear, not `45 C²`. | `tpttAtSpeed_tendsto`: positive scale times speed → `+∞`. | (B) the limit; (C) the identification with `LTP` | `tptt_shape_ne_ltp_human`: linear is not the quadratic lesson. Both still diverge. |
| raw TDF | a displacement built from that energy, `τ`, and a positive divisor | `(scale · speed · τ) / bhs` | `rawTdfAtSpeed_tendsto` → `+∞` | (B); (C) that this is the human shadow of an infinite Codex score | The fingerprint TDF the hammer returns is bounded (`produced_tdf_embedding_ne_top`). Modeling error. Proposed fix: call the raw product the resolving proxy and the fingerprint a finite index. The hammer number was not changed. |
| `τ = 0.865` | no table constant | positive multiplier | `positive_factor_preserves_top`: `τ · ∞ = ∞` if `τ ≠ 0`. `tau_ne_temple`. | (B) not `φ`; (A) preservation; (C) not doctrine | Modeling error if cited as Codex. Proposed fix: keep the label “engine coefficient.” Do not retune. |
| CTI | `S_L` via `⊕`, not via XOR | clamped XOR, at most `10⁶` | Divine reading `a ⊕ ∞ = ∞` (`udification_absorbs_top`). | (A) the max reading; (B) `ctiClamped_embedding_ne_top` | The clamp cannot be `S_L`. The band `(0.8, 1)` is empty for XOR and for `max` once an operand is `≥ 1`. It remains an engine-doc issue: do not treat that band as a pass condition. The XOR numbers were not changed. |
| `DD_pp` | `L`, `φ`, and `π`, the same `π` as `LEO` and `DHQ` | `(π/2)/(L φ) = π/10` | Finite on purpose. | (B) `ddpp_resolves_to_codex_constants` | Does not tend to `∞`. It is a finite ratio of finite Codex constants. |
| `P_s` | `φ / DD_pp` | `50/(3π)` at chlorophyll 1 | `ps_embedding_preserves_top`: that positive scale times `∞` is `∞`. | (B) the quotient; (A) the product with `∞` | The factor itself stays finite. |
| Kuramoto `R` | not `WSH` | `0 ≤ R ≤ 1` | `wshHuman_tendsto`: `45 C → ∞` is the harmony proxy. `kuramoto_order_not_wsh`: `ofReal R ≠ ∞`. | (B) | Modeling error to call `R` the Codex harmony. Proposed fix: leave `R` as coherence. Point harmony’s divine limit at `WSH`. The oscillator was not retuned. |

## Behavior that changed

- v4.6 component `S_L` is `+∞` for every TDF. The proof string names the display proxy. The time-shift status reads `∞ (divine frame)`. Experiment logs that store `S_L` store `Infinity`.
- `compute_tdf` still returns `TDF × φ` under the key `S_L`. The glossary says that product is not the Codex sum.
- CTI’s integer result is unchanged.
- Solar governance scores and verdicts were not retuned.
- `τ`, the fingerprint TDF, and Kuramoto were not retuned. The fixes above are labels and proofs.

Trinitarium edits are patches under `docs/dynamo-expert/trinitarium-patches/`. They were not pushed.
