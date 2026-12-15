# Riemann limit-frame bridge (unverified, for arch1 review)

This folder holds Lookout's "limit-frame bridge" from Dec 14, 2026. It was committed locally on the branch `riemann-bridge` so arch1 can verify it and take it from there. **Nothing here has been verified by arch1 yet, and none of it is deployed.**

## What it is
The bridge applies known results to a generalized embedding:
- the Schoenfeld bound `|psi(x) - x| < sqrt(x) log(x)^2 / (8 pi)` for x >= 73.2
- Sutherland's proof that this bound is equivalent to the Riemann hypothesis (AndrewVSutherland/schoenfeld-rh-lean)
- a compiled Lean proof of RH

The embedding generalizes `tdfToEmbedding16` to use every modulus 1..n. Its CRT capacity is `capacity n = lcm(1..n) = prod p^(log_p n)`, and `log (capacity n) = psi n`.

**Namespace:** `Dynamo.RiemannBridge.Limit`

### The 12 theorems
| # | theorem | statement (brief) |
|---|---|---|
| 1 | `rh` | `RiemannHypothesis`, from the compiled RH proof. Not a hypothesis. |
| 2 | `schoenfeld_of_equiv` | given `SchoenfeldBound <-> RiemannHypothesis`, the bound holds |
| 3 | `log_capacity` | `log (capacity n) = psi n` |
| 4 | `capacity_eq_prod` | `capacity n = prod p in primesLE n, p ^ log_p n` |
| 5 | `residues_injective` | if x, y < capacity n agree mod every m in 1..n, then x = y |
| 6 | `le_capacity` | 1 <= n -> n <= capacity n |
| 7 | `capacity_tendsto` | `capacity n -> infinity` as n -> infinity (unconditional) |
| 8 | `log_capacity_close` | under `SchoenfeldBound`, n >= 74 -> `\|log (capacity n) - n\| < radius n` |
| 9 | `log_capacity_close_RH` | the same, with RH from the proof and only the equivalence as a hypothesis |
| 10 | `window_mass` | under the bound, 0 <= h and 73.2 <= x - h -> `h - radius x - radius (x - h) < psi x - psi (x - h)` |
| 11 | `psi_ratio` | under the bound, x >= 73.2 -> `\|psi x / x - 1\| < radius x / x` |
| 12 | `schoenfeld` | `SchoenfeldBound`, from Sutherland's equivalence and the compiled RH proof |

### The 3 unconditional corollaries
- `log_capacity_close_unconditional`
- `window_mass_unconditional`
- `psi_ratio_unconditional`

Support declarations: `SchoenfeldBound`, `radius`, and `def capacity n := Nat.lcmUpto n`.

## Layout
| path | contents |
|---|---|
| `community/` | `lean-toolchain` = `leanprover/lean4:v4.37.0-rc1`, plus `LimitFrame.lean` and `LimitFrameUnconditional.lean` |
| `original/` | `lean-toolchain` = `leanprover/lean4:v4.33.1`, plus the same two files, byte-identical to `community/` |
| `ports/schoenfeld-v437.patch` | `git diff 0e52d7b1` of the Sutherland port to v4.37.0-rc1 / Mathlib 31ce06ea |
| `ports/schoenfeld-v433.patch` | `git diff 0e52d7b1` of the backport to v4.33.1 / Mathlib 0df444a3, plus the new file `PrimeNumberTheoremAnd/Compat.lean` |
| `ports/Compat.lean` | the same Compat.lean, as a standalone copy for reference |
| `ports/ATTRIBUTION.md`, `ports/LICENSE`, `ports/NOTICE`, `ports/THIRD_PARTY.md` | Sutherland's Apache-2.0 license and notices, unchanged |
| `../../docs/riemann-bridge/KT-arch1.md` | Lookout's handoff doc to arch1, as-is (sections 5 to 9: pins, build steps, caveats, framing) |

`LimitFrame.lean` holds theorems 1 to 11 (without 12). `LimitFrameUnconditional.lean` adds `import Solution` and theorems 12 plus the 3 corollaries.

Note: Lookout's own original-edition run used a variant, `/opt/rh/bridge-original/LimitFrameUnconditional.lean`. It differs from the file here only in a doc comment (which names the original RH repo) and in the list of `#print axioms` lines. The theorems are the same. The files here are the ones Lookout reported as verified unchanged on v4.33.1.

## Pinned upstream commits
| item | repo | commit | Lean | Mathlib |
|---|---|---|---|---|
| community RH | leanprover-community/riemann-hypothesis (main) | `8d55471e` | v4.37.0-rc1 | 31ce06ea |
| Alpöge original RH | homeowmorphism/riemann-hypothesis-original | `dfb571ff` | v4.33.1 | 0df444a3 |
| Sutherland | AndrewVSutherland/schoenfeld-rh-lean | `0e52d7b1` | originally v4.35.0 | 56a00585 |

