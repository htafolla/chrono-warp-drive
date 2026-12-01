import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-!
Concrete mathematical claims in `docs/DYNAMO-CURRENT-STATE.md` and
`docs/blurrn-codex/`. Each theorem is either a proof of the claim as stated,
or a proof that the stated number or identity is false.

Sentences that are physics or metaphor, or that use an undefined operator on
the reals, are listed in `lean/README.md` and are not given an invented meaning.
-/

namespace Dynamo.CodexClaims

/-! ## Constants -/

/-- Temple ratio used by `tlmConstants.ts`. The codex text also writes `1.666`. -/
def phi : ℚ := 5 / 3

theorem phi_ne_decimal_1666 : phi ≠ 1666 / 1000 := by
  unfold phi
  norm_num

theorem phi_sub_1666 : phi - 1666 / 1000 = 1 / 1500 := by
  unfold phi
  norm_num

def tau : ℚ := 865 / 1000

theorem tau_pos : 0 < tau := by unfold tau; norm_num

/-! ## Black-hole differential and the photon scale in the codex text -/

/-- `DD_pp = (π/2) / (L · φ)` with `L = 3`, `φ = 5/3`. -/
noncomputable def ddpp : ℝ := (Real.pi / 2) / ((3 : ℝ) * ((5 : ℝ) / 3))

theorem ddpp_eq_pi_div_ten : ddpp = Real.pi / 10 := by
  unfold ddpp
  field_simp
  ring

/-- The printed approximation `0.314` is not the exact value. -/
theorem ddpp_ne_314_thousandths : ddpp ≠ (314 : ℝ) / 1000 := by
  rw [ddpp_eq_pi_div_ten]
  intro h
  have hπ : Real.pi = (314 : ℝ) / 100 := by
    nlinarith [h]
  have hgt : (3.1415 : ℝ) < Real.pi := Real.pi_gt_d4
  linarith

/-- `P_s = φ / DD_pp` for chlorophyll absorption 1. -/
noncomputable def psCodex : ℝ := ((5 : ℝ) / 3) / ddpp

theorem psCodex_eq : psCodex = 50 / (3 * Real.pi) := by
  unfold psCodex
  rw [ddpp_eq_pi_div_ten]
  field_simp
  ring

/-- The printed value `5.301` is not `50 / (3π)`. -/
theorem psCodex_ne_5301_thousandths : psCodex ≠ (5301 : ℝ) / 1000 := by
  rw [psCodex_eq]
  intro h
  have hπ : Real.pi = 50000 / 15903 := by
    field_simp at h
    nlinarith [h]
  have hlt : Real.pi < (3.1416 : ℝ) := Real.pi_lt_d4
  have : (50000 : ℝ) / 15903 > 3.1416 := by norm_num
  linarith

/-- The two writings of `DD_pp` are the same expression. -/
theorem ddpp_two_writings :
    (Real.pi / 2) / ((3 : ℝ) * ((5 : ℝ) / 3)) =
      (Real.pi / 4 - (-Real.pi / 4)) / ((3 : ℝ) * ((5 : ℝ) / 3)) := by
  ring

/-- The alternate `WSH = (7.80759 + W + H) · (W + H)` is not
    `(L + φ + π) · (W + H)`. At `W = 1`, `H = 0` the alternate is the rational
    `8.80759` and the primary expression is `14/3 + π < 8.80759`. -/
theorem wsh_alternate_disagrees :
    ((3 : ℝ) + (5 / 3) + Real.pi) * (1 + 0) <
      ((780759 : ℝ) / 100000 + 1 + 0) * (1 + 0) := by
  have hπ : Real.pi < 4 := Real.pi_lt_four
  nlinarith

/-! ## Weights and clamps that the current-state note states -/

def momentum (resonance moral density : ℚ) : ℚ :=
  resonance * (1 / 2) + moral * (3 / 10) + density * (1 / 5)

theorem momentum_weights_sum : (1 : ℚ) / 2 + 3 / 10 + 1 / 5 = 1 := by norm_num

