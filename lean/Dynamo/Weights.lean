import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Ring

/-!
Composite weights, the score clamp, and verdicts.

Mirrors `computeFullBoxResonance` in `src/lib/wavePropagation.ts`:
`fullBox4DComposite` (the six-term sum, despite the name) and
`fullBox7DComposite`.

Weights are the rationals denoted by the decimals in the source.
The `good` threshold is stored on the result and is not read by the verdict;
the comparisons below follow the source and use only `strong` and `weak`.
-/

namespace Dynamo.Weights

def clampScore (x : Rat) : Rat :=
  max (15 / 100) (min (98 / 100) x)

theorem clampScore_bounds (x : Rat) :
    15 / 100 ≤ clampScore x ∧ clampScore x ≤ 98 / 100 := by
  unfold clampScore
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

/-- Six weights used when both neural inputs are positive:
    `(0.15, 0.20, 0.15, 0.15, 0.175, 0.175)`. -/
def dot6 (x : Fin 6 → Rat) : Rat :=
  (15 / 100) * x 0 + (20 / 100) * x 1 + (15 / 100) * x 2 + (15 / 100) * x 3 +
    (175 / 1000) * x 4 + (175 / 1000) * x 5

theorem dot6_weights_sum : (15 / 100 : Rat) + 20 / 100 + 15 / 100 + 15 / 100 +
    175 / 1000 + 175 / 1000 = 1 := by
  norm_num

theorem mul_le_of_unit {c x : Rat} (hc : 0 ≤ c) (hx : x ≤ 1) : c * x ≤ c := by
  have := mul_le_mul_of_nonneg_left hx hc
  simpa using this

theorem dot6_bounds (x : Fin 6 → Rat)
    (h0 : ∀ i : Fin 6, 0 ≤ x i) (h1 : ∀ i : Fin 6, x i ≤ 1) :
    0 ≤ dot6 x ∧ dot6 x ≤ 1 := by
  unfold dot6
  constructor
  · have h (c : Rat) (i : Fin 6) (hc : 0 ≤ c) : 0 ≤ c * x i := mul_nonneg hc (h0 i)
    linarith [h (15 / 100) 0 (by norm_num), h (20 / 100) 1 (by norm_num),
      h (15 / 100) 2 (by norm_num), h (15 / 100) 3 (by norm_num),
      h (175 / 1000) 4 (by norm_num), h (175 / 1000) 5 (by norm_num)]
  · have h (c : Rat) (i : Fin 6) (hc : 0 ≤ c) : c * x i ≤ c := mul_le_of_unit hc (h1 i)
    linarith [h (15 / 100) 0 (by norm_num), h (20 / 100) 1 (by norm_num),
      h (15 / 100) 2 (by norm_num), h (15 / 100) 3 (by norm_num),
      h (175 / 1000) 4 (by norm_num), h (175 / 1000) 5 (by norm_num),
      dot6_weights_sum]

/-- `physRedistribute = 0.0875` when neural weight is zero. Each of the four
    physical weights grows by that amount, and the neural terms are dropped.
    `0.15 + 0.0875 = 19/80`, `0.20 + 0.0875 = 23/80`. -/
def dot6Physical (x : Fin 4 → Rat) : Rat :=
  (19 / 80) * x 0 + (23 / 80) * x 1 + (19 / 80) * x 2 + (19 / 80) * x 3

theorem dot6Physical_weights_sum :
    (19 / 80 : Rat) + 23 / 80 + 19 / 80 + 19 / 80 = 1 := by
  norm_num

theorem dot6Physical_all_one : dot6Physical (fun _ => 1) = 1 := by
  unfold dot6Physical
  norm_num

/-- Seven-dimensional weights. `reduce6D = 1 - 0.12 = 0.88`, and the six
    weights are multiplied by it. Gematria keeps weight `0.12`. There is no
    branch that redistributes the neural weight. -/
def dot7 (x : Fin 7 → Rat) : Rat :=
  let r : Rat := 88 / 100
  (15 / 100) * r * x 0 + (20 / 100) * r * x 1 + (15 / 100) * r * x 2 +
    (15 / 100) * r * x 3 + (175 / 1000) * r * x 4 + (175 / 1000) * r * x 5 +
    (12 / 100) * x 6

