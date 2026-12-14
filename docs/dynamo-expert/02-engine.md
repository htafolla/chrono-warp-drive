# 02 — The engine, as implemented

Self-contained Block 2 note. The live governance path is `mcp/`. `src/lib/` is a frontend mirror that has drifted. `docs/DYNAMO-CURRENT-STATE.md` (dated 2026-06-03) describes a system that the code only partly is. Where this note and that document disagree, the file paths below are the authority.

Production entry: `mcp/index.ts` → `dynamoSolarGovernance` → `SolarGovernanceIntegration.getProposalSolarIsotopicResonance`. NOAA enters through `mcp/lib/solarDataFetcher.ts`. The number the API calls `recommendation` is the **hammer**, not the 7D composite. The 7D composite is computed and stored beside it.

---

## 1. Data flow

```
proposal text
  normalize (lowercase, strip punctuation, drop stopwords)
  pad to 3 words with ["general","proposal","matter"] if shorter
        │
        ├─ deriveProposalCodexParams(words, solar, timestampMs) → {T_c, P_s, E_t, Δt, voids, bhs_n}
        │       computeFullTDF → proposalTdf = 5.781e12 + fingerprint     [vortexMath.ts]
        │
NOAA GOES / SWPC
  xray short 0.05–0.4 nm, xray long 0.1–0.8 nm, protons, electrons,
  magnetometer, solar wind, planetary Kp
        │
        ├─ classifyActivity → quiet | moderate | active | storm
        │     missing xray OR missing Kp channel → storm (fail closed)
        ├─ deriveSolarCodexParams(solar) → solarRefTdf, same fingerprint map
        │
        ├─ runKuramotoCoupling(proposalTdf, solarRefTdf, activityLevel)
        │     default isotope C-12, fractal toggle on
        │     → R clamped to [0.15, 0.99], trajectories[20], push|pull, timing
        │
        ├─ sentenceToEmbedding16(proposal)          [MCP only]
        │     MiniLM-L6 384-d → seeded ±1 projection to 16, seed 42
        │     on any failure → textToEmbedding16 (FNV windows)
        ├─ sun embedding: caller-supplied 16-vector, else absent
        │
        ├─ computeWaveResonance(kuramoto, both TDFs, both embeddings)
        ├─ computeGematriaVortex(proposal, FIXED_SOLAR_SENTENCE)
        ├─ computeTrinitariumOverlay  (does not enter either composite)
        │
        ├─ HAMMER composite  ← this is `recommendation`
        ├─ hybrid composite  ← a second verdict, different thresholds
        └─ full box 6D (field name fullBox4DComposite) and 7D
                │
        dynamoSolarGovernance applies HAMMER thresholds
        storm downgrades a hammer PASS to NEEDS_REVISION
                │
        governanceToContainer → optional Base write
        ambientField may re-run the same pipeline on its own texts
```

A thrown error inside the hammer returns `measurementFailed: true`, every score 0, verdict REJECT, activity `storm`. The governance layer then forces REJECT with reason “Solar measurement failed — fail closed.” It does not invent a score.

---

## 2. Constants that the running path actually uses

From `mcp/lib/tlmConstants.ts` and `mcp/lib/vortexMath.ts`. `PHI` is the IEEE value of the JS expression `5 / 3`, not the decimal `1.666`.

| Symbol | Value | Where it is used on the live path |
|---|---|---|
| `L` | `3` | `blackHoleSequence` only |
| `PHI` | `5/3` | `tPTT`, `blackHoleSequence`, wave’s `PHI^n`, signal embed `tdf·PHI`, `tdf % sqrt(PHI)` |
| `TAU` | `0.865` | raw TDF, and again inside `TemporalBlurrnSignal` phase coherence. Not `2π`. |
| `C` | `3e8` | `tPTT` only |
| `C_h` | `3e12` | exported, not an input to `tPTT` |
| `F_h` | `[5, 3]` | exported, not multiplied into the hammer |
| `C_TLM` | `+Infinity` | exported, not an input to the hammer |
| `PHOTON_FACTOR` | `(2/3)^2 = 4/9` | signal phase coherence, container hash constant, legacy CTI and dual-black-hole path. Not inside `computeFullTDF`. |
| `K`, `N`, `S` | `0.5`, `3`, `0.1` | Kuramoto |
| `PHI_DARK` | `π/6` | Kuramoto sine offset |
| push / pull | `+π/4` / `−π/4` | Kuramoto and `wave`. Equal magnitude, opposite sign. Chosen from the activity class for the whole run, not from `sin(2π·528·t)`. |
| `TIMESTEPS`, `DT` | `20`, `0.05` | Kuramoto |
| `FREQ`, `G` | `528`, `1` | `wave` only |
| isotope factors | C-12 `1.0`, C-14 `0.8` | Coupling uses whichever isotope is passed. The hammer passes none, so coupling is C-12. The vortex series forces C-12 on the proposal oscillator and C-14 on the sun oscillator. |
| TDF base | `5.781e12` | added after the fingerprint. This is the celebrated figure. It is not a computed `tPTT·τ/BHS`. |

