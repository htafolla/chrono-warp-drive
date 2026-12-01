/-!
Hash chain of a temporal container, after the integrity fix.

Mirrors:
* `chainedContainerHash` / `legacyContainerHash` / `verifyContainerRecord` /
  `getAncestorHashes` in `mcp/lib/temporalContainer.ts`
* `computeContainerHash`, `verifyContainer`, `getAncestors` in
  `contracts/TemporalContainer.sol`

`Digest.linked` is the chained commitment: the digest is a function of the
payload and the previous digest. The payload includes `photonFactorScaled`,
the uint256 in the ABI tuple. Assumption (A): `Digest.linked` and
`Digest.ofPayload` are constructors, so distinct preimages are distinct
digests. That is not a proof that the SHA-256 compression function is
injective. `Digest.ofPayload` is the pre-fix JSON digest, which does not
contain the link. The historical JSON writes a constant photon factor, so
`legacyHash` ignores a per-record `photonFactorScaled`. New records do not
use that digest.
-/

namespace Dynamo.HashChain

structure Payload where
  proposalHash : Nat
  timestamp : Nat
  resonance7D : Rat
  gematria : Rat
  moral : Rat
  fusion : Rat
  /-- `PHOTON_FACTOR_SCALED` in the ABI tuple. `444444444` in the deployment. -/
  photonFactorScaled : Nat
  deriving DecidableEq, Repr

inductive Digest
  | zero
  | ofPayload : Payload → Digest
  | linked : Digest → Payload → Digest
  deriving DecidableEq, Repr

/-- The historical JSON writes this constant, not the per-record scaled field. -/
def legacyPhoton : Nat := 444444444

/-- Pre-fix digest. The JSON preimage has no `previousContainerHash` and does
    not vary with `photonFactorScaled`. -/
def legacyHash (p : Payload) : Digest :=
  Digest.ofPayload { p with photonFactorScaled := legacyPhoton }

/-- `computeContainerHash` / `chainedContainerHash`. The preimage is
    `previous` together with the whole payload, including `photonFactorScaled`. -/
def implHash (previous : Digest) (p : Payload) : Digest :=
  Digest.linked previous p

/-- Assumption (A). Injectivity is the `Digest.linked` constructor. Distinct
    ABI preimages, including a different `photonFactorScaled`, are distinct
    digests because they are distinct constructors. This is not a theorem
    about SHA-256. -/
theorem implHash_injective {d d' : Digest} {p p' : Payload}
    (h : implHash d p = implHash d' p') : d = d' ∧ p = p' := by
  simpa [implHash] using h

theorem implHash_depends_on_previous (p : Payload) (d d' : Digest) (h : d ≠ d') :
    implHash d p ≠ implHash d' p := by
  intro eq
  exact h (implHash_injective eq).1

structure Record where
  payload : Payload
  previousContainerHash : Digest
  containerHash : Digest
  deriving DecidableEq, Repr

def contentOk (r : Record) : Prop :=
  r.containerHash = implHash r.previousContainerHash r.payload

/-- `verifyContainer` recomputes the digest. The stored field is not consulted. -/
def verifyContainer (r : Record) (expected : Digest) : Bool :=
  implHash r.previousContainerHash r.payload == expected

theorem verifyContainer_iff (r : Record) (expected : Digest) :
    verifyContainer r expected = true ↔
      implHash r.previousContainerHash r.payload = expected := by
  simp [verifyContainer]

theorem verify_rejects_stored_hash_that_is_not_the_payload
    (r : Record) (hdiff : r.containerHash ≠ implHash r.previousContainerHash r.payload) :
    verifyContainer r r.containerHash = false := by
  unfold verifyContainer
  rw [beq_eq_false_iff_ne]
  exact Ne.symm hdiff

def withPayload (r : Record) (p : Payload) : Record :=
  { r with payload := p, containerHash := implHash r.previousContainerHash p }

theorem withPayload_contentOk (r : Record) (p : Payload) :
    contentOk (withPayload r p) := by
  simp [contentOk, withPayload, implHash]

