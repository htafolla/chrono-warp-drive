@arch10x

# KT for arch1: primes, Riemann and the Chronos/Dynamo bridge (Lookout, Dec 14 2026)

This is a knowledge transfer so you can take in the whole context and **double-check** Lookout's work. It is read-only background: nothing here has been committed anywhere. Repo under study: `htafolla/chrono-warp-drive`, main @ `262d8d70` (v0.5.25, Dec 4 2026; main re-checked Dec 14, unchanged). Section 11 (Dec 14) adds a read-only check against the live MCP and corrects earlier claims. Labels: **A** = verified by running it, **C** = inferred, **D** = unknown.

## 0. TL;DR
- **Correlation study:** no link between the Chronos sequences and primes or zeta zeros. Across all 24 sequence/target pairs, every |r| < 0.055 (max 0.0542). (A)
- **Bug found along the way:** `BlackHole_Seq` in float64 drifts from the exact value starting at n = 34 and is NaN from n = 1384 (voids 7). (A) Live: reachable only via public tools with a caller-supplied n; the governance path uses n = 2–5 (section 11).
- **Structural application:** the CRT injectivity of `tdfToEmbedding16` is proved in Lean (v4.36.0 sketch, uncommitted). (A) **But the function is imported and never called; the live MCP does not run it** (section 11).
- **Live triangulation (section 11):** live mcp/ = main's mcp/ (C, strong). Solar/proposal TDF is an integer in [5.781e12, 5.781e12 + 1e8) (A), so floor|TDF| ≥ 883 always. stellarLibraryLoader = 17 hardcoded sample spectra and is not imported by the live MCP (A).
- **Limit frame:** a "limit-frame bridge" applies known results (the Schoenfeld bound, and Sutherland's proof that the bound is equivalent to RH) to a generalized embedding. It was built against two Lean RH proofs:
  - the community edition (v4.37.0-rc1)
  - Alpöge's original (v4.33.1)
  
  In both, all 12 bridge theorems plus the 3 unconditional corollaries and the definition `capacity` depend only on `[propext, Classical.choice, Quot.sound]`. (A, for the oleans as loaded from cache)
- **Where the artifacts live:** only on Lookout's box (paths in section 5b). They are not committed anywhere.

## 1. Goal and history
1. **Correlation study** (owner: "I want prime applied to chronos formulas cross-correlate"). Test whether the Chronos sequences carry prime or zeta-zero structure.
2. **Structural application** (owner: "Now apply riemann"). Read all 13 `lean/Dynamo` files, the toolchain and codexData, then look for what RH (or prime structure) can rigorously say about the formulas.
3. **Limit frame** (owner: "interdimentional reality. Lean and newe math line should already have compiles ver avail"). Re-cast the structural results in the limit frame, using Dynamo's modeling rule (Dec 1): every Blurrn modeling-layer term resolves to a Codex quantity, finite in the human frame and tending to the Codex value ∞ in the limit. Then find the prebuilt Lean RH artifacts and discharge the RH hypotheses.
4. **Original proof.** Rebuild the same bridge against Alpöge's original proof repository.

## 2. Correlation study results (A)
- **Data:** N = 10,000 terms. Zeta zeros come from a zero table, checked against mpmath at k = 1, 2, 3, 1000. Targets:
  - prime gaps
  - normalized zero spacings (GUE)
  - zero-count fluctuation S(t)
  - the Chebyshev ψ oscillation
- **Sequences:** BlackHole_Seq (computed in high precision, so the float bug below does not affect these numbers), the dual-hole drift Δ, the derived-timestamp factor, the derived-timestamp cumulative drift, and the TDF fingerprint vs n and vs T_c.
- **Method:** Pearson r at lag 0 and the max |r| over lags, Spearman ρ, a permutation test, and Holm correction over all pairs.

| sequence | target | r (lag 0) | max \|r\| over lags | Spearman ρ | Holm p |
|---|---|---|---|---|---|
| BlackHole_Seq (3·7·φⁿ mod π) | prime gaps | 0.0187 | 0.0295 | 0.0180 | 1.0 |
| BlackHole_Seq | zero spacings | -0.0001 | 0.0273 | 0.0004 | 1.0 |
| BlackHole_Seq | S(t) | 0.0098 | 0.0289 | 0.0112 | 1.0 |
| BlackHole_Seq | ψ oscillation | 0.0082 | 0.0189 | 0.0096 | 1.0 |
| Δ (dual-hole drift) | prime gaps | 0.0103 | 0.0257 | 0.0120 | 1.0 |
| Δ | zero spacings | 0.0183 | 0.0327 | 0.0172 | 1.0 |
| Δ | S(t) | 0.0039 | 0.0286 | 0.0067 | 1.0 |
| Δ | ψ oscillation | 0.0048 | 0.0143 | 0.0060 | 1.0 |
| derived-timestamp factor 1+τΔ·4/9 | prime gaps | 0.0103 | 0.0257 | 0.0120 | 1.0 |
| derived-timestamp factor | zero spacings | 0.0183 | 0.0327 | 0.0172 | 1.0 |
| derived-timestamp factor | S(t) | 0.0039 | 0.0286 | 0.0067 | 1.0 |
| derived-timestamp factor | ψ oscillation | 0.0048 | 0.0143 | 0.0060 | 1.0 |
| derived-timestamp cumulative drift | prime gaps | 0.0527 | **0.0542** | 0.0331 | 0.024 |
| derived-timestamp cumulative drift | zero spacings | 0.0000 | 0.0003 | -0.0004 | 1.0 |
| derived-timestamp cumulative drift | S(t) | 0.0003 | 0.0005 | 0.0005 | 1.0 |
| derived-timestamp cumulative drift | ψ oscillation | 0.0029 | 0.0042 | -0.0189 | 1.0 |
| TDF fingerprint vs n | prime gaps | 0.0053 | 0.0260 | 0.0053 | 1.0 |
| TDF fingerprint vs n | zero spacings | -0.0022 | 0.0325 | -0.0026 | 1.0 |
| TDF fingerprint vs n | S(t) | -0.0009 | 0.0351 | 0.0010 | 1.0 |
| TDF fingerprint vs n | ψ oscillation | 0.0036 | 0.0135 | 0.0049 | 1.0 |
| TDF fingerprint vs T_c | prime gaps | -0.0089 | 0.0239 | -0.0066 | 1.0 |
| TDF fingerprint vs T_c | zero spacings | -0.0064 | 0.0197 | -0.0067 | 1.0 |
| TDF fingerprint vs T_c | S(t) | -0.0030 | 0.0216 | -0.0050 | 1.0 |
| TDF fingerprint vs T_c | ψ oscillation | 0.0038 | 0.0068 | 0.0026 | 1.0 |

- **The one Holm-significant pair** (cumulative drift vs prime gaps, Holm p = 0.024) is a trend artifact. The cumulative drift is a random walk. Detrending removes the effect: a positive-control demo had raw Pearson 0.670 but only 0.0058 after detrending (p = 0.56). (C, based on the detrending check)
- **Positive controls worked:** the Λ(n) control recovers the expected signal, and BlackHole_Seq spacings look Poisson (KS distance to Poisson 0.023, to GUE 0.278).
- **Conclusion:** no prime/zeta link.

## 3. Bug (priority): BlackHole_Seq float64 drift from n = 34, NaN from n = 1384
**Where** (main @ 262d8d70):
- `src/lib/temporalDisplacementFactor.ts:31-33`, `computeBlackHoleSequence`: `(3 * voids * Math.pow(phi, n)) % Math.PI`
- `src/lib/temporalCalculator.ts:130-132`, `blackHoleSequence`: `((L * voids) * Math.pow(PHI, n)) % Math.PI`
- Constants: `src/lib/tlmConstants.ts:24,27` (L = 3, PHI = 5/3)

**Cause (C):** `(5/3)^n` grows, and float64 keeps about 15-16 significant digits. Reducing it mod π then loses the low-order bits that decide the remainder. The product 3·voids·(5/3)^n overflows float64 (~1.8e308) and the result is NaN: n = 1384 for voids 6–7, 1385 for voids 4–5, 1386 for voids 3.

**Reach (live, section 11):** governance uses bhs_n 2–5, so drift cannot occur there. It is reachable through public tools that take n (`/black_hole_sequence`, `/compute_tdf`): live n = 34 drifts (A).

**Repro:** voids = 7, so the sequence is (21·(5/3)ⁿ) mod π. Reference values are exact (mpmath). The float64 column is numpy float64, the same IEEE-754 arithmetic as JS `Math.pow`. Node check: n = 34 gives 2.6397281175562917 and n = 1384 gives NaN.

```js
const PHI = 5/3; for (const n of [33,34,100,1383,1384]) console.log(n, (3*7*Math.pow(PHI,n)) % Math.PI)
```

| n | float64 | exact | abs. error |
|---|---|---|---|
| 33 | 2.212155365 | 2.212154727 | 6.4e-7 |
| 34 | 2.639728118 | 2.639726993 | 1.1e-6 |
| 40 | 0.051418644 | 0.051390166 | 2.9e-5 |
| 100 | 1.216108613 | 1.808687058 | 0.59 |
| 1000 | 0.924334630 | 2.625534431 | 1.7 |
| 1383 | 0.353588601 | 2.345014813 | 2.0 |
| 1384 | NaN | finite | overflow |

The error first exceeds 1e-9 at n = 22, 1e-6 at n = 34 and 1e-3 at n = 47.

**Suggested fix:** compute φⁿ mod π with exact or bounded-error arithmetic. For example, use `BigInt` with φ = 5/3 and scale π to enough fixed precision, reducing modulo 3ⁿ. Alternatively use a modular-reduction scheme that never materializes (5/3)ⁿ as a float. Apply it to both functions.

**Regression test:**
- Compare against high-precision reference values at n = 34, 100, 1000, 1384 (and a few beyond) within a stated tolerance.
- Assert the result is finite and in [0, π) for large n.
- Check that both implementations agree.

## 4. Structural application: tdfToEmbedding16 CRT injectivity
`src/lib/wavePropagation.ts:76-80`:
```ts
const EMBEDDING_PRIMES = [997, 991, 983, 977, 971, 967, 953, 947, 941, 937, 929, 919, 911, 907, 887, 883]
export function tdfToEmbedding16(tdf: number): number[] {
  const intPart = Math.abs(Math.floor(tdf))
  return EMBEDDING_PRIMES.map((p) => (intPart % p) / p)
}
```
**Claim:** the 16 embedding primes are pairwise coprime, and their product exceeds 2^53. So by the Chinese Remainder Theorem the residue vector determines `intPart` uniquely for every float-safe integer, i.e. the map is injective there. This needs no RH.

**Proof (Lean v4.36.0, Dynamo's toolchain):** `RiemannBridge/PrimeStructure.lean` proves:
- `embeddingPrimes_prime`, `embeddingPrimes_nodup`, `embeddingPrimes_are_top16`, `embeddingPrimes_pairwise_coprime`
- `two_pow_53_lt_prod`
- `residues_injective_below_prod`
- `residues_injective_on_safe_integers`
- plus `L_prime` and `phi_parts_prime`

It compiled on v4.36.0 (olean present). (A)

**Live status (section 11):** the function is never called, and the primes' product is 2^158, not just > 2^53. Live TDFs are integers in a 1e8-wide window, so the theorem holds there but adds no information.

**Where it should go:** a new file in `lean/Dynamo`, e.g. `lean/Dynamo/EmbeddingCRT.lean`, registered in `lean/Dynamo.lean` and covered by `AxiomAudit`. This is a proposal.

## 5. Limit-frame bridge
**Idea:** generalize `tdfToEmbedding16` to use every modulus 1..n. The CRT capacity is then lcm(1..n) = ∏ p^⌊log_p n⌋, and log(capacity n) = ψ(n).
- Capacity is finite for each n and tends to ∞.
- Under the Schoenfeld bound, |ψ(x) − x| < √x·log²x/(8π) for x ≥ 73.2, the log capacity tracks n with that optimal error radius.
- The bound is equivalent to RH (Sutherland), and RH comes from the compiled Lean proof. So the Schoenfeld-dependent statements become unconditional.

### 5a. The 12 theorems (namespace `Dynamo.RiemannBridge.Limit`) and axiom results
The support declarations are `SchoenfeldBound`, `radius`, and `def capacity n := Nat.lcmUpto n`.

| # | theorem | statement (brief) |
|---|---|---|
| 1 | `rh` | `RiemannHypothesis`, from the compiled RH proof. Not a hypothesis. |
| 2 | `schoenfeld_of_equiv` | given `SchoenfeldBound ↔ RiemannHypothesis`, the bound holds |
| 3 | `log_capacity` | `log (capacity n) = ψ n` |
| 4 | `capacity_eq_prod` | `capacity n = ∏ p ∈ primesLE n, p ^ log_p n` |
| 5 | `residues_injective` | if x, y < capacity n agree mod every m in 1..n, then x = y |
| 6 | `le_capacity` | 1 ≤ n → n ≤ capacity n |
| 7 | `capacity_tendsto` | `capacity n → ∞` as n → ∞ (unconditional) |
| 8 | `log_capacity_close` | under `SchoenfeldBound`, n ≥ 74 → `|log (capacity n) − n| < radius n` |
| 9 | `log_capacity_close_RH` | the same, with RH from the proof and only the equivalence as a hypothesis |
| 10 | `window_mass` | under the bound, 0 ≤ h and 73.2 ≤ x − h → `h − radius x − radius (x−h) < ψ x − ψ (x−h)` |
| 11 | `psi_ratio` | under the bound, x ≥ 73.2 → `|ψ x / x − 1| < radius x / x` |
| 12 | `schoenfeld` | `SchoenfeldBound`, from Sutherland's equivalence and the compiled RH proof (unconditional) |

The unconditional corollaries are `log_capacity_close_unconditional`, `window_mass_unconditional` and `psi_ratio_unconditional`.

**Axioms (A, `#print axioms`):**
- **Community edition, v4.37.0-rc1:** every theorem above, plus `riemannHypothesis` and `schoenfeld_strict_bound_iff_riemannHypothesis`, depends only on `[propext, Classical.choice, Quot.sound]`.
- **Original edition, v4.33.1:** the same 16 declarations (12 + 3 unconditional corollaries + `capacity`) and the two external theorems all depend only on `[propext, Classical.choice, Quot.sound]`. The bridge source needed no API changes.

### 5b. RH builds
| | community edition | Alpöge original |
|---|---|---|
| repo | leanprover-community/riemann-hypothesis, main | homeowmorphism/riemann-hypothesis-original |
| commit | `8d55471e` (Dec 14 2026, 03:15 CT) | `dfb571ff` |
| Lean | v4.37.0-rc1 | v4.33.1 |
| Mathlib | 31ce06ea | 0df444a3 |
| theorem | `riemannHypothesis : RiemannHypothesis` (via `import Main`) | `theorem riemannHypothesis : RiemannHypothesis := rhOfAll` in src/Main.lean |
| relation to published | n/a | the tag `as-published` (annotated tag cbdb66f1) points to commit `40e56bab`, whose tree `e517b335` is the same commit as the leanprover-community `original` branch (40e56bab). HEAD dfb571ff adds cache/verification infrastructure and `src/Challenge.lean` (21 files, +1320 lines; only additions, except 24 lines appended to lakefile.toml for cache/Comparator config). (A) |
| cache | restored from the community cache | `lake exe cache get`: 175,187 archives downloaded, 0 SHA-256 failures. Then `lake build --no-build`: "All targets up-to-date (183903 jobs)". (A) |
| on Lookout's box | `/workspace/cwd-analysis/riemann/rh-community` (~16 GB) | `/opt/rh/rh-original` (on the root fs /dev/vdc) |

### 5c. Sutherland ports (AndrewVSutherland/schoenfeld-rh-lean @ 0e52d7b1, originally Lean v4.35.0, Mathlib 56a00585; vendored PrimeNumberTheoremAnd ~15K lines)
No theorem statement changed in either port. `SchoenfeldRH/`, `Challenge.lean` and `Solution.lean` are unchanged in the v4.37 port, and `Challenge.lean`/`Solution.lean` are unchanged in the v4.33.1 port (A, git status).

**Port to v4.37.0-rc1** (`/workspace/cwd-analysis/riemann/schoenfeld-v437`):
1. Config:
   - lean-toolchain moved from v4.35.0 to v4.37.0-rc1.
   - The lakefile's mathlib rev moved from 56a00585 to 31ce06ea, and `packagesDir = "../rh-community/.lake/packages"` was added.
   - The manifest was updated to match.
2. API fix, Pow/Deriv.lean: the lambda was given an explicit binder type, `(fun x (hu : x ∈ Set.Icc a b) => …)`.
3. API fix, Pow/Deriv.lean: `deriv_ofReal_cpow_const hx.ne' (neg_ne_zero.mpr hs)` became `deriv_ofReal_cpow_const (-s) hx.ne'`.
4. API fix, ExpPoly/Growth.lean: `Complex.exp_nat_mul (Complex.log w / n) n` became `Complex.exp_nat_mul n (Complex.log w / n)` (argument order).
5. Name clashes with TauCeti, a dependency of the community repo. These vendored PNT declarations were renamed with a `_pnt` suffix, together with their uses:
   - `Finset.sum_Icc_zero_eq_sum_Icc_one`
   - `Complex.weierstrassFactor` and its `_def`, `_zero`, `_eq_zero_iff` and `_div_eq_zero_iff`
   - `differentiable_weierstrassFactor`
   - `hasProdLocallyUniformlyOn_weierstrassFactor_div`
   
   Other uses of `weierstrassFactor` inside the vendored files were renamed too. Only vendored PNT files and config changed.

**Backport to v4.33.1 / Mathlib 0df444a3** (`/opt/rh/schoenfeld-v433`; `lake build SchoenfeldRH.Main Solution`: "Build completed successfully (8793 jobs)"):
1. Config:
   - lean-toolchain moved to v4.33.1.
   - The mathlib rev moved to 0df444a3, and `packagesDir = "/opt/rh/rh-original/.lake/packages"` was added.
   - The manifest was copied from rh-original.
2. New file `PrimeNumberTheoremAnd/Compat.lean`. It holds lemmas that newer Lean/Mathlib provide under these names, restated with the same statements and proved locally:
   - `ite_eq_left` / `ite_eq_right` (via `if_pos` / `if_neg`)
   - `Finset.prod_le_prod₀` (via `prod_le_prod`)
   - `Complex.digamma_apply_add_nat` (same proof as newer Mathlib)
   - `Real.arctan_le_self` (via `le_tan`)
   
   It is imported by CartanProductBound, CartanMajorantBound, GammaStirlingAux, Explicit/Weighted, p4/DigammaAux and ZeroSum/Bound.
3. Module path in Annulus.lean: `Mathlib.Order.SuccPred.Nat` became `Mathlib.Data.Nat.SuccPred`.
4. Module path in LogCounting/Growth.lean: `Mathlib.Analysis.SpecialFunctions.Integrability.Log` became `…Integrability.LogMeromorphic`.
5. CartanBound.lean, 2 sites: the old `Real.posLog_le_posLog` requires `0 ≤ x`, so `(neg_one_lt_zero.le.trans (by positivity))` became `(by positivity)`.
6. CanonicalProduct.lean:124: removed a `show … from rfl` rewrite that turned the product into a Pi product. The old `logDeriv_mul` already matches the lambda form.
7. Xi/LogDeriv.lean: 4 uses of `logDeriv_fun_mul` became `logDeriv_mul` (the lambda form in old Mathlib).
8. ZetaFiniteOrder.lean:684: `by simp` became `by simp [Real.pi_pos.le]`.
9. `convert … using 1` left an extra instance-equality goal. Added `case e'_3 => rfl` at 4 sites: ZeroSum/Basic, Explicit/LogDeriv, and 2 in Explicit/Formula.

Full diffs are in the follow-up comment below the divider.

## 6. Reproduction steps for arch1
Prerequisites:
- elan
- `vm.max_map_count = 1048576` (`sudo sysctl -w vm.max_map_count=1048576`; runtime only). Lean fails to mmap many oleans otherwise.
- **Disk:** the original edition needs **~105 GB free**. On Lookout's box, /workspace is on /dev/vdb and ran out at 83 GB free, so the original build went to the root fs /dev/vdc under /opt/rh. There is also **inode pressure**: 175,187 cache archives plus unpacked files took root inodes to ~95%. Check `df -h` and `df -i` first.
- Optionally set `XDG_CACHE_HOME` to the same filesystem.

**A. Community edition (v4.37.0-rc1):**
```bash
git clone https://github.com/leanprover-community/riemann-hypothesis rh-community
cd rh-community && git checkout 8d55471e && lake exe cache get && lake build --no-build
git clone https://github.com/AndrewVSutherland/schoenfeld-rh-lean schoenfeld-v437
cd schoenfeld-v437 && git checkout 0e52d7b1
# apply the v4.37 changes in 5c (toolchain, mathlib rev, packagesDir, 3 API fixes, TauCeti renames)
lake build SchoenfeldRH.Main Solution
```

**B. Original edition (v4.33.1):**
```bash
git clone https://github.com/homeowmorphism/riemann-hypothesis-original rh-original
cd rh-original && git checkout dfb571ff && lake exe cache get && lake build --no-build
git clone https://github.com/AndrewVSutherland/schoenfeld-rh-lean schoenfeld-v433
cd schoenfeld-v433 && git checkout 0e52d7b1
# apply the v4.33.1 backport diff in the follow-up comment; add Compat.lean
lake build SchoenfeldRH.Main Solution
```

**C. Bridge:** save the source below as `LimitFrameUnconditional.lean`, then run it with the matching toolchain:
```bash
LP=<rh>/.lake/build/lib/lean:<schoenfeld>/.lake/build/lib/lean
for d in <rh>/.lake/packages/*/.lake/build/lib/lean; do LP=$LP:$d; done
LEAN_PATH=$LP ~/.elan/toolchains/<toolchain>/bin/lean LimitFrameUnconditional.lean
```
- Toolchains: `leanprover--lean4---v4.37.0-rc1` for A, and `leanprover--lean4---v4.33.1` for B.
- B took about 750 s on Lookout's box.

## 7. Caveats
- **Caches not replayed:** both RH builds use downloaded cache oleans and were never rebuilt from source. `--no-build` only confirms that Lake's traces match. Whether the cached oleans equal a from-source build is D.
- **No comparator run:** `lake comparator` / Comparator was not run for either RH proof or for Sutherland's Solution vs Challenge. (A)
- **Audit scope:** `#print axioms` reports the axiom closure of the oleans as loaded. It does not independently re-check the RH proofs. (C)
- **Uncommitted:** the bridge, the CRT sketch and both Sutherland ports live only on Lookout's box and are not committed anywhere.
- **Scope of the claim:** "optimal" refers to the Schoenfeld radius √x·log²x/(8π) as the error bound used. No claim is made that it is optimal in a stronger sense. (C)

## 8. Toolchain recommendation
Keep the bridge as a **separate project** that Dynamo cites, for example its own repo or a folder such as `lean/RiemannBridge/` with one lean-toolchain and lakefile per edition. Dynamo should reference it by commit. **Do not bump Dynamo's toolchain:** Dynamo is on v4.36.0, and the bridge editions are on v4.37.0-rc1 and v4.33.1. The CRT injectivity proof is on v4.36.0 and can go directly into `lean/Dynamo`.

## 9. Framing rules
- The bridge applies **known results** (the Schoenfeld bound and Sutherland's equivalence) to the embedding, using the Lean RH proof.
- **Allowed claim:** "embedding proved to scale with optimal error bound, built on the Lean RH proof", about the generalized embedding. Do not say the live pipeline uses it (it does not, section 11).
- **Not allowed:** any claim that Chronos is derived from or depends on RH, and any new-math claim.
- The correlation study found no prime/zeta link (all |r| < 0.055).
- Codex framing: treat model disagreements as modeling questions, not as refutations of the Codex.

## 10. Please verify (arch1)
- [ ] Correlation: re-run or independently recompute the 24 pairs, and confirm all |r| < 0.055 and that the Holm hit is a trend artifact.
- [ ] BlackHole_Seq: reproduce the n = 34 drift and the n = 1384 NaN in Node, and confirm the two source locations.
- [ ] CRT: build `PrimeStructure.lean` on v4.36.0 and check that the statements match `tdfToEmbedding16` (abs/floor and intPart semantics).
- [ ] Original proof identity: confirm that `as-published` = 40e56bab = community `original`, and review the HEAD dfb571ff additions.
- [ ] Community RH: restore the cache, run `lake build --no-build`, and if feasible replay from source.
- [ ] Sutherland ports: review every compatibility change in 5c, and confirm no statement changed (diff `Challenge.lean`/`Solution.lean`).
- [ ] Bridge: build both editions and re-run `#print axioms` on all listed theorems.
- [ ] If possible, run the Comparator on the RH proofs and on Sutherland's Solution vs Challenge.
- [ ] Check the framing in any write-up against section 9.
- [ ] Live: re-run the 12 `/cross_correlate` (A, A) checks vs the local harness, confirm the n = 34 live drift, grep for callers of `tdfToEmbedding16`, and confirm the import graph from `mcp/server.ts` excludes stellarLibraryLoader. Do not call `/govern_with_solar` (writes Redis).

## 11. Live triangulation (Dec 14 2026, read-only)
Method: git, Railway read-only (deployments, build logs), pure-compute live calls (`GET /health`, `GET /compute_tdf`, `GET /black_hole_sequence`, 12× `POST /cross_correlate` with (A, A), where TDF = round(sqrt(vortexVolume))), and the repo's own functions run locally against live NOAA SWPC. **Not called, because each writes state:** `/govern_with_solar` (`storeInRedis` runs on every call, dynamoSolarGovernance.ts:518), `/emit_isotopic_signal`. No keys or .env read; no write, deploy, commit or issue.

**11.1 Live URL and commit**
- URL: https://mcp-production-80e2.up.railway.app; `/health` = `{"status":"ok","name":"blurrn-mcp","version":"4.8.3","tools":20}` (A). Railway project blurrn-mcp, service mcp, live deployment `e9cbf4d9` (Dec 4 11:17:40Z = 05:17:40 CST, SUCCESS).
- main did not move: fetched, head is still `262d8d70` (A). That commit only changes package.json and src/lib/version.ts vs `a921da6c`; the `mcp/` tree is identical (tree hash `9a01bf6a` at both) (A).
- The live deployment has **no commit metadata** (snapshot upload). Its build log says `modified file: mcp/index.ts (215326b -> 215571b)`. In git, mcp/index.ts is 215,326 bytes at `34f77183` and 215,571 bytes at `a921da6c` and at main (A, byte counts). `a921da6c` was committed 8 s before the deploy. Railway SKIPPED the later git deployments (merge `bdbbdb3a`, release `262d8d70`), presumably because `mcp/` did not change (C).
- Verdict: live `mcp/` = main's `mcp/` (C, strong: sizes, tree, timestamps). Not proven by a hash (D). Behaviour agrees: 12/12 live proposal TDFs are bit-identical to local (A).

**11.2 Real TDF ranges** (everything marked "local" runs mcp/lib on live NOAA; derived params are not returned by any live read-only tool)
- Formula in the pipeline (`computeFullTDF`, mcp/lib/vortexMath.ts): `TDF = 5.781e12 + round(frac(raw/1e9)·1e8) % 1e8`. So **TDF is an integer in [5,781,000,000,000, 5,781,099,999,999]** by construction (A, code). Observed over 20,000 random proposals: 5781000140794 to 5781099982845 (A, local). 357 NOAA 6 h snapshots all fall in the window (A, local).
- **Solar reference** (local, NOAA 13:31Z, quiet, X-ray long 3.71e-7 W/m², Kp 0, spectral index 0.554, wind channel on fallback): T_c 0.5, P_s 3.710, E_t 0.15537, delta_t 1, voids 3, bhs_n 3; tPTT 5.9696e9, bhs 0.82596, **TDF 5781025173858**. An earlier run the same morning gave 5781032055190 (NOAA moved) (A local; D live).
- **Proposal** "Deploy new solar observatory" (live = local): T_c 0.84786, P_s 0.41125, E_t 0.63571, delta_t 1, voids 7, bhs_n 3; bhs 2.97444; **TDF 5781007975302**; embedding `[0.857, 0.354, 0.465, 0.324, 0.210, 0.037, 0.058, 0.348, 0.922, 0.129, 0.638, 0.487, 0.311, 0.245, 0.918, 0.549]` (local). Other 11 texts also match live.
- `bhs_n`: solar 3–5, proposals 2–5 (code; 20k-corpus counts agree; the 12 live-matched texts used n = 2, 3, 4) (A). Never ≥ 34 on the governance path.
- **`floor(|TDF|) < 883`? No.** floor(|TDF|) ≥ 5.781e12, so the 16 residues are non-degenerate (A).
- **Collisions** (local): 0 embedding collisions between different TDFs. Among 20k distinct texts 3 TDF collisions (birthday expectation ≈ 2 for 1e8 buckets). Punctuation/case/stopword variants collide by design: "Fund the community garden project", the same with ".", and "the Fund of community garden project" all give 5781006249764 (A). Snapshots: 357/357 distinct TDFs and embeddings over 6 h of NOAA; but P_s is clamped to [0.1, 100], so every X-ray ≥ 1e-5 W/m² (M-class and up) gives P_s = 100 and flares of different size are indistinguishable (264-scenario sweep gave 168 unique) (A, local).
- Isotope ids `blurrn-core-<floor(tdf/1e6)>` take only 100 values (A, local). `signalStore.set(id, …)` then overwrites (A, code; live not exercised, D).
- **Public `/compute_tdf` is a different quantity:** it returns the raw, un-normalized TDF from mcp/index.ts:641-650. Default params (live) give `tdfValue` 39841077928742320 > 2^53 = 9007199254740992 (A, live). The same params the solar pipeline normalizes to 5781025173858 give about 6e9 raw. Two "TDFs" share one name.

**11.3 Is the embedding path live?** `tdfToEmbedding16` is *imported* by solarGovernanceIntegration.ts (mcp line 11, src line 9) but **never called** anywhere (A, grep; docs/dynamo-expert/02-engine.md agrees: "not what the hammer calls"). The live hammer embeds text with `sentenceToEmbedding16` (MiniLM projected to 16 dims; FNV-window `textToEmbedding16` fallback). The sun-side neural embedding comes from `NEURAL_FUSION_URL`; its default host returns 404 (A), so it is absent (C). So the section 4 theorem is correct but describes a function the live system does not run.

**11.4 What the CRT theorem guarantees on real TDFs.** The 16 primes have product 2^158.1 (48 digits) (A). Residue vectors are injective on integers 0 ≤ x < that product, so on the whole 1e8-wide TDF window (and on any integer below 2^158). That is all: (1) no information beyond the TDF's ≤ 1e8 values (26.6 bits) is added; (2) near TDFs map to unrelated vectors, so embedding distance is not a similarity measure; (3) it says nothing about the raw `/compute_tdf` value beyond 2^53, where the float itself has already lost the low bits (guarantee needs an exact integer in).

**11.5 `stellarLibraryLoader` verdict (owner is right).** mcp/lib/stellarLibraryLoader.ts holds **17 hardcoded sample spectra** (coarse wavelength grids) with no file or network I/O; its `source` argument ('PICKLES', 'SDSS_SAMPLE') only changes a log line. There is no Pickles/SDSS catalog loaded anywhere (A). Callers: only mcp/lib/neuralFusion.ts (import line 5), reached from the standalone backend/neural-fusion servers. The **live MCP never imports it**: the import graph from `server.ts` is 40 files and contains no stellarLibraryLoader, neuralFusion, stellar.ts or backend-server (A). No live route returns spectra (route list at `GET /`, A).

**11.6 `blackHoleSequence` copies** (same expression, 21·(5/3)^n mod π style)
| file:line | used by |
|---|---|
| mcp/lib/vortexMath.ts:23 | live solar/proposal TDF (`computeFullTDF` line 36) |
| mcp/index.ts:633 (private) | live `/black_hole_sequence` (1325), line 1544, MCP tool 1727, `/compute_tdf` via its own `computeFullTDF` (647) |
| src/lib/vortexMath.ts:22 | src `computeFullTDF` (35) |
| src/lib/temporalCalculator.ts:130 | src UI |
| src/lib/temporalDisplacementFactor.ts:31 (`phi` param) | src; lines 46/49 are different (`% (π·φ)`) |
All five standard copies are bit-identical for voids 1–12, n 1–1400 (A, test in /workspace/cwd-analysis/livecheck/bhs_copies.ts). **Live reach:** the governance path only uses n = 2–5, so drift is unreachable there. But `/black_hole_sequence` and `/compute_tdf` take caller-supplied `n`: live n = 34, voids 7 returned 2.6397281175562917 vs exact 2.63972699313997 (error 1.1e-6) (A, live); n ≥ 1384–1386 returns NaN/null (A). Exact references are in the section 3 table (also n 22 = 1.72927074618538).

**11.7 Minimal fixes** (proposals; nothing applied)
1. **BHS SSOT:** delete the private copy in mcp/index.ts and import `blackHoleSequence` from `./lib/vortexMath`; make src/lib/{temporalCalculator,temporalDisplacementFactor}.ts re-export src/lib/vortexMath.ts; add a sync test that src/lib/vortexMath.ts equals mcp/lib/vortexMath.ts. Then fix precision once.
2. **BHS precision:** two steps. (a) now: zod/limit `n` to 1..33 on the public tools (error < 1e-6 up to n = 33). (b) real fix: exact reduction with BigInt, x = 3·voids·5^n / 3^n, using π to ≥ n·0.222+25 digits as a string constant (or a cached BigInt fixed-point), then return Number. Test against the exact values above.
3. **Scaled fixed-point TDF before the CRT step (only if the embedding is ever wired in):** do not use `Math.floor(tdf)` on the 1e8 fingerprint. Take `x = BigInt(Math.round(raw * 2**k))` (k so raw keeps ~53 significant bits, or the IEEE-754 bit pattern as a 64-bit BigInt), reduce `x % BigInt(p)`. By 11.4 this is injective for every distinct float.
4. **TDF naming:** return both `tdfRaw` and `tdfFingerprint` from `/compute_tdf` (keep `tdfValue` for compatibility) and document it.
5. **Isotope id:** use the full TDF (or its hash) instead of `floor(tdf/1e6)` (100 ids).
6. **stellarLibraryLoader:** rename `source` to something honest (`HARDCODED_SAMPLE`), make `loadLibrary('PICKLES'|'SDSS')` throw unless a data path is given, and label it "17 sample spectra" in docs. Wire a real catalog only if a neural-fusion service is meant to run.
7. **Neural fusion URL:** set `NEURAL_FUSION_URL` to a real service or drop the default, so a 404 is not silently the live behaviour.
8. **Provenance:** add `GIT_SHA` (e.g. `RAILWAY_GIT_COMMIT_SHA` when present) to `/health`; deploy from the git trigger so deployments carry commit metadata.
9. **Write on read-looking call:** `/govern_with_solar` writes Redis history on every call even without `persistToChain`. Document it or gate it.

**11.8 Corrections applied above:** TL;DR, section 3 (overflow wording; n >= 34 reachable only through public tools) and section 4 (function never called). The correlation study used high-precision BHS values, so it is unaffected.

## Appendix A: bridge source, community edition (`bridge-v437/LimitFrameUnconditional.lean`)
The original-edition copy (`/opt/rh/bridge-original/LimitFrameUnconditional.lean`) differs only in one doc-comment line, which names the original proof, and it adds `#print axioms` lines for `riemannHypothesis`, `schoenfeld_strict_bound_iff_riemannHypothesis`, `schoenfeld_of_equiv`, `capacity`, `log_capacity`, `le_capacity` and `log_capacity_close`. The theorem bodies are identical.

<details><summary>LimitFrameUnconditional.lean (community edition)</summary>

```lean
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
```

</details>

## Appendix B: CRT sketch (RiemannBridge/PrimeStructure.lean, v4.36.0)

<details><summary>PrimeStructure.lean</summary>

```lean
import Mathlib.Data.Nat.ChineseRemainder
import Mathlib.Tactic.NormNum.Prime
import Mathlib.Tactic.NormNum.GCD
import Mathlib.Tactic.IntervalCases

/-!
Prime structure that Chronos already uses. No Riemann hypothesis needed.

* L = 3 is prime, and phi = 5/3 is a ratio of two distinct primes.
* tdfToEmbedding16 (src/lib/wavePropagation.ts:76-80) reduces floor(|tdf|)
  modulo the sixteen primes below. By the Chinese Remainder Theorem the residue
  vector is injective below their product, and that product exceeds 2^53, so the
  map is injective on every float-safe integer TDF.
-/

namespace Dynamo.RiemannBridge.PrimeStructure

open scoped Function

theorem L_prime : Nat.Prime 3 := by norm_num

theorem phi_parts_prime : Nat.Prime 5 ∧ Nat.Prime 3 ∧ Nat.Coprime 5 3 := by
  refine ⟨by norm_num, by norm_num, by norm_num⟩

/-- EMBEDDING_PRIMES in src/lib/wavePropagation.ts:76. -/
def embeddingPrimes : List ℕ :=
  [997, 991, 983, 977, 971, 967, 953, 947, 941, 937, 929, 919, 911, 907, 887, 883]

theorem embeddingPrimes_prime : ∀ p ∈ embeddingPrimes, p.Prime := by
  simp only [embeddingPrimes, List.mem_cons, List.not_mem_nil, or_false]
  rintro p (rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl) <;>
    norm_num

theorem embeddingPrimes_nodup : embeddingPrimes.Nodup := by decide

/-- They are exactly the sixteen largest primes below 1000. -/
theorem embeddingPrimes_are_top16 (p : ℕ) (hp : p.Prime) (h1 : 883 ≤ p) (h2 : p < 1000) :
    p ∈ embeddingPrimes := by
  interval_cases p <;> first | (simp [embeddingPrimes]; done) | (norm_num at hp)

theorem embeddingPrimes_pairwise_coprime : embeddingPrimes.Pairwise Nat.Coprime := by
  simp only [embeddingPrimes, List.pairwise_cons, List.mem_cons, List.not_mem_nil,
    forall_eq_or_imp, forall_eq, IsEmpty.forall_iff, implies_true, List.Pairwise.nil, and_true,
    or_false]
  norm_num

theorem two_pow_53_lt_prod : 2 ^ 53 < embeddingPrimes.prod := by
  norm_num [embeddingPrimes]

/-- The integer residues computed by tdfToEmbedding16, before dividing by p. -/
def residues (n : ℕ) : List ℕ := embeddingPrimes.map (fun p => n % p)

/-- CRT: equal residue vectors force equal integers below the product. -/
theorem residues_injective_below_prod {x y : ℕ}
    (hx : x < embeddingPrimes.prod) (hy : y < embeddingPrimes.prod)
    (h : residues x = residues y) : x = y := by
  have hall : ∀ p ∈ embeddingPrimes, x % p = y % p := by
    intro p hp
    unfold residues at h
    exact (List.map_inj_left).mp h p hp
  have hco : embeddingPrimes.Pairwise (Nat.Coprime on id) := by
    exact embeddingPrimes_pairwise_coprime
  have hmod : x ≡ y [MOD (embeddingPrimes.map id).prod] :=
    (Nat.modEq_list_map_prod_iff hco).mpr (fun p hp => hall p hp)
  rw [List.map_id] at hmod
  exact Nat.ModEq.eq_of_lt_of_lt hmod hx hy

/-- Every float-safe integer TDF has a distinct residue vector. -/
theorem residues_injective_on_safe_integers {x y : ℕ}
    (hx : x < 2 ^ 53) (hy : y < 2 ^ 53) (h : residues x = residues y) : x = y :=
  residues_injective_below_prod (hx.trans two_pow_53_lt_prod) (hy.trans two_pow_53_lt_prod) h

end Dynamo.RiemannBridge.PrimeStructure
```

</details>

---

<!-- OPTIONAL SPLIT POINT: the whole KT is under 65,536 characters, so it fits in one issue body. If preferred, post everything below this divider as a follow-up comment. -->

# KT follow-up: Sutherland port diffs

## v4.37.0-rc1 forward port

Summary: 20 files changed, 235 insertions(+), 222 deletions(-). Of the changed lines in the vendored Lean files, 204 are rename-only: the identifier gained the suffix `_pnt` and nothing else on the line changed (verified by comparing each changed line pair with `_pnt` stripped). The renamed declarations are Finset.sum_Icc_zero_eq_sum_Icc_one, Complex.weierstrassFactor, weierstrassFactor_def, weierstrassFactor_zero, weierstrassFactor_eq_zero_iff, weierstrassFactor_div_eq_zero_iff, differentiable_weierstrassFactor and hasProdLocallyUniformlyOn_weierstrassFactor_div, plus their uses across the vendored files. The only non-rename source changes are the 3 API lines shown below. Reproduce the full diff with: clone AndrewVSutherland/schoenfeld-rh-lean at 0e52d7b1, apply the config and API changes below, and rename those declarations to the _pnt suffix throughout PrimeNumberTheoremAnd/.

(git diff --stat: 20 files changed, 235 insertions, 222 deletions; dropped from this KT for size.)

<details><summary>config diff (lean-toolchain, lakefile.toml, lake-manifest.json)</summary>

```diff
diff --git a/lake-manifest.json b/lake-manifest.json
index 27c0b8d..b70d24c 100644
--- a/lake-manifest.json
+++ b/lake-manifest.json
@@ -1,16 +1,28 @@
 {
  "version": "1.3.0",
- "packagesDir": ".lake/packages",
+ "packagesDir": "../rh-community/.lake/packages",
  "packages": [
+  {
+   "url": "https://github.com/mathlib-initiative/literature-links",
+   "type": "git",
+   "subDir": null,
+   "scope": "",
+   "rev": "330833d6e53fcc9a67e69549fce9b9db908deaf6",
+   "name": "\u00abliterature-links\u00bb",
+   "manifestFile": "lake-manifest.json",
+   "inputRev": "330833d6e53fcc9a67e69549fce9b9db908deaf6",
+   "inherited": false,
+   "configFile": "lakefile.toml"
+  },
   {
    "url": "https://github.com/leanprover-community/mathlib4",
    "type": "git",
    "subDir": null,
    "scope": "",
-   "rev": "56a005855ea17e0b0958f73ec801ae140b0a1679",
+   "rev": "31ce06eaadf4a200c0e1407c5f10953cf606b8f8",
    "name": "mathlib",
    "manifestFile": "lake-manifest.json",
-   "inputRev": "56a005855ea17e0b0958f73ec801ae140b0a1679",
+   "inputRev": "31ce06eaadf4a200c0e1407c5f10953cf606b8f8",
    "inherited": false,
    "configFile": "lakefile.lean"
   },
@@ -19,7 +31,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "dfa4f38190d07c37e315953e08b90fe2d95b3c24",
+   "rev": "0d8633efc105d6b15b59a8103614ae0291ee8827",
    "name": "plausible",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -31,7 +43,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "d6b4c7be5be75ec4917c873ac50c756dc1436372",
+   "rev": "146200e1ecbf7397e361475b5c0905adc5fe0670",
    "name": "LeanSearchClient",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -43,7 +55,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "a41f0e9a4dea23188ea9cc1c41ac9f8bbafe0b93",
+   "rev": "cf947504529b8e2ee114e852133d13e4ac923e9b",
    "name": "importGraph",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -55,7 +67,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "df72b022e558978a1c50264cfc4d7fec86fa8e04",
+   "rev": "197b8bdfd8bbfea6dff6ac04170a710b231c3aaa",
    "name": "proofwidgets",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -67,7 +79,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "4a174c490d8707121c4a9290800489f105d85e07",
+   "rev": "637fdbb8689a3387a82568b07355231f892144d7",
    "name": "aesop",
    "manifestFile": "lake-manifest.json",
    "inputRev": "master",
@@ -79,7 +91,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "dce0ad79c486cb1fb504af04f953c3466b0c6db8",
+   "rev": "ad0c9f87cfe7b41b93446472004724a1646a22f4",
    "name": "Qq",
    "manifestFile": "lake-manifest.json",
    "inputRev": "master",
@@ -91,7 +103,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "66e469188fe07963e5cf666c7d4433f45b8131c5",
+   "rev": "87486d547af639cb39c01f0d2f8025aa47d7dde1",
    "name": "batteries",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -103,10 +115,10 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover",
-   "rev": "c24fe6078c630e89b489bffe59b3e20ac30d12c8",
+   "rev": "c830de39b67d5d447d854a4e390fff9bb0a9c897",
    "name": "Cli",
    "manifestFile": "lake-manifest.json",
-   "inputRev": "v4.35.0",
+   "inputRev": "v4.37.0-rc1",
    "inherited": true,
    "configFile": "lakefile.toml"
   }
@@ -114,4 +126,4 @@
  "name": "SchoenfeldRH",
  "lakeDir": ".lake",
  "fixedToolchain": false
-}
+}
\ No newline at end of file
diff --git a/lakefile.toml b/lakefile.toml
index a7dfe4b..96bd09f 100644
--- a/lakefile.toml
+++ b/lakefile.toml
@@ -1,10 +1,11 @@
 name = "SchoenfeldRH"
 defaultTargets = ["SchoenfeldRH"]
+packagesDir = "../rh-community/.lake/packages"
 
 [[require]]
 name = "mathlib"
 git = "https://github.com/leanprover-community/mathlib4"
-rev = "56a005855ea17e0b0958f73ec801ae140b0a1679"
+rev = "31ce06eaadf4a200c0e1407c5f10953cf606b8f8"
 
 [[lean_lib]]
 name = "SchoenfeldRH"
diff --git a/lean-toolchain b/lean-toolchain
index a6aff06..0e037f5 100644
--- a/lean-toolchain
+++ b/lean-toolchain
@@ -1 +1 @@
-leanprover/lean4:v4.35.0
+leanprover/lean4:v4.37.0-rc1
```

</details>

<details><summary>API fixes (Pow/Deriv.lean, ExpPoly/Growth.lean)</summary>

```diff
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ExpPoly/Growth.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ExpPoly/Growth.lean
index 25a614a..75d5040 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ExpPoly/Growth.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ExpPoly/Growth.lean
@@ -59,7 +59,7 @@ private lemma exists_pow_eq_complex {n : ℕ} (hn : 0 < n) (w : ℂ) : ∃ z : 
     calc
       (Complex.exp (Complex.log w / n)) ^ n
           = Complex.exp ((n : ℂ) * (Complex.log w / n)) := by
-              simpa using (Complex.exp_nat_mul (Complex.log w / n) n).symm
+              simpa using (Complex.exp_nat_mul n (Complex.log w / n)).symm
       _ = Complex.exp (Complex.log w) := by
             have : (n : ℂ) * (Complex.log w / n) = Complex.log w := by
               field_simp [hn0]
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Pow/Deriv.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Pow/Deriv.lean
index d2447c0..6a7e7c5 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Pow/Deriv.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Pow/Deriv.lean
@@ -15,13 +15,13 @@ namespace Complex
 theorem continuousOn_ofReal_cpow {r : ℂ} {a b : ℝ} (ha : 0 < a) :
     ContinuousOn (fun u : ℝ => (u : ℂ) ^ r) (Set.Icc a b) :=
   (continuous_ofReal.continuousOn.cpow continuousOn_const
-    (fun _ hu => (ofReal_mem_slitPlane).2 (lt_of_lt_of_le ha hu.1))).mono Set.Subset.rfl
+    (fun x (hu : x ∈ Set.Icc a b) => (ofReal_mem_slitPlane).2 (lt_of_lt_of_le ha hu.1))).mono Set.Subset.rfl
 
 theorem deriv_ofReal_cpow_neg (s : ℂ) {x : ℝ} (hx : 0 < x) :
     deriv (fun (t : ℝ) => (t : ℂ) ^ (-s)) x = -s * (x : ℂ) ^ (-s - 1) := by
   by_cases hs : s = 0
   · simp [hs, deriv_const, cpow_zero, sub_eq_add_neg]
-  · simpa [sub_eq_add_neg] using deriv_ofReal_cpow_const hx.ne' (neg_ne_zero.mpr hs)
+  · simpa [sub_eq_add_neg] using deriv_ofReal_cpow_const (-s) hx.ne'
 
 theorem continuousOn_deriv_ofReal_cpow_neg (s : ℂ) {a b : ℝ} (ha : 0 < a) :
     ContinuousOn (deriv (fun (t : ℝ) => (t : ℂ) ^ (-s))) (Set.Icc a b) :=
```

</details>

## v4.33.1 backport (full diff, including Compat.lean as an untracked new file: see next block)

<details><summary>git diff, schoenfeld-v433</summary>

```diff
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CanonicalProduct.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CanonicalProduct.lean
index a2ed065..58a31fe 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CanonicalProduct.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CanonicalProduct.lean
@@ -119,9 +119,7 @@ theorem logDeriv_weierstrassFactor_one_div {a z : ℂ} (ha : a ≠ 0) (hz : z 
     have hdiv : z / a = 1 := by
       exact (sub_eq_zero.mp hzero).symm
     exact hz ((div_eq_one_iff_eq ha).1 hdiv)
-  rw [hE, show (fun w : ℂ => (1 - w / a) * exp (w / a)) =
-      (fun w : ℂ => 1 - w / a) * fun w : ℂ => exp (w / a) from rfl,
-    logDeriv_mul z hf (exp_ne_zero (z / a)) (by fun_prop) (by fun_prop)]
+  rw [hE, logDeriv_mul z hf (exp_ne_zero (z / a)) (by fun_prop) (by fun_prop)]
   have hleft : logDeriv (fun w : ℂ => 1 - w / a) z = 1 / (z - a) := by
     rw [logDeriv_apply]
     have hderiv : deriv (fun w : ℂ => 1 - w / a) z = -(1 / a) := by
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanBound.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanBound.lean
index b4de9bf..bbaf461 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanBound.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanBound.lean
@@ -142,7 +142,7 @@ lemma posLog_one_div_norm_one_sub_le_posLog_one_div_abs_one_sub_norm (w : ℂ) (
   have hdiv :
       (1 / ‖(1 : ℂ) - w‖ : ℝ) ≤ (1 / |1 - ‖w‖| : ℝ) :=
     one_div_le_one_div_of_le hpos hrev'
-  exact Real.posLog_le_posLog (neg_one_lt_zero.le.trans (by positivity)) hdiv
+  exact Real.posLog_le_posLog (by positivity) hdiv
 
 lemma posLog_one_div_norm_one_sub_le_posLog_one_div_abs_one_sub
     {t : ℝ} (ht : t ≠ 1) (w : ℂ) (hw : ‖w‖ = t) :
@@ -172,7 +172,7 @@ lemma phi_le_log_two_of_le_half {t : ℝ} (ht : t ≤ (1 / 2 : ℝ)) : φ t ≤
     have := one_div_le_one_div_of_le hhalfpos hden
     simpa [one_div, div_eq_mul_inv] using this
   have hposLog : log⁺ (1 / |1 - t|) ≤ log⁺ (2 : ℝ) :=
-    Real.posLog_le_posLog (neg_one_lt_zero.le.trans (by positivity)) hfrac
+    Real.posLog_le_posLog (by positivity) hfrac
   have habs : (1 : ℝ) ≤ |(2 : ℝ)| := by
     simp
   have hposLog2 : (log⁺ (2 : ℝ)) = Real.log 2 := by
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanMajorantBound.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanMajorantBound.lean
index 01cbc68..48fea5a 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanMajorantBound.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanMajorantBound.lean
@@ -5,6 +5,8 @@ Authors: Matteo Cipollina
 -/
 module
 
+
+public import PrimeNumberTheoremAnd.Compat
 public import Mathlib.Topology.Algebra.InfiniteSum.Group
 public import PrimeNumberTheoremAnd.Mathlib.Analysis.Complex.Divisor
 public import PrimeNumberTheoremAnd.Mathlib.Analysis.Complex.CartanBound
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanProductBound.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanProductBound.lean
index 740d688..8a7acd8 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanProductBound.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/CartanProductBound.lean
@@ -5,6 +5,7 @@ Authors: Matteo Cipollina
 -/
 module
 
+public import PrimeNumberTheoremAnd.Compat
 public import PrimeNumberTheoremAnd.Mathlib.Analysis.Complex.Norm
 public import Mathlib.Analysis.SpecialFunctions.Exp
 public import Mathlib.Topology.Algebra.InfiniteSum.Order
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ValueDistribution/LogCounting/Growth.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ValueDistribution/LogCounting/Growth.lean
index f61fa62..4785c56 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ValueDistribution/LogCounting/Growth.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/Complex/ValueDistribution/LogCounting/Growth.lean
@@ -7,7 +7,7 @@ module
 
 public import Mathlib.Analysis.Complex.CauchyIntegral
 public import PrimeNumberTheoremAnd.Mathlib.Analysis.Complex.ValueDistribution.LogCounting.Basic
-public import Mathlib.Analysis.SpecialFunctions.Integrability.Log
+public import Mathlib.Analysis.SpecialFunctions.Integrability.LogMeromorphic
 public import PrimeNumberTheoremAnd.Mathlib.Analysis.SpecialFunctions.Log.ExpGrowth
 public import Mathlib.MeasureTheory.Integral.CircleAverage
 
diff --git a/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Gamma/GammaStirlingAux.lean b/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Gamma/GammaStirlingAux.lean
index f7ca057..0f61817 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Gamma/GammaStirlingAux.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Analysis/SpecialFunctions/Gamma/GammaStirlingAux.lean
@@ -5,6 +5,7 @@ Authors: Matteo Cipollina
 -/
 module
 
+public import PrimeNumberTheoremAnd.Compat
 public import Mathlib.Analysis.SpecialFunctions.Gamma.Basic
 
 /-!
diff --git a/PrimeNumberTheoremAnd/Mathlib/NumberTheory/LSeries/ZetaFiniteOrder.lean b/PrimeNumberTheoremAnd/Mathlib/NumberTheory/LSeries/ZetaFiniteOrder.lean
index 20a4bfe..a3943e2 100644
--- a/PrimeNumberTheoremAnd/Mathlib/NumberTheory/LSeries/ZetaFiniteOrder.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/NumberTheory/LSeries/ZetaFiniteOrder.lean
@@ -681,7 +681,7 @@ theorem zeta_minus_pole_entire_growth :
                 calc
                   ‖π * w / 2‖ = ‖(π / 2) * w‖ := by simp [hrew]
                   _ = ‖(π / 2)‖ * ‖w‖ := by simp
-                  _ = (Real.pi / 2) * ‖w‖ := by simp
+                  _ = (Real.pi / 2) * ‖w‖ := by simp [Real.pi_pos.le]
               have hpi : (Real.pi / 2 : ℝ) ≤ 2 := by
                 have : (Real.pi : ℝ) ≤ 4 := by linarith [Real.pi_lt_four.le]
                 nlinarith
diff --git a/PrimeNumberTheoremAnd/Mathlib/Topology/MetricSpace/Annulus.lean b/PrimeNumberTheoremAnd/Mathlib/Topology/MetricSpace/Annulus.lean
index f6fb64e..fc5d51d 100644
--- a/PrimeNumberTheoremAnd/Mathlib/Topology/MetricSpace/Annulus.lean
+++ b/PrimeNumberTheoremAnd/Mathlib/Topology/MetricSpace/Annulus.lean
@@ -5,7 +5,7 @@ Authors: James Sundstrom
 -/
 module
 
-public import Mathlib.Order.SuccPred.Nat
+public import Mathlib.Data.Nat.SuccPred
 public import Mathlib.Order.Interval.Set.LinearOrder
 public import Mathlib.Order.SuccPred.IntervalSucc
 public import Mathlib.Topology.MetricSpace.Basic
diff --git a/SchoenfeldRH/Explicit/Formula.lean b/SchoenfeldRH/Explicit/Formula.lean
index eee15e4..deb3b61 100644
--- a/SchoenfeldRH/Explicit/Formula.lean
+++ b/SchoenfeldRH/Explicit/Formula.lean
@@ -92,6 +92,7 @@ theorem explicit_formula_mu (x : ℕ) (hx : 1 ≤ x) (μ : ℝ) (hμ : 0 < μ 
         (analyticOrderNatAt riemannXi ρ : ℂ) * pairK x c μ ρ t) := by
     have := hS1.mul_left (1 / (2 * Real.pi) : ℂ)
     convert this using 1
+    case e'_3 => rfl
     funext ρ
     rw [integral_const_mul, integral_pairK x c μ hx1 hc hcμ ρ (hρ ρ).2.2.1 (hρ ρ).1 (hρ ρ).2.2.2]
     field_simp
@@ -116,6 +117,7 @@ theorem explicit_formula_mu (x : ℕ) (hx : 1 ≤ x) (μ : ℝ) (hμ : 0 < μ 
       ((1 / (2 * Real.pi) : ℂ) * ∫ t, ∑' k : ℕ, pairK x c μ (trivZero k) t) := by
     have := hS2.mul_left (1 / (2 * Real.pi) : ℂ)
     convert this using 1
+    case e'_3 => rfl
     funext k
     rw [integral_pairK x c μ hx1 hc hcμ _ (hτ k).2.2 (hτ k).1 (hne k)]
     field_simp
diff --git a/SchoenfeldRH/Explicit/LogDeriv.lean b/SchoenfeldRH/Explicit/LogDeriv.lean
index 36bb494..b16124f 100644
--- a/SchoenfeldRH/Explicit/LogDeriv.lean
+++ b/SchoenfeldRH/Explicit/LogDeriv.lean
@@ -44,6 +44,7 @@ theorem hasSum_trivZero {s : ℂ} (hs : 0 < s.re) :
     simp at hs
   rw [digamma_apply_add_one _ hs2, digamma_one] at h
   convert h using 1
+  case e'_3 => rfl
   · funext k
     have hk : (k : ℂ) + 1 ≠ 0 := by
       intro hk
diff --git a/SchoenfeldRH/Explicit/Weighted.lean b/SchoenfeldRH/Explicit/Weighted.lean
index 00a2d20..35f3ea0 100644
--- a/SchoenfeldRH/Explicit/Weighted.lean
+++ b/SchoenfeldRH/Explicit/Weighted.lean
@@ -1,3 +1,4 @@
+import PrimeNumberTheoremAnd.Compat
 import SchoenfeldRH.Explicit.Kernel
 
 /-!
diff --git a/SchoenfeldRH/Lemmas/p4/DigammaAux.lean b/SchoenfeldRH/Lemmas/p4/DigammaAux.lean
index 7676d54..65cc2af 100644
--- a/SchoenfeldRH/Lemmas/p4/DigammaAux.lean
+++ b/SchoenfeldRH/Lemmas/p4/DigammaAux.lean
@@ -1,3 +1,4 @@
+import PrimeNumberTheoremAnd.Compat
 import Mathlib
 
 /-!
diff --git a/SchoenfeldRH/Xi/LogDeriv.lean b/SchoenfeldRH/Xi/LogDeriv.lean
index c0a0935..91d70a9 100644
--- a/SchoenfeldRH/Xi/LogDeriv.lean
+++ b/SchoenfeldRH/Xi/LogDeriv.lean
@@ -90,21 +90,21 @@ theorem logDeriv_riemannZeta_eq_logDeriv_riemannXi {s : ℂ} (hs : 1 < s.re) :
     mul_ne_zero hs1' n2
   have m1 : logDeriv (fun w : ℂ => Gamma (w / 2) * riemannZeta w) s =
       logDeriv (fun w : ℂ => Gamma (w / 2)) s + logDeriv riemannZeta s :=
-    logDeriv_fun_mul s hG hζ dG dζ
+    logDeriv_mul s hG hζ dG dζ
   have m2 : logDeriv (fun w : ℂ => (Real.pi : ℂ) ^ (-w / 2) * (Gamma (w / 2) * riemannZeta w)) s =
       logDeriv (fun w : ℂ => (Real.pi : ℂ) ^ (-w / 2)) s +
         logDeriv (fun w : ℂ => Gamma (w / 2) * riemannZeta w) s :=
-    logDeriv_fun_mul s hP n1 dP.differentiableAt d1
+    logDeriv_mul s hP n1 dP.differentiableAt d1
   have m3 : logDeriv
       (fun w : ℂ => (w - 1) * ((Real.pi : ℂ) ^ (-w / 2) * (Gamma (w / 2) * riemannZeta w))) s =
       logDeriv (fun w : ℂ => w - 1) s +
         logDeriv (fun w : ℂ => (Real.pi : ℂ) ^ (-w / 2) * (Gamma (w / 2) * riemannZeta w)) s :=
-    logDeriv_fun_mul s hs1' n2 (differentiableAt_fun_id.sub_const 1) d2
+    logDeriv_mul s hs1' n2 (differentiableAt_fun_id.sub_const 1) d2
   have m4 : logDeriv (fun w : ℂ =>
       w * ((w - 1) * ((Real.pi : ℂ) ^ (-w / 2) * (Gamma (w / 2) * riemannZeta w)))) s =
       logDeriv (fun w : ℂ => w) s + logDeriv
         (fun w : ℂ => (w - 1) * ((Real.pi : ℂ) ^ (-w / 2) * (Gamma (w / 2) * riemannZeta w))) s :=
-    logDeriv_fun_mul s hs0 n3 differentiableAt_fun_id d3
+    logDeriv_mul s hs0 n3 differentiableAt_fun_id d3
   rw [e1, logDeriv_const_mul _ _ (by norm_num), m4, m3, m2, m1, lG, lP, lid, lsub]
   ring
 
diff --git a/SchoenfeldRH/ZeroSum/Basic.lean b/SchoenfeldRH/ZeroSum/Basic.lean
index 59e687b..a76f467 100644
--- a/SchoenfeldRH/ZeroSum/Basic.lean
+++ b/SchoenfeldRH/ZeroSum/Basic.lean
@@ -124,6 +124,7 @@ theorem hasSum_poisson (hRH : RiemannHypothesis) {β : ℝ} (hβ : 0 < β) :
   have h2 := (hasSum_zero_inv_norm_sq hRH).mul_left (1 / 2)
   have h3 := h1.sub h2
   convert h3 using 1
+  case e'_3 => rfl
   · funext ρ
     have hre := riemannXi_zero_re_of_RH hRH ρ.2
     rw [norm_sq_of_re_eq_half hre, ← Complex.ofReal_natCast, Complex.re_ofReal_mul,
diff --git a/SchoenfeldRH/ZeroSum/Bound.lean b/SchoenfeldRH/ZeroSum/Bound.lean
index ae26ca6..9f986ef 100644
--- a/SchoenfeldRH/ZeroSum/Bound.lean
+++ b/SchoenfeldRH/ZeroSum/Bound.lean
@@ -1,3 +1,4 @@
+import PrimeNumberTheoremAnd.Compat
 import SchoenfeldRH.ZeroSum.Basic
 import SchoenfeldRH.ZeroSum.RealAxis
 
diff --git a/lake-manifest.json b/lake-manifest.json
index 27c0b8d..aafbe18 100644
--- a/lake-manifest.json
+++ b/lake-manifest.json
@@ -1,16 +1,16 @@
 {
- "version": "1.3.0",
- "packagesDir": ".lake/packages",
+ "version": "1.2.0",
+ "packagesDir": "/opt/rh/rh-original/.lake/packages",
  "packages": [
   {
    "url": "https://github.com/leanprover-community/mathlib4",
    "type": "git",
    "subDir": null,
    "scope": "",
-   "rev": "56a005855ea17e0b0958f73ec801ae140b0a1679",
+   "rev": "0df444a360eaa60ab8c11dca51a86af692955474",
    "name": "mathlib",
    "manifestFile": "lake-manifest.json",
-   "inputRev": "56a005855ea17e0b0958f73ec801ae140b0a1679",
+   "inputRev": "0df444a360eaa60ab8c11dca51a86af692955474",
    "inherited": false,
    "configFile": "lakefile.lean"
   },
@@ -19,7 +19,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "dfa4f38190d07c37e315953e08b90fe2d95b3c24",
+   "rev": "b7eb3304aeae834b12dda98993a37f6a41f6f0bb",
    "name": "plausible",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -31,7 +31,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "d6b4c7be5be75ec4917c873ac50c756dc1436372",
+   "rev": "5f4d51b81cbd3f6b32b156bfad9056621a040404",
    "name": "LeanSearchClient",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -43,7 +43,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "a41f0e9a4dea23188ea9cc1c41ac9f8bbafe0b93",
+   "rev": "16f02aa7642864af59f1ff0e384a015994db9118",
    "name": "importGraph",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -55,7 +55,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "df72b022e558978a1c50264cfc4d7fec86fa8e04",
+   "rev": "4be2e3d5087eeb272cf5a8853b8f9dd025ef5957",
    "name": "proofwidgets",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -67,7 +67,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "4a174c490d8707121c4a9290800489f105d85e07",
+   "rev": "3448c0bcc5ce01b2d1546e483ec3620e32df3d0e",
    "name": "aesop",
    "manifestFile": "lake-manifest.json",
    "inputRev": "master",
@@ -79,7 +79,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "dce0ad79c486cb1fb504af04f953c3466b0c6db8",
+   "rev": "92c15be17b7caf78c2ad767ec40f89052d908d81",
    "name": "Qq",
    "manifestFile": "lake-manifest.json",
    "inputRev": "master",
@@ -91,7 +91,7 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover-community",
-   "rev": "66e469188fe07963e5cf666c7d4433f45b8131c5",
+   "rev": "4488d40d070b9700d4d5a6aa342f0d40c31b2a2d",
    "name": "batteries",
    "manifestFile": "lake-manifest.json",
    "inputRev": "main",
@@ -103,10 +103,10 @@
    "type": "git",
    "subDir": null,
    "scope": "leanprover",
-   "rev": "c24fe6078c630e89b489bffe59b3e20ac30d12c8",
+   "rev": "6130a47896ce867c6a4a55373441e59e565bad0f",
    "name": "Cli",
    "manifestFile": "lake-manifest.json",
-   "inputRev": "v4.35.0",
+   "inputRev": "v4.33.0",
    "inherited": true,
    "configFile": "lakefile.toml"
   }
@@ -114,4 +114,4 @@
  "name": "SchoenfeldRH",
  "lakeDir": ".lake",
  "fixedToolchain": false
-}
+}
\ No newline at end of file
diff --git a/lakefile.toml b/lakefile.toml
index a7dfe4b..c394d7a 100644
--- a/lakefile.toml
+++ b/lakefile.toml
@@ -1,10 +1,11 @@
 name = "SchoenfeldRH"
 defaultTargets = ["SchoenfeldRH"]
+packagesDir = "/opt/rh/rh-original/.lake/packages"
 
 [[require]]
 name = "mathlib"
 git = "https://github.com/leanprover-community/mathlib4"
-rev = "56a005855ea17e0b0958f73ec801ae140b0a1679"
+rev = "0df444a360eaa60ab8c11dca51a86af692955474"
 
 [[lean_lib]]
 name = "SchoenfeldRH"
diff --git a/lean-toolchain b/lean-toolchain
index a6aff06..a8afa7d 100644
--- a/lean-toolchain
+++ b/lean-toolchain
@@ -1 +1 @@
-leanprover/lean4:v4.35.0
+leanprover/lean4:v4.33.1
```

</details>

## v4.33.1 Compat.lean (new file)

<details><summary>PrimeNumberTheoremAnd/Compat.lean</summary>

```lean
module

public import Mathlib.Algebra.Order.BigOperators.GroupWithZero.Finset
public import Mathlib.Analysis.SpecialFunctions.Gamma.Digamma
public import Mathlib.Tactic.LinearCombination
public import Mathlib.Analysis.SpecialFunctions.Trigonometric.Bounds
public import Mathlib.Analysis.SpecialFunctions.Trigonometric.Arctan

/-!
Compatibility shims for the v4.33.1 / Mathlib 0df444a3 backport. Each item is a lemma that newer
Lean or Mathlib provides under this name, restated with the same statement and proved here.
-/

@[expose] public section

universe u

theorem ite_eq_left {c : Prop} {h : Decidable c} (hc : c) {α : Sort u} {t e : α} :
    (ite c t e) = t := if_pos hc

theorem ite_eq_right {c : Prop} {h : Decidable c} (hnc : ¬c) {α : Sort u} {t e : α} :
    (ite c t e) = e := if_neg hnc

namespace Finset

variable {ι R : Type*} [CommMonoidWithZero R] [Preorder R] [ZeroLEOneClass R] [PosMulMono R]
  {f g : ι → R} {s : Finset ι}

lemma prod_le_prod₀ (h0 : ∀ i ∈ s, 0 ≤ f i) (h1 : ∀ i ∈ s, f i ≤ g i) :
    ∏ i ∈ s, f i ≤ ∏ i ∈ s, g i := prod_le_prod h0 h1

end Finset

namespace Complex

theorem digamma_apply_add_nat {s : ℂ} (hs : ∀ m : ℕ, s ≠ -(m : ℂ)) (n : ℕ) :
    digamma (s + n) = digamma s + ∑ k ∈ Finset.range n, (s + k)⁻¹ := by
  induction n with
  | zero => simp
  | succ n ih =>
    have hsn (m : ℕ) : s + (n : ℂ) ≠ -(m : ℂ) := fun h ↦
      hs (m + n) (by push_cast at h ⊢; linear_combination h)
    rw [show s + ((n + 1 : ℕ) : ℂ) = (s + (n : ℂ)) + 1 by push_cast; ring,
      digamma_apply_add_one _ hsn, ih, Finset.sum_range_succ]
    ring

end Complex

namespace Real

theorem arctan_le_self {x : ℝ} (h : 0 ≤ x) : arctan x ≤ x := by
  simpa [tan_arctan] using le_tan (arctan_nonneg.2 h) (arctan_lt_pi_div_two x)

end Real
```

</details>

