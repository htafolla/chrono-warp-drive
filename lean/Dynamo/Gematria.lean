import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.IntervalCases

/-!
Gematria of the numerological axis.

Mirrors `digitalRoot`, `computeGematria`, and `computeGematriaResonance` in
`src/lib/gematriaEngine.ts`.

Letter values and digital roots are exact integer arithmetic. The resonance
score uses the rationals denoted by the decimal weights in the source, then
the same clamp. JavaScript evaluates those weights in binary64.
-/

namespace Dynamo.Gematria

def digitSum (n : Nat) : Nat :=
  if h : n = 0 then 0 else n % 10 + digitSum (n / 10)
termination_by n
decreasing_by
  simp_wf
  exact Nat.div_lt_self (Nat.pos_of_ne_zero h) (by decide)

theorem digitSum_le_self : ∀ n, digitSum n ≤ n := by
  intro n
  induction n using Nat.strongRecOn with | ind n ih
  rw [digitSum]
  by_cases h : n = 0
  · simp [h]
  · simp [h]
    have hdiv : n / 10 < n := Nat.div_lt_self (Nat.pos_of_ne_zero h) (by decide)
    have ihd := ih (n / 10) hdiv
    have hdecomp : n = n % 10 + 10 * (n / 10) := by
      simpa [Nat.add_comm, Nat.mul_comm] using (Nat.div_add_mod n 10).symm
    omega

theorem digitSum_lt_self {n : Nat} (h : 10 ≤ n) : digitSum n < n := by
  have hne : n ≠ 0 := by omega
  rw [digitSum]
  simp [hne]
  have hdiv_le : digitSum (n / 10) ≤ n / 10 := digitSum_le_self (n / 10)
  have hge : 1 ≤ n / 10 := by omega
  have hdecomp : n = n % 10 + 10 * (n / 10) := by
    simpa [Nat.add_comm, Nat.mul_comm] using (Nat.div_add_mod n 10).symm
  omega

theorem digitSum_pos {n : Nat} (hn : 0 < n) : 0 < digitSum n := by
  induction n using Nat.strongRecOn with | ind n ih
  rw [digitSum]
  have hne : n ≠ 0 := by omega
  simp [hne]
  by_cases hmod : 0 < n % 10
  · omega
  · have hdiv : 0 < n / 10 := by
      have hdecomp : n = n % 10 + 10 * (n / 10) := by
        simpa [Nat.add_comm, Nat.mul_comm] using (Nat.div_add_mod n 10).symm
      omega
    have hlt : n / 10 < n := Nat.div_lt_self hn (by decide)
    have ihd := ih (n / 10) hlt hdiv
    omega

/-- `n % 10 + n / 10` is congruent to `n` modulo 9, because `10 ≡ 1`. -/
theorem split_mod_nine (n : Nat) : (n % 10 + n / 10) % 9 = n % 9 := by
  have hdecomp : n = n % 10 + 10 * (n / 10) := by
    simpa [Nat.add_comm, Nat.mul_comm] using (Nat.div_add_mod n 10).symm
  have hmul : (10 * (n / 10)) % 9 = (n / 10) % 9 := by
    calc
      (10 * (n / 10)) % 9
          = ((10 % 9) * ((n / 10) % 9)) % 9 := by rw [Nat.mul_mod]
      _ = (1 * ((n / 10) % 9)) % 9 := by rw [show 10 % 9 = 1 by decide]
      _ = (n / 10) % 9 := by
            have : (n / 10) % 9 < 9 := Nat.mod_lt _ (by decide)
            simpa using Nat.mod_eq_of_lt this
  calc
    (n % 10 + n / 10) % 9
        = ((n % 10) % 9 + (n / 10) % 9) % 9 := by rw [Nat.add_mod]
    _ = ((n % 10) % 9 + (10 * (n / 10)) % 9) % 9 := by rw [hmul]
    _ = (n % 10 + 10 * (n / 10)) % 9 := by rw [← Nat.add_mod]
    _ = n % 9 := by rw [← hdecomp]

