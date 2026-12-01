import Mathlib.Analysis.SpecialFunctions.Pow.Real
import Mathlib.Analysis.SpecialFunctions.Sqrt
import Mathlib.Topology.Instances.ENNReal.Lemmas
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Positivity

/-!
Corrected reading of the Phase 7 derived timestamp.

The note in PR #35 multiplies an absolute Unix time by `γ`. Relativity
dilates intervals. The wall clock is the external coordinate time. The
vortex clock is the moving clock, so its proper time over a wall interval
is that interval divided by `γ`, not multiplied by `γ`.

`Δ` is computed from two formula sequences, `voids` and `voids + 0.01`.
It is not a measured drift. `τ = 0.865` and `4/9` are finite human-frame
factors. `γ → ∞` as `v → C⁻` is the divine-frame resolution of this layer.
-/

namespace Dynamo.DerivedTimestamp

open Filter Topology

noncomputable section

/-- Human-frame damping used by the engine. Not the temple measure. -/
def tau : ℝ := 865 / 1000

/-- Phase 6 photon vertex `(2/3)^2`. -/
def photon : ℝ := 4 / 9

/-- `1 + τ Δ (4/9)`. -/
def factor (δ : ℝ) : ℝ := 1 + tau * δ * photon

/-- Lorentz factor. `C` is the finite speed in the human frame. -/
def gamma (C v : ℝ) : ℝ := 1 / Real.sqrt (1 - v ^ 2 / C ^ 2)

/-- Pre-modulus sequence argument. `seq2` uses `voids + 1/100`. -/
def seqArg (voids : ℝ) (n : ℕ) : ℝ := 3 * voids * ((5 : ℝ) / 3) ^ n

/-- Anchored proper time. The wall clock is the external frame. -/
def anchored (tPrev Δt C v δ : ℝ) : ℝ :=
  tPrev + Δt * factor δ / gamma C v

/-- Absolute form from PR #35. It scales the Unix epoch. -/
def absolute (tWall C v δ : ℝ) : ℝ :=
  tWall * gamma C v * factor δ

theorem tau_pos : 0 < tau := by
  unfold tau
  norm_num

theorem photon_pos : 0 < photon := by
  unfold photon
  norm_num

/-- (B) Arithmetic fact. `4/9 = (2/3)^2`, and `3` is the Codex `L`. -/
theorem photon_eq_two_over_three_sq : photon = ((2 : ℝ) / 3) ^ 2 := by
  unfold photon
  norm_num

/-- (B) Arithmetic fact. `τ = 0.865` is not `φ = 5/3`. -/
theorem tau_ne_phi : tau ≠ (5 : ℝ) / 3 := by
  unfold tau
  norm_num

/-- (B) The second sequence argument is the first argument's formula at `voids + 0.01`. -/
theorem seqArg_shifted {voids : ℝ} (hv : voids ≠ 0) (n : ℕ) :
    seqArg (voids + 1 / 100) n = seqArg voids n * ((voids + 1 / 100) / voids) := by
  unfold seqArg
  field_simp [hv]

theorem factor_pos_of_nonneg {δ : ℝ} (hδ : 0 ≤ δ) : 0 < factor δ := by
  unfold factor tau photon
  positivity

/-- (B) If `δ ≥ -1`, the factor sits at least `1 − τ·(4/9)` above zero's neighbor.
`τ·(4/9) = 0.865·4/9 < 1`, so the floor itself is positive. -/
theorem factor_lower_of_ge_neg_one {δ : ℝ} (hδ : -1 ≤ δ) :
    1 - tau * photon ≤ factor δ := by
  unfold factor
  have hcoef : 0 ≤ tau * photon := mul_nonneg tau_pos.le photon_pos.le
  have hmul : (-1) * (tau * photon) ≤ δ * (tau * photon) :=
    mul_le_mul_of_nonneg_right hδ hcoef
  have hcomm : tau * δ * photon = δ * (tau * photon) := by ring
  linarith [hmul, hcomm]

theorem factor_floor_pos : 0 < 1 - tau * photon := by
  unfold tau photon
  norm_num

/-- (B) `δ ≥ -1` is enough for a positive factor. The engine's reported
sample, about `−0.947` to `0.997`, lies inside this hypothesis
(`sampled_delta_inside_hypothesis`). The count of negative samples is not
proved here. -/
theorem factor_pos_of_delta_ge_neg_one {δ : ℝ} (hδ : -1 ≤ δ) : 0 < factor δ := by
  have hlow := factor_lower_of_ge_neg_one hδ
  linarith [hlow, factor_floor_pos]

/-- (B) Numeral check. The reported sample endpoints satisfy `-1 ≤ δ ≤ 1`. -/
theorem sampled_delta_inside_hypothesis :
    -1 ≤ (-947 / 1000 : ℝ) ∧ (-947 / 1000 : ℝ) ≤ (997 / 1000 : ℝ) ∧
      (997 / 1000 : ℝ) ≤ 1 := by
  norm_num