`src/lib/temporalCalculator.ts` is the Codex v3.6 calculator the later files were ported from. Its `kuramoto`, `wave`, `tPTT`, and `blackHoleSequence` match the formulas in `mcp/lib/kuramotoOscillators.ts` and `mcp/lib/wavePropagation.ts`. `harmonicOscillator(t) = sin(2π·528·t + π/PHI)` exists there and is **not** called by the hammer. Push/pull is not driven by its sign.

---

## 3. The mapping layer

This is the layer that turns text and a NOAA snapshot into the six Codex parameters. It is not the photon derivation (`chlorophyll_abs`, `DD_pp`, `P_s = 50/(3π)`). Those quantities are not computed anywhere on this path.

`mcp/lib/solarGovernanceIntegration.ts`. Activity ordinal: quiet 0, moderate 1, active 2, storm 3. Unknown activity falls through to 1.

### Proposal parameters

Stopwords removed before the count: `the a an is are of for to and or but in on with that this`.

```
temporalNonce = floor(timestampMs / 1000) XOR floor(xray.long · 1e6)
hashVal       = FNV-1a(joinedWords + String(temporalNonce))     # offset 2166136261, prime 16777619, then abs
T_c    = 0.5 + wordCount/50 + 0.5 · (uniqueChars / max(totalChars, 1))
P_s    = 0.1 + (hashVal % 100000) / 100000                      # in [0.1, 1.1)
E_t    = 0.1 + uniqueChars / max(totalChars, 1)                 # in (0.1, 1.1]
Δt     = 1 + activityOrdinal · 2                                # 1, 3, 5, or 7
voids  = 7                                                      # fixed, ignores the sun
bhs_n  = 2 + (hashVal % 4)                                      # 2, 3, 4, or 5
```

The comment in the file says the nonce is “not a Codex text→isotope formula.” It is a clock mixed with the long X-ray flux. The MCP function takes `timestampMs` so a caller can reproduce it. The frontend mirror (`src/lib/solarGovernanceIntegration.ts`) still does `Date.now()` inside the function, so the same text and the same snapshot do not reproduce the frontend TDF a second later.

`P_s` here is an FNV residue in `[0.1, 1.1)`. The Codex `P_s` at chlorophyll 1 is `50/(3π) ≈ 5.305`. Same name, different quantity. `E_t` here is a character-diversity fraction, not `log(1+Σ noise)`. `T_c` here is `O(1)` from word count, not `∫ A_m dt` and not `137`. `Δt` here is `1, 3, 5, 7` (dimensionless activity steps), not `1e-6` seconds. Because `tPTT` divides by `Δt`, a storm (`Δt = 7`) shrinks the raw transporter by a factor of 7 relative to a quiet sun (`Δt = 1`) before the fingerprint throws the magnitude away.

### Solar parameters

```
T_c    = 0.5 + activityOrdinal/6
P_s    = clamp(xray.long · 1e7,  0.1, 100)
E_t    = 0.1 + (spectralIndex || 0) / 10
Δt     = 1 + activityOrdinal · 2          # same formula as the proposal
voids  = 3 + activityOrdinal              # quiet 3, moderate 4, active 5, storm 6
bhs_n  = 3 + (activityOrdinal % 3)        # 3, 4, 5, 3. The comment says "from KP". The code does not read Kp.
```

Kp is stored on the governance context and later on the container. It changes the TDF only by first changing the activity class. The eight direct NOAA→box couplings in the 28 May 2026 reflection (Doppler, `K` from `Bz`, `S` from protons, per-band activation, magnetometer phase noise) are not implemented. Activity class is the only solar dial on the oscillator, and it only picks push versus pull.

### Activity class

`mcp/lib/solarDataFetcher.ts`, on the long X-ray channel (W/m²) and planetary Kp:

```
storm     if xray.long > 1e-4  or Kp ≥ 7     # X-class, or Kp ≥ 7
active    if xray.long > 1e-5  or Kp ≥ 5     # M-class, or Kp ≥ 5
moderate  if xray.long > 1e-6  or Kp ≥ 3     # C-class, or Kp ≥ 3
quiet     otherwise
```

If the X-ray fetch or the Kp fetch fell back, `resolveActivityLevel` returns `storm` regardless of the numbers. Flare letters are the usual GOES decades (`A < 1e-7 < B < 1e-6 < C < 1e-5 < M < 1e-4 < X`) but the activity function does not read the letter; it re-thresholds the flux.

This is close to the v5.0 condition table and not identical (v5.0’s “active” was M1–M5 and Kp 5–6; the code’s `> 1e-5` is every M and above until X, and Kp 5–6 is active even in quiet X-rays).

---

## 4. TDF, exactly

`mcp/lib/vortexMath.ts`:

```
tPTT            = T_c · (P_s / E_t) · PHI · (C / Δt)          # C = 3e8, PHI = 5/3
BlackHole_Seq   = ((L · voids) · PHI^n) mod π               # JS % ; L = 3
raw             = tPTT · TAU · (1 / BlackHole_Seq)           # TAU = 0.865
scaled          = raw / 1e9
fingerprint     = round((scaled − floor(scaled)) · 1e8) mod 1e8
tdf             = 5.781e12 + fingerprint
```

