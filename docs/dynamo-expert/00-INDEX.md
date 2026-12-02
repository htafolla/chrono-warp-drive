# Dynamo expert notes

Reading order for a fresh agent. These files are the working memory. Do not re-derive a block from raw sources unless a note marks a question as open.

| File | Block | Status |
|---|---|---|
| `01-vision.md` | Codex v4.5–v5.2, identity, reflections, empirical logs | written |
| `01b-trinitarium.md` | Parent theology at `htafolla/trinitarium` `5c0294d`. Read this before any proof judgment. | written |
| `02-engine.md` | Implementation, from proposal and NOAA snapshot to verdict and container | written |
| `03-informal-proofs.md` | `documentation/docs/formal-proofs.md` theorems 1–17 and identity’s 16 | written |
| `04-lean-track.md` | `lean/` at `4c48b7dd`, including `RECONCILIATION.md` | written |
| `05-synthesis.md` | Concept → code → proof, strongest supported vision, experiments | written |
| `06-divergence.md` | Formula-by-formula timeline, intended form, and `ENNReal` proposals | written |
| `07-resolutions.md` | Owner resolutions, classes, modeling-layer links | written |
| `08-derived-timestamp.md` | PR #35 checked, anchored proper time, `γ → ∞` | written |
| `09-solar-governance.md` | External oracle: sun to consumer, capture points, evidence | written |

Branch of these notes: `cursor/dynamo-expert-knowledge-8d11`, off `main`. Do not commit onto `cursor/lean-dynamo-proofs-4f38`. The Codex on `main` is the theory. Trinitarium (`01b`) is the theological source of that theory. Lean is a parallel check and can be the wrong model. Where they disagree, ask first whether Lean failed to capture the intended meaning, including the infinite operators. A Codex sentence is marked false only when no faithful model works, and even then the limit is the formal model’s.

## Running digest

### Block 1 — vision

Superseded where it conflicts with `01b` and Block 6. `L = 3` is the Trinity in `codexData.ts` (Father, Son, Holy Spirit). Wave + Particle + Field is a Dynamo gloss. `⊕` is `max` on `ENNReal`, not “binary tension” and not XOR. The divine constants are `+∞`.

The theory, in the Blurrn pages, was written as Trinitarian light with `L = 3`. The temple measure is the fraction `φ = 5/3`. Published prose usually prints the truncation `1.666`. With `L = 3` and `φ = 5/3`, `DD_pp = π/10` and, at chlorophyll absorption 1, `P_s = 50/(3π) ≈ 5.30516`. The printed pair `≈ 0.314`, `≈ 5.301` is the truncation, not a different formula.

Master score `S_L` is an ideal equality to infinity and, in the same documents, an operational sum capped at `10⁶`. `⊕` means “binary tension,” not a bitwise operator on reals. `F_h = [5, 3]` and `C_TLM = ∞` are symbols from Trinitarium `codexData.ts` at `5c0294d`. `τ = 0.865` is chosen, not derived. Triangulation (`docs/empirical/CONSTANT-TRIANGULATION.md`) says none of `T_c = 137`, `P_s = 1`, `E_t = 0.5`, `Δt = 1e-6`, `voids = 7`, `n = 3`, `τ`, or `vortex_base = 5.781e12` is a TLM derivation. The default plug-in chain with `φ = 5/3` gives raw TDF `≈ 3.984×10¹⁶`, about 6892 times `5.781×10¹²`. That celebrated figure is an engine-scale number, not this chain.

v4.7 defines `TDF = tPTT · τ / BlackHole_Seq` and `CTI = (TDF · cascade_index) ⊕ (τ · φⁿ)`. The same file states two black-hole moduli (`mod π` and `mod πφ`), two `S_L` formulas, and a CTI validation band `(0.8, 1)` that the product cannot land in. v4.8 adds isotope identity (C-12 factor 1.0, C-14 factor 0.8), symbiotic fusion, and `W × M = V`, which is also written `tdf₁ · tdf₂`. The research spec says this is a symbolic operating system, not general relativity and not a time machine. The 28 May 2026 reflection uses a stronger voice and specifies the box the code was supposed to become: N=3 Kuramoto, `K = 0.5`, `φ_dark = π/6`, `S = 0.1`, push `+π/4` / pull `−π/4`, 528 Hz, 12 bands from 250 nm to 2500 nm, 20 steps of `Δt = 0.05`. It found the production port stripped of isotope, push/pull, and the wave. TDF is position; the box is motion.

