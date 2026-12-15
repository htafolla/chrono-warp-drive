---
sidebar_position: 12
title: Riemann bridge
---

# Riemann bridge

Chronos has two Lean 4 tracks.

The Dynamo checker in `lean/` is Lean `v4.36.0`. It checks the engine's arithmetic. It is not a proof of the Riemann hypothesis.

The Riemann limit-frame bridge is a separate project, `lean/RiemannBridge`. It uses the community Lean formalization of the Riemann hypothesis and Sutherland's Lean proof that the Schoenfeld bound is equivalent to that hypothesis. The bridge applies those results to the generalized embedding whose capacity is `lcm(1..n)`.

## Community check, 15 Dec 2026

The community edition was checked in Lean `v4.37.0-rc1`.

- Community repository `leanprover-community/riemann-hypothesis` at `8d55471e`.
- `lake build Main` completed 30011 jobs at 20:29 UTC.
- Lean exited 0 on `community/LimitFrameUnconditional.lean` at 20:32 UTC.
- Every `#print axioms` line reported only `propext`, `Classical.choice`, and `Quot.sound`. That includes `Dynamo.RiemannBridge.Limit.rh`, `schoenfeld`, `schoenfeld_strict_bound_iff_riemannHypothesis`, and `log_capacity_close_unconditional`.

The receipt, the axiom list, and the full log are in the repository at `lean/RiemannBridge/check/2026-12-15`.

## Original edition, 14 Dec 2026

The original edition was checked from the prebuilt cache, in Lean `v4.33.1`, on Lookout's computer between 05:47 and 06:27 CT.

- Original repository `homeowmorphism/riemann-hypothesis-original` at `dfb571ff`.
- Schoenfeld `0e52d7b1`, back-ported to `v4.33.1` and built from source (8793 jobs).
- All 18 declarations, including `riemannHypothesis` and `schoenfeld_strict_bound_iff_riemannHypothesis`, depend only on `propext`, `Classical.choice`, and `Quot.sound`.

The RH submission's compiled files were restored with `lake exe cache get`. They were not rebuilt from source. No Comparator was run. The receipt is `lean/RiemannBridge/check/original-v4.33.1`.

`#print axioms` is the axiom closure of the oleans that were loaded. It is not a second proof of the Riemann hypothesis written out by hand.

The live Dynamo service does not call the bridge.
