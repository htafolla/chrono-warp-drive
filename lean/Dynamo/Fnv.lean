import Mathlib.Algebra.Order.Field.Basic
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Linarith

/-!
FNV-1a parameter derivation for the proposal fingerprint.

Mirrors `fnvHash` and `deriveProposalCodexParams` in
`src/lib/solarGovernanceIntegration.ts`.

`Math.imul` and `^=` are 32-bit two's-complement operations. `BitVec 32`
is that arithmetic. `Math.abs` of the final int32 is `Int.natAbs` of the
signed interpretation, which is also correct for `-2^31`.
-/

namespace Dynamo.Fnv

def fnvPrime : BitVec 32 := 16777619

def fnvOffset : BitVec 32 := 2166136261

/-- `fnvHash`. `bytes` are UTF-16 code units, matching `charCodeAt`. -/
def fnv1a (bytes : List Nat) : BitVec 32 :=
  bytes.foldl (fun h c => (h ^^^ BitVec.ofNat 32 c) * fnvPrime) fnvOffset

/-- `Math.abs` of the int32 state. -/
def jsAbs (h : BitVec 32) : Nat :=
  h.toInt.natAbs

/-- `bhs_n = 2 + (hashVal % 4)` in `deriveProposalCodexParams`. -/
def proposalBhsN (hashVal : Nat) : Nat :=
  2 + hashVal % 4

theorem proposalBhsN_bounds (hashVal : Nat) :
    2 ≤ proposalBhsN hashVal ∧ proposalBhsN hashVal ≤ 5 := by
  unfold proposalBhsN
  have hmod : hashVal % 4 < 4 := Nat.mod_lt _ (by decide)
  omega

/-- `P_s = 0.1 + (hashVal % 100000) / 100000`. -/
def proposalPs (hashVal : Nat) : Rat :=
  1 / 10 + ((hashVal % 100000 : Nat) : Rat) / 100000

theorem proposalPs_bounds (hashVal : Nat) :
    1 / 10 ≤ proposalPs hashVal ∧ proposalPs hashVal < 1 / 10 + 1 := by
  unfold proposalPs
  have hmod : hashVal % 100000 < 100000 := Nat.mod_lt _ (by decide)
  constructor
  · have : (0 : Rat) ≤ ((hashVal % 100000 : Nat) : Rat) / 100000 := by
      exact div_nonneg (Nat.cast_nonneg _) (by norm_num)
    linarith
  · have hlt : ((hashVal % 100000 : Nat) : Rat) < 100000 := by
      exact_mod_cast hmod
    have : ((hashVal % 100000 : Nat) : Rat) / 100000 < 1 := by
      rw [div_lt_one (by norm_num)]
      exact hlt
    linarith

/-- `T_c = 0.5 + wordCount/50 + (uniqueChars / max(totalChars, 1)) * 0.5`. -/
def proposalTc (wordCount uniqueChars totalChars : Nat) : Rat :=
  1 / 2 + (wordCount : Rat) / 50 +
    ((uniqueChars : Rat) / max (totalChars : Rat) 1) * (1 / 2)

theorem proposalTc_lower (wordCount uniqueChars totalChars : Nat) :
    1 / 2 ≤ proposalTc wordCount uniqueChars totalChars := by
  unfold proposalTc
  have hword : (0 : Rat) ≤ (wordCount : Rat) / 50 :=
    div_nonneg (Nat.cast_nonneg _) (by norm_num)
  have hden : (0 : Rat) < max (totalChars : Rat) 1 := by
    by_cases h : (totalChars : Rat) ≤ 1
    · rw [max_eq_right h]
      norm_num
    · rw [max_eq_left (le_of_not_ge h)]
      have : (1 : Rat) < (totalChars : Rat) := lt_of_not_ge h
      linarith
  have huniq : (0 : Rat) ≤ (uniqueChars : Rat) / max (totalChars : Rat) 1 :=
    div_nonneg (Nat.cast_nonneg _) (le_of_lt hden)
  have hterm : (0 : Rat) ≤ ((uniqueChars : Rat) / max (totalChars : Rat) 1) * (1 / 2) :=
    mul_nonneg huniq (by norm_num)
  linarith

/-- `delta_t = 1 + activityOrdinal * 2`. Quiet, moderate, active, storm are
    ordinals 0, 1, 2, 3 in `ACTIVITY_ORDINAL`. -/
def deltaT (activityOrdinal : Nat) : Rat :=
  1 + (activityOrdinal : Rat) * 2

theorem deltaT_lower (k : Nat) : 1 ≤ deltaT k := by
  unfold deltaT
  have : (0 : Rat) ≤ (k : Rat) * 2 := mul_nonneg (Nat.cast_nonneg _) (by norm_num)
  linarith

/-- `voids` is the constant 7 for a proposal. -/
def proposalVoids : Nat := 7

/-! ### The proposal parameters are not a function of the text alone

`deriveProposalCodexParams` sets

```typescript
const temporalNonce = Math.floor(Date.now() / 1000) ^ Math.floor((solarData.xray?.long ?? 0) * 1e6)
const hashVal = fnvHash(combined + String(temporalNonce))
```

The bytes below are the code units of `"ab" + "0"` and `"ab" + "1"`, the shape
of `combined + String(temporalNonce)` for two nonces. They were checked against
`Math.imul` in Node. `computeFullTDF` itself is a pure function of its
parameters (`fingerprint_congr`); this derivation is not a pure function of
the proposal text. -/

theorem nonce_changes_bhsN :
    proposalBhsN (jsAbs (fnv1a [97, 98, 48])) ≠
    proposalBhsN (jsAbs (fnv1a [97, 98, 49])) := by
  decide

theorem nonce_zero_bhsN :
    proposalBhsN (jsAbs (fnv1a [97, 98, 48])) = 4 := by
  decide

theorem nonce_one_bhsN :
    proposalBhsN (jsAbs (fnv1a [97, 98, 49])) = 3 := by
  decide

/-- Same text, two nonces, two different `P_s` numerators. -/
theorem nonce_changes_ps_residue :
    jsAbs (fnv1a [97, 98, 48]) % 100000 ≠ jsAbs (fnv1a [97, 98, 49]) % 100000 := by
  decide

end Dynamo.Fnv