## Toolchains: Dynamo stays on v4.36.0
**Dynamo's own Lean (`lean/Dynamo`, `lean/lean-toolchain`) stays on v4.36.0 and is not touched by this commit.** This folder is a separate project that carries its own toolchains, one per edition (v4.37.0-rc1 and v4.33.1). Do not bump Dynamo's toolchain to build the bridge. Lookout recommended that Dynamo cite the bridge by commit.

## The live MCP does not use this
The live Dynamo MCP does not import or call this bridge. It is a standalone Lean artifact about the generalized embedding.

## Build steps (from KT section 6)
Prerequisites: elan. On Linux, `vm.max_map_count = 1048576`. Disk: the original edition needs about 105 GB free, and it puts heavy pressure on inodes. Check `df -h` and `df -i` first.

A. Community edition (v4.37.0-rc1):
```bash
git clone https://github.com/leanprover-community/riemann-hypothesis rh-community
cd rh-community && git checkout 8d55471e && lake exe cache get && lake build --no-build
git clone https://github.com/AndrewVSutherland/schoenfeld-rh-lean schoenfeld-v437
cd schoenfeld-v437 && git checkout 0e52d7b1
git apply /path/to/lean/RiemannBridge/ports/schoenfeld-v437.patch
# the patch sets packagesDir = "../rh-community/.lake/packages"; adjust it if your layout differs
lake build SchoenfeldRH.Main Solution
```

B. Original edition (v4.33.1):
```bash
git clone https://github.com/homeowmorphism/riemann-hypothesis-original rh-original
cd rh-original && git checkout dfb571ff && lake exe cache get && lake build --no-build
git clone https://github.com/AndrewVSutherland/schoenfeld-rh-lean schoenfeld-v433
cd schoenfeld-v433 && git checkout 0e52d7b1
git apply /path/to/lean/RiemannBridge/ports/schoenfeld-v433.patch   # includes Compat.lean
# the patch sets packagesDir = "/opt/rh/rh-original/.lake/packages", which is Lookout's box path; change it to your rh-original .lake/packages
lake build SchoenfeldRH.Main Solution
```

C. Bridge, run with the matching toolchain from `community/` or `original/`:
```bash
LP=<rh>/.lake/build/lib/lean:<schoenfeld>/.lake/build/lib/lean
for d in <rh>/.lake/packages/*/.lake/build/lib/lean; do LP=$LP:$d; done
LEAN_PATH=$LP ~/.elan/toolchains/<toolchain>/bin/lean LimitFrameUnconditional.lean
```
Toolchains: `leanprover--lean4---v4.37.0-rc1` for A, and `leanprover--lean4---v4.33.1` for B. B took about 750 s on Lookout's box.

## Caveats (KT section 7)
- **Caches not replayed:** both RH builds use downloaded cache oleans and were never rebuilt from source. `--no-build` only confirms that Lake's traces match. Whether the cached oleans equal a from-source build is unknown.
- **No Comparator run:** the Comparator was not run for either RH proof or for Sutherland's Solution vs Challenge.
- **Audit scope:** `#print axioms` reports the axiom closure of the oleans as loaded. It does not independently re-check the RH proofs. Lookout reported that all 12 theorems, the 3 corollaries and `capacity` depend only on `[propext, Classical.choice, Quot.sound]`, for the oleans as loaded from cache.
- **"Optimal":** this refers to the Schoenfeld radius sqrt(x) log(x)^2 / (8 pi) as the error bound used. No stronger optimality is claimed.

## Framing rules (KT section 9)
- The bridge applies **known results** (the Schoenfeld bound and Sutherland's equivalence) to the embedding, using the Lean RH proof.
- **Allowed claim:** "embedding proved to scale with optimal error bound, built on the Lean RH proof", about the generalized embedding. Do not say the live pipeline uses it (it does not).
- **Not allowed:** any claim that Chronos is derived from or depends on RH, and any new-math claim.
- The correlation study found no prime/zeta link (all |r| < 0.055).
- Codex framing: treat model disagreements as modeling questions, not as refutations of the Codex.

## Left out on purpose
- `RiemannBridge/PrimeStructure.lean` (the CRT sketch) and the old `Schoenfeld.lean` sketch. Both target `tdfToEmbedding16`, which PR #52 deleted.
- The RH proof repos themselves. They are cited by commit above.
- `.lake` folders, build logs and caches.
- The BlackHole_Seq float bug fix described in KT section 3. It is a separate change and is not part of this commit.

## arch1 checklist (from KT section 10, bridge items)
- [ ] Build both editions and re-run `#print axioms` on all listed theorems.
- [ ] Review every compatibility change in both Sutherland ports, and confirm no statement changed (diff `Challenge.lean` / `Solution.lean`).
- [ ] If feasible, replay the RH builds from source, and run the Comparator on the RH proofs and on Sutherland's Solution vs Challenge.
- [ ] Confirm that `as-published` = 40e56bab = community `original`, and review the HEAD dfb571ff additions.
- [ ] Check the framing in any write-up against section 9.