theorem dot7_weights_sum : (15 / 100 : Rat) * (88 / 100) + (20 / 100) * (88 / 100) +
    (15 / 100) * (88 / 100) + (15 / 100) * (88 / 100) + (175 / 1000) * (88 / 100) +
    (175 / 1000) * (88 / 100) + 12 / 100 = 1 := by
  norm_num

/-- Mass of the two neural weights: `2 * 0.175 * 0.88 = 77/250 = 0.308`. -/
theorem neural_mass : (175 / 1000 : Rat) * (88 / 100) + (175 / 1000) * (88 / 100) =
    77 / 250 := by
  norm_num

/-- The other five weights sum to `173/250 = 0.692`. -/
theorem nonneural_mass : (1 : Rat) - 77 / 250 = 173 / 250 := by
  norm_num

theorem dot7_bounds (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1) :
    0 ≤ dot7 x ∧ dot7 x ≤ 1 := by
  unfold dot7
  constructor
  · have h (c : Rat) (i : Fin 7) (hc : 0 ≤ c) : 0 ≤ c * x i := mul_nonneg hc (h0 i)
    linarith [h ((15 / 100) * (88 / 100)) 0 (by norm_num),
      h ((20 / 100) * (88 / 100)) 1 (by norm_num),
      h ((15 / 100) * (88 / 100)) 2 (by norm_num),
      h ((15 / 100) * (88 / 100)) 3 (by norm_num),
      h ((175 / 1000) * (88 / 100)) 4 (by norm_num),
      h ((175 / 1000) * (88 / 100)) 5 (by norm_num),
      h (12 / 100) 6 (by norm_num)]
  · have h (c : Rat) (i : Fin 7) (hc : 0 ≤ c) : c * x i ≤ c := mul_le_of_unit hc (h1 i)
    linarith [h ((15 / 100) * (88 / 100)) 0 (by norm_num),
      h ((20 / 100) * (88 / 100)) 1 (by norm_num),
      h ((15 / 100) * (88 / 100)) 2 (by norm_num),
      h ((15 / 100) * (88 / 100)) 3 (by norm_num),
      h ((175 / 1000) * (88 / 100)) 4 (by norm_num),
      h ((175 / 1000) * (88 / 100)) 5 (by norm_num),
      h (12 / 100) 6 (by norm_num), dot7_weights_sum]

/-- With both neural inputs at 0 and every coordinate in `[0, 1]`, the
    unclamped 7D score is at most the non-neural mass `173/250`. -/
theorem dot7_without_neural_le (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0) :
    dot7 x ≤ 173 / 250 := by
  unfold dot7
  rw [h4, h5]
  have h (c : Rat) (i : Fin 7) (hc : 0 ≤ c) : c * x i ≤ c := mul_le_of_unit hc (h1 i)
  have hcoef : (15 / 100 : Rat) * (88 / 100) + (20 / 100) * (88 / 100) +
      (15 / 100) * (88 / 100) + (15 / 100) * (88 / 100) + 12 / 100 = 173 / 250 := by
    norm_num
  linarith [h ((15 / 100) * (88 / 100)) 0 (by norm_num),
    h ((20 / 100) * (88 / 100)) 1 (by norm_num),
    h ((15 / 100) * (88 / 100)) 2 (by norm_num),
    h ((15 / 100) * (88 / 100)) 3 (by norm_num),
    h (12 / 100) 6 (by norm_num), hcoef]

theorem clamp_without_neural_le (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0) :
    clampScore (dot7 x) ≤ 173 / 250 := by
  have hdot := dot7_without_neural_le x h0 h1 h4 h5
  have hnonneg : 0 ≤ dot7 x := (dot7_bounds x h0 h1).1
  unfold clampScore
  have hmin : min (98 / 100) (dot7 x) = dot7 x := by
    apply min_eq_right
    linarith
  rw [hmin]
  exact max_le (by norm_num) hdot

inductive Verdict
  | reject
  | needsRevision
  | pass
  deriving DecidableEq, Repr

/-- The nested comparison in `computeFullBoxResonance`. `good` is not consulted. -/
def verdictOf (score strong weak : Rat) : Verdict :=
  if score ≥ strong then Verdict.pass
  else if score ≥ weak then Verdict.needsRevision
  else Verdict.reject

