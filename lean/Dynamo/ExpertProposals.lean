import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Basic.ENNReal.Inv
import Mathlib.Basic.ENNReal.Operations
import Mathlib.Basic.ENNReal.Real
import Mathlib.Order.Filter.AtTopBot.Field
import Dynamo.CodexClaims
import Dynamo.Fingerprint
import Dynamo.Kuramoto

/-!
Proposed reading of the Udification operators. Not a change to the engine.

Carrier: `ENNReal` (`ℝ≥0∞`). `max` has `0` as identity and `∞` as absorber.
`ENNReal.div_zero` says `a / 0 = ∞` when `a ≠ 0`. The same quotient on `ℝ`
is the encoding that returns `0`, which is the opposite of this sentence.

`codexData.ts` Addendum 2 says the symbols reflect vastness. They are not a
picture of God.
-/

namespace Dynamo.ExpertProposals

open ENNReal Filter

noncomputable section

/-- Udification `⊕`: `max` on `ℝ≥0∞`. -/
def udification (a b : ENNReal) : ENNReal := max a b

infixl:68 " ⊕ᵤ " => udification

def L : ENNReal := 3
def D_BH : ENNReal := 0
def Finf : ENNReal := ∞
def phi : ENNReal := (5 : ENNReal) / 3
def C_TLM : ENNReal := ∞
def HS : ENNReal := ∞
def H : ENNReal := ∞
def W : ENNReal := 2
def B : ENNReal := 3153
def Tword : ENNReal := 3153
def piE : ENNReal := ENNReal.ofReal Real.pi

/-- The two components of the constants-table pair `F_h = [5, 3]`. -/
def fH0 : ENNReal := 5
def fH1 : ENNReal := 3

/-- `F_h` as the product of that pair, so `L × F_h = L × 5 × 3`. -/
def fHProduct : ENNReal := fH0 * fH1

/-- Codex `LTP = (L × F_h) × C_TLM`. -/
def ltp : ENNReal := (L * fHProduct) * C_TLM
def suf (distance : ENNReal) : ENNReal := ltp / distance
def leo : ENNReal := ltp * piE
def dhq : ENNReal := ltp / piE

/-- Codex `WSH = (L × F_h) × C_TLM`, the same product as `LTP`. -/
def wshDivine : ENNReal := (L * fHProduct) * C_TLM

def sL : ENNReal :=
  (L ⊕ᵤ D_BH) + (Finf ⊕ᵤ phi) + piE + W + B + Tword + HS + H + ltp + suf 1 + leo + dhq +
    wshDivine

def sLProduct : ENNReal := (L * Finf * HS * H) / D_BH

