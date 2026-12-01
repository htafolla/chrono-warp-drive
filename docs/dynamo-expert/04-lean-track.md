# 04 — The Lean track, as a checker

Fetched `origin/cursor/lean-dynamo-proofs-4f38` at `4c48b7dd` (1 Dec 2026, “docs: restore the Codex and record the Lean reading beside it”). That commit is ahead of the `7dd99a7e` snapshot used in Blocks 1–2. `lean/RECONCILIATION.md` is present. The Codex files on that commit match `main` byte for byte. `docs/DYNAMO-CURRENT-STATE.md` on that commit was edited so several cells match the code. This note does not treat the checker as more authoritative than the Codex or than `01b-trinitarium.md`.

Toolchain: Lean `v4.36.0`, Mathlib `v4.36.0`. `Dynamo.AxiomAudit` rejects any declaration in the `Dynamo` namespace that depends on an axiom other than `propext`, `Classical.choice`, and `Quot.sound`. That bans `sorry` and `native_decide`. The carrier is `Rat` and `Real`, not binary64, except where an integer below `2^53` is modeled exactly. SHA-256 is an abstract injective digest.

The checker’s own README says it did **not** give `⊕`, `S_L = ∞`, `C_TLM = ∞`, or `F_∞` a meaning. Those rows are **Open** in the reconciliation, with the explicit why-line “a choice of model. It is not a counterexample.” That is the right status for a checker that stayed inside the reals. It is not a proof that the Codex sentences are false.

The carrier for those sentences is `ENNReal` (`ℝ≥0∞`), not `EReal` and not `ℝ`. On `ENNReal`, `max` has `0` as identity and `∞` as absorber, a positive multiple of `∞` is `∞`, and `a / 0 = ∞` when `a ≠ 0` (`ENNReal.div_zero`). The real encoding of division by zero returns `0`, which would make the product form of `S_L` come out `0`, the opposite of the Codex. `01b` named `EReal` before that division fact was checked. Block 6 uses `ENNReal`. Addendum 2 of `codexData.ts` (the line at 619) says the symbols reflect vastness. They are not a picture of God.

`τ`, CTI, TDF, `DD_pp`, `P_s`, `tPTT`, and Kuramoto are Blurrn additions. They are not in `codexData.ts`. A row about them is a row about the child, not about Udification.

---

## 1. What each module is doing

### Fingerprint (`Dynamo.Fingerprint`)

The engine’s `tPTT`, the round-and-mod fingerprint, and the produced TDF.

- `tPTT` is `T_c · (P_s / E_t) · (5/3) · (3×10^8 / Δt)` on the rationals. `tPTT_pos`: positive arguments give a positive value.
- `frac` is the fractional part. It lies in `[0, 1)` and ignores added integers.
- `fingerprintOfFrac` rounds half-up and reduces mod `10^8`. `fingerprint_collides_near_one`: a fraction close enough to 1 rounds to `10^8` and collapses to `0`, the same fingerprint as fraction `0`. The map is not injective.
- `fullTdf` is `5781×10^9` plus that fingerprint. `fullTdf_bounds` puts it in `[5.781×10^12, 5.781×10^12 + 99999999]`. `fullTdf_lt_two_pow_53` puts it under the binary64 integer limit. `tdfBase_divisible_by_million` and `produced_tdf_mod_million`: the base is divisible by `10^6`, so the residue the oscillators read is the fingerprint’s residue.
- `computeTDF` and `computeFullRaw` return `0` when the black-hole sequence is `0` (`guards_agree_at_zero`). `clampTDF` clamps to `±10^15`.
- `tdfCascade` is below 100.

### Black hole (`Dynamo.BlackHole`)

- `bhs` is the real remainder of `3 · voids · (5/3)^n` modulo `π`, in `[0, π)`.
- `bhsArg_rat`, `bhsArg_pos`: the argument is a positive rational when the void count is.
- `bhs_ne_zero`, `proposal_bhs_ne_zero`: a positive rational is not an integer multiple of `π`, so the remainder is not zero. Proposal voids are the constant 7.
- `syncEfficiencyRaw` is `1 − |seq1 − seq2| / π`. `syncEfficiency_raw_can_be_negative` at a gap of 4. `syncEfficiency` clamps that to `[0, 1]`. `modulus_can_hold_the_gap`: 4 is less than `π · 5/3`, so a gap of 4 still fits the expanded modulus the dual-sequence formula uses, and the raw efficiency can still be negative.

### Calibration (`Dynamo.Calibration`)