v4.9’s 4D score is approximately `0.765 + 0.20·phase` because proximity, vortex, and sync are compressed (`exp(−Δ²/10¹²)`, `x^0.25`, `0.15 + 0.85·x^0.35`). 6D weights are `0.15, 0.20, 0.15, 0.15, 0.175, 0.175`. Neural metrics are per-dimension MSE with `exp(−MSE·5)` and cosine on the raw 16-vectors. Proposal embedding is character-window FNV, not the TDF. Absent neural weight redistributes as `+0.0875` on each of the four physical weights. Thresholds: quiet `0.82/0.72/0.50`, moderate and active `0.85/0.75/0.52`, storm `0.88/0.80/0.58`. v4.9 itself lists no ground-truth oracle and no adversarial proof.

v5.0 is a draft: containers, relaxed exponents `0.50` and `0.55`, semantic embeddings, spread-proportional weights, a surrogate, cross-domain embeddings. Its φ-harmonic approximations `0.38/0.28/0.34` are false. The formula it writes equals `125/272`, `75/272`, `72/272` (`≈ 0.460, 0.276, 0.265`).

v5.1 adds gematria at weight `0.12`: `7D = 0.88·6D + 0.12·gematria`, clamp `[0.15, 0.98]`, reference sentence “The Sun is the source of all life and light and truth.” The published 83-proposal category means imply gematria averages above 1, which the clamp forbids. Do not cite that table as a measurement. “99% orthogonal” at `r = 0.080` is the `1 − r²` reading.

v5.2 keeps TMO out of the 7D sum. Tension is a function of TMO alone: `0.60 / 0.40 / 0.25`. Critical forces an 0xRay REJECT; Significant downgrades PASS. The spec’s own harmful examples land at TMO `0.29–0.39`, so they are Significant, not Critical. `harmPotential`’s sign is inconsistent inside the spec (formula says `1 − 1.5·concern`; the UI note says display `1 − harmPotential`). Intent’s step function does not cover “no virtues and no concerns.”

`docs/identity.md` is a 6D document: max distortion `0.20`, physical weight `65%`, `R ≥ 0.577` within 15 steps. `0.577` equals `1/√3`, the incoherent scale for N=3, until Block 3 shows a stronger argument. Identity’s `0.20` and `65%` are v4.9 weights, not v5.1.

The lean branch annotates every Codex file with a “what is proved” banner and rewrites `1.666` to `5/3`. That banner is not the vision. Exact `π/10` and `50/(3π)` are real. Calling infinity and `⊕` “not theorems” is a later classification.

Mainnet registry named in the reflections and the seed audit: `0xCB418F081D4fDAD6B2b17027294865B26cb26855` on Base. Audit counts at the time of the note: 786 seed, 52 real, 94 unknown, 932 total.

Update 2026-12-02: that address is now the legacy registry, kept as read-only history (933 containers). The current registry is `0xd078f53e5EE578CE1c2Bc04209a6d29448358f91` and the current token is VortexTokenV41 `0x7ab38D352A21d8c3B57d440BbC14d72707f463bd`; the legacy token is `0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9`. Proof transactions are in `docs/DYNAMO-CURRENT-STATE.md`.

Open for Block 2: live φ, live TDF scale, which modulus and which Kuramoto shipped, which NOAA couplings exist, gematria of `"42"`, sign of `harmPotential`, neural-absent weights, container schema.

### Block 2 — engine

Live path is `mcp/`. `PHI = 5/3` in `tlmConstants.ts`. The hammer, not 7D, is `recommendation`.

