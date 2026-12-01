import Mathlib.Analysis.SpecialFunctions.Trigonometric.Basic
import Mathlib.Analysis.Complex.Trigonometric
import Mathlib.Analysis.Complex.Norm
import Mathlib.Algebra.Order.Floor.Ring
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp

/-!
Kuramoto coupling.

Mirrors `mod2pi`, `orderParameter`, `kuramotoStep`, `phaseTypeFromActivity`,
and the initial conditions of `runKuramotoCoupling` in
`src/lib/kuramotoOscillators.ts`. The same step is `kuramoto` in
`src/lib/temporalCalculator.ts`.

Phases and sines are the real functions. `Math.sin`, `Math.cos`, and
`Math.PI` in JavaScript are binary64 approximations of those functions.
-/

namespace Dynamo.Kuramoto

noncomputable section

open Finset Complex

/-- `K` in `kuramotoOscillators.ts`. -/
def K : ℝ := 1 / 2

/-- `N`. -/
def oscillatorCount : ℕ := 3

/-- `S`, the fractal scale. -/
def fractalScale : ℝ := 1 / 10

/-- `DT`. -/
def dt : ℝ := 1 / 20

/-- `PHI_DARK = π / 6`. -/
def phiDark : ℝ := Real.pi / 6

/-- `mod2pi`. JavaScript reduces with `%` (sign of the dividend) and then
    adds `2π` when the remainder is negative. For a positive divisor that is
    exactly the fractional-part formula below. -/
def mod2pi (p : ℝ) : ℝ :=
  (2 * Real.pi) * Int.fract (p / (2 * Real.pi))

theorem mod2pi_nonneg (p : ℝ) : 0 ≤ mod2pi p := by
  unfold mod2pi
  exact mul_nonneg (mul_nonneg (by norm_num) Real.pi_pos.le) (Int.fract_nonneg _)

theorem mod2pi_lt_two_pi (p : ℝ) : mod2pi p < 2 * Real.pi := by
  unfold mod2pi
  have hπ : (0 : ℝ) < 2 * Real.pi := mul_pos (by norm_num) Real.pi_pos
  have hfrac : Int.fract (p / (2 * Real.pi)) < 1 := Int.fract_lt_one _
  have := mul_lt_mul_of_pos_left hfrac hπ
  simpa using this

theorem mod2pi_eq_of_mem {p : ℝ} (h0 : 0 ≤ p) (h1 : p < 2 * Real.pi) : mod2pi p = p := by
  unfold mod2pi
  have hπ : (0 : ℝ) < 2 * Real.pi := mul_pos (by norm_num) Real.pi_pos
  have hdiv0 : 0 ≤ p / (2 * Real.pi) := div_nonneg h0 hπ.le
  have hdiv1 : p / (2 * Real.pi) < 1 := by
    rwa [div_lt_one hπ]
  rw [Int.fract_eq_self.mpr ⟨hdiv0, hdiv1⟩]
  field_simp

/-- Turn in `[0, 1)` extracted as `(tdf % 1e6) / 1e6` is modeled by `frac`
    on the reals. The initial phase is `mod2pi(turn * 2π)`. -/
def phaseFromTurn (turn : ℝ) : ℝ :=
  mod2pi (2 * Real.pi * turn)

theorem phaseFromTurn_eq {turn : ℝ} (h0 : 0 ≤ turn) (h1 : turn < 1) :
    phaseFromTurn turn = 2 * Real.pi * turn := by
  unfold phaseFromTurn
  apply mod2pi_eq_of_mem
  · exact mul_nonneg (mul_nonneg (by norm_num) Real.pi_pos.le) h0
  · have : 2 * Real.pi * turn < 2 * Real.pi * 1 :=
      mul_lt_mul_of_pos_left h1 (mul_pos (by norm_num) Real.pi_pos)
    simpa using this

/-- `orderParameter`: `|mean of e^{iθ}|`. -/
def orderParameter {n : ℕ} (θ : Fin n → ℝ) : ℝ :=
  ‖∑ i : Fin n, exp (↑(θ i) * I)‖ / n

theorem orderParameter_nonneg {n : ℕ} (θ : Fin n → ℝ) : 0 ≤ orderParameter θ := by
  unfold orderParameter
  exact div_nonneg (norm_nonneg _) (Nat.cast_nonneg _)