- `calSync` is `max(0.15, 0.15 + 0.85 · max(0.01, x)^0.35)`. `calSync_gt_floor`: always strictly above `0.15`, so the outer max never binds. `calSync_le_one_of_le_one`: at most 1 on `(−∞, 1]`. `calSync_can_exceed_one`: greater than 1 at input 2.
- `calVortex` is `max(0.05, x)^(1/4)`, positive, and at most 1 when the input is at most 1.
- `waveValue` bounds the wave expression the calculator writes (`min(main + 0.1, 2)` under amplitude and sine hypotheses).

### Weights (`Dynamo.Weights`)

- `clampScore` lands in `[0.15, 0.98]`.
- `dot6` is the 6D weighted sum. The six weights sum to 1. On the unit box the sum lies in `[0, 1]`.
- `dot6Physical` is the four physical weights plus `0.0875` each. They sum to 1. The all-ones vector scores 1 and passes the quiet cut (`sixD_physical_can_pass`).
- `dot7` is `0.88` times the six weights, plus gematria `0.12`. Those seven coefficients sum to 1. The two neural coefficients sum to `77/250 = 0.308`. Without them the remaining mass is `173/250`.
- `dot7Absent` rescales the five surviving weights to sum to 1. The all-ones vector then scores 1 and passes quiet (`sevenD_absent_can_pass`). This matches an edit on the Lean branch’s `computeFullBoxResonance`, not the function on `main`. On `main`, 7D never rescales. On both trees the hammer still passes `0.5, 0.5` when the sun embedding is missing, and `0.5 > 0`, so the absent-branch does not run on that call.
- `verdictOf` is monotone in the score when the weak cut is at most the strong cut.

### Kuramoto (`Dynamo.Kuramoto`)

- `mod2pi` lands in `[0, 2π)` and is the identity there. A turn in `[0, 1)` becomes the phase `2π · turn`.
- `orderParameter` is the modulus of the mean of `e^{iθ}`, equal to the sine-cosine formula, in `[0, 1]` when there is at least one phase. One phase has order 1 (`single_phase_order`).
- `phaseCoherenceGuard` returns 0 when fewer than two phases are supplied. `coherence_guard_disagrees`: that guard is not the order parameter. The governance path does not use the guard.
- `phaseAlignment` clamps `R` to `[0.15, 0.99]`.
- `kuramotoDeriv` adds `(K/(N−1))` times the coupling sum, `K = 1/2`. `deriv_within_K`: one step moves a frequency by at most `1/2`, for every phase offset. `drift_after_twenty`: twenty such steps drift a frequency by at most 10.
- `coupling_residual`: `sin(δ+φ) + sin(−δ+φ) = 2 sin φ cos δ`.
- `push_not_equal_and_opposite`: at equal phases, push’s offset `π/6 + π/4` makes both directed sines the same positive number. The two forces do not cancel. Pull is a different mode (`−π/4`), not the negation of that pair inside one step.
- `step_commutes_with_swap` and `proposal_sun_step_symmetry`: one step, swapping proposal and sun, swaps oscillators 0 and 1. The development does not lift that to all 20 steps.
- `initialOmega_range`: an initial frequency from a turn in `[0, 1)` lies in `[0, 2)`.

### FNV (`Dynamo.Fnv`)

- `fnv1a` is the 32-bit FNV-1a step (offset `2166136261`, prime `16777619`). `jsAbs` is the JavaScript `Math.abs` of the signed bit pattern.
- `proposalBhsN` is `2 + (hash mod 4)`, hence in `{2, 3, 4, 5}`.
- `proposalPs` is `0.1 + (hash mod 100000) / 100000`, in `[0.1, 1.1)`.
- `proposalTc` is `0.5 + wordCount/50 + 0.5 · unique/total`, at least `0.5`.
- `deltaT` is `1 + 2 · activityOrdinal`, at least 1. `proposalVoids` is 7.
- `nonce_changes_bhsN` and the three residue theorems: changing the hashed suffix changes `bhs_n` or the `P_s` residue for the concrete strings the file uses. The checker’s README says the live suffix is no longer a timestamp. On `main`, `deriveProposalCodexParams` still mixes `floor(timestampMs/1000)` into that suffix. The two trees disagree about the clock. This note follows `main` for the engine and records the Lean branch’s claim as the checker’s model of a later edit.

### Gematria (`Dynamo.Gematria`)