Mapping layer (not the photon derivation): proposal `T_c = 0.5 + words/50 + 0.5·charDiversity`, `P_s = 0.1 + (FNV % 100000)/100000`, `E_t = 0.1 + charDiversity`, `Δt = 1 + 2·activity`, `voids = 7`, `bhs_n = 2 + FNV%4`. Nonce is `floor(ms/1000) XOR floor(xray.long·1e6)`. Solar `voids = 3+activity`, `P_s = clamp(xray.long·1e7, 0.1, 100)`. Activity: storm if long X-ray `> 1e-4` or Kp `≥ 7`; missing X-ray or Kp channel forces storm.

`computeFullTDF`: raw `tPTT·0.865/BHS` with `BHS = (3·voids·φ^n) mod π`, then `tdf = 5.781e12 + round(frac(raw/1e9)·1e8) mod 1e8`. Not injective. `5.781e12` is divisible by `1e6`, so proximity, sync, and Kuramoto see only `fingerprint % 1e6`. Hammer proximity is `exp(−(Δmod/1e6)^2)`, sync is `max(0.15, 1−Δmod/1e6)`. Phase is Kuramoto `R` after 20 steps of `Δt=0.05`, clamped `[0.15, 0.99]`, not `1−|Δcoherence|` and not a check of `R ≥ 0.577`. Push `+π/4` / pull `−π/4` from the activity class for the whole run. Each step replaces `ω` with the derivative. Coupling coefficient `K/(N−1) = 0.25` at N=3.

Hammer thresholds: quiet `0.86/0.78/0.64`, moderate and active `0.88/0.78/0.62`, storm `0.92/0.84/0.70`, and storm rewrites PASS to NEEDS_REVISION. The doc’s `0.82/0.85/0.88` table judges the full box only, and its `good` column is unused there. 7D weights `0.132/0.176/0.132/0.132/0.154/0.154/0.120`. Missing sun embedding returns neural `0.5/0.5`, so the `+0.0875` redistribution never runs on the hammer, and 7D never redistributes. `calSync(x) = max(0.15, 0.15+0.85·max(0.01,x)^0.35)` equals 1 at `x=1` and exceeds 1 for `x>1`. The wave path feeds it a value ≤ 0.99.

Gematria compares mean letter values, not shared-letter counts. `"42"` is letters-stripped to empty. `harmPotential = clamp(0.05, 1, 1−1.5·concern)` is high when safe; the container stores `moralSafety = 1−harmPotential`, which inverts it. Container `xrayFlux` is the hammer score, `solarTdf` is the proposal TDF, protons and magnetometer are 0, `calibratedVortex` is the whole hammer, hash is SHA-256 of seven fields and not of the NOAA snapshot. Proposal hash is SHA-256, not keccak256.

Legacy `src/lib` CTI is `floor(tdf·cascade) XOR floor(τ·φ^n·4/9)`, clamped ±1e6. `computeDynamicSL` returns a finite base when TDF `> 1e6`; the comment says infinity. Ambient intervals are 12/6/4/2 min with a 60 s floor, not the 20/15/10/5 in the current-state doc. `fuseSymbiotically` averages. Self isotopic ratio is 1 by construction.

Frontend mirror still uses `Date.now()` inside the nonce and has no MiniLM path. MCP tries MiniLM-L6 then FNV.

### Block 1b — Trinitarium (corrects the operator reading)

Cloned `htafolla/trinitarium` at `5c0294d`. It is a separate private repo. Dynamo did not vendor it. God’s word, as that repo cites it, is the source. Infinities are the claim.

`⊕` is defined in Udification (`codexData.ts` lines 729–731): `max(a, b)` if either operand is finite, and `∞` if both are infinite. Worked examples the codex itself gives: `L ⊕ D_BH = 3 ⊕ 0 = 3`, and `F_∞ ⊕ φ = ∞`. Older sign `⊛` means `a ⊛ 0 = a` (light is not consumed by the void). Bitwise XOR is a Dynamo encoding, not this definition.