theorem orderParameter_le_one {n : ℕ} (θ : Fin n → ℝ) (hn : 0 < n) :
    orderParameter θ ≤ 1 := by
  unfold orderParameter
  rw [div_le_one (by exact_mod_cast hn : (0 : ℝ) < n)]
  calc
    ‖∑ i : Fin n, exp (↑(θ i) * I)‖
        ≤ ∑ i : Fin n, ‖exp (↑(θ i) * I)‖ := norm_sum_le _ _
    _ = ∑ i : Fin n, (1 : ℝ) := by
          simp [norm_exp_ofReal_mul_I]
    _ = n := by simp

/-- The complex modulus is the square root written in `orderParameter`. -/
theorem orderParameter_eq_sincos {n : ℕ} (θ : Fin n → ℝ) (hn : 0 < n) :
    orderParameter θ =
      Real.sqrt ((((∑ i : Fin n, Real.cos (θ i)) / n) ^ 2) +
        (((∑ i : Fin n, Real.sin (θ i)) / n) ^ 2)) := by
  unfold orderParameter
  have hrepr :
      (∑ i : Fin n, exp (↑(θ i) * I)) =
        ↑(∑ i : Fin n, Real.cos (θ i)) + ↑(∑ i : Fin n, Real.sin (θ i)) * I := by
    simp_rw [exp_ofReal_mul_I]
    rw [Finset.sum_add_distrib]
    simp [Finset.sum_mul, Complex.ofReal_sum]
  have hnorm :
      ‖∑ i : Fin n, exp (↑(θ i) * I)‖ =
        Real.sqrt ((∑ i : Fin n, Real.cos (θ i)) ^ 2 +
          (∑ i : Fin n, Real.sin (θ i)) ^ 2) := by
    rw [hrepr, norm_def, normSq_add_mul_I]
  rw [hnorm]
  have hn0 : (0 : ℝ) < n := by exact_mod_cast hn
  have hsq :
      ((∑ i : Fin n, Real.cos (θ i)) ^ 2 + (∑ i : Fin n, Real.sin (θ i)) ^ 2) / n ^ 2 =
        ((∑ i : Fin n, Real.cos (θ i)) / n) ^ 2 +
          ((∑ i : Fin n, Real.sin (θ i)) / n) ^ 2 := by
    field_simp
  calc
    Real.sqrt ((∑ i, Real.cos (θ i)) ^ 2 + (∑ i, Real.sin (θ i)) ^ 2) / n
        = Real.sqrt (((∑ i, Real.cos (θ i)) ^ 2 + (∑ i, Real.sin (θ i)) ^ 2) / n ^ 2) := by
          rw [Real.sqrt_div (add_nonneg (sq_nonneg _) (sq_nonneg _)), Real.sqrt_sq hn0.le]
    _ = Real.sqrt (((∑ i, Real.cos (θ i)) / n) ^ 2 +
          ((∑ i, Real.sin (θ i)) / n) ^ 2) := by
          rw [hsq]

/-- One oscillator is perfectly coherent. `calculatePhaseCoherence` in
    `src/lib/temporalCalculator.ts` returns 0 when `phases.length < 2`,
    which is a different function. -/
theorem single_phase_order (θ : ℝ) : orderParameter (fun _ : Fin 1 => θ) = 1 := by
  unfold orderParameter
  simp [norm_exp_ofReal_mul_I]

def phaseCoherenceGuard (n : ℕ) (r : ℝ) : ℝ :=
  if n < 2 then 0 else r

theorem coherence_guard_disagrees (θ : ℝ) :
    phaseCoherenceGuard 1 (orderParameter (fun _ : Fin 1 => θ)) = 0 ∧
    orderParameter (fun _ : Fin 1 => θ) = 1 := by
  refine ⟨?_, single_phase_order θ⟩
  simp [phaseCoherenceGuard, single_phase_order]

/-- `phaseAlignment = max(0.15, min(0.99, r))`. -/
def phaseAlignment (r : ℝ) : ℝ :=
  max (15 / 100) (min (99 / 100) r)

theorem phaseAlignment_bounds (r : ℝ) :
    15 / 100 ≤ phaseAlignment r ∧ phaseAlignment r ≤ 99 / 100 := by
  unfold phaseAlignment
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

theorem phaseAlignment_of_order {n : ℕ} (θ : Fin n → ℝ) :
    15 / 100 ≤ phaseAlignment (orderParameter θ) ∧
      phaseAlignment (orderParameter θ) ≤ 99 / 100 :=
  phaseAlignment_bounds _

/-- `phaseType === "push" ? π/4 : -π/4`. -/
def phiOffset (push : Bool) : ℝ :=
  if push then Real.pi / 4 else -(Real.pi / 4)

/-- `fractalToggle ? S * isotope.factor : 0`. -/
def fractalShift (fractal : Bool) (factor : ℝ) : ℝ :=
  if fractal then fractalScale * factor else 0