`5.781e12 = 5781000000000` is divisible by `1e6` (`5781000000000 / 1e6 = 5781000`). So

```
tdf % 1e6 = fingerprint % 1e6
```

Proximity, sync, Kuramoto initial phase, Kuramoto natural frequency, and the cascade index all read `tdf % 1e6` or a coarsening of it. They see the bottom 6 digits of an 8-digit fingerprint. The top two digits, and the entire magnitude of `raw`, are discarded.

The fingerprint is not injective. Any two raw values whose fractional parts after division by `1e9` round to the same multiple of `1e-8` collide. `round` to `1e8` then `mod 1e8` also sends a fractional part that rounds to `1` onto fingerprint `0`. The Codex scalar was a magnitude (“how far from baseline”). The shipped scalar is a constant plus a quantized slice of `raw / 1e9`. That is why governance TDFs sit on `5.781e12` and why a Gaussian on the full difference would be flat. The hammer no longer uses that Gaussian. It uses the million-modulus, which is exactly the part the fingerprint kept.

There is no guard for `BlackHole_Seq = 0` on this path. The legacy `computeTDF` in `src/lib/temporalDisplacementFactor.ts` returns 0 when the sequence is 0. `computeFullTDF` would divide by zero.

Cascade index, still computed, not used in the composite:

```
tdfCascade(tdf) = floor((tdf % 1e6) / 10000) % 100
```

With `tdf % 1e6 < 1e6`, this is `floor((tdf % 1e6) / 10000)`, an integer in `0…99`. It is the top two digits of the six-digit residue. It feeds `TemporalBlurrnSignal` lag and the isotope id `blurrn-core-${floor(tdf/1e6)}`. Because every hammer TDF shares the base `5.781e12`, `floor(tdf/1e6)` is `5781000` plus the top digits of the fingerprint. The id is not a constant core.

---

## 5. Three composites, three threshold tables

### 5.1 Hammer — the recommendation

```
deltaDiff       = |(proposalTdf % 1e6) − (solarRefTdf % 1e6)|     # in [0, 999999]
proximity       = exp(−(deltaDiff / 1e6)^2)                        # in [exp(−1), 1] ≈ [0.3679, 1]
synchronization = max(0.15, 1 − deltaDiff / 1e6)
phaseAlignment  = kuramoto R, clamped to [0.15, 0.99]
vortex          = (waveVortexAlignment clamped to [0.01, 0.99], else the raw input)^0.25
                  after a floor of max(0.05, ·). On the wave path the input is already ≤ 0.99,
                  so vortex = x^0.25 ∈ [0.05^0.25, 0.99^0.25] ≈ [0.4729, 0.9975]
```

Without `spectralQuality`:

```
structural = clamp(0.15, 0.98,
  proximity·0.20 + phaseAlignment·0.20 + vortex·0.30 + synchronization·0.30)
```

With `spectralQuality` (the old 5th dimension, weight 0.10):

```
structural = clamp(0.15, 0.98,
  proximity·0.18 + phaseAlignment·0.18 + vortex·0.27 + synchronization·0.27 + spectralQuality·0.10)
```

`docs/DYNAMO-CURRENT-STATE.md` still says proximity is `exp(−Δ²/10¹²)` and that wave proximity is “always ~0.99”. The hammer proximity is the million-modulus Gaussian above. The wave proximity is a different number (§7) and is not the hammer’s proximity.

Thresholds in `mcp/lib/dynamoSolarGovernance.ts`, applied to `structuralResonance`:

| Activity | strong (PASS, conf 0.93) | good (PASS, conf 0.85) | weak (NEEDS_REVISION, conf 0.74) | below weak |
|---|---:|---:|---:|---|
| quiet | ≥ 0.86 | ≥ 0.78 | ≥ 0.64 | REJECT, conf 0.81 |
| moderate | ≥ 0.88 | ≥ 0.78 | ≥ 0.62 | REJECT |
| active | ≥ 0.88 | ≥ 0.78 | ≥ 0.62 | REJECT, and a PASS loses 0.06 confidence (floor 0.70) |
| storm | ≥ 0.92 | ≥ 0.84 | ≥ 0.70 | REJECT, and any PASS is rewritten to NEEDS_REVISION, confidence −0.12 (floor 0.60) |

Vote weight: `clamp(0.5, 1.5, base + activityModifier + hammer.activityModifier·0.5)`.

Activity modifiers, added twice if you sum context and hammer (they are the same switch): quiet `+0.05`, moderate `0`, active `−0.08`, storm `−0.15`. Confidence adjustment on the decision object is that same modifier, separate from the hammer confidence.

The current-state doc’s table (quiet 0.82/0.72/0.50, moderate 0.85/0.75/0.52, storm 0.88/0.80/0.58) is the **full-box** table, and that doc calls it the verdict table. The verdict the governance object returns is the table in this section.

### 5.2 Hybrid — a parallel verdict

`computeHybridResonance` builds three blends and judges only the first:

```
hybrid4D     = clamp(0.15, 0.98, prox·0.20 + phase·0.20 + calVortex·0.30 + linearSync·0.30)
fullWave4D   = clamp(0.15, 0.98, prox·0.20 + phase·0.20 + rawWaveVortex·0.30 + rawWaveSync·0.30)
calWave4D    = clamp(0.15, 0.98, prox·0.20 + phase·0.20 + calVortex·0.30 + calWaveSync·0.30)
```

