import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith

/-!
Fingerprint and raw TDF map.

Mirrors `tPTT`, `blackHoleSequence`'s inputs, and `computeFullTDF` in
`src/lib/vortexMath.ts`, and `clampTDF` / `computeTDF` in
`src/lib/temporalDisplacementFactor.ts`.

The fingerprint stage is an exact map on `Rat`. JavaScript runs the same
arithmetic in IEEE-754 binary64, so divisions and `Math.pow` are rounded
before this stage. See `lean/README.md`. Decimals in the source that are
not dyadic (`0.865`, `5/3`, `0.15`) are the rationals those literals denote.
-/

namespace Dynamo.Fingerprint

/-- Temple ratio `PHI` in `src/lib/tlmConstants.ts`. -/
def phi : Rat := 5 / 3

/-- `TAU` in `src/lib/vortexMath.ts`. -/
def tau : Rat := 865 / 1000

/-- `C` in `src/lib/vortexMath.ts`, `3e8`. -/
def lightSpeed : Rat := 3 * 10 ^ 8

/-- `tPTT` in `src/lib/vortexMath.ts`. -/
def tPTT (T_c P_s E_t delta_t : Rat) : Rat :=
  T_c * (P_s / E_t) * phi * (lightSpeed / delta_t)

theorem tPTT_pos {T_c P_s E_t delta_t : Rat}
    (hT : 0 < T_c) (hP : 0 < P_s) (hE : 0 < E_t) (hD : 0 < delta_t) :
    0 < tPTT T_c P_s E_t delta_t := by
  unfold tPTT phi lightSpeed
  exact mul_pos (mul_pos (mul_pos hT (div_pos hP hE)) (by norm_num))
    (div_pos (by norm_num) hD)

/-- Fractional part via `Math.floor`, which is the mathematical floor.
    For every rational, including negatives, the result lies in `[0, 1)`. -/
def frac (x : Rat) : Rat :=
  x - (x.floor : Rat)

theorem frac_nonneg (x : Rat) : 0 ≤ frac x := by
  unfold frac
  rw [Rat.le_sub_iff]
  simpa using Rat.floor_le x

theorem frac_lt_one (x : Rat) : frac x < 1 := by
  unfold frac
  rw [Rat.sub_lt_iff]
  simpa [add_comm] using Rat.lt_floor_add_one x

theorem frac_add_int (x : Rat) (k : Int) : frac (x + k) = frac x := by
  unfold frac
  rw [Rat.floor_add_intCast]
  push_cast
  ring

/-- `Math.round` on a nonnegative value: half rounds toward `+∞`, i.e. `floor(x + 1/2)`. -/
def roundHalfUp (x : Rat) : Int :=
  (x + 1 / 2).floor

/-- `Math.round(frac * 1e8) % 100000000` from `computeFullTDF`. -/
def fingerprintOfFrac (f : Rat) : Int :=
  roundHalfUp (f * (100000000 : Rat)) % 100000000

/-- The remainder is Euclidean, so the fingerprint always lands in
    `0 .. 10^8 - 1`, for every rational input. -/
theorem fingerprintOfFrac_range (f : Rat) :
    0 ≤ fingerprintOfFrac f ∧ fingerprintOfFrac f < 100000000 := by
  unfold fingerprintOfFrac
  exact ⟨Int.emod_nonneg _ (by decide), Int.emod_lt_of_pos _ (by decide)⟩

/-- Near the top of a unit interval, half-up rounding reaches `10^8` and the
    following `%` collapses the fingerprint to `0`, the same value as a zero
    fraction. The fingerprint is therefore not injective on fractional parts. -/
theorem fingerprint_collides_near_one :
    fingerprintOfFrac (1 - 1 / 200000000) = 0 ∧
    fingerprintOfFrac 0 = 0 ∧
    (1 - 1 / 200000000 : Rat) ≠ 0 := by
  refine ⟨?_, ?_, by norm_num⟩
  · have h : ((1 - 1 / 200000000 : Rat) * 100000000 + 1 / 2) = (100000000 : Rat) := by
      norm_num
    unfold fingerprintOfFrac roundHalfUp
    rw [h, Rat.floor_def]
    decide
  · have h : ((0 : Rat) * 100000000 + 1 / 2) = (1 : Rat) / 2 := by norm_num
    unfold fingerprintOfFrac roundHalfUp
    rw [h]
    change Rat.floor ((1 : Rat) / 2) % 100000000 = 0
    have hge : (0 : Int) ≤ Rat.floor ((1 : Rat) / 2) := by
      rw [Rat.le_floor_iff]
      norm_num
    have hlt : Rat.floor ((1 : Rat) / 2) < 1 := by
      rw [Rat.floor_lt_iff]
      norm_num
    have hz : Rat.floor ((1 : Rat) / 2) = 0 := by omega
    rw [hz]
    decide

/-- `fingerprint` in `computeFullTDF`: fractional part of `rawTdf / 1e9`,
    then the round-and-mod above. -/
def fingerprint (rawTdf : Rat) : Int :=
  fingerprintOfFrac (frac (rawTdf / (10 ^ 9 : Rat)))

theorem fingerprint_range (rawTdf : Rat) :
    0 ≤ fingerprint rawTdf ∧ fingerprint rawTdf < 100000000 :=
  fingerprintOfFrac_range _

/-- Determinism of the fine structure: adding an integer number of billions
    to the raw TDF (an integer shift of the scaled value) does not change
    the fingerprint. The map is a pure function of the fractional part. -/
