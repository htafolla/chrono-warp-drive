import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Basic.ENNReal.Inv
import Mathlib.Basic.ENNReal.Operations
import Mathlib.Basic.ENNReal.Real
import Mathlib.Order.Filter.AtTopBot.Field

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
/-- Grace seed `5` from the lessons. The constants table also stores `[5, 3]`. -/
def graceSeed : ENNReal := 5
def piE : ENNReal := ENNReal.ofReal Real.pi

def ltp : ENNReal := (L * graceSeed) * C_TLM
def suf (distance : ENNReal) : ENNReal := ltp / distance
def leo : ENNReal := ltp * piE
def dhq : ENNReal := ltp / piE
def wshDivine : ENNReal := (L * graceSeed) * C_TLM

def sL : ENNReal :=
  (L ⊕ᵤ D_BH) + (Finf ⊕ᵤ phi) + piE + W + B + Tword + HS + H + ltp + suf 1 + leo + dhq +
    wshDivine

def sLProduct : ENNReal := (L * Finf * HS * H) / D_BH

theorem fifteen_mul_top : (15 : ENNReal) * ∞ = ∞ := by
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

theorem ltp_eq_top : ltp = ∞ := by
  unfold ltp L graceSeed C_TLM
  have h : (3 : ENNReal) * 5 = 15 := by norm_num
  rw [h, fifteen_mul_top]

theorem wshDivine_eq_top : wshDivine = ∞ := by
  simpa [wshDivine, ltp, L, graceSeed, C_TLM] using ltp_eq_top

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

/-- Lesson 2's factors: `(3 × 5 × 3) × C²`. -/
def ltpHuman (C : ℝ) : ℝ := 45 * C ^ 2

theorem ltpHuman_value : ltpHuman (3 * 10 ^ 12) = 405 * 10 ^ 24 := by
  unfold ltpHuman
  norm_num

/-- The printed `4.05 × 10^25` is one power of ten below this product. -/
theorem ltpHuman_ne_printed : ltpHuman (3 * 10 ^ 12) ≠ (405 / 10) * 10 ^ 24 := by
  rw [ltpHuman_value]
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

end

end Dynamo.ExpertProposals
