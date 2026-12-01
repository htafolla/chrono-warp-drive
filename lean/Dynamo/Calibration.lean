import Mathlib.Analysis.SpecialFunctions.Pow.Real
import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.GCongr

/-!
Calibration maps and the wave amplitude bound.

Mirrors `computeCalibratedWaveSync` and `computeCalibratedWaveVortex` in
`src/lib/wavePropagation.ts`, and `wave` in `src/lib/temporalCalculator.ts`.

Real powers are the mathematical `rpow`. `Math.pow` is the binary64
approximation.
-/

namespace Dynamo.Calibration

noncomputable section

/-- `computeCalibratedWaveSync`. -/
def calSync (raw : ℝ) : ℝ :=
  let clamped := max (1 / 100 : ℝ) raw
  max (15 / 100 : ℝ) ((15 / 100 : ℝ) + (85 / 100 : ℝ) * clamped ^ (35 / 100 : ℝ))

/-- The outer `max(0.15, _)` never binds: the inner term is already strictly
    above `0.15` whenever the clamped base is positive, which it always is. -/
theorem calSync_gt_floor (raw : ℝ) : (15 / 100 : ℝ) < calSync raw := by
  unfold calSync
  have hclamp : (0 : ℝ) < max (1 / 100 : ℝ) raw :=
    lt_max_of_lt_left (by norm_num)
  have hpow : 0 < (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) :=
    Real.rpow_pos_of_pos hclamp _
  have hinner : (15 / 100 : ℝ) <
      (15 / 100 : ℝ) + (85 / 100 : ℝ) * (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) := by
    have : 0 < (85 / 100 : ℝ) * (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) :=
      mul_pos (by norm_num) hpow
    linarith
  exact lt_max_of_lt_right hinner

theorem calSync_le_one_of_le_one {raw : ℝ} (h : raw ≤ 1) : calSync raw ≤ 1 := by
  unfold calSync
  have hbase0 : (0 : ℝ) ≤ max (1 / 100 : ℝ) raw := le_trans (by norm_num) (le_max_left _ _)
  have hbase1 : max (1 / 100 : ℝ) raw ≤ 1 := max_le (by norm_num) h
  have hpow : (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) ≤ 1 :=
    Real.rpow_le_one hbase0 hbase1 (by norm_num)
  have hinner : (15 / 100 : ℝ) + (85 / 100 : ℝ) *
      (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) ≤ 1 := by
    have : (85 / 100 : ℝ) * (max (1 / 100 : ℝ) raw) ^ (35 / 100 : ℝ) ≤ 85 / 100 := by
      have := mul_le_mul_of_nonneg_left hpow (by norm_num : (0 : ℝ) ≤ 85 / 100)
      simpa using this
    linarith
  exact max_le (by norm_num) hinner

/-- The calibration does not clamp its upper end. Past 1 the power exceeds 1
    and the result exceeds 1. -/
theorem calSync_can_exceed_one : (1 : ℝ) < calSync 2 := by
  unfold calSync
  have hpow : (1 : ℝ) < (2 : ℝ) ^ (35 / 100 : ℝ) :=
    Real.one_lt_rpow (by norm_num) (by norm_num)
  have hinner : (1 : ℝ) < (15 / 100 : ℝ) + (85 / 100 : ℝ) * (2 : ℝ) ^ (35 / 100 : ℝ) := by
    have : (85 / 100 : ℝ) * 1 < (85 / 100 : ℝ) * (2 : ℝ) ^ (35 / 100 : ℝ) :=
      mul_lt_mul_of_pos_left hpow (by norm_num)
    linarith
  simp only [max_eq_right (show (1 / 100 : ℝ) ≤ 2 by norm_num)]
  exact lt_of_lt_of_le hinner (le_max_right _ _)

/-- `computeCalibratedWaveVortex`. -/
def calVortex (raw : ℝ) : ℝ :=
  (max (5 / 100 : ℝ) raw) ^ (1 / 4 : ℝ)

theorem calVortex_pos (raw : ℝ) : 0 < calVortex raw := by
  unfold calVortex
  exact Real.rpow_pos_of_pos (lt_max_of_lt_left (by norm_num)) _

theorem calVortex_le_one {raw : ℝ} (h : raw ≤ 1) : calVortex raw ≤ 1 := by
  unfold calVortex
  exact Real.rpow_le_one (le_trans (by norm_num) (le_max_left _ _))
    (max_le (by norm_num) h) (by norm_num)

/-- `wave` returns `min(amplitude * sin * isotope.factor + 0.1, 2)`.
    With `G = 1` the amplitude is `1.2` or `0.8`, both at most `1.5`, and the
    shipped isotope factors are at most 1. The result then lies in `[-1.4, 1.6]`.
    The `min(_, 2)` does not provide a lower bound; the wave can be negative. -/
def waveValue (amplitude sinTerm factor : ℝ) : ℝ :=
  min (amplitude * sinTerm * factor + (1 / 10 : ℝ)) 2

theorem wave_bounds {amplitude sinTerm factor : ℝ}
    (ha0 : 0 ≤ amplitude) (ha : amplitude ≤ 3 / 2)
    (hs : |sinTerm| ≤ 1) (hf0 : 0 ≤ factor) (hf : factor ≤ 1) :
    -(7 / 5 : ℝ) ≤ waveValue amplitude sinTerm factor ∧
      waveValue amplitude sinTerm factor ≤ 8 / 5 := by
  have habs : |amplitude * sinTerm * factor| ≤ 3 / 2 := by
    rw [abs_mul, abs_mul]
    have ha' : |amplitude| ≤ 3 / 2 := by simpa [abs_of_nonneg ha0] using ha
    have hf' : |factor| ≤ 1 := by simpa [abs_of_nonneg hf0] using hf
    have h1 : |amplitude| * |sinTerm| ≤ (3 / 2) * 1 :=
      mul_le_mul ha' hs (abs_nonneg _) (by norm_num)
    have h2 : |amplitude| * |sinTerm| * |factor| ≤ (3 / 2) * 1 * 1 :=
      mul_le_mul h1 hf' (abs_nonneg _) (by norm_num)
    simpa [mul_assoc] using h2
  have hlo : -(3 / 2 : ℝ) ≤ amplitude * sinTerm * factor := by
    have := neg_le_of_abs_le habs
    linarith
  have hhi : amplitude * sinTerm * factor ≤ 3 / 2 := (abs_le.mp habs).2
  unfold waveValue
  constructor
  · apply le_min
    · linarith
    · norm_num
  · exact min_le_of_left_le (by linarith)

end

end Dynamo.Calibration