- Digit sum preserves value mod 9. `digitalRoot` for `n > 0` is `1 + (n − 1) mod 9`, in `1..9`, congruent to `n` mod 9. `digitalRoot 26 = 8`.
- Non-letters add nothing. `'A'` and `'a'` have the same ordinal.
- `densitySim` is `1 − |p − s| / (s + 1)`. `densitySim 26 1 < 0`. A single `z` against a single `a`, plus the zero bonuses the file plugs in, falls below `0.15`, and the clamp (`clampResonance`) puts it on the floor `0.15` (`zAgainstA_hits_floor`).

### Hash chain (`Dynamo.HashChain`)

- `implHash` pairs the previous digest with the payload. It is injective. A different previous digest changes the hash.
- `verifyContainer` is true exactly when the expected digest equals that recomputation.
- `tamper_breaks_suffix`: editing one payload changes every recomputed digest from that record through the tip.
- `legacyHash` ignores the previous digest. `legacy_tail_survives_earlier_edit`: a later legacy digest can stay valid after an earlier payload edit. The walk of real links is not the old loop that repeated one parent (`repeated_parent_is_not_the_walk`).

### Codex claims (`Dynamo.CodexClaims`)

- `phi_ne_decimal_1666`, `phi_sub_1666`: `5/3 − 1.666 = 1/1500`.
- `ddpp_eq_pi_div_ten`, `ddpp_two_writings`: `(π/2)/(L·φ)` and `(π/4 − (−π/4))/(L·φ)` are the same, and with `L = 3`, `φ = 5/3` the value is `π/10`. `ddpp_ne_314_thousandths`: that is not `0.314`.
- `psCodex_eq`: at chlorophyll 1, `φ / DD_pp = 50/(3π)`. `psCodex_ne_5301_thousandths`: that is not `5.301`.
- `wsh_alternate_disagrees`: at `W = 1`, `H = 0`, `(7.80759 + W + H)(W + H)` is strictly larger than `(L + φ + π)(W + H)`.
- `momentum_weights_sum`, `momentum_bounds`: `1/2 + 3/10 + 1/5 = 1`, and the blend stays in `[0, 1]` when the inputs do.
- `tmo_axis_weights`: `0.35 + 0.25 + 0.30 = 0.9`. `tmo_clamp_bounds`: the clamp is `[0.08, 0.98]`. `harmPotential` is the clamped `1 − 1.5·concern`, in `[0, 1]`, and the unclamped expression is negative at concern 1.
- Tension predicates partition the score at `0.60`, `0.40`, `0.25`.
- `ambient_intervals_retired` and `proposal_hash_is_not_keccak` record that the old minute figures and the keccak wording are not the implementation the checker is reading.

### Axiom audit

`dynamo_axiom_audit` walks every theorem and definition in `Dynamo` and errors if a non-standard axiom appears. It is a build gate, not a physics claim.

---

## 2. The forty rows, and where the model is the limit

The reconciliation counts 40 rows: 11 proven exactly, 8 proven with a correction, 8 disagree, 13 open. Identity’s six sentences restate theorems 1–16 and are counted again because a reader meets them first.

### Open, because the carrier was the reals — the Codex is not thereby false

| Claim | What a faithful model does |
|---|---|
| `S_L = ∞` and `⊕` | `⊕` is `max` on `EReal`. `3 ⊕ 0 = 3`. `∞ ⊕ (5/3) = ∞`. The Udification sum contains `∞`, so it equals `∞`. Block 6 proves these. |
| `C_TLM = ∞` inside `LTP`, `SUF`, `LEO`, `DHQ` | With `C_TLM = ⊤` and positive finite factors, each product or quotient is `⊤`. |
| `(L · F_∞ · HS · H) / D_BH = ∞` with `D_BH = 0` | State the void rule: a positive-infinite numerator over `0` is `⊤` in this language. Block 6 axiomatizes that case inside the development by a named definition, not by pretending `EReal` division by zero is already that rule. |
| `CTI = (TDF · cascade) ⊕ (τ · φ^n)` and the band `(0.8, 1)` | Under Udification’s `⊕`, both operands of the engine’s CTI are finite and positive, so `⊕` is `max`. The max is the huge TDF term, not a number in `(0.8, 1)`. The band is a different sentence from the formula. Leaving `⊕` undefined left the band untestable. Defining `⊕` as specified **refutes the band**, and it does so without calling the operator an error. The JavaScript XOR-after-floor is a third sentence, a Dynamo encoding. |
| Theorems 12 and 13 | The clamp identities are ordinary and were left unformalized. Absence is scope. |
| Theorem 5b and identity’s “every time” | The checker proves a drift bound, not arrival at `0.577` in 15 steps. No counterexample was computed. The handwritten argument does not prove the universal claim either (`03`). Open is the honest status. A counter-model would be one initial condition whose order parameter stays below `0.577` at step 15. That search was not part of this package. |
| Theorems 7 and 16, and identity’s `0.20` and `±0.02` lines | Short lemmas about a weighted sum. Unformalized, not refuted. |
| Theorem 17 | The chained digest is proved. Redis, NOAA, and “the vortex is the data” are not. |