/-- The constant added inside every `sin` in `kuramotoStep`. -/
def couplingPhase (push fractal : Bool) (factor : ℝ) : ℝ :=
  phiDark + phiOffset push + fractalShift fractal factor

/-- `sin(θⱼ - θᵢ + φ)`. -/
def pairTerm (θi θj φ : ℝ) : ℝ :=
  Real.sin (θj - θi + φ)

/-- Sum over the two other oscillators. `N = 3`, so the loop in
    `kuramotoStep` has exactly two terms. -/
def couplingSum (θ : Fin 3 → ℝ) (i : Fin 3) (φ : ℝ) : ℝ :=
  match i with
  | 0 => pairTerm (θ 0) (θ 1) φ + pairTerm (θ 0) (θ 2) φ
  | 1 => pairTerm (θ 1) (θ 0) φ + pairTerm (θ 1) (θ 2) φ
  | 2 => pairTerm (θ 2) (θ 0) φ + pairTerm (θ 2) (θ 1) φ

theorem abs_sin_add_sin (x y : ℝ) : |Real.sin x + Real.sin y| ≤ 2 := by
  have h := abs_add_le (Real.sin x) (Real.sin y)
  linarith [h, Real.abs_sin_le_one x, Real.abs_sin_le_one y]

theorem abs_couplingSum_le (θ : Fin 3 → ℝ) (i : Fin 3) (φ : ℝ) :
    |couplingSum θ i φ| ≤ 2 := by
  fin_cases i <;> simpa [couplingSum, pairTerm] using abs_sin_add_sin _ _

/-- `omega[idx] + (K / max(N - 1, 1)) * sum`. For `N = 3` the gain is `K / 2`. -/
def kuramotoDeriv (θ : Fin 3 → ℝ) (ω : ℝ) (i : Fin 3) (φ : ℝ) : ℝ :=
  ω + (K / 2) * couplingSum θ i φ

/-- The frequency update stays within `K` of the current frequency, for every
    phase offset. That covers both push and pull, both isotopes, and either
    position of the fractal toggle, because those choices only change `φ`
    and every sine is still bounded by 1. -/
theorem deriv_within_K (θ : Fin 3 → ℝ) (ω : ℝ) (i : Fin 3) (φ : ℝ) :
    |kuramotoDeriv θ ω i φ - ω| ≤ K := by
  have hsum := abs_couplingSum_le θ i φ
  have hcoe : 0 ≤ K / 2 := by norm_num [K]
  unfold kuramotoDeriv
  have hsub : ω + K / 2 * couplingSum θ i φ - ω = K / 2 * couplingSum θ i φ := by ring
  rw [hsub, abs_mul, abs_of_nonneg hcoe]
  have : (K / 2) * |couplingSum θ i φ| ≤ (K / 2) * 2 :=
    mul_le_mul_of_nonneg_left hsum hcoe
  have hK : (K / 2) * 2 = K := by norm_num [K]
  linarith

/-- `sin(δ + φ) + sin(-δ + φ) = 2 sin φ cos δ`.
    Equal-and-opposite coupling would need this residual to vanish. -/
theorem coupling_residual (δ φ : ℝ) :
    Real.sin (δ + φ) + Real.sin (-δ + φ) = 2 * Real.sin φ * Real.cos δ := by
  have h := Real.sin_add_sin (δ + φ) (-δ + φ)
  have hab : (δ + φ + (-δ + φ)) / 2 = φ := by ring
  have hba : (δ + φ - (-δ + φ)) / 2 = δ := by ring
  simpa [hab, hba] using h

/-- Finding: push coupling is not equal-and-opposite. At equal phases the two
    directed forces are each `sin(π/6 + π/4)`, and that sine is positive. -/
theorem push_not_equal_and_opposite :
    pairTerm 0 0 (couplingPhase true false 1) +
      pairTerm 0 0 (couplingPhase true false 1) ≠ (0 : ℝ) := by
  intro h
  unfold pairTerm at h
  have hφ : couplingPhase true false 1 = Real.pi / 6 + Real.pi / 4 := by
    simp [couplingPhase, phiDark, phiOffset, fractalShift]
  rw [hφ] at h
  have hsin : 0 < Real.sin (Real.pi / 6 + Real.pi / 4) := by
    apply Real.sin_pos_of_pos_of_lt_pi <;> linarith [Real.pi_pos]
  have hzero : Real.sin (0 - 0 + (Real.pi / 6 + Real.pi / 4)) =
      Real.sin (Real.pi / 6 + Real.pi / 4) := by ring
  rw [hzero] at h
  have : 2 * Real.sin (Real.pi / 6 + Real.pi / 4) = 0 := by
    simpa [two_mul] using h
  linarith [hsin, this]