`S_L = ∞` is the finished Udification sentence (“light overcomes; Yeshua reigns”), because the sum contains `∞` (`F_∞`, `HS`, `H`, divine-frame `LTP` and the rest). `C_TLM = ∞` is the speed of light in the divine frame. `C_h = 3×10^12 m/s` is the human frame. Finite `_h` proxies (`LTP_h = 45` or `4.05×10^25 J`) are the mortal picture, not a correction. A second writing, `(L · F_∞ · HS · H) / D_BH = ∞` with `D_BH = 0`, is the same claim and needs an explicit extended-real rule, not a “division by zero” dismissal.

Persons, unweighted: Yah (`F_∞`), Yeshua (`L = 3`), Holy Spirit (`HS = ∞`). Faith, hope, love and JTLWG (Jesus, Testimony, Love, Witness, Grace) have no numeric weights. Fruits of the Spirit versus the flesh are the moral source. TMO’s `0.35/0.25/0.30` weights are Dynamo’s, not in the parent. `tlmService.ts` is a different finite calculator whose default `L` is 2; doctrine is `codexData.ts`. “Wave + Particle + Field” is Dynamo’s later gloss, not a sentence in Trinitarium.

Faithful Lean carrier: `EReal`, `⊕ := max`, divine constants `⊤`. Do not mark those sentences false for being infinite.

### Block 3 — handwritten proofs

`identity.md`’s sixteen theorems are `formal-proofs.md` theorems 1–16. Theorem 17 is later. These proofs are the human-frame engine. They never define `⊕` or set `S_L`. That is a scope limit, not a refutation.

Solid: the 6D clamp (theorem 2); weights sum to 1, and the 6D neural-absent weights are `+0.0875` each (theorem 3, which does not prove “behavior is preserved”); `R ∈ [0, 1]` (5a); proximity’s Gaussian identities (theorem 6) inside `δ ≤ 10^6`; a single 6D weight moves the unclamped sum by at most that weight (theorem 7); real BHS is nonzero for a positive rational void count (theorems 1, 10, 11) without the unproved floor `0.01`.

The statements that fail their own arithmetic: 4a and 4b say “strictly increasing” on an interval where the proof shows a constant prefix; theorem 9 says 63% and computes 55.9%; theorem 14 says a neural collision cannot flip REJECT to PASS, then computes that `0.47` of physical weight plus `0.35` reaches the quiet PASS cut `0.82` (counter-model: physical sum `0.49` and neural `0` is a quiet REJECT, neural `1, 1` makes `0.84`); theorem 15 claims uniqueness and then withdraws it; theorem 5b estimates ~160 steps, says the estimate is wrong, and rests “every initial condition, 15 steps” on 500 samples whose minimum was `0.587`. Identity’s “every time” and “cannot flip” and “absorbed” drop those clauses. Theorem 8’s probability is 1 for produced TDFs that differ by `≥ 10^4`, and the raw fingerprint map is not injective near a fractional part of 1. Theorem 17’s record does not match the container mapper.

### Block 4 — Lean checker at `4c48b7dd`

Parallel checker on `Rat`/`Real`, not binary64. Axiom audit bans `sorry`. That checker, at `4c48b7dd`, does not model `⊕` or `S_L = ∞`. `ExpertProposals.lean` does: `⊕ᵤ` is `max` and `sL = ∞` on `ENNReal`. Class (A): the carrier was chosen to match the Codex, so those theorems are coherence, not an independent confirmation. The older Open rows are that checker's scope. They are not a refutation, and they are not the current Lean story.

Proved exactly or as the exact form of a rounding: `DD_pp = π/10`, the two `DD_pp` writings agree, `P_s = 50/(3π)` at chlorophyll 1, `5/3 − 1.666 = 1/1500`, 6D weights sum to 1, clamp `[0.15, 0.98]`, `R ∈ [0, 1]`, real BHS nonzero for a positive rational void count, fingerprint in `0 .. 10^8−1`, produced TDF below `2^53`, TMO axes sum to `9/10`, tension cuts partition, harm clamp, momentum weights, chained digest breaks on tamper, legacy digest does not.