`prox` and `linearSync` are the hammer’s TDF-modulus curves, not the wave curves. Thresholds for `hybridVerdict`:

| Activity | strong | good (unused by the verdict) | weak |
|---|---:|---:|---:|
| quiet | 0.82 | 0.72 | 0.50 |
| moderate, active | 0.88 | 0.78 | 0.54 |
| storm | 0.92 | 0.84 | 0.62 |

Verdict: `≥ strong` PASS, `≥ weak` NEEDS_REVISION, else REJECT. The `good` column is stored in no decision.

### 5.3 Full box — 6D stored under a 4D name, then 7D

```
calVortex(x) = max(0.05, x)^0.25
calSync(x)   = max(0.15,  0.15 + 0.85 · max(0.01, x)^0.35)
```

`calSync` is **not** clamped to 1. For `x ∈ [0, 1]` the value is in `[0.15 + 0.85·0.01^0.35, 1] ≈ [0.3196, 1]`. At `x = 1` it is exactly 1. For `x > 1` it is greater than 1. The wave path clamps its sync input to `[0.01, 0.99]` before this function, so a wave-fed `calSync` stays below 1. The function itself does not. The current-state doc writes `0.15 + 0.85·pow(deltaDiff, 0.35)`. That is not this function: `deltaDiff` is up to `1e6`, and that expression is enormous. The exponent is applied to `waveSynchronization`, which is a mean of cosines.

6D, in the field `fullBox4DComposite`:

```
neuralWeight     = 0.175  if neuralProximity > 0 AND neuralVortex > 0, else 0
physRedistribute = 0.0875 if neuralWeight = 0, else 0
fullBox4D = clamp(0.15, 0.98,
    waveProx·(0.15+ρ) + phase·(0.20+ρ) + calVortex·(0.15+ρ) + calSync·(0.15+ρ)
  + neuralProx·w + neuralVortex·w)
```

with `ρ = physRedistribute` and `w = neuralWeight`. The four physical weights each gain `0.0875` only when **both** neural inputs are exactly 0. That is the v4.9 rule (equal split of 0.35), not the proportional split of 0.308 across five weights that `DYNAMO-CURRENT-STATE.md` describes.

7D does not redistribute at all:

```
reduce = 0.88
fullBox7D = clamp(0.15, 0.98,
    waveProx·(0.15·0.88) + phase·(0.20·0.88)
  + calVortex·(0.15·0.88) + calSync·(0.15·0.88)
  + neuralProx·(0.175·0.88) + neuralVortex·(0.175·0.88)
  + gematria·0.12)
```

Weights: `0.132, 0.176, 0.132, 0.132, 0.154, 0.154, 0.120`. They sum to 1.

When the sun embedding is absent, `computeWaveResonance` returns neural proximity `0.5` and neural vortex `0.5`, not 0. Both are `> 0`, so the 6D redistribution does not run, and 7D adds `0.5·0.154·2 = 0.154` of placeholder neural agreement. The graceful-degradation branch is unreachable from the hammer. It runs only if some other caller passes literal zeros. The default parameter `gematriaResonance = 0.80` is also overridden by the hammer, which always passes the computed gematria.

`fullBoxVerdict` is judged on the **6D** field `fullBox4DComposite`. `fullBox7DVerdict` is judged on 7D. Same threshold table, and `good` is again unused:

| Activity | PASS (`≥ strong`) | NEEDS_REVISION (`≥ weak`) | REJECT |
|---|---:|---:|---|
| quiet | 0.82 | 0.50 | below 0.50 |
| moderate, active | 0.85 | 0.52 | below 0.52 |
| storm | 0.88 | 0.58 | below 0.58 |

`signalPurity = max(0.05, 1 − 2.5·variance(seven raw components))`. It is not an input to either verdict.

---

## 6. Kuramoto, as it steps

`mcp/lib/kuramotoOscillators.ts`. For N=3, `K/(N−1) = 0.25 = K/2`. The reflection’s `(K/2)` and the code’s `(K/(N−1))` are the same coefficient at N=3. They would diverge for any other N.

```
φ_offset = +π/4 if push, −π/4 if pull
dθ_i     = ω_i + (K/(N−1)) · Σ_{j≠i} sin(θ_j − θ_i + π/6 + φ_offset + (fractal ? 0.1·isotope.factor : 0))
```

The integration is not “keep ω, add the coupling.” Each step **replaces** `ω` with that derivative, then

```
θ ← mod 2π (θ + ω_new · 0.05)
```

Natural frequency survives only as the initial `ω`. After step 1, `ω` is the previous velocity. Twenty steps. Quiet and moderate select pull. Active and storm select push. Missing activity selects pull. The 528 Hz oscillator does not flip the sign.

Initial conditions, both taken from the same six digits, so phase and frequency are locked to each other at t=0:

```
θ_prop = mod2π( (tdf_p % 1e6) / 1e6 · 2π )     ω_prop = (tdf_p % 1e6) / 1e6 · 2
θ_sun  = mod2π( (tdf_s % 1e6) / 1e6 · 2π )     ω_sun  = (tdf_s % 1e6) / 1e6 · 2
θ_sys  = mod2π( (θ_prop + θ_sun) / 2 )         ω_sys  = (ω_prop + ω_sun) / 2
```

Order parameter after step 20, not after step 15:

```
R = |mean e^{iθ}|
phaseAlignment = clamp(R, 0.15, 0.99)
```

Nothing in this function asserts `R ≥ 1/√3 ≈ 0.577`. Three phases at 120° have `R = 0`. The clamp’s floor is 0.15, which is below 0.577, so the implementation contemplates an order parameter under that line. `phaseCoherenceProposal = cos(θ_prop)` and `phaseCoherenceSun = cos(θ_sun)` are stored and are **not** the phase-alignment score. The current-state doc’s “phase = `1 − |proposalCoherence − sunCoherence|`” is the formula inside `TemporalBlurrnSignal.crossCorrelate`, which the hammer returns as `crossCorrelationStrength` and does not put in the composite.

Timing: let `δ = mod2π(θ_sun − θ_prop)` after the run. `synced` if `δ < 0.2` or `δ > 2π − 0.2`. `leading` if `δ < π`. Otherwise `trailing`.

---

## 7. Wave

Bands, λ in micrometers (250 nm = 0.250 μm), matching `temporalCalculator.ts`:

`UV-C 0.250, UV-B 0.280, UV-A 0.350, Violet 0.380, Blue 0.450, Cyan 0.490, Green 0.530, Yellow 0.580, Orange 0.620, Red 0.700, IR-A 1.400, IR-B 2.500`.

No band is switched by X-ray flux or solar-wind density. Proximity uses Blue, Green, Red only. Vortex uses all twelve.

```
A        = min(push ? 1.2 : 0.8, 1.5)     # the 1.5 clamp never binds
φ_dyn    = push ? +π/4 : −π/4
wave     = min( A · sin(2π x/λ − 2π·528·t·PHI^n + φ_dyn) · isotope.factor + 0.1 ,  2 )
```

`n` is the band’s index in the active list, not a physical quantum number. `PHI^11 ≈ 86.7`. At `t = step·0.05` the `528·t·PHI^n` term wraps many times, so the sine is sensitive to the band index. `x` is the oscillator angle in radians.

Proximity (and this is the number the 7D weight 0.132 multiplies):

Average, over 20 steps, of (mean over the 3 bands, plus the 16 neural amplitudes if both embeddings exist). Then

```
waveProximity = clamp(0.01, 0.99, exp(−MSE · 0.5))
```

Neural amplitudes are added into this average before the MSE. That is the averaging the five-bug reflection said erases neural signal. The dedicated neural metrics below do not average first. Both numbers exist. The 7D “wave proximity” is the averaged one.

Vortex series: at each step, C-12 times `wave(θ_proposal)` summed over 12 bands, against C-14 times `wave(θ_sun)` over the same bands, plus neural amplitudes scaled by 1.0 and 0.8. Then uncentered cosine of the two 20-vectors (`crossCorrelate` default `centered = false`), clamped to `[0.01, 0.99]`. This is not “both isotopes on each signal, then correlate the two superpositions.” Identity and isotope are crossed: proposal-phase with C-12, sun-phase with C-14.

```
waveSynchronization = clamp(0.01, 0.99, mean_t cos(θ_sun(t) − θ_prop(t)))
```

That cosine can be negative; the clamp lifts it to 0.01. It is not the velocity-correlation the 28 May reflection asked for, and it is not `1 − Δ/1e6`.

Neural, only when both embeddings are present:

```
neuralAmplitude(e, d, θ) = e[d] · (0.5 + 0.5·sin(θ + d·π/8))
neuralProximity = clamp(0.01, 0.99, exp(−MSE_per_dim · 5))
neuralVortex    = clamp(0.01, 0.99, cosine(sunEmbedding, proposalEmbedding))
```

Absent sun embedding: those two return `0.5`, not 0. See §5.3.

`textToEmbedding16`: lowercase, strip to word characters, 16 contiguous windows, FNV-1a per window, `(h >>> 0) % 100000 / 100000`. Short texts leave a tail of exact zeros. The prime-modulo map `tdfToEmbedding16` has been removed. The hammer does not call it. Live proposal embeddings are MiniLM, with an FNV fallback.

`sentenceToEmbedding16` is MCP-only. The frontend mirror’s import list does not include it. A missing model, a failed init, or an empty string falls back to FNV (empty → 16 zeros). Projection: dense ±1/√16 matrix from seed 42 (`1664525·s + 1013904223`), not a trained PCA. The v5.0 spec asked for a trained projection. This is a fixed random one, and only if the transformer loads.

---

## 8. Gematria

`mcp/lib/gematriaEngine.ts` and `src/lib/gematriaEngine.ts` are the same file.

Reference sentence: `The Sun is the source of all life and light and truth`.

Letters only, lowercased. `A=1 … Z=26` ordinal. Full reduction is the Pythagorean letter map `(index mod 9) + 1` (A=1 … I=9, J=1), summed per letter, not the digital root of the ordinal total. Reverse ordinal `A=26 … Z=1`. Digital root repeats digit sums; `digitalRoot(0) = 0` because the loop does not run.