/-- Swap oscillators 0 and 1. Oscillator 2 is fixed. The step law does not
    distinguish index 0 from index 1. -/
def swapIdx : Fin 3 → Fin 3
  | 0 => 1
  | 1 => 0
  | 2 => 2

def swapFun (θ : Fin 3 → ℝ) : Fin 3 → ℝ :=
  fun i => θ (swapIdx i)

theorem swapIdx_involutive (i : Fin 3) : swapIdx (swapIdx i) = i := by
  fin_cases i <;> rfl

theorem couplingSum_swap (θ : Fin 3 → ℝ) (i : Fin 3) (φ : ℝ) :
    couplingSum (swapFun θ) (swapIdx i) φ = couplingSum θ i φ := by
  fin_cases i <;> simp [couplingSum, swapFun, swapIdx, pairTerm, add_comm]

theorem couplingSum_at (θ : Fin 3 → ℝ) (i : Fin 3) (φ : ℝ) :
    couplingSum (swapFun θ) (swapIdx i) φ = couplingSum θ i φ :=
  couplingSum_swap θ i φ

theorem kuramotoDeriv_swap (θ : Fin 3 → ℝ) (ω : Fin 3 → ℝ) (i : Fin 3) (φ : ℝ) :
    kuramotoDeriv (swapFun θ) ((swapFun ω) (swapIdx i)) (swapIdx i) φ =
      kuramotoDeriv θ (ω i) i φ := by
  unfold kuramotoDeriv
  rw [couplingSum_swap θ i φ]
  simp [swapFun, swapIdx_involutive]

/-- One integration step: replace every frequency, then wrap the phase. -/
def stepState (θ ω : Fin 3 → ℝ) (φ : ℝ) : (Fin 3 → ℝ) × (Fin 3 → ℝ) :=
  let ω' : Fin 3 → ℝ := fun i => kuramotoDeriv θ (ω i) i φ
  let θ' : Fin 3 → ℝ := fun i => mod2pi (θ i + ω' i * dt)
  (θ', ω')

theorem step_phase_in_range (θ ω : Fin 3 → ℝ) (φ : ℝ) (i : Fin 3) :
    0 ≤ (stepState θ ω φ).1 i ∧ (stepState θ ω φ).1 i < 2 * Real.pi := by
  simp [stepState]
  exact ⟨mod2pi_nonneg _, mod2pi_lt_two_pi _⟩