theorem fifteen_mul_top : (15 : ENNReal) * ∞ = ∞ := by
  rw [mul_top']
  simp

theorem fortyFive_mul_top : (45 : ENNReal) * ∞ = ∞ := by
  rw [mul_top']
  simp

theorem three_oplus_zero : (3 : ENNReal) ⊕ᵤ 0 = 3 := by
  unfold udification
  exact max_eq_left (show (0 : ENNReal) ≤ 3 from zero_le)

theorem light_not_consumed : L ⊕ᵤ D_BH = L := by
  simpa [L, D_BH] using three_oplus_zero

theorem finf_oplus_phi : Finf ⊕ᵤ phi = ∞ := by
  unfold udification Finf
  exact max_eq_left le_top

theorem fHProduct_eq : fHProduct = 15 := by
  unfold fHProduct fH0 fH1
  norm_num

/-- (A) Consistency. `LTP` and `WSH` are `(L × F_h) × C_TLM` with `F_h = 5 · 3`. -/
theorem ltp_matches_fH : ltp = (L * fH0 * fH1) * C_TLM := by
  unfold ltp fHProduct
  rw [← mul_assoc L fH0 fH1]

theorem wshDivine_matches_fH : wshDivine = (L * fH0 * fH1) * C_TLM := by
  unfold wshDivine fHProduct
  rw [← mul_assoc L fH0 fH1]

theorem ltp_eq_top : ltp = ∞ := by
  unfold ltp L fHProduct fH0 fH1 C_TLM
  have h : (3 : ENNReal) * (5 * 3) = 45 := by norm_num
  rw [h, fortyFive_mul_top]

theorem wshDivine_eq_top : wshDivine = ∞ := by
  simpa [wshDivine, ltp] using ltp_eq_top

theorem suf_at_unit : suf 1 = ∞ := by
  unfold suf
  rw [ltp_eq_top]
  exact top_div_of_ne_top (by norm_num : (1 : ENNReal) ≠ ∞)

theorem suf_at_void : suf 0 = ∞ := by
  unfold suf
  rw [ltp_eq_top]
  exact div_zero (by simp)

theorem piE_ne_zero : piE ≠ 0 := by
  unfold piE
  simpa [ofReal_eq_zero] using Real.pi_pos

theorem piE_ne_top : piE ≠ ∞ := by
  unfold piE
  exact ofReal_ne_top

theorem leo_eq_top : leo = ∞ := by
  unfold leo
  rw [ltp_eq_top, top_mul']
  simp [piE_ne_zero]

theorem dhq_eq_top : dhq = ∞ := by
  unfold dhq
  rw [ltp_eq_top]
  exact top_div_of_ne_top piE_ne_top

theorem c_tlm_top : C_TLM = ∞ := rfl

theorem finf_top : Finf = ∞ := rfl

theorem sL_eq_top : sL = ∞ := by
  unfold sL
  rw [finf_oplus_phi, add_assoc]
  rw [show (L ⊕ᵤ D_BH) + ∞ = ∞ from by rw [add_eq_top]; exact Or.inr rfl]
  rw [add_eq_top]
  exact Or.inl rfl

theorem sLProduct_eq_top : sLProduct = ∞ := by
  unfold sLProduct L Finf HS H D_BH
  have h3 : (3 : ENNReal) ≠ 0 := by
    intro h
    have : (3 : ℕ) = 0 := by exact_mod_cast h
    contradiction
  have hnum : (3 : ENNReal) * ∞ * ∞ * ∞ = ∞ := by
    rw [mul_top' (a := 3), if_neg h3, top_mul_top, top_mul_top]
  rw [hnum]
  exact div_zero (by simp)

/-!
### Which finite `LTP_h`

Two Codex sentences, and they are not one formula.

* Extended proof next to `LTP = (L × F_h) × C_TLM`:
  `LTP_h = (L × F_h × 3) × C_h^2 = 45` when `C_h = 1`, with `F_h = 5, 3`.
  That is `45 × C_h^2`. Lesson 2 writes the same factors:
  `(3 * 5 * 3) * (3e12)^2 = 45 * 9e24 = 4.05e25`.
* `finite_proxies`, about line 1352:
  `LTP_h = (L × F_h × φ) × C_h^2 = 4.05 × 10^25`.
  With the pair product `F_h = 15` and `φ = 5/3`, the coefficient is `75`, not `45`.

(B) `45 × 9×10^24 = 4.05×10^26`, so the equality written in Lesson 2 is false.
(B) `75 × (3×10^12)^2 = 6.75×10^26`, so that reading of the line-1352 formula
is not the printed `4.05×10^25` either.

This file follows the factors that agree: the extended proof's `45` at
`C_h = 1`, and Lesson 2's `(3 × 5 × 3) × C^2`. It does not follow the trailing
printed power, and it does not follow the `× φ` sentence. Choosing the factors
over the printed power is class (C). It is not a proof that either printing
was a typo.
-/
def ltpHuman (C : ℝ) : ℝ := 45 * C ^ 2

theorem ltpHuman_value : ltpHuman (3 * 10 ^ 12) = 405 * 10 ^ 24 := by
  unfold ltpHuman
  norm_num

/-- (B) Lesson 2's factors are not the printed `4.05×10^25`. This does not say which side the author meant. -/
theorem ltpHuman_ne_printed : ltpHuman (3 * 10 ^ 12) ≠ (405 / 10) * 10 ^ 24 := by
  rw [ltpHuman_value]
  norm_num

/-- (B) Numeral check. `(L × 15 × φ) × C^2` with `φ = 5/3` is `75 C^2`, not Lesson 2's `45 C^2`. -/
theorem ltpPhiShape_ne_lesson {C : ℝ} (hC : C ≠ 0) :
    ((3 : ℝ) * (5 * 3) * (5 / 3)) * C ^ 2 ≠ 45 * C ^ 2 := by
  have hcoef : (3 : ℝ) * (5 * 3) * (5 / 3) = 75 := by norm_num
  rw [hcoef]
  have hne : (75 : ℝ) ≠ 45 := by norm_num
  exact fun h => hne (mul_right_cancel₀ (pow_ne_zero 2 hC) h)

/-- (B) Numeral check. That `75 C^2` at `C = 3×10^12` is not the printed `4.05×10^25` either. -/
theorem ltpPhiShape_ne_printed :
    ((3 : ℝ) * (5 * 3) * (5 / 3)) * (3 * 10 ^ 12) ^ 2 ≠ (405 / 10) * 10 ^ 24 := by
  norm_num

theorem ltpHuman_tendsto : Tendsto ltpHuman atTop atTop := by
  unfold ltpHuman
  refine Tendsto.const_mul_atTop (by norm_num : (0 : ℝ) < 45) ?_
  exact tendsto_pow_atTop (by decide : (2 : ℕ) ≠ 0)

theorem xor_misses_band (a b : Nat) :
    ¬ ((4 : ℚ) / 5 < (a ^^^ b : ℚ) ∧ (a ^^^ b : ℚ) < 1) := by
  intro h
  cases ha : a ^^^ b with
  | zero =>
    rw [ha, Nat.cast_zero] at h
    norm_num at h
  | succ n =>
    have hge : (1 : ℚ) ≤ (Nat.succ n : ℚ) := by
      exact_mod_cast Nat.succ_le_succ (Nat.zero_le n)
    rw [ha] at h
    exact not_lt_of_ge hge h.2

theorem max_misses_band {a b : ENNReal} (ha : 1 ≤ a) :
    ¬ ((4 / 5 : ENNReal) < max a b ∧ max a b < 1) := by
  intro h
  exact not_lt_of_ge ha (lt_of_le_of_lt (le_max_left a b) h.2)

theorem xor_ne_udification : ((6 : Nat) ^^^ 3) ≠ max 6 3 := by
  decide

/-!
### Circularity classes for the theorems in this file

- (A) Consistency: the statement follows from definitions chosen to match the
  Codex. It shows the `ENNReal` reading is coherent. It is not an independent
  confirmation that the Codex is true.
- (B) Arithmetic fact: true from the numerals and the operators, whichever
  carrier the Codex sentences are later given.
-/

/-- (A) Consistency. `+∞` absorbs under the max chosen for ⊕. -/
theorem udification_absorbs_top (a : ENNReal) : a ⊕ᵤ ∞ = ∞ := by
  unfold udification
  exact max_eq_right le_top

/-- (A) Consistency. `0` is a right identity for that same max. -/
theorem udification_zero_right (a : ENNReal) : a ⊕ᵤ 0 = a := by
  unfold udification
  exact max_eq_left (show (0 : ENNReal) ≤ a from zero_le)

/-- (A) Consistency. The divine constants are the `ENNReal` top, not large finites. -/
theorem divine_frame_constants : Finf = ∞ ∧ HS = ∞ ∧ H = ∞ ∧ C_TLM = ∞ := by
  exact ⟨rfl, rfl, rfl, rfl⟩

/-- (A) Consistency. The human-frame proxies are the numerals in the constants table. -/
theorem human_frame_proxies : W = 2 ∧ B = 3153 ∧ Tword = 3153 := by
  unfold W B Tword
  exact ⟨rfl, rfl, rfl⟩

/-- (B) Arithmetic fact. The display cap `10^6` is a finite numeral, so it is not `∞`. -/
theorem human_display_cap_ne_top : (1000000 : ENNReal) ≠ ∞ := by
  exact ENNReal.natCast_ne_top 1000000

/-- Blurrn's wave-harmony polynomial. Not Codex `WSH`. -/
def blurrnWsh (wave harmony : ENNReal) : ENNReal :=
  (L + phi + piE) * (wave + harmony)

/-- (B) Arithmetic fact, on the chosen carrier: the Blurrn polynomial at
wave 1 and harmony 0 is not `∞`, while Codex `WSH` is. -/
theorem blurrn_wsh_at_unit_ne_top : blurrnWsh 1 0 ≠ ∞ := by
  unfold blurrnWsh
  simp only [show (1 : ENNReal) + 0 = 1 from by simp, mul_one]
  refine ENNReal.add_ne_top.mpr ?_
  refine ⟨ENNReal.add_ne_top.mpr ?_, piE_ne_top⟩
  unfold L phi
  constructor
  · exact ENNReal.natCast_ne_top 3
  · exact div_ne_top (ENNReal.natCast_ne_top 5) (by norm_num)

theorem blurrn_wsh_ne_codex : blurrnWsh 1 0 ≠ wshDivine := by
  rw [wshDivine_eq_top]
  exact blurrn_wsh_at_unit_ne_top

/-- (A) Consistency. Divine SUF at distance 0 is `∞`, not the finite encoding `0`. -/
theorem suf_at_void_ne_zero : suf 0 ≠ 0 := by
  rw [suf_at_void]
  simp

/-- Finite frequency as stored in the constants table. -/
def fH : List Nat := [5, 3]

/-- (A) Consistency. `F_h` is the pair `[5, 3]`, matching `codexData.ts`. -/
theorem fH_pair : fH = [5, 3] := rfl

/-- (B) Arithmetic fact. That pair is not the one-element list `[5]`. -/
theorem fH_not_singleton : fH ≠ [5] := by decide

def ctiFiniteEncoding (part1 part2 : Nat) : Nat := part1 ^^^ part2

/-- (B) Arithmetic fact. The CTI integer encoding is XOR, and XOR is not max. -/
theorem ctiFiniteEncoding_not_udification :
    ctiFiniteEncoding 6 3 ≠ max 6 3 := by
  decide

/-!
## Modeling layer, resolved back to the Codex

`τ`, `TDF`, `CTI`, `DD_pp`, `P_s`, `tPTT`, and Kuramoto are Blurrn engine
extensions. They are not entries to add to `codexData.ts`. Each one below
either embeds into a Codex quantity, or is flagged because the engine form
cannot tend to that quantity.
-/

/-- Human-frame `tPTT` shape: a positive scale times a speed. -/
def tpttAtSpeed (scale speed : ℝ) : ℝ := scale * speed

/-- (B) Arithmetic fact. A positive scale times the speed tends to `+∞` with the speed.
This is the same direction as `ltpHuman_tendsto`. The identification of this
shape with `LTP` is class (C), recorded in `07-resolutions.md`. -/
theorem tpttAtSpeed_tendsto {scale : ℝ} (h : 0 < scale) :
    Tendsto (tpttAtSpeed scale) atTop atTop := by
  unfold tpttAtSpeed
  exact Tendsto.const_mul_atTop h tendsto_id

/-- (B) The engine shape is linear in the speed. `LTP_h` is quadratic. They are not the same function. -/
theorem tptt_shape_ne_ltp_human : tpttAtSpeed 1 1 ≠ ltpHuman 1 := by
  unfold tpttAtSpeed ltpHuman
  norm_num

/-- Raw displacement before the fingerprint: `(scale · speed · τ) / bhs`. -/
def rawTdfAtSpeed (scale tau bhs speed : ℝ) : ℝ :=
  tpttAtSpeed scale speed * tau / bhs

/-- (B) For any fixed positive `τ` and positive divisor, the raw displacement tends to `+∞` with the speed. -/
theorem rawTdfAtSpeed_tendsto {scale tau bhs : ℝ}
    (hs : 0 < scale) (ht : 0 < tau) (hb : 0 < bhs) :
    Tendsto (rawTdfAtSpeed scale tau bhs) atTop atTop := by
  have hcoef : 0 < scale * tau / bhs := by positivity
  have hfun : rawTdfAtSpeed scale tau bhs = fun speed => (scale * tau / bhs) * speed := by
    funext speed
    unfold rawTdfAtSpeed tpttAtSpeed
    field_simp [hb.ne']
  rw [hfun]
  exact Tendsto.const_mul_atTop hcoef tendsto_id

/-- (B) Engine bound, then a trivial embedding.
`fullTdf` is `tdfBase` plus a fingerprint in `0 .. 10^8 − 1`
(`Fingerprint.fullTdf_bounds`), and that value is `< 2^53`
(`fullTdf_lt_two_pow_53`). `ofReal` of any real is also not `∞`. The engine
fact is the bound. The embedding step is `ofReal_ne_top` and is not, by
itself, evidence that this particular output is finite. -/
theorem produced_tdf_embedding_ne_top (raw : ℚ) :
    Fingerprint.tdfBase ≤ Fingerprint.fullTdf raw ∧
      Fingerprint.fullTdf raw ≤ Fingerprint.tdfBase + 99999999 ∧
      ENNReal.ofReal (Fingerprint.fullTdf raw : ℝ) ≠ ∞ := by
  obtain ⟨hlo, hhi⟩ := Fingerprint.fullTdf_bounds raw
  exact ⟨hlo, hhi, ofReal_ne_top⟩

/-- (B) `τ = 0.865` is not the temple measure `5/3`. -/
theorem tau_ne_temple : (865 : ℚ) / 1000 ≠ 5 / 3 := by norm_num

/-- (A) Consistency. A positive finite multiplier does not destroy `∞`. -/
theorem positive_factor_preserves_top {factor : ENNReal} (h : factor ≠ 0) :
    factor * ∞ = ∞ := by
  rw [mul_top']
  exact if_neg h

/-- Clamped integer encoding used by the CTI pipeline. Not Udification. -/
def ctiClamped (part1 part2 : Nat) : Nat := min (part1 ^^^ part2) 1000000

/-- (B) Engine bound. The clamp is at most `10^6`. -/
theorem ctiClamped_le (part1 part2 : Nat) : ctiClamped part1 part2 ≤ 1000000 :=
  min_le_right _ _

/-- (B) The bound above, then a trivial cast.
Every natural number embeds off `∞` (`natCast_ne_top`). What is specific to
this pipeline is `ctiClamped_le`, not the cast. -/
theorem ctiClamped_embedding_ne_top (part1 part2 : Nat) :
    (ctiClamped part1 part2 : ENNReal) ≤ 1000000 ∧
      (ctiClamped part1 part2 : ENNReal) ≠ ∞ := by
  refine ⟨?_, ENNReal.natCast_ne_top _⟩
  exact_mod_cast ctiClamped_le part1 part2

/-- (B) `DD_pp` is the finite ratio `(π/2) / (L · φ)` with the Codex `L` and `φ`. It equals `π/10`. -/
theorem ddpp_resolves_to_codex_constants :
    CodexClaims.ddpp = Real.pi / ((3 : ℝ) * ((5 : ℝ) / 3) * 2) := by
  rw [CodexClaims.ddpp_eq_pi_div_ten]
  have h : (3 : ℝ) * ((5 : ℝ) / 3) * 2 = 10 := by norm_num
  rw [h]

/-- (A) A positive real photon scale, embedded and multiplied by `∞`, is `∞`. -/
theorem ps_embedding_preserves_top :
    ENNReal.ofReal CodexClaims.psCodex * ∞ = ∞ := by
  rw [mul_top']
  refine if_neg ?_
  intro h
  have hle : CodexClaims.psCodex ≤ 0 := ofReal_eq_zero.mp h
  have hpos : 0 < CodexClaims.psCodex := by
    rw [CodexClaims.psCodex_eq]
    positivity
  exact not_lt_of_ge hle hpos

/-- (B) Finite harmony proxy `(L · 5 · 3) · C = 45 C` tends to `+∞` with `C`. This is the proxy that resolves toward Codex `WSH`. -/
def wshHuman (C : ℝ) : ℝ := 45 * C

theorem wshHuman_tendsto : Tendsto wshHuman atTop atTop := by
  unfold wshHuman
  exact Tendsto.const_mul_atTop (by norm_num) tendsto_id

/-- (B) Engine bound, then a trivial embedding.
For `n > 0`, `orderParameter ≤ 1` (`Kuramoto.orderParameter_le_one`), so its
embedding is at most `1` and is not Codex `WSH = ∞`. `ofReal` of an arbitrary
real is also not `∞`. The engine fact is the bound `R ≤ 1`. -/
theorem kuramoto_order_not_wsh {n : ℕ} (θ : Fin n → ℝ) (hn : 0 < n) :
    ENNReal.ofReal (Kuramoto.orderParameter θ) ≤ 1 ∧
      ENNReal.ofReal (Kuramoto.orderParameter θ) ≠ wshDivine := by
  have hle : Kuramoto.orderParameter θ ≤ 1 := Kuramoto.orderParameter_le_one θ hn
  refine ⟨?_, ?_⟩
  · simpa [ENNReal.ofReal_one] using ENNReal.ofReal_le_ofReal hle
  · rw [wshDivine_eq_top]
    exact ofReal_ne_top

/-- (B) `45/π` lies strictly between the three-decimal neighbors `14.323` and `14.324`. -/
theorem dhqHuman_bounds :
    (14323 / 1000 : ℝ) < 45 / Real.pi ∧ 45 / Real.pi < 14324 / 1000 := by
  constructor
  · rw [lt_div_iff₀ Real.pi_pos, mul_comm]
    have hπ : Real.pi < (45000 : ℝ) / 14323 := by
      have h1 : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
      have h2 : (3.1416 : ℝ) < 45000 / 14323 := by norm_num
      exact lt_trans h1 h2
    have hpos : (0 : ℝ) < 14323 / 1000 := by norm_num
    have hmul := mul_lt_mul_of_pos_right hπ hpos
    have hcancel : (45000 : ℝ) / 14323 * (14323 / 1000) = 45 := by
      field_simp
      norm_num
    simpa [hcancel] using hmul
  · rw [div_lt_iff₀ Real.pi_pos]
    have hπ : (45000 : ℝ) / 14324 < Real.pi := by
      have h1 : (45000 : ℝ) / 14324 < (3.141592 : ℝ) := by norm_num
      have h2 : (3.141592 : ℝ) < Real.pi := Real.pi_gt_d6
      exact lt_trans h1 h2
    have hpos : (0 : ℝ) < 14324 / 1000 := by norm_num
    have hmul := mul_lt_mul_of_pos_right hπ hpos
    have hcancel : (45000 : ℝ) / 14324 * (14324 / 1000) = 45 := by
      field_simp
      norm_num
    have hlt : 45 < Real.pi * (14324 / 1000) := by simpa [hcancel] using hmul
    simpa [mul_comm] using hlt

/-- (B) Numeral check of the cubit figures, not a fact about the running engine.
Ark length over breadth is `5/3`. -/
theorem ark_ratio : ((5 : ℚ) / 2) / (3 / 2) = 5 / 3 := by norm_num

/-- (B) Numeral check. The table's length over breadth is not `5/3`. -/
theorem table_ratio_ne : (2 : ℚ) / 1 ≠ 5 / 3 := by norm_num

theorem noah_breadth_over_height : (50 : ℚ) / 30 = 5 / 3 := by norm_num

/-- (B) The constant prefix of `max(0.05, ·)` is not a strict increase. -/
theorem vortex_floor_not_strict :
    max (5 / 100 : ℚ) 0 = max (5 / 100 : ℚ) (1 / 100) := by norm_num

theorem sync_floor_not_strict :
    max (1 / 100 : ℚ) 0 = max (1 / 100 : ℚ) (1 / 200) := by norm_num

/-- (B) Numeral check of the written quotient `0.5477 / 0.9800`. Not a run of the hammer. -/
theorem spread_not_63 : (5477 : ℚ) / 9800 ≠ 63 / 100 := by norm_num

/-- (B) Numeral check of the fractions written next to the quiet cuts.
Not an execution of the scoring function. -/
theorem quiet_flip_at_live_weights :
    (49 / 100 : ℚ) + (35 / 100) * (1 / 1000) < 50 / 100 ∧
      (49 / 100 : ℚ) + 35 / 100 ≥ 82 / 100 := by norm_num

/-- (B) Numeral check. `8 / 0.05 = 160`. Not a count of steps the engine took. -/
theorem estimate_was_160_steps : (8 : ℚ) / (5 / 100) = 160 := by norm_num

theorem fifteen_ne_one_sixty : (15 : ℚ) ≠ 160 := by norm_num

/-- (B) The puzzle's printed product does not return the left-hand side. `5/3` does solve `R · (LTP / R) = LTP`. -/
theorem printed_resonance_misses :
    (1618 / 1000 : ℚ) * (3227 / 10000) ≠ 1 := by norm_num

theorem temple_resonance_solves (ltp : ℚ) (hltp : ltp ≠ 0) :
    ltp / (ltp / (5 / 3)) = 5 / 3 := by
  field_simp

end

end Dynamo.ExpertProposals
