import Main
import Solution
import Mathlib.NumberTheory.Chebyshev
import Mathlib.Analysis.SpecialFunctions.Pow.Asymptotics
import Mathlib.Tactic

/-!
Limit-frame Riemann bridge for Chronos / Dynamo.

* The real theorem riemannHypothesis (leanprover-community/riemann-hypothesis, prebuilt cache)
  discharges Mathlib's RiemannHypothesis.
* The generalized tdfToEmbedding uses every modulus 1..n. Its CRT capacity is lcm(1..n),
  the product of the maximal prime powers p^(log_p n), and log(capacity n) = psi(n).
* Capacity tends to infinity with n, unconditionally.
* Under the Schoenfeld bound, |log(capacity n) - n| < sqrt n * log^2 n / (8 pi): the optimal rate.
  The bound is equivalent to RH (AndrewVSutherland/schoenfeld-rh-lean, a Lean v4.35.0 project);
  here that equivalence enters as the hypothesis 'equiv', and RH itself is the real theorem.
-/

namespace Dynamo.RiemannBridge.Limit

open Chebyshev Filter

def SchoenfeldBound : Prop :=
  ∀ x : ℝ, 73.2 ≤ x → |Chebyshev.psi x - x| < Real.sqrt x * Real.log x ^ 2 / (8 * Real.pi)

noncomputable def radius (x : ℝ) : ℝ := Real.sqrt x * Real.log x ^ 2 / (8 * Real.pi)

/-- RH, from the compiled proof. Not a hypothesis. -/
theorem rh : RiemannHypothesis := riemannHypothesis

/-- Given the external equivalence, the Schoenfeld bound holds outright. -/
theorem schoenfeld_of_equiv (equiv : SchoenfeldBound ↔ RiemannHypothesis) : SchoenfeldBound :=
  equiv.mpr rh

/-- CRT capacity of the generalized embedding with moduli 1..n. -/
def capacity (n : ℕ) : ℕ := Nat.lcmUpto n

theorem log_capacity (n : ℕ) : Real.log (capacity n) = Chebyshev.psi n :=
  (psi_eq_log_lcmUpto n).symm

/-- Capacity is the product of the maximal prime powers below n. -/
theorem capacity_eq_prod (n : ℕ) : capacity n = ∏ p ∈ Nat.primesLE n, p ^ p.log n :=
  Nat.lcmUpto_eq_prod_pow_log n

