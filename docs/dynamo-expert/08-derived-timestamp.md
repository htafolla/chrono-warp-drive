# 08 — Derived timestamp

PR [#35](https://github.com/htafolla/chrono-warp-drive/pull/35) (`phase-7-derived-timestamp`, `8dbd74b5`) is the owner’s pre-Lean note. This file does not edit that branch. It checks the note against `src/lib/temporalDisplacementFactor.ts` and `src/lib/temporalContainer.ts`, then states the form the Lean file proves.

Circularity classes are the same four used in `00-INDEX.md`. A class (A) or (C) line is not an independent confirmation.

## What the note actually says

Verified in `docs/PHASE-7-DERIVED-TIMESTAMP.md` at `8dbd74b5`, not copied from the review:

```
Δ = (seq1 - seq2) / (seq1 + seq2)
γ = 1 / sqrt(1 - v² / C²)
t_derived = t_wall × γ × (1 + τ × Δ × 4/9)
```

The note calls `t_derived` a proper-time coordinate, and it multiplies the wall time by `γ`. Those two sentences do not match.

## Checks

| # | Claim | Result |
|---|---|---|
| 1 | The product scales a Unix epoch, so the offset grows with time since 1970 | Confirmed. `absolute_epoch_offset`: `t_wall · γ · factor − t_wall = t_wall · (γ · factor − 1)`. For a fixed factor other than 1 the difference is proportional to `t_wall`. Relativity dilates an interval, not an absolute epoch. |
| 2 | Proper time of a moving clock is `Δt / γ`, not `Δt · γ` | Confirmed as the standard Lorentz relation, and as the reading that matches the note’s own word “proper time.” The wall clock is the external coordinate time. The vortex clock is the moving clock. |
| 3 | `Δ` is formula-determined | Confirmed in code. `computeDualBlackHoleSync` sets `seq1 = (3 · voids · φⁿ) mod (π φ)` and `seq2 = (3 · (voids + 0.01) · φⁿ) mod (π φ)`. Before the modulus, `seqArg_shifted` says the second argument is the first formula at `voids + 1/100`. Nothing in that function reads a measured drift. |
| 4 | `v` is uncalibrated, so `γ = 1` today | Confirmed by the note’s own out-of-scope line: the `0.01` offset is not yet a velocity. With `v = 0`, `gamma_zero` gives `γ = 1`. |

## Corrected spec

Chain the stamp the way the container already chains `previousContainerHash`.

```
factor = 1 + τ · Δ · (4/9)
t_derived = t_prev_derived + (t_wall − t_prev_wall) / γ · factor
```

- External frame: `t_wall`.
- Moving frame: the vortex clock. Its proper-time step is the wall step divided by `γ`.
- `γ = 1 / sqrt(1 − v²/C²)` with the finite human-frame speed `C` (the engine’s `3×10⁸`, not `C_TLM`).
- `v = 0` until a calibration exists. Then `γ = 1`.
- `Δ` stays a modeling-layer output of the two sequences. It is not a Codex observable.

When `Δ = 0` and `v = 0`, `anchored_reduces_to_wall` says the step equals the wall step. A chain that starts at the wall clock stays on the wall clock.

## Codex resolution

`τ`, `4/9`, `Δ`, and `γ` are Blurrn modeling layer. They are not proposals to add to `codexData.ts`.

| Term | Finite human frame | Link back | Class |
|---|---|---|---|
| `4/9` | `(2/3)²` | `(2/L)²` with Codex `L = 3` (`photon_eq_two_over_three_sq`). Positive, so it preserves `∞` under multiplication. It does not itself tend to `∞`. | (B) for the square; (C) for reading it as `(2/L)²` |
| `τ = 0.865` | the engine constant | `tau_ne_phi`: it is not `5/3`. It resolves only as a declared positive coefficient. For `-1 ≤ Δ`, `factor ≥ 1 − τ·(4/9) > 0`. | (B) that it is not `φ`; (C) that it is not a Codex constant. Modeling error if it is cited as doctrine. Proposed fix: keep it labeled as an engine coefficient. Do not retune the hammer. |
| `Δ` | `(seq1 − seq2)/(seq1 + seq2)` from `voids` and `voids + 0.01` | No Codex drift quantity. It is an input to the finite factor, not a measurement. | (C) modeling layer. Not an error once it is labeled. |
| `γ` | `1` at `v = 0`; `≥ 1` for `0 ≤ v < C` | `gamma_tendsto_approach` and `gamma_ennreal_tendsto`: as `v = C − ε` and `ε → 0⁺`, `γ → +∞` and `ENNReal.ofReal γ → ⊤`. That is the divine-frame resolution of this layer, the same direction as `C_TLM = ∞`. | (B) for `γ ≥ 1` and the real limit; (A) for reading `ofReal γ → ⊤` as the Codex light-speed limit. The carrier was chosen so the divergence is `∞`. |

The proper-time step tends to `0` for a fixed wall step as `γ → ∞` (the moving clock freezes at the light-speed limit). That is not a second claim that the timestamp becomes `∞`. The quantity that diverges is `γ`.

## Theorems

All in `Dynamo.DerivedTimestamp`. No `sorry`.

- `gamma_ge_one`: `1 ≤ gamma C v` when `0 < C`, `0 ≤ v < C`.
- `anchored_nondecreasing`: `tPrev ≤ anchored tPrev Δt C v δ` when `0 ≤ Δt`, `-1 ≤ δ`, and `0 ≤ v < C`. Then `factor δ ≥ 1 − 0.865·(4/9) > 0` (`factor_lower_of_ge_neg_one`, `factor_floor_pos`). A hypothesis `Δ ≥ 0` does not cover the engine: a sample of 600 states had `Δ` negative in 417 of them, with the sample inside about `−0.947 .. 0.997`. That count is class (D), the reviewer's sample, not a Lean measurement. `sampled_delta_inside_hypothesis` is the numeral check that those endpoints satisfy `-1 ≤ δ ≤ 1`.
- `anchored_reduces_to_wall`: `anchored tPrev Δt C 0 0 = tPrev + Δt`.
- `gamma_tendsto_approach`: `Tendsto (fun ε => gamma C (C - ε)) (nhdsWithin 0 (Ioi 0)) atTop`.
- `gamma_ennreal_tendsto`: class (A). The same limit after `ENNReal.ofReal`, into `nhds ⊤`. The real limit is class (B). The `ENNReal` reading is the chosen carrier, not a measurement.
- `absolute_epoch_offset`: the PR #35 product’s distance from the wall clock grows with the epoch.
- `seqArg_shifted`: the second sequence argument is the first formula at `voids + 0.01`.
- `gamma_zero`: `v = 0` gives `γ = 1`.
- `tau_ne_phi`, `photon_eq_two_over_three_sq`.

## Recommendation for PR #35

Apply this on `phase-7-derived-timestamp` only if the owner chooses to. This branch does not push there.

1. Replace `t_derived = t_wall × γ × (1 + τ Δ 4/9)` with the anchored proper-time step above.
2. State the frames in one sentence: wall clock external, vortex clock moving, proper time is the wall interval divided by `γ`.
3. Label `Δ` as computed from `voids` and `voids + 0.01`, not as a measured drift.
4. Say `v` is uncalibrated and `γ = 1` until a velocity is chosen.
5. Point the divine-frame limit at `γ → ∞` as `v → C⁻`, not at `τ` or `4/9`.
6. Do not add `τ`, `Δ`, `γ`, or the derived stamp to `codexData.ts`.