theorem fingerprint_shift_invariant (rawTdf : Rat) (k : Int) :
    fingerprint (rawTdf + k * (10 ^ 9 : Rat)) = fingerprint rawTdf := by
  unfold fingerprint
  have hscale :
      (rawTdf + k * (10 ^ 9 : Rat)) / (10 ^ 9 : Rat) = rawTdf / (10 ^ 9 : Rat) + k := by
    field_simp
  rw [hscale, frac_add_int]

theorem fingerprint_congr {raw raw' : Rat} (h : raw = raw') :
    fingerprint raw = fingerprint raw' := by
  subst h
  rfl

/-- `5.781e12` in `computeFullTDF`. The integer `5781 * 10^9` is exactly
    representable in binary64 (it is an integer below `2^53`). -/
def tdfBase : Rat := 5781 * 10 ^ 9

/-- The `tdf` returned by `computeFullTDF`. -/
def fullTdf (rawTdf : Rat) : Rat :=
  tdfBase + (fingerprint rawTdf : Rat)

theorem fullTdf_bounds (rawTdf : Rat) :
    tdfBase ≤ fullTdf rawTdf ∧ fullTdf rawTdf ≤ tdfBase + 99999999 := by
  have hr := fingerprint_range rawTdf
  have hlo : (0 : Rat) ≤ (fingerprint rawTdf : Rat) := by exact_mod_cast hr.1
  have hhi : fingerprint rawTdf ≤ 99999999 := by omega
  have hhi' : (fingerprint rawTdf : Rat) ≤ 99999999 := by exact_mod_cast hhi
  unfold fullTdf
  constructor
  · linarith
  · linarith

/-- The documented safe-integer claim: every fingerprint TDF is strictly below `2^53`. -/
theorem fullTdf_lt_two_pow_53 (rawTdf : Rat) :
    fullTdf rawTdf < (2 : Rat) ^ 53 := by
  have h := (fullTdf_bounds rawTdf).2
  have hnum : tdfBase + 99999999 < (2 : Rat) ^ 53 := by
    unfold tdfBase
    norm_num
  exact lt_of_le_of_lt h hnum

/-- `tdfCascade` in `src/lib/solarGovernanceIntegration.ts`. -/
def tdfCascade (tdf : Nat) : Nat :=
  ((tdf % 10 ^ 6) / 10000) % 100

theorem tdfCascade_lt_hundred (tdf : Nat) : tdfCascade tdf < 100 := by
  simp [tdfCascade]
  exact Nat.mod_lt _ (by decide)

theorem tdfBase_divisible_by_million : 5781000000000 % 1000000 = 0 := by
  decide

/-- For a TDF of the shape `5.781e12 + fingerprint` with `fingerprint < 10^8`,
    `tdf % 10^6` is the fingerprint modulo `10^6`. -/
theorem produced_tdf_mod_million (fp : Nat) :
    (5781000000000 + fp) % 10 ^ 6 = fp % 10 ^ 6 := by
  have hbase : 5781000000000 % 10 ^ 6 = 0 := tdfBase_divisible_by_million
  calc
    (5781000000000 + fp) % 10 ^ 6
        = ((5781000000000 % 10 ^ 6) + (fp % 10 ^ 6)) % 10 ^ 6 := by
          rw [Nat.add_mod]
    _ = (0 + fp % 10 ^ 6) % 10 ^ 6 := by rw [hbase]
    _ = fp % 10 ^ 6 := by
          have hlt : fp % 10 ^ 6 < 10 ^ 6 := Nat.mod_lt _ (by decide)
          simp [Nat.zero_add, Nat.mod_eq_of_lt hlt]

/-! ### The two TDF entry points disagree at a zero divisor

`computeTDF` (`temporalDisplacementFactor.ts`) returns 0 when the black-hole
sequence is 0, then clamps to `±1e15`.
`computeFullTDF` (`vortexMath.ts`) divides by `bhs` with no zero guard and
does not apply that clamp. The fingerprint stage above is only reached when
the division is defined. -/

def clampTDF (x : Rat) : Rat :=
  max (-(10 ^ 15 : Rat)) (min (10 ^ 15 : Rat) x)

/-- `computeTDF`. -/
def computeTDF (tptt bhs : Rat) : Rat :=
  if bhs = 0 then 0 else clampTDF (tptt * tau * (1 / bhs))

/-- The division inside `computeFullTDF`, as an option, so the missing guard
    is visible. The TypeScript function does not return an option; a zero
    divisor becomes `Infinity` / `NaN` in IEEE-754. -/
def computeFullRaw (tptt bhs : Rat) : Option Rat :=
  if bhs = 0 then none else some (tptt * tau * (1 / bhs))

theorem computeTDF_bounds (tptt bhs : Rat) :
    -(10 ^ 15 : Rat) ≤ computeTDF tptt bhs ∧ computeTDF tptt bhs ≤ 10 ^ 15 := by
  unfold computeTDF
  split
  · norm_num
  · unfold clampTDF
    constructor
    · exact le_max_left _ _
    · exact max_le (by norm_num) (min_le_left _ _)

theorem computeTDF_zero (tptt : Rat) : computeTDF tptt 0 = 0 := by
  simp [computeTDF]

theorem entry_points_disagree_at_zero (tptt : Rat) :
    computeTDF tptt 0 = 0 ∧ computeFullRaw tptt 0 = none := by
  constructor
  · exact computeTDF_zero tptt
  · simp [computeFullRaw]

end Dynamo.Fingerprint