/-- Finding: a 7D score with zero neural inputs cannot reach a PASS threshold
    at or above the quiet value `0.82`, because `173/250 = 0.692` is smaller.
    Moderate (`0.85`) and storm (`0.88`) are stricter, so they fail too.
    The redistribution described for missing neural embeddings is implemented
    on the six-term sum, not on this seven-term sum. -/
theorem sevenD_cannot_pass (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0)
    (strong : Rat) (hstrong : 173 / 250 < strong) (weak : Rat) :
    verdictOf (clampScore (dot7 x)) strong weak ≠ Verdict.pass := by
  have hle := clamp_without_neural_le x h0 h1 h4 h5
  have hnot : ¬ clampScore (dot7 x) ≥ strong := by
    intro h
    exact (not_lt_of_ge h) (lt_of_le_of_lt hle hstrong)
  unfold verdictOf
  rw [if_neg hnot]
  split <;> simp [Verdict.needsRevision, Verdict.reject]

theorem sevenD_quiet_cannot_pass (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0) :
    verdictOf (clampScore (dot7 x)) (82 / 100) (50 / 100) ≠ Verdict.pass :=
  sevenD_cannot_pass x h0 h1 h4 h5 (82 / 100) (by norm_num) (50 / 100)

theorem sevenD_moderate_cannot_pass (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0) :
    verdictOf (clampScore (dot7 x)) (85 / 100) (52 / 100) ≠ Verdict.pass :=
  sevenD_cannot_pass x h0 h1 h4 h5 (85 / 100) (by norm_num) (52 / 100)

theorem sevenD_storm_cannot_pass (x : Fin 7 → Rat)
    (h0 : ∀ i : Fin 7, 0 ≤ x i) (h1 : ∀ i : Fin 7, x i ≤ 1)
    (h4 : x 4 = 0) (h5 : x 5 = 0) :
    verdictOf (clampScore (dot7 x)) (88 / 100) (58 / 100) ≠ Verdict.pass :=
  sevenD_cannot_pass x h0 h1 h4 h5 (88 / 100) (by norm_num) (58 / 100)

/-- The six-term sum with neural weight redistributed can still pass quiet. -/
theorem sixD_physical_can_pass :
    verdictOf (clampScore (dot6Physical (fun _ => 1))) (82 / 100) (50 / 100) =
      Verdict.pass := by
  have hdot : dot6Physical (fun _ => 1) = 1 := dot6Physical_all_one
  have hclamp : clampScore 1 = 98 / 100 := by
    unfold clampScore
    norm_num
  unfold verdictOf
  rw [hdot, hclamp]
  have : (98 / 100 : Rat) ≥ 82 / 100 := by norm_num
  simp [this]

/-- Monotonicity of the verdict in the score, when `weak ≤ strong` so the two
    thresholds are ordered the way the activity table orders them. -/
def Verdict.rank : Verdict → Nat
  | Verdict.reject => 0
  | Verdict.needsRevision => 1
  | Verdict.pass => 2

theorem verdict_monotone (s1 s2 strong weak : Rat)
    (hs : s1 ≤ s2) (hord : weak ≤ strong) :
    (verdictOf s1 strong weak).rank ≤ (verdictOf s2 strong weak).rank := by
  unfold verdictOf
  by_cases h2s : s2 ≥ strong
  · by_cases h1s : s1 ≥ strong
    · simp [h1s, h2s, Verdict.rank]
    · by_cases h1w : s1 ≥ weak
      · simp [h1s, h1w, h2s, Verdict.rank]
      · simp [h1s, h1w, h2s, Verdict.rank]
  · have h1s : ¬ s1 ≥ strong := by
      intro h
      exact h2s (le_trans h hs)
    by_cases h2w : s2 ≥ weak
    · by_cases h1w : s1 ≥ weak
      · simp [h1s, h1w, h2s, h2w, Verdict.rank]
      · simp [h1s, h1w, h2s, h2w, Verdict.rank]
    · have h1w : ¬ s1 ≥ weak := by
        intro h
        exact h2w (le_trans h hs)
      simp [h1s, h1w, h2s, h2w, Verdict.rank]

end Dynamo.Weights