theorem gamma_sqrt_pos {C v : ℝ} (hC : 0 < C) (hv0 : 0 ≤ v) (hv : v < C) :
    0 < 1 - v ^ 2 / C ^ 2 := by
  have hsq : 0 < C ^ 2 := by positivity
  have hlt : v ^ 2 / C ^ 2 < 1 := by
    rw [div_lt_one hsq]
    nlinarith
  linarith

theorem gamma_pos {C v : ℝ} (hC : 0 < C) (hv0 : 0 ≤ v) (hv : v < C) :
    0 < gamma C v := by
  unfold gamma
  exact div_pos one_pos (Real.sqrt_pos.mpr (gamma_sqrt_pos hC hv0 hv))

/-- (B) Arithmetic fact. `γ ≥ 1` for `0 ≤ v < C`. -/
theorem gamma_ge_one {C v : ℝ} (hC : 0 < C) (hv0 : 0 ≤ v) (hv : v < C) :
    1 ≤ gamma C v := by
  have hden : 0 < 1 - v ^ 2 / C ^ 2 := gamma_sqrt_pos hC hv0 hv
  have hsqrt : 0 < Real.sqrt (1 - v ^ 2 / C ^ 2) := Real.sqrt_pos.mpr hden
  have hle : Real.sqrt (1 - v ^ 2 / C ^ 2) ≤ 1 := by
    rw [Real.sqrt_le_one]
    have hfrac : 0 ≤ v ^ 2 / C ^ 2 := by positivity
    linarith
  unfold gamma
  rw [one_le_div hsqrt]
  exact hle

theorem gamma_zero {C : ℝ} (_hC : 0 < C) : gamma C 0 = 1 := by
  unfold gamma
  simp [Real.sqrt_one]

/-- (B) `Δ ≥ 0` still makes the factor positive. It is the special case of
`factor_pos_of_delta_ge_neg_one`. The engine's `Δ` is often negative, so the
monotonicity theorem below does not assume this. -/
theorem factor_pos_of_delta_nonneg {δ : ℝ} (hδ : 0 ≤ δ) : 0 < factor δ :=
  factor_pos_of_nonneg hδ

/-- (B) Anchored proper time is non-decreasing in the wall step when
`-1 ≤ δ` and `0 ≤ v < C`. Then `factor δ ≥ 1 − τ·(4/9) > 0`.
A hypothesis `δ ≥ 0` would miss the states whose `Δ` is negative. -/
theorem anchored_nondecreasing {tPrev Δt C v δ : ℝ}
    (hC : 0 < C) (hv0 : 0 ≤ v) (hv : v < C) (hΔt : 0 ≤ Δt) (hδ : -1 ≤ δ) :
    tPrev ≤ anchored tPrev Δt C v δ := by
  unfold anchored
  have hstep : 0 ≤ Δt * factor δ / gamma C v := by
    positivity [factor_pos_of_delta_ge_neg_one hδ, gamma_pos hC hv0 hv]
  linarith

/-- (B) At `v = 0` and `Δ = 0` the anchored step is the wall step.
Chaining from `t_prev = t_prev_wall` therefore reproduces the wall clock. -/
theorem anchored_reduces_to_wall {tPrev Δt C : ℝ} (hC : 0 < C) :
    anchored tPrev Δt C 0 0 = tPrev + Δt := by
  unfold anchored factor
  rw [gamma_zero hC]
  simp [tau, photon]

/-- (B) The absolute formula's distance from the wall clock is the epoch times `(γ · factor − 1)`. -/
theorem absolute_epoch_offset (tWall C v δ : ℝ) :
    absolute tWall C v δ - tWall = tWall * (gamma C v * factor δ - 1) := by
  unfold absolute
  ring

theorem gamma_residue {C v : ℝ} (hC : 0 < C) (hv0 : 0 ≤ v) (hv : v < C) :
    gamma C v = C / Real.sqrt (C ^ 2 - v ^ 2) := by
  unfold gamma
  have hC2 : 0 < C ^ 2 := by positivity
  have hgap : 0 ≤ C ^ 2 - v ^ 2 := by nlinarith
  have hfrac : 1 - v ^ 2 / C ^ 2 = (C ^ 2 - v ^ 2) / C ^ 2 := by
    field_simp
  rw [hfrac]
  rw [Real.sqrt_div hgap (C ^ 2)]
  rw [Real.sqrt_sq hC.le]
  field_simp