### Precision, where the checker is right and the printing is the rounding

- `φ = 1.666` is not `5/3`. The difference is `1/1500`. The doctrine (`01b`) is the fraction. The decimal is how the codex JSON and several Blurrn pages print it. Lean did not need to delete the decimal. The intended constant is `5/3`.
- `DD_pp ≈ 0.314` is `π/10` exactly, and the two writings are one expression. The four-decimal photon scale `≈ 5.301` is `50/(3π)` exactly, at chlorophyll 1. Both “proven with a correction” rows are the exact form of a printed rounding. They agree with the Codex’s own fraction.

### The sentence as written is false, and the checker’s counterexample matches the text

These are not failures to model infinity.

- **WSH alternate.** `(7.80759 + W + H)(W + H)` is not `(L + φ + π)(W + H)`. At `W = 1`, `H = 0` the alternate is larger. The intended formula is the primary product. The alternate is a bad expansion: `7.80759` was `L + 1.666 + π`, and then `W + H` was added inside the first factor. Keep the primary. Drop the alternate as an equivalent form.
- **Theorem 4a and 4b, “strictly”.** Both proofs already exhibit a constant prefix. The statements overclaim. The repaired statements are in those proofs.
- **Theorem 4c’s `0.15` floor on `calVortex`.** Not proved as a minimum of that function. The function’s minimum on `[0, 1]` is near `0.47`. The composite clamp is a different function.
- **Theorem 9’s 63%.** The same file computes `55.9%`. The 63% figure is a wrong quotient.
- **Theorem 14 and the identity collision line.** Physical weighted sum `0.49` with neural inputs `0` is a quiet full-box REJECT under the cuts REJECT `< 0.50` and PASS `≥ 0.82`. Both neural inputs at `1` add `0.35` and yield `0.84`, a PASS. The section’s step 2 already requires only `0.47` of physical weight. The weight split `0.65 / 0.35` is exact. The ban on flips is not. A faithful restatement: the move is at most `0.35`, and a verdict flips when the score sits within that distance of a cut.
- **Theorem 15.** Any positive rational base keeps BHS off zero over the reals. Uniqueness is false. The temple measure remains the axiom it is in `01b`.
- **`calSync` above 1.** True at input 2. The informal theorem only claimed the unit interval, where the value is at most 1. Both facts stand. The wave path feeds an input at most `0.99`.
- **Push is not equal-and-opposite** inside one push step at equal phases. The design intent of `±π/4` is that push and pull are opposite modes, one of them chosen for the run. It was not that the two directed forces in a single push step cancel. Lean’s theorem is about the step the code runs. It does not misread the theology. It does correct a slogan that the two forces cancel.
- **Fingerprint collision near 1.** Proved. Theorem 8’s probability sentence is the wrong shape for a deterministic map.

### Where this checker and `main` are not looking at the same function

- 7D neural-absent rescaling is code on the Lean branch. `main` does not rescale 7D. Theorem 3 remains about the 6D branch on both.
- The proposal nonce on `main` still includes `floor(timestampMs/1000)`. The checker’s README says that suffix is no longer a timestamp. A determinism claim has to name the tree.

---

## 3. Concrete statements worth adding

Block 6 adds the extended-real ones. These are the other repairs, stated so a later development can pick them up. They are proposals, not edits to this package.

1. `calVortex` is non-decreasing on `[0, 1]` and strictly increasing on `[0.05, 1]`. `calSync` is non-decreasing on `[0, 1]` and strictly increasing on `[0.01, 1]`, and `calSync x ≤ 1` if `x ≤ 1`.
2. For the quiet cuts REJECT `< 1/2` and PASS `≥ 82/100`, there exist physical weights summing to `49/100` such that neural `(0, 0)` is REJECT and neural `(1, 1)` is PASS. The `0.35` bound stays.
3. `5/3 − 1666/1000 = 1/1500` is already proved. Add the positive statement the doctrine wants: the temple measure is the axiom `φ = 5/3`, and `1.666` is not a second constant.
4. Do not encode Udification’s `⊕` as `Int.xor`. If the JavaScript XOR stays, name it `ctiMachine` and prove it is not `max`.