theorem momentum_bounds (resonance moral density : ℚ)
    (hr0 : 0 ≤ resonance) (hr1 : resonance ≤ 1)
    (hm0 : 0 ≤ moral) (hm1 : moral ≤ 1)
    (hd0 : 0 ≤ density) (hd1 : density ≤ 1) :
    0 ≤ momentum resonance moral density ∧ momentum resonance moral density ≤ 1 := by
  unfold momentum
  constructor <;> nlinarith

/-- TMO raw weights on the three scored axes. Bonuses sit outside this sum. -/
theorem tmo_axis_weights : (35 : ℚ) / 100 + 25 / 100 + 30 / 100 = 9 / 10 := by norm_num

def tmoClamp (raw : ℚ) : ℚ := max (8 / 100) (min (98 / 100) raw)

theorem tmo_clamp_bounds (raw : ℚ) :
    8 / 100 ≤ tmoClamp raw ∧ tmoClamp raw ≤ 98 / 100 := by
  unfold tmoClamp
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

/-- Unclamped `1 - 1.5 · concern` is negative at concern 1. -/
theorem harm_unclamped_can_be_negative : (1 : ℚ) - (3 / 2) * 1 < 0 := by norm_num

/-- `harmPotential` in `trinitariumMoralOverlay.ts`: clamp to `[0.05, 1]`. -/
def harmPotential (concern : ℚ) : ℚ :=
  max (5 / 100) (min 1 (1 - (3 / 2) * concern))

theorem harmPotential_nonneg (concern : ℚ) : 0 ≤ harmPotential concern := by
  unfold harmPotential
  exact le_trans (by norm_num : (0 : ℚ) ≤ 5 / 100) (le_max_left _ _)

theorem harmPotential_le_one (concern : ℚ) : harmPotential concern ≤ 1 := by
  unfold harmPotential
  exact max_le (by norm_num) (min_le_left _ _)

inductive Tension
  | aligned
  | mild
  | significant
  | critical
  deriving DecidableEq

/-- Tension labels from `computeTrinitariumGematriaFusion`, which match the
    thresholds in the current-state note. -/
def tensionOf (score : ℚ) : Tension :=
  if score ≥ 60 / 100 then .aligned
  else if score ≥ 40 / 100 then .mild
  else if score ≥ 25 / 100 then .significant
  else .critical

theorem tension_aligned (score : ℚ) (h : score ≥ 60 / 100) :
    tensionOf score = .aligned := by
  unfold tensionOf
  rw [if_pos h]

theorem tension_mild (score : ℚ) (hlo : 40 / 100 ≤ score) (hhi : score < 60 / 100) :
    tensionOf score = .mild := by
  unfold tensionOf
  have hnot : ¬ score ≥ 60 / 100 := by linarith
  rw [if_neg hnot, if_pos hlo]

theorem tension_significant (score : ℚ) (hlo : 25 / 100 ≤ score) (hhi : score < 40 / 100) :
    tensionOf score = .significant := by
  unfold tensionOf
  have h60 : ¬ score ≥ 60 / 100 := by linarith
  have h40 : ¬ score ≥ 40 / 100 := by linarith
  rw [if_neg h60, if_neg h40, if_pos hlo]

theorem tension_critical (score : ℚ) (h : score < 25 / 100) :
    tensionOf score = .critical := by
  unfold tensionOf
  have h60 : ¬ score ≥ 60 / 100 := by linarith
  have h40 : ¬ score ≥ 40 / 100 := by linarith
  have h25 : ¬ score ≥ 25 / 100 := by linarith
  rw [if_neg h60, if_neg h40, if_neg h25]

/-- Retired ambient intervals, in minutes, are not the constants in `ambientField.ts`
    (storm 2, active 4, moderate 6, quiet 12). -/
theorem ambient_intervals_retired :
    ((10 : ℚ) ≠ 4) ∧ (15 ≠ 6) ∧ (5 ≠ 2) ∧ (20 ≠ 12) := by
  norm_num

/-- `hashProposalText` is SHA-256 of the proposal text. keccak256 is a different
    algorithm; the two names are not the same claim. -/
theorem proposal_hash_is_not_keccak :
    "keccak256" ≠ "sha256" := by
  decide

end Dynamo.CodexClaims