theorem digitSum_mod_nine : ∀ n, digitSum n % 9 = n % 9 := by
  intro n
  induction n using Nat.strongRecOn with | ind n ih
  rw [digitSum]
  by_cases h : n = 0
  · simp [h]
  · simp [h]
    have hdiv : n / 10 < n := Nat.div_lt_self (Nat.pos_of_ne_zero h) (by decide)
    have ihd := ih (n / 10) hdiv
    calc
      (n % 10 + digitSum (n / 10)) % 9
          = ((n % 10) % 9 + digitSum (n / 10) % 9) % 9 := by rw [Nat.add_mod]
      _ = ((n % 10) % 9 + (n / 10) % 9) % 9 := by rw [ihd]
      _ = (n % 10 + n / 10) % 9 := by rw [← Nat.add_mod]
      _ = n % 9 := split_mod_nine n

/-- Closed form of the digital root. For `n = 0` the loop returns 0;
    otherwise it is `1 + (n - 1) % 9`, which is the unique value in `1..9`
    congruent to `n` modulo 9. -/
def digitalRootClosed (n : Nat) : Nat :=
  if n = 0 then 0 else 1 + (n - 1) % 9

theorem digitalRootClosed_lt_ten (n : Nat) : digitalRootClosed n < 10 := by
  unfold digitalRootClosed
  split
  · decide
  · have : (n - 1) % 9 < 9 := Nat.mod_lt _ (by decide)
    omega

theorem digitalRootClosed_pos {n : Nat} (hn : 0 < n) : 0 < digitalRootClosed n := by
  unfold digitalRootClosed
  simp [Nat.ne_of_gt hn]

theorem digitalRootClosed_mod {n : Nat} (hn : 0 < n) :
    digitalRootClosed n % 9 = n % 9 := by
  unfold digitalRootClosed
  simp [Nat.ne_of_gt hn]
  have hpred : 1 + (n - 1) = n := by omega
  rw [hpred]

theorem modNineUnique {a b : Nat}
    (ha0 : 0 < a) (ha : a < 10) (hb0 : 0 < b) (hb : b < 10)
    (h : a % 9 = b % 9) : a = b := by
  interval_cases a <;> interval_cases b <;> omega

/-- `digitalRoot` in `gematriaEngine.ts`. -/
def digitalRoot (n : Nat) : Nat :=
  if h : n < 10 then n else digitalRoot (digitSum n)
termination_by n
decreasing_by
  simp_wf
  exact digitSum_lt_self (by omega)

theorem digitalRoot_lt_ten (n : Nat) : digitalRoot n < 10 := by
  induction n using Nat.strongRecOn with | ind n ih
  rw [digitalRoot]
  split
  · next h => exact h
  · next h =>
      exact ih (digitSum n) (digitSum_lt_self (by omega))

theorem digitalRoot_eq_closed (n : Nat) : digitalRoot n = digitalRootClosed n := by
  induction n using Nat.strongRecOn with | ind n ih
  rw [digitalRoot]
  by_cases h : n < 10
  · simp [h, digitalRootClosed]
    by_cases h0 : n = 0
    · simp [h0]
    · have hbounds : 1 ≤ n ∧ n < 10 := by omega
      interval_cases n <;> decide
  · simp [h]
    have hlt : digitSum n < n := digitSum_lt_self (by omega)
    rw [ih (digitSum n) hlt]
    have hn : 0 < n := by omega
    have hds : 0 < digitSum n := digitSum_pos hn
    have hcong :
        digitalRootClosed (digitSum n) % 9 = digitalRootClosed n % 9 := by
      calc
        digitalRootClosed (digitSum n) % 9
            = digitSum n % 9 := digitalRootClosed_mod hds
        _ = n % 9 := digitSum_mod_nine n
        _ = digitalRootClosed n % 9 := (digitalRootClosed_mod hn).symm
    exact modNineUnique
      (digitalRootClosed_pos hds) (digitalRootClosed_lt_ten _)
      (digitalRootClosed_pos hn) (digitalRootClosed_lt_ten _) hcong

theorem digitalRoot_pos {n : Nat} (hn : 0 < n) : 0 < digitalRoot n := by
  rw [digitalRoot_eq_closed]
  exact digitalRootClosed_pos hn

theorem digitalRoot_mod_nine {n : Nat} (hn : 0 < n) : digitalRoot n % 9 = n % 9 := by
  rw [digitalRoot_eq_closed]
  exact digitalRootClosed_mod hn

theorem digitalRoot_twentySix : digitalRoot 26 = 8 := by
  rw [digitalRoot_eq_closed]
  decide

