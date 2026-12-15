# Community bridge check, 15 Dec 2026

Lean `v4.37.0-rc1` checked the community edition of this bridge. The command was `lean` on `community/LimitFrameUnconditional.lean`, after `lake build Main` in `leanprover-community/riemann-hypothesis` at `8d55471e`. That build reported `Build completed successfully (30011 jobs)` at `2026-12-15T20:29:59Z`. Lean exited 0 at `2026-12-15T20:32:01Z`.

`axioms.txt` is the `#print axioms` output from that run. Every printed theorem depends only on `propext`, `Classical.choice`, and `Quot.sound`. `proof.log` is the full log from the machine that ran it.

`BridgeCheck.lean` is the file that was executed. It is `community/LimitFrameUnconditional.lean` plus six repeated `#print axioms` lines. The theorems are the ones in the community file.

The three files under `oleans/` are the root modules `Main.olean`, `New/Main.olean`, and `Solution.olean` from that machine. They are a few kilobytes. They are not the dependency closure. The rest of the build was about 28 GB and is not in this repository.

This machine did not build the original edition. The disk was 46 GB, and the script stopped after the community check. Lookout's computer checked that edition from the prebuilt cache on 14 Dec 2026. See [`../original-v4.33.1`](../original-v4.33.1/README.md).

This check does not run the Comparator, and it does not mean the live Dynamo service calls the bridge. The service does not.