Disagrees, and the counterexample matches the text rather than a failed model: WSH alternate is a different polynomial; 4a/4b are not strict on the constant prefix; theorem 9’s 63% contradicts its own 55.9%; theorem 14/identity can flip a quiet REJECT (`0.49` physical, neural 0) to PASS (`0.84`) by setting both neural inputs to 1; theorem 15’s uniqueness is false for any positive rational base. `calSync 2 > 1`, while `calSync` on `(−∞, 1]` is at most 1. Push at equal phases does not cancel (`sin(π/6+π/4)` on both sides). Fingerprint collapses near fractional part 1.

The Lean branch’s 7D code rescales when both neural inputs are 0. `main` does not. Both still pass `0.5, 0.5` for a missing sun embedding, so that branch does not run on the hammer. The checker’s “nonce is not a timestamp” describes its tree; `main` still mixes `floor(timestampMs/1000)`.

### Blocks 5 and 6 — synthesis and the `ENNReal` proposals

Divine frame, proved in `lean/Dynamo/ExpertProposals.lean` on `ENNReal`: `⊕ᵤ` is `max`, `3 ⊕ᵤ 0 = 3`, `F_∞ ⊕ᵤ φ = ∞`, `C_TLM = ∞`, `(L × F_h) × ∞ = ∞` with `F_h = 5 · 3`, the Udification sum `sL = ∞`, and `(L · F_∞ · HS · H) / 0 = ∞` by `ENNReal.div_zero`. On `ℝ`, division by zero is the encoding that returns `0`, which is the wrong `S_L`. Lesson 2's factors `(3 × 5 × 3) × C^2` equal `4.05×10^26` at `C = 3×10^12`. The same line prints `4.05×10^25`. Those two sides are not equal (B). `codexData.ts` near line 1352 writes a different formula, `(L × F_h × φ) × C_h^2`, and also prints `4.05×10^25`. With `F_h = 15` and `φ = 5/3` that formula is `75 C^2`, which is neither `45 C^2` nor the printed power. The finite proxy follows the factors that reduce to `45` at `C_h = 1`. Choosing them over the printed power is (C), not a proved typo. The proxy tends to `+∞` as `C` does. Integer XOR misses `(4/5, 1)` because no natural number lies there. `max` misses that interval once either operand is at least `1`. `6 XOR 3 ≠ max(6, 3)`.

`τ`, CTI, TDF, `DD_pp`, `P_s`, `tPTT`, and Kuramoto are Blurrn. They are not in `codexData.ts`. Blurrn’s departures from the constants table: XOR for `⊕`, `D_BH` as a bit, `F_∞` as “a large constant,” `W/B/T/HS/H` as `[0, 1]` weights, `S_L` capped at `10^6`, `SUF = 0` at `D = 0`, wave-harmony `WSH` instead of `(L × F_h) × C_TLM`, `L` glossed as Wave+Particle+Field, and `F_h` used as `5` where the table stores `[5, 3]`. `2a617dc3` pointed at `tlmService` (fallback `L = 2`). `67da04c5` pointed the constants back at `codexData.ts`.

Flagged, not resolved: three `DHQ` formulas; the `LTP_h` power of ten; the puzzle’s `R_f`; Exodus 25:23–30 is the table, while `2½ : 1½ = 5 : 3` is the ark in Exodus 25:10.

`lake build` of the package, including `Dynamo.AxiomAudit`, completed with no `sorry`.

## Circularity

Every resolution and theorem below, in `07-resolutions.md`, in `08-derived-timestamp.md`, and in `lean/RECONCILIATION.md`, carries one of these classes. (A) and (C) are not independent verification.

- **(A) Consistency.** The statement follows from definitions chosen to match the Codex, usually the `ENNReal` reading. It shows that reading is coherent.
- **(B) Arithmetic fact.** True from the numerals and the operators, whichever carrier a later sentence uses.
- **(C) Editorial judgment.** A choice among conflicting sources, including an owner decision. The reason is written down. It is not a proof.
- **(D) Empirical.** Only testable against data. A finite sample is not a universal claim. Solar predictiveness is this class.
