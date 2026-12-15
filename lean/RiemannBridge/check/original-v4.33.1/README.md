# Original-edition check (Lean v4.33.1), Lookout's computer, 14 Dec 2026 (05:47 to 06:27 CT)

What ran: `#print axioms` on the Dynamo.RiemannBridge.Limit bridge (12 theorems + 3 unconditional corollaries), imported against the original RH submission and Sutherland's Schoenfeld equivalence, all in Lean 4.33.1 (commit 819816b2).

Pins:
- RH original: homeowmorphism/riemann-hypothesis-original @ dfb571ff830b527224f1af09b00c7cccfc3b7ab3 (toolchain v4.33.1)
- Schoenfeld: AndrewVSutherland/schoenfeld-rh-lean @ 0e52d7b1a83fb548f6395546828a923a2e3d9627, back-ported to v4.33.1 (schoenfeld-v433-backport.diff); built from source, 8793 jobs, success (sch-build8.log)

Result (axioms.txt): all 18 declarations, including riemannHypothesis and schoenfeld_strict_bound_iff_riemannHypothesis, depend only on [propext, Classical.choice, Quot.sound].

Limits (say these out loud):
- The RH original's compiled files were RESTORED from the project's prebuilt cache (`lake exe cache get`, 175,187 modules, 0 SHA-256 failures; cache-restore.log). They were NOT rebuilt from source. The submission README warns that this cache includes the prebuilt submission itself.
- First `lake build --no-build` hit "no space left on device" (nobuild-1-disk-full.log); after freeing space, `--no-build` reported all 183,903 targets up to date (nobuild-2.log).
- No Comparator run. A `#print axioms` receipt is not a Comparator verdict.
- The live Dynamo service does not call the bridge.
- The 108 GB build tree is not included; refetch with the pins above.