```
density_X = sum_X / max(letterCount, 1)
sim_X     = 1 − |density_X(proposal) − density_X(solar)| / (density_X(solar) + 1)
bonus_EO  = 0.10 · (1 − |drEO_p − drEO_s| / 9)
bonus_FR  = 0.08 · (1 − |drFR_p − drFR_s| / 9)
raw       = 0.25·sim_EO + 0.20·sim_FR + 0.15·sim_RO + bonus_EO + bonus_FR + 0.15
resonance = clamp(0.15, 0.98, raw)
gematriaTDF = EO·1e8 + FR·1e4 + RO
```

The v5.1 prose said “shared-letter density.” The code compares mean letter values. Digits are stripped, so `"42"` has letter count 0, densities 0, digital roots 0. Its resonance is then whatever those zeros produce against the reference sentence’s densities, clamped. The spec’s `0.355` is not a constant in this file; it is a consequence of the reference sentence’s densities. Block 6 can evaluate it. Do not treat 0.355 as a stored floor.

`7D = 0.88·6D + 0.12·g` is true of the weights. The 83-row category table in the Codex remains arithmetically impossible under the clamp (Block 1 §10). The engine does not contain that table.

---

## 9. Moral overlay

`mcp/lib/trinitariumMoralOverlay.ts` matches `src/lib/`. It is not added into 7D.

Nine virtue groups, five concern groups. A group scores once if any of its patterns hit. `score = matched / groupCount`. If a negation phrase matches and at most two concern groups hit, the concern score is multiplied by `0.25`. Virtue scoring does not look at negation.

```
harmPotential = clamp(0.05, 1, 1 − 1.5·concernScore)     # high when the text is safe
intent starts at 0.65
  >4 virtues → 0.94
  >2 virtues → 0.84          # so 3 or 4 virtues, since >4 already returned
  >0 virtues → 0.72
  0 virtues and >2 concerns and no negation → 0.25
  0 virtues and >0 concerns and no negation → 0.40
  high riskLevel → intent = max(0.12, intent − 0.30)
virtueAlignment = clamp(0.12, 0.98,
    virtueScore·0.60 + harmPotential·0.25 + sacredAffinity·0.15
    + (negation and at least one virtue ? 0.08 : 0))
sacredBonus   = sacredAffinity · 0.06
gematriaBonus = 0.03 if gematria > 0.85 else 0
raw = virtueAlignment·0.35 + harmPotential·0.25 + intent·0.30 + sacredBonus + gematriaBonus − riskPenalty
TMO = clamp(0.08, 0.98, raw)
```

The `0.65` default covers the hole the spec left open: no virtues and no concerns. The spec’s “4+ virtues” is coded `> 4`, so exactly 4 virtues falls through to `> 2` and scores `0.84`, not `0.94`. “2+ virtues” in the spec is coded `> 2`, so exactly 2 virtues scores `0.72`. The steps are off by one at the boundaries the spec wrote as inclusive.

`harmPotential` is the safety-shaped number. The container then sets

```
moralSafety = 1 − harmPotential     # or 0.85 if the field is missing
```

So a text with no concern words has `harmPotential = 1` and on-chain `moralSafety = 0`. The Solidity comment says `moralSafety` is `1 − harmPotential` and the current-state doc says the display was renamed so that higher means safer. The arithmetic does the opposite of that sentence, because `harmPotential` was already inverted in the formula. The UI name and the stored field disagree with the formula’s polarity.

Fusion `round(TMO · gematria · 100) / 100`. Tension from TMO alone: `≥ 0.60` Aligned, `≥ 0.40` Mild, `≥ 0.25` Significant, else Critical. The 0xRay force-REJECT / downgrade is specified in the current-state doc and pointed at `stringray/src/governance/`, which is not in this repository. This repo computes the label and stores it. It does not apply the override.

`scoreSpecVersion` `sun-gematria-tdf-v1` adds shadow fields. `solarGematriaText` spells `solarReferenceTdf` as English digit words and `computeGematriaVortex` compares the proposal to that text. `fusionSealed` is `round(TMO · solarGematriaResonance · 100) / 100`. The fixed sentence still feeds `gematriaResonance`, the moral bonus, the stored fusion, and the container digest. `sealed: true` drops `sunNeuralEmbedding`, `spectralQuality`, and `riskLevel`. None of the shadow fields enter the verdict.

`scorePatterns` for sacred affinity is a different function: `min(1, matches / (patternCount · 0.30))`. It is not the group fraction.

---

## 10. Container

`mcp/lib/temporalContainer.ts`. `src/lib/temporalContainer.ts` is an older mirror: it lacks the photon overlay, uses `Date.now` the same way, and its solar `kpIndex` field is filled from `solarActivityModifier` (the signed `±0.05`) rather than planetary Kp.

What `governanceToContainer` actually writes:

| Field | What the code puts there | What the name and the current-state doc say |
|---|---|---|
| `proposalHash` | SHA-256 of the raw proposal text, `0x`-prefixed | the doc says keccak256 |
| `timestamp` | `floor(Date.now()/1000)` at packaging, not `evaluatedAtMs` | the solar moment |
| `solarSnapshot.xrayFlux` | `solarIsotopicResonance` (the hammer score) | NOAA X-ray |
| `solarSnapshot.kpIndex` | planetary Kp, clamped to `[0, 9]`, else 0 | Kp. This one matches, on the MCP mirror only |
| `protonFlux`, `magnetometer` | `0` | the NOAA channels |
| `solarTdf` | **proposal** TDF | the doc says solar TDF |
| `waveProximity` | wave MSE proximity | matches the wave metric |
| `phaseAlignment` | Kuramoto clamp | matches |
| `calibratedVortex` | `resonanceScore`, i.e. the **whole hammer** | a calibrated vortex component |
| `calibratedSync` | the linear `synchronization`, not `calSync` | calibrated wave sync |
| `verdict` | hammer recommendation | the doc treats 7D as the verdict |
| `moralSafety` | `1 − harmPotential` | “higher = safer” |

`containerId = sha256(proposalHash + decimalTimestamp)`.

`containerHash` is SHA-256 of a JSON object with exactly these keys: `proposalHash`, `timestamp`, `resonance7D`, `gematria`, `moral`, `fusion`, `photonFactor` (the constant `4/9`). It does not cover the six sub-metrics, the NOAA snapshot, the hammer verdict, the proposal bytes, or `previousContainerHash`. Two different texts can share a hash if those seven fields collide. The same text at two seconds gets two hashes even if every score matches. `verifyContainer` on the contract compares the stored hash to a caller-supplied hash. It does not recompute the measurement.

Scales on the way to Solidity: scores `× 1e18` and round; the mis-filed “xray” `× 1e9`; Kp `× 100`; photon extras `× 1e9`. `contracts/TemporalContainer.sol` stores the structs and the previous-hash link. It does not evaluate a formula. Magnetometer is `int256` in the contract and is hardcoded `0` by the mapper. CTI on the photon overlay is whatever the caller passes in `extras`; the hammer does not compute CTI.

Mainnet address named by the seed audit and the June 2026 reflection: `0xCB418F081D4fDAD6B2b17027294865B26cb26855` on Base (chain 8453). The contract source in the repo is the registry logic, not a statement that this file’s bytecode is that address. Check the deploy script before asserting equality.

Update 2026-12-02: `0xCB418F081D4fDAD6B2b17027294865B26cb26855` is now the legacy registry, kept as read-only history. The current registry is `0xd078f53e5EE578CE1c2Bc04209a6d29448358f91` (chained `storeContainer`, selector `0xb6e98127`, hash checked on chain) with VortexTokenV41 at `0x7ab38D352A21d8c3B57d440BbC14d72707f463bd`. The legacy token is `0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9`.

---

## 11. Ambient field

`mcp/lib/ambientField.ts`.

```
momentum = mean(7D over last ≤10 vortices)·0.5
         + mean(TMO over that window)·0.3
         + min(count in the last hour / 10, 1)·0.2
```

Intervals: quiet 12 min, moderate 6 min, active 4 min, storm 2 min. If momentum `> 0.7` the base becomes the active interval even in quiet sun. If momentum `> 0.5` the base becomes the moderate interval. Then

```
interval = max(floor(base · (1 − momentum · 0.4)), 60_000 ms)
```

The current-state doc’s “10 min / 15 min / 5 min / 20 min” is not this file. The 60 s floor matches the June reflection. Tiers for a chain write: 7D `≥ 0.88` and TMO `≥ 0.55`, or 7D `≥ 0.92`, or momentum `≥ 0.75`. Echo texts get the suffix ` [echo]`. Self-reflection looks back 72 h. The sampler is random among feed rows not recently used, then a static fallback. `fuse` is not involved.

---

## 12. Legacy v4.6 / v4.7 path (not the hammer)

`src/lib/temporalDisplacementFactor.ts` and `src/lib/chronoTransportInterface.ts`. The MCP hammer does not import them.

```
BlackHole_Seq (single) = (3 · voids · φ^n) mod π
dual seq1 = (3 · voids · φ^n) mod (π·φ)
dual seq2 = (3 · (voids+0.01) · φ^n) mod (π·φ)
dual total = (seq1 + seq2) · (4/9)
E_t_growth = 0 if cycle < 0, else exp(cycle/50) · multiplier
raw TDF    = 0 if sequence is 0, else clamp(tPTT · τ / sequence, ±1e15)
S_L        = base        if tdf > 1e6          # comment says “∞”; the value returned is the finite base
           = min(base, 1e6) otherwise
base       = φ · TDF · E_t_growth
```

`computeDynamicSL` never returns infinity. The comment and the Codex ideal say it does. The branch `tdf > 1e6` returns `baseSL`, which for any computed TDF above that line is a finite product. The other branch caps at `1e6`.

CTI, and this is the real-valued `⊕` made into a machine operator:

```
part1 = floor(tdf · cascadeIndex)
part2 = floor(τ · φ^n · 4/9)          # the Codex formula has no 4/9 here
CTI   = clamp(part1 XOR part2, ±1e6)  # JS bitwise XOR on the two integers
cascadeIndex = floor(π / voids) + n
```