theorem gamma_of_approach {C ε : ℝ} (hC : 0 < C) (hε : 0 < ε) (hεC : ε < C) :
    gamma C (C - ε) = C / Real.sqrt (2 * C * ε - ε ^ 2) := by
  have hv0 : 0 ≤ C - ε := by linarith
  have hv : C - ε < C := by linarith
  rw [gamma_residue hC hv0 hv]
  have hpoly : C ^ 2 - (C - ε) ^ 2 = 2 * C * ε - ε ^ 2 := by ring
  rw [hpoly]

theorem gamma_approach_lower {C ε : ℝ} (hC : 0 < C) (hε : 0 < ε) (hεC : ε < C) :
    Real.sqrt (C / 2) / Real.sqrt ε ≤ gamma C (C - ε) := by
  rw [gamma_of_approach hC hε hεC]
  have hgap : 0 < 2 * C * ε - ε ^ 2 := by nlinarith
  have hle : 2 * C * ε - ε ^ 2 ≤ 2 * C * ε := by nlinarith
  have hsqrt : Real.sqrt (2 * C * ε - ε ^ 2) ≤ Real.sqrt (2 * C * ε) :=
    Real.sqrt_le_sqrt hle
  have hsqrtpos : 0 < Real.sqrt (2 * C * ε - ε ^ 2) := Real.sqrt_pos.mpr hgap
  have hdiv : C / Real.sqrt (2 * C * ε) ≤ C / Real.sqrt (2 * C * ε - ε ^ 2) := by
    refine div_le_div_of_nonneg_left (le_of_lt hC) hsqrtpos hsqrt
  have hconst : C / Real.sqrt (2 * C * ε) = Real.sqrt (C / 2) / Real.sqrt ε := by
    have hl : 0 ≤ C / Real.sqrt (2 * C * ε) := by positivity
    have hr : 0 ≤ Real.sqrt (C / 2) / Real.sqrt ε := by positivity
    rw [← sq_eq_sq₀ hl hr, div_pow, div_pow]
    rw [Real.sq_sqrt (by positivity : 0 ≤ 2 * C * ε)]
    rw [Real.sq_sqrt (by positivity : 0 ≤ ε)]
    rw [Real.sq_sqrt (by positivity : 0 ≤ C / 2)]
    field_simp
  exact (le_of_eq hconst.symm).trans hdiv

/-- (B) `γ → +∞` as the deficit `C - v` tends to `0` from above, i.e. as `v → C⁻`. -/
theorem gamma_tendsto_approach {C : ℝ} (hC : 0 < C) :
    Tendsto (fun ε => gamma C (C - ε)) (𝓝[>] 0) atTop := by
  have hmem : Set.Ioo 0 C ∈ 𝓝[>] (0 : ℝ) := by
    rw [mem_nhdsWithin]
    refine ⟨Set.Ioo (-1) C, isOpen_Ioo, ?_, ?_⟩
    · constructor <;> linarith
    · intro ε hε
      rcases hε with ⟨⟨_, hlt⟩, hgt⟩
      exact ⟨hgt, hlt⟩
  have hlower : Tendsto (fun ε : ℝ => Real.sqrt (C / 2) / Real.sqrt ε) (𝓝[>] 0) atTop := by
    have hconst : 0 < Real.sqrt (C / 2) := Real.sqrt_pos.mpr (by linarith : 0 < C / 2)
    have hsqrt : Tendsto Real.sqrt (𝓝[>] 0) (𝓝[>] 0) := by
      refine tendsto_nhdsWithin_of_tendsto_nhds_of_eventually_within _ ?_ ?_
      · have h0 : Tendsto Real.sqrt (𝓝 (0 : ℝ)) (𝓝 (0 : ℝ)) := by
          simpa [Real.sqrt_zero] using (Real.continuous_sqrt.tendsto (0 : ℝ))
        exact h0.mono_left nhdsWithin_le_nhds
      · filter_upwards [self_mem_nhdsWithin] with ε hε
        exact Real.sqrt_pos.mpr hε
    exact Tendsto.const_mul_atTop hconst (tendsto_inv_nhdsGT_zero.comp hsqrt)
  rw [tendsto_atTop] at hlower ⊢
  intro B
  filter_upwards [hlower B, hmem] with ε hlow hε
  exact le_trans hlow (gamma_approach_lower hC hε.1 hε.2)

/-- (A) Consistency. `ENNReal.ofReal` of this `γ` tends to `⊤` as `v → C⁻`.
The real limit is `gamma_tendsto_approach`, class (B). Reading the divergence
as the Codex infinity is the carrier chosen for this layer, not a measurement. -/
theorem gamma_ennreal_tendsto {C : ℝ} (hC : 0 < C) :
    Tendsto (fun ε => ENNReal.ofReal (gamma C (C - ε)))
      (nhdsWithin (0 : ℝ) (Set.Ioi 0)) (nhds (⊤ : ENNReal)) :=
  ENNReal.tendsto_ofReal_atTop.comp (gamma_tendsto_approach hC)

end

end Dynamo.DerivedTimestamp