/-! Letter values. The source lowercases, strips non-letters, then sums. -/

def isAsciiLower (c : Char) : Bool :=
  'a' ≤ c && c ≤ 'z'

def isAsciiUpper (c : Char) : Bool :=
  'A' ≤ c && c ≤ 'Z'

/-- ASCII case fold, the `toLowerCase` step for `A-Z`. -/
def lowerAscii (c : Char) : Char :=
  if isAsciiUpper c then
    Char.ofNat (c.toNat - 'A'.toNat + 'a'.toNat)
  else
    c

/-- English ordinal, `EO[c] = i + 1` for `abcdefghijklmnopqrstuvwxyz`. -/
def eoOf (c : Char) : Nat :=
  c.toNat - 'a'.toNat + 1

/-- Full reduction, `FR[c] = (i % 9) + 1`. -/
def frOf (c : Char) : Nat :=
  ((c.toNat - 'a'.toNat) % 9) + 1

/-- Reverse ordinal, `RO[c] = 26 - i`. -/
def roOf (c : Char) : Nat :=
  26 - (c.toNat - 'a'.toNat)

/-- Sum after the same filter the regex `/[^a-z]/g` performs, once the text
    has been lowercased. -/
def eoSum (cs : List Char) : Nat :=
  (cs.filter isAsciiLower).foldl (fun acc c => acc + eoOf c) 0

def eoSumRaw (cs : List Char) : Nat :=
  cs.foldl (fun acc c => if isAsciiLower c then acc + eoOf c else acc) 0

theorem foldl_skips_nonletters (cs : List Char) (acc : Nat) :
    cs.foldl (fun acc c => if isAsciiLower c then acc + eoOf c else acc) acc =
      (cs.filter isAsciiLower).foldl (fun acc c => acc + eoOf c) acc := by
  induction cs generalizing acc with
  | nil => rfl
  | cons c cs ih =>
    by_cases h : isAsciiLower c
    · simp [h, ih]
    · simp [h, ih]

theorem eoSumRaw_eq (cs : List Char) : eoSumRaw cs = eoSum cs := by
  simpa [eoSumRaw, eoSum] using foldl_skips_nonletters cs 0

theorem lower_A : lowerAscii 'A' = 'a' := by decide

theorem case_insensitive_A : eoOf (lowerAscii 'A') = eoOf 'a' := by decide

/-- Density term of `computeGematriaResonance`. This is not bounded below by 0:
    a letter density can exceed `solarDensity + 1`. -/
def densitySim (proposal solar : Rat) : Rat :=
  1 - |proposal - solar| / (solar + 1)

theorem densitySim_z_against_a : densitySim 26 1 < 0 := by
  unfold densitySim
  norm_num

/-- Clamp at the end of `computeGematriaResonance`. -/
def clampResonance (raw : Rat) : Rat :=
  max (15 / 100) (min (98 / 100) raw)

theorem clampResonance_bounds (raw : Rat) :
    15 / 100 ≤ clampResonance raw ∧ clampResonance raw ≤ 98 / 100 := by
  unfold clampResonance
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

/-- Raw score for a single `z` against a single `a`.
    EO densities 26 and 1, FR densities 8 and 1 (`(25 % 9) + 1 = 8`),
    RO densities 1 and 26, digital-root distance 7 on both sums. -/
def zAgainstARaw : Rat :=
  let eoSim := densitySim 26 1
  let frSim := densitySim 8 1
  let roSim := densitySim 1 26
  let drEO := (1 / 10) * (1 - (7 : Rat) / 9)
  let drFR := (2 / 25) * (1 - (7 : Rat) / 9)
  eoSim * (1 / 4) + frSim * (1 / 5) + roSim * (3 / 20) + drEO + drFR + 3 / 20

theorem zAgainstA_below_floor : zAgainstARaw < 15 / 100 := by
  unfold zAgainstARaw densitySim
  norm_num

theorem zAgainstA_hits_floor : clampResonance zAgainstARaw = 15 / 100 := by
  have h := zAgainstA_below_floor
  unfold clampResonance
  have hmin : min (98 / 100) zAgainstARaw = zAgainstARaw := by
    apply min_eq_right
    linarith
  rw [hmin]
  apply max_eq_left
  linarith

end Dynamo.Gematria