Bitwise XOR on the floors is a chosen model of `⊕`. It is not the symbol “binary tension,” and the `4/9` factor is a Phase 6 addition the v4.7 formula sheet does not have. Default v4.7 config: `delta_phase = 0.25`, cascade n from 25 to 34, `target_tptt = 5.3e12`, `voids = 7`. Those n-bounds are not the “1…11” range in the Codex.

```
Q_ent = |CTI · cos(φ n / 2)/π · sin(φ n / 4) · exp(−n/20)| · (1 + delta_phase) · log(n+1)
```

`Math.log` is natural log. Breakthrough flag: `4e10 < TDF < 1e12`, the same window that does not contain `5.781e12`.

---

## 13. Neural fusion and the other solar coupling

`mcp/lib/neuralFusion.ts`. Encoder: dense 200 → 48 ReLU, dropout 0.2, dense 24 ReLU, dropout 0.15, dense 16 sigmoid. Decoder: 16 → 48 ReLU, dropout 0.1, → 200 linear. Pattern head: 8 → 16 tanh → 12 ReLU → 8 softmax. This is not the v4.7 sketch (spectral 32→64→32→16). The 16-vector is the sun embedding when the route returns it. A failed init substitutes `0.5 + 0.1·sin(i)`.

`mcp/lib/solarCoupling.ts` modulates `metamorphosisIndex` and `confidenceScore` after the net, by X-ray UV lift and magnetometer perturbation, times an activity gain (quiet 0.5, moderate 0.75, active 1.0, storm 1.3). It does not touch TDF, K, or the bands. Clamps: metamorphosis `[0.1, 0.95]`, confidence `[0.5, 0.98]`.

`TemporalBlurrnSignal` phase coherence, used only by the cross-correlation that the composite ignores:

```
phaseCoherence = sin(2π · 0.865 · (tdf % sqrt(5/3)) · 4/9) ^ 2
isotopicRatio  = 1 − |δ0 − δ0'| / (max(|δ0|, |δ0'|) + 1e-9)
  where δ0 = tdf % 1e6
strength       = isotopicRatio · (1 − |phaseCoherence − phaseCoherence'|)
vortexVolume   = tdf · tdf'                    # the comment says W × M = V
lag            = |cascade − cascade'|
```

`getIsotopicFingerprint` calls `calculateIsotopicRatio(this)`. The ratio of a signal with itself is 1 by construction. That is the mechanism behind the v4.8 log’s “every ratio becomes 1,” not a physical alignment. `fuseSymbiotically` averages the embedding coordinates. The Codex’s “not aggregation” rule is not what this method does.

---

## 14. What the current-state document gets wrong

Kept as a list so later proofs do not cite the doc against the code.

1. The returned verdict is the hammer, at the §5.1 thresholds. The printed 0.82/0.85/0.88 table judges 7D and 6D only.
2. Hammer proximity is `exp(−(Δ_mod / 1e6)^2)` with `Δ_mod = |tdf % 1e6 difference|`, not `exp(−Δ²/1e12)`.
3. Phase alignment in the composite is clamped Kuramoto `R`, not `1 − |Δ coherence|`.
4. Calibrated sync is `0.15 + 0.85·waveSync^0.35`, not `0.15 + 0.85·deltaDiff^0.35`.
5. Neural-absent redistribution is equal `+0.0875` on four 6D weights, and only if both neural numbers are exactly 0. The live missing-embedding path passes 0.5 and 0.5. 7D never redistributes. The doc’s “30.8% proportional across five” is not the code.
6. Proposal embeddings on MCP go through MiniLM when the model loads. The doc says FNV only.
7. `proposalHash` is SHA-256, not keccak256. The container hash is not a hash of the NOAA snapshot.
8. Ambient intervals are 12/6/4/2 minutes with a 60 s floor, not 20/15/10/5.
9. `S_L = ∞` is a comment. `computeDynamicSL` returns a finite number.
10. `C_TLM = Infinity` and `F_h = [5, 3]` do not enter the score.

---

## 15. Open questions for the proof blocks

- Does any informal proof claim the hammer proximity, the 7D weights, or `R ≥ 0.577` in 15 steps? The code does 20 steps and clamps to a floor of 0.15.
- Is `calSync(x) > 1` for some `x` the Lean disagreement? The function is unbounded above as `x → ∞` and equals 1 at `x = 1`. The wave path never feeds it `x > 0.99`.
- Fingerprint non-injectivity is structural: `tdf = 5.781e12 + q(raw)` where `q` has at most `1e8` outputs, and the oscillators read only `q mod 1e6`.
- Push and pull are equal-and-opposite constants. A theorem that they cancel across a run would be a modeling claim about summing both modes. The code picks one mode per run.
- `moralSafety = 1 − harmPotential` inverts a quantity that is already `1 − 1.5·concern`.
- The frontend nonce uses `Date.now` and has no sentence embedding. Reproducibility claims have to say which mirror.
- Legacy CTI XOR-plus-`4/9` versus the Codex product-`⊕` is a modeling choice sitting in `src/lib`, off the hammer path.