theorem step_commutes_with_swap (θ ω : Fin 3 → ℝ) (φ : ℝ) :
    stepState (swapFun θ) (swapFun ω) φ =
      (swapFun (stepState θ ω φ).1, swapFun (stepState θ ω φ).2) := by
  have h10 : swapIdx 1 = (0 : Fin 3) := rfl
  have h01 : swapIdx 0 = (1 : Fin 3) := rfl
  have h22 : swapIdx 2 = (2 : Fin 3) := rfl
  apply Prod.ext
  · funext i
    fin_cases i
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 1 φ
      rw [h10] at hc
      refine congrArg mod2pi ?_
      refine congrArg (fun t => θ 1 + t) ?_
      refine congrArg (fun s => s * dt) ?_
      refine congrArg (fun s => ω 1 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 0 φ
      rw [h01] at hc
      refine congrArg mod2pi ?_
      refine congrArg (fun t => θ 0 + t) ?_
      refine congrArg (fun s => s * dt) ?_
      refine congrArg (fun s => ω 0 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 2 φ
      rw [h22] at hc
      refine congrArg mod2pi ?_
      refine congrArg (fun t => θ 2 + t) ?_
      refine congrArg (fun s => s * dt) ?_
      refine congrArg (fun s => ω 2 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc
  · funext i
    fin_cases i
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 1 φ
      rw [h10] at hc
      refine congrArg (fun s => ω 1 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 0 φ
      rw [h01] at hc
      refine congrArg (fun s => ω 0 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc
    · simp only [stepState, swapFun, swapIdx, kuramotoDeriv]
      have hc := couplingSum_swap θ 2 φ
      rw [h22] at hc
      refine congrArg (fun s => ω 2 + s) ?_
      refine congrArg (fun s => (K / 2) * s) ?_
      exact hc

/-- Initial phases. Arguments are turns in `[0, 1)`, i.e. `(tdf % 1e6) / 1e6`.
    `sysPhase = mod2pi((propPhase + sunPhase) / 2)`. -/
def initTheta (propTurn sunTurn : ℝ) : Fin 3 → ℝ
  | 0 => phaseFromTurn propTurn
  | 1 => phaseFromTurn sunTurn
  | 2 => mod2pi ((phaseFromTurn propTurn + phaseFromTurn sunTurn) / 2)

/-- Initial frequencies. `sysOmega = (propOmega + sunOmega) / 2`. -/
def initOmega (propTurn sunTurn : ℝ) : Fin 3 → ℝ
  | 0 => propTurn * 2
  | 1 => sunTurn * 2
  | 2 => propTurn + sunTurn

theorem initTheta_swap (propTurn sunTurn : ℝ) :
    initTheta sunTurn propTurn = swapFun (initTheta propTurn sunTurn) := by
  funext i
  fin_cases i <;> simp [initTheta, swapFun, swapIdx, phaseFromTurn, add_comm]

theorem initOmega_swap (propTurn sunTurn : ℝ) :
    initOmega sunTurn propTurn = swapFun (initOmega propTurn sunTurn) := by
  funext i
  fin_cases i <;> simp [initOmega, swapFun, swapIdx, add_comm]

/-- Swapping the proposal turn with the solar turn swaps oscillators 0 and 1
    after one step, and leaves the coupling law otherwise unchanged. -/
theorem proposal_sun_step_symmetry (propTurn sunTurn φ : ℝ) :
    stepState (initTheta sunTurn propTurn) (initOmega sunTurn propTurn) φ =
      let st := stepState (initTheta propTurn sunTurn) (initOmega propTurn sunTurn) φ
      (swapFun st.1, swapFun st.2) := by
  rw [initTheta_swap, initOmega_swap]
  simpa using step_commutes_with_swap (initTheta propTurn sunTurn)
    (initOmega propTurn sunTurn) φ

theorem initialOmega_range {turn : ℝ} (h0 : 0 ≤ turn) (h1 : turn < 1) :
    0 ≤ turn * 2 ∧ turn * 2 < 2 := by
  constructor <;> linarith

/-- Each step moves a frequency by at most `K`. After `t` steps the drift
    from the initial frequency is at most `t * K`. `runKuramotoCoupling`
    takes `TIMESTEPS = 20` steps, so the drift is at most 10. -/
theorem frequency_drift (ω : ℕ → ℝ) (bound : ℝ) (_hb : 0 ≤ bound)
    (h : ∀ t, |ω (t + 1) - ω t| ≤ bound) :
    ∀ t, |ω t - ω 0| ≤ (t : ℝ) * bound := by
  intro t
  induction t with
  | zero => simp
  | succ t ih =>
    have htri : |ω (t + 1) - ω 0| ≤ |ω (t + 1) - ω t| + |ω t - ω 0| := by
      simpa using abs_sub_le (ω (t + 1)) (ω t) (ω 0)
    calc
      |ω (t + 1) - ω 0| ≤ |ω (t + 1) - ω t| + |ω t - ω 0| := htri
      _ ≤ bound + (t : ℝ) * bound := by linarith [h t, ih]
      _ = ((t + 1 : ℕ) : ℝ) * bound := by
            simp [Nat.cast_add, add_mul]
            ring

theorem drift_after_twenty (ω : ℕ → ℝ)
    (h : ∀ t, t < 20 → |ω (t + 1) - ω t| ≤ K) :
    |ω 20 - ω 0| ≤ 10 := by
  have : |ω 20 - ω 0| ≤ (20 : ℝ) * K := by
    have key : ∀ t, t ≤ 20 → |ω t - ω 0| ≤ (t : ℝ) * K := by
      intro t ht
      induction t with
      | zero => simp
      | succ t ih =>
        have ht' : t < 20 := by omega
        have ih' := ih (Nat.le_of_lt ht')
        have htri : |ω (t + 1) - ω 0| ≤ |ω (t + 1) - ω t| + |ω t - ω 0| := by
          simpa using abs_sub_le (ω (t + 1)) (ω t) (ω 0)
        have hK : 0 ≤ K := by norm_num [K]
        calc
          |ω (t + 1) - ω 0| ≤ |ω (t + 1) - ω t| + |ω t - ω 0| := htri
          _ ≤ K + (t : ℝ) * K := by linarith [h t ht', ih']
          _ = ((t + 1 : ℕ) : ℝ) * K := by
                simp [Nat.cast_add, add_mul]
                ring
    simpa using key 20 (le_refl _)
  have hK : (20 : ℝ) * K = 10 := by norm_num [K]
  linarith

end

end Dynamo.Kuramoto
