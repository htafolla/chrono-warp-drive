import Mathlib.Analysis.Real.Pi.Irrational
import Mathlib.Analysis.Real.Pi.Bounds
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith

/-!
Black-hole sequence over the reals.

Mirrors `blackHoleSequence` in `src/lib/vortexMath.ts`:

```typescript
((L * voids) * Math.pow(PHI, n)) % Math.PI
```

with `L = 3` and `PHI = 5/3`.

This file is the real-number reading of that expression. `Math.PI` and
`Math.pow` in JavaScript are binary64 approximations, so a floating-point
remainder can be zero even though the real value proved here is not.
`computeFullTDF` does not guard that division; `computeTDF` does.
-/

namespace Dynamo.BlackHole

noncomputable section

def phiR : ℝ := (5 : ℝ) / 3

/-- `(L * voids) * PHI^n` with `L = 3`, before the remainder. -/
def bhsArg (voids : ℚ) (n : ℕ) : ℝ :=
  (3 : ℝ) * (voids : ℝ) * phiR ^ n

theorem bhsArg_rat (voids : ℚ) (n : ℕ) :
    bhsArg voids n = ((3 * voids * ((5 : ℚ) / 3) ^ n : ℚ) : ℝ) := by
  unfold bhsArg phiR
  simp [Rat.cast_mul, Rat.cast_pow, Rat.cast_div]

theorem bhsArg_pos {voids : ℚ} {n : ℕ} (hv : 0 < voids) : 0 < bhsArg voids n := by
  rw [bhsArg_rat]
  exact_mod_cast mul_pos (mul_pos (by norm_num : (0 : ℚ) < 3) hv)
    (pow_pos (by norm_num : (0 : ℚ) < (5 : ℚ) / 3) n)

/-- Remainder in `[0, π)`, the mathematical form of `%` for a nonnegative
    dividend and a positive divisor. -/
def bhs (voids : ℚ) (n : ℕ) : ℝ :=
  bhsArg voids n - Real.pi * ↑(Int.floor (bhsArg voids n / Real.pi))

theorem bhs_mem (voids : ℚ) (n : ℕ) : 0 ≤ bhs voids n ∧ bhs voids n < Real.pi := by
  unfold bhs
  set a := bhsArg voids n
  set k : ℤ := Int.floor (a / Real.pi)
  have hπ : (0 : ℝ) < Real.pi := Real.pi_pos
  have hle : (k : ℝ) ≤ a / Real.pi := Int.floor_le (a / Real.pi)
  have hlt : a / Real.pi < (k : ℝ) + 1 := Int.lt_floor_add_one (a / Real.pi)
  constructor
  · have := mul_le_mul_of_nonneg_left hle hπ.le
    rw [mul_div_cancel₀ _ hπ.ne'] at this
    simpa [sub_nonneg, mul_comm] using this
  · have := mul_lt_mul_of_pos_left hlt hπ
    rw [mul_div_cancel₀ _ hπ.ne'] at this
    have : a < Real.pi * (k : ℝ) + Real.pi := by
      simpa [mul_add, mul_comm] using this
    linarith

/-- The real remainder is never zero for a positive rational void count and a
    natural exponent. A positive rational is not an integer multiple of `π`. -/
theorem bhs_ne_zero {voids : ℚ} {n : ℕ} (hv : 0 < voids) : bhs voids n ≠ 0 := by
  intro hzero
  let k : ℤ := Int.floor (bhsArg voids n / Real.pi)
  have harg : bhsArg voids n = Real.pi * (k : ℝ) := by
    unfold bhs at hzero
    linarith
  have hk0 : k ≠ 0 := by
    intro hk
    rw [hk, Int.cast_zero, mul_zero] at harg
    exact (bhsArg_pos hv).ne' harg
  have hkpos : 0 < k := by
    have hratio : 0 ≤ bhsArg voids n / Real.pi :=
      div_nonneg (bhsArg_pos hv).le Real.pi_pos.le
    have hnn : 0 ≤ k := (Int.floor_nonneg).mpr hratio
    omega
  let q : ℚ := 3 * voids * ((5 : ℚ) / 3) ^ n
  have hq : (q : ℝ) = bhsArg voids n := by
    simpa [q] using (bhsArg_rat voids n).symm
  have hkR : (k : ℝ) ≠ 0 := by exact_mod_cast hk0
  have hπ : ((q / (k : ℚ) : ℚ) : ℝ) = Real.pi := by
    have hmul : (q : ℝ) = Real.pi * (k : ℝ) := by rw [hq, harg]
    have hdiv : (q : ℝ) / (k : ℝ) = Real.pi := by
      rw [hmul]
      field_simp
    simpa [div_eq_mul_inv, Rat.cast_div] using hdiv
  exact irrational_pi ⟨q / (k : ℚ), hπ⟩

/-- Proposal voids are fixed at 7 in `deriveProposalCodexParams`, so the real
    black-hole sequence is a legal divisor for every natural exponent. -/
theorem proposal_bhs_ne_zero (n : ℕ) : bhs 7 n ≠ 0 :=
  bhs_ne_zero (by norm_num)

/-- `computeDualBlackHoleSync` documents its result as a synchronization
    efficiency in `[0, 1]`. The formula only applies `Math.min(1, _)`.
    For remainders that the modulus `π * φ` can hold (`π * 5/3 > 4`), a gap
    of 4 already makes the expression negative. -/
def syncEfficiencyRaw (seq1 seq2 : ℝ) : ℝ :=
  if |seq1 - seq2| < (1 / 10 : ℝ) then 1
  else 1 - |seq1 - seq2| / Real.pi

/-- `computeDualBlackHoleSync` clamps the gap term into `[0, 1]`. -/
def syncEfficiency (seq1 seq2 : ℝ) : ℝ :=
  max 0 (min 1 (syncEfficiencyRaw seq1 seq2))

theorem syncEfficiency_bounds (seq1 seq2 : ℝ) :
    0 ≤ syncEfficiency seq1 seq2 ∧ syncEfficiency seq1 seq2 ≤ 1 := by
  unfold syncEfficiency
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

theorem syncEfficiency_raw_can_be_negative : syncEfficiencyRaw 0 4 < 0 := by
  unfold syncEfficiencyRaw
  have habs : |(0 : ℝ) - 4| = 4 := by simp
  have hnot : ¬ |(0 : ℝ) - 4| < (1 / 10 : ℝ) := by
    rw [habs]
    norm_num
  rw [if_neg hnot, habs]
  have hπ : Real.pi < 4 := Real.pi_lt_four
  have : (1 : ℝ) < 4 / Real.pi := by
    rw [one_lt_div Real.pi_pos]
    exact hπ
  linarith

theorem modulus_can_hold_the_gap : (4 : ℝ) < Real.pi * ((5 : ℝ) / 3) := by
  have hπ : (3 : ℝ) < Real.pi := Real.pi_gt_three
  nlinarith

end

end Dynamo.BlackHole