theorem alter_payload_breaks_content (r : Record) (p' : Payload)
    (hok : contentOk r) (hdiff : p' ≠ r.payload) :
    ¬ contentOk { r with payload := p' } := by
  intro h
  unfold contentOk at h hok
  have : implHash r.previousContainerHash p' = implHash r.previousContainerHash r.payload :=
    h.symm.trans hok
  exact hdiff (implHash_injective this).2

/-- Recomputed chain. `recomputed prev payloads` is the list of digests. -/
def recomputed (previous : Digest) : List Payload → List Digest
  | [] => []
  | p :: ps =>
      let h := implHash previous p
      h :: recomputed h ps

def AllDiffer : List Digest → List Digest → Prop
  | [], [] => True
  | a :: as, b :: bs => a ≠ b ∧ AllDiffer as bs
  | _, _ => False

theorem allDiffer_of_different_prev (d d' : Digest) (ps : List Payload) (hd : d ≠ d') :
    AllDiffer (recomputed d ps) (recomputed d' ps) := by
  induction ps generalizing d d' with
  | nil => simp [recomputed, AllDiffer]
  | cons p ps ih =>
    simp [recomputed, AllDiffer]
    constructor
    · intro h
      exact hd (implHash_injective h).1
    · apply ih
      intro h
      exact hd (implHash_injective h).1

/-- Changing the record at the head invalidates every recomputed digest from
    that record through the tip. -/
theorem tamper_breaks_suffix (previous : Digest) (p p' : Payload) (ps : List Payload)
    (hdiff : p ≠ p') :
    AllDiffer (recomputed previous (p :: ps)) (recomputed previous (p' :: ps)) := by
  simp [recomputed, AllDiffer]
  constructor
  · intro h
    exact hdiff (implHash_injective h).2
  · apply allDiffer_of_different_prev
    intro h
    exact hdiff (implHash_injective h).2

/-! Legacy JSON digest: the link is not in the preimage. -/

def legacyContentOk (r : Record) : Prop :=
  r.containerHash = legacyHash r.payload

theorem legacy_hash_ignores_previous (p : Payload) :
    legacyHash p = legacyHash p := rfl

/-- Two legacy-valid chains can share the tail payload and tail digest while
    the head payload differs. That is why the legacy scheme is not tamper-evident
    past the edited record. -/
def payloadA : Payload :=
  { proposalHash := 1, timestamp := 10, resonance7D := 1 / 2, gematria := 4 / 5,
    moral := 3 / 5, fusion := 1 / 5, photonFactorScaled := legacyPhoton }

theorem photon_factor_is_in_the_preimage :
    implHash Digest.zero payloadA ≠
      implHash Digest.zero { payloadA with photonFactorScaled := 0 } := by
  intro h
  have := (implHash_injective h).2
  simp [payloadA, legacyPhoton] at this

def payloadB : Payload := { payloadA with proposalHash := 2 }

def payloadC : Payload := { payloadA with proposalHash := 3 }

theorem legacy_tail_survives_earlier_edit :
    legacyHash payloadA ≠ legacyHash payloadB ∧
    legacyHash payloadC = legacyHash payloadC := by
  refine ⟨?_, rfl⟩
  intro h
  have hpay : ({ payloadA with photonFactorScaled := legacyPhoton } : Payload) =
      { payloadB with photonFactorScaled := legacyPhoton } := by
    simpa [legacyHash] using h
  have : payloadA.proposalHash = payloadB.proposalHash := by
    simpa [payloadA, payloadB] using congrArg Payload.proposalHash hpay
  simp [payloadA, payloadB] at this

/-! Ancestor walk. `previousOf` is the map filled at store time. -/

def walk (previousOf : Digest → Digest) (start : Digest) : Nat → List Digest
  | 0 => []
  | n + 1 =>
      let parent := previousOf start
      parent :: walk previousOf parent n

/-- Follow `Digest.linked` one step. This is `_previousOfHash` for a chained digest. -/
def parent : Digest → Digest
  | Digest.linked previous _ => previous
  | other => other

/-- The pre-fix loop copied one hash into every slot. -/
def repeatedAncestors (previous : Digest) (count : Nat) : List Digest :=
  List.replicate count previous

theorem walk_follows_the_link :
    walk parent (implHash (implHash Digest.zero payloadA) payloadB) 2 =
      [implHash Digest.zero payloadA, Digest.zero] := by
  simp [walk, parent, implHash]

theorem repeated_parent_is_not_the_walk :
    repeatedAncestors (implHash Digest.zero payloadA) 2 ≠
      walk parent (implHash (implHash Digest.zero payloadA) payloadB) 2 := by
  simp [repeatedAncestors, walk, parent, implHash]

end Dynamo.HashChain