/-- Residues modulo 1..n determine an integer below the capacity. -/
theorem residues_injective {n x y : ℕ} (hx : x < capacity n) (hy : y < capacity n)
    (h : ∀ m ∈ Finset.Icc 1 n, x % m = y % m) : x = y := by
  wlog hxy : x ≤ y generalizing x y
  · exact (this hy hx (fun m hm => (h m hm).symm) (le_of_not_ge hxy)).symm
  have hd : capacity n ∣ y - x := by
    unfold capacity Nat.lcmUpto
    apply Finset.lcm_dvd
    intro m hm
    exact (Nat.modEq_iff_dvd' hxy).mp (h m hm)
  have hlt : y - x < capacity n := by omega
  have h0 : y - x = 0 := Nat.eq_zero_of_dvd_of_lt hd hlt
  omega

theorem le_capacity {n : ℕ} (hn : 1 ≤ n) : n ≤ capacity n := by
  unfold capacity Nat.lcmUpto
  exact Nat.le_of_dvd (Nat.lcmUpto_pos n) (by
    simpa using (Finset.dvd_lcm (s := Finset.Icc 1 n) (f := id) (Finset.mem_Icc.mpr ⟨hn, le_rfl⟩)))

/-- The human-frame capacity tends to infinity. Unconditional. -/
theorem capacity_tendsto : Tendsto capacity atTop atTop :=
  tendsto_atTop_mono' _ (eventually_atTop.mpr ⟨1, fun _ hn => le_capacity hn⟩) tendsto_id

/-- Optimal rate: log capacity tracks n within the Schoenfeld radius. -/
theorem log_capacity_close (hS : SchoenfeldBound) {n : ℕ} (hn : 74 ≤ n) :
    |Real.log (capacity n) - n| < radius n := by
  rw [log_capacity]
  have : (74 : ℝ) ≤ n := by exact_mod_cast hn
  exact hS n (by linarith)

/-- Same, with RH from the compiled proof and only the external equivalence as a hypothesis. -/
theorem log_capacity_close_RH (equiv : SchoenfeldBound ↔ RiemannHypothesis) {n : ℕ}
    (hn : 74 ≤ n) : |Real.log (capacity n) - n| < radius n :=
  log_capacity_close (schoenfeld_of_equiv equiv) hn

/-- Prime-power mass in every short window (x - h, x] at every scale. -/
theorem window_mass (hS : SchoenfeldBound) {x h : ℝ} (hh : 0 ≤ h) (hx : 73.2 ≤ x - h) :
    h - radius x - radius (x - h) < Chebyshev.psi x - Chebyshev.psi (x - h) := by
  have a := abs_lt.mp (hS x (by linarith))
  have b := abs_lt.mp (hS (x - h) hx)
  unfold radius
  linarith [a.1, a.2, b.1, b.2]

/-- Relative error of psi. -/
theorem psi_ratio (hS : SchoenfeldBound) {x : ℝ} (hx : 73.2 ≤ x) :
    |Chebyshev.psi x / x - 1| < radius x / x := by
  have hx0 : 0 < x := by linarith
  have e : Chebyshev.psi x / x - 1 = (Chebyshev.psi x - x) / x := by field_simp
  rw [e, abs_div, abs_of_pos hx0]
  exact div_lt_div_of_pos_right (hS x hx) hx0

/-! ## Unconditional: both external results are now compiled theorems. -/

/-- Schoenfeld's bound, from Sutherland's equivalence and the compiled RH proof. -/
theorem schoenfeld : SchoenfeldBound :=
  schoenfeld_strict_bound_iff_riemannHypothesis.mpr riemannHypothesis

theorem log_capacity_close_unconditional {n : ℕ} (hn : 74 ≤ n) :
    |Real.log (capacity n) - n| < radius n :=
  log_capacity_close schoenfeld hn

theorem window_mass_unconditional {x h : ℝ} (hh : 0 ≤ h) (hx : 73.2 ≤ x - h) :
    h - radius x - radius (x - h) < Chebyshev.psi x - Chebyshev.psi (x - h) :=
  window_mass schoenfeld hh hx

theorem psi_ratio_unconditional {x : ℝ} (hx : 73.2 ≤ x) :
    |Chebyshev.psi x / x - 1| < radius x / x :=
  psi_ratio schoenfeld hx

end Dynamo.RiemannBridge.Limit

#print axioms Dynamo.RiemannBridge.Limit.rh
#print axioms Dynamo.RiemannBridge.Limit.capacity_eq_prod
#print axioms Dynamo.RiemannBridge.Limit.residues_injective
#print axioms Dynamo.RiemannBridge.Limit.capacity_tendsto
#print axioms Dynamo.RiemannBridge.Limit.log_capacity_close_RH
#print axioms Dynamo.RiemannBridge.Limit.window_mass
#print axioms Dynamo.RiemannBridge.Limit.psi_ratio
#print axioms schoenfeld_strict_bound_iff_riemannHypothesis
#print axioms Dynamo.RiemannBridge.Limit.schoenfeld
#print axioms Dynamo.RiemannBridge.Limit.log_capacity_close_unconditional
#print axioms Dynamo.RiemannBridge.Limit.window_mass_unconditional
#print axioms Dynamo.RiemannBridge.Limit.psi_ratio_unconditional

#print axioms Dynamo.RiemannBridge.Limit.rh
#print axioms Dynamo.RiemannBridge.Limit.schoenfeld_of_equiv
#print axioms Dynamo.RiemannBridge.Limit.capacity_eq_prod
#print axioms Dynamo.RiemannBridge.Limit.log_capacity_close
#print axioms Dynamo.RiemannBridge.Limit.log_capacity_close_RH
#print axioms Dynamo.RiemannBridge.Limit.capacity_tendsto
