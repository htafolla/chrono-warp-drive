/-!
Hash-chain model of the temporal container.

Mirrors:
* `governanceToContainer` in `src/lib/temporalContainer.ts`
  (the SHA-256 preimage is the JSON of the payload fields below; `previousContainerHash`
  is stored beside that digest and is not inside it)
* `storeContainer`, `verifyContainer`, and `getAncestors` in
  `contracts/TemporalContainer.sol`

SHA-256 is not formalized. Digests are a free inductive type, so the hash is
injective by construction. That is the idealization of collision resistance used
below. A real SHA-256 collision would be an assumption failure of this model.
-/

namespace Dynamo.HashChain

/-- Fields passed to `JSON.stringify` inside `governanceToContainer`. -/
structure Payload where
  proposalHash : Nat
  timestamp : Nat
  resonance7D : Rat
  gematria : Rat
  moral : Rat
  fusion : Rat
  deriving DecidableEq, Repr

/-- Perfect hash of a container.
    `zero` is the 32-byte zero digest used as the chain origin
    (`latestContainerHash` before the first `storeContainer`, and the
    `0x` + 64 zeros fallback in `governanceToContainer`).
    `ofPayload` is the implementation digest: a function of the payload alone.
    `linked` is the digest of a chain that *does* commit to its predecessor.
    The implementation does not compute `linked`; it is the specification used
    to state the property the code does not have. -/
inductive Digest
  | zero
  | ofPayload : Payload → Digest
  | linked : Digest → Payload → Digest
  deriving DecidableEq, Repr

/-- `containerHash` in `governanceToContainer`: SHA-256 of the payload JSON. -/
def implHash (p : Payload) : Digest :=
  Digest.ofPayload p

theorem implHash_injective {p p' : Payload} (h : implHash p = implHash p') : p = p' := by
  simpa [implHash] using h

/-- `previousContainerHash` is not an input of `implHash`. -/
theorem implHash_independent_of_link (p : Payload) (_d₁ _d₂ : Digest) :
    implHash p = Digest.ofPayload p := rfl

structure Record where
  payload : Payload
  previousContainerHash : Digest
  containerHash : Digest
  deriving DecidableEq, Repr

/-- Recomputed content check: stored digest equals the hash of the payload. -/
def contentOk (r : Record) : Prop :=
  r.containerHash = implHash r.payload

/-- Link check: this record's pointer equals the previous record's stored digest. -/
def linkOk (prev curr : Record) : Prop :=
  curr.previousContainerHash = prev.containerHash

/-- Replace the payload and recompute the implementation digest, leaving the
    stored previous-pointer untouched. -/
def withPayload (r : Record) (p : Payload) : Record :=
  { r with payload := p, containerHash := implHash p }

theorem withPayload_contentOk (r : Record) (p : Payload) : contentOk (withPayload r p) := by
  simp [contentOk, withPayload, implHash]

/-- Changing the payload changes the implementation digest, so a record that
    keeps its old stored digest no longer passes the content check. -/
theorem alter_payload_breaks_content (r : Record) (p' : Payload)
    (hok : contentOk r) (hdiff : p' ≠ r.payload) :
    ¬ contentOk { r with payload := p' } := by
  intro h
  unfold contentOk at h hok
  exact hdiff (implHash_injective (h.symm.trans hok))

/-- Recomputing the digest after a real payload change breaks the next link.
    The successor still points at the old digest. -/
theorem retarget_breaks_next_link (r s : Record) (p' : Payload)
    (hok : contentOk r) (hdiff : p' ≠ r.payload)
    (hlink : linkOk r s) :
    ¬ linkOk (withPayload r p') s := by
  intro h
  unfold linkOk withPayload at h
  unfold linkOk at hlink
  have hhash : implHash p' = r.containerHash := h.symm.trans hlink
  rw [hok] at hhash
  exact hdiff (implHash_injective hhash)

/-! ### Chain well-formedness (implementation) -/

/-- Links from a record back to the zero genesis, as `storeContainer` writes them:
    the first record points at zero, and each later record points at the previous
    record's stored `containerHash`. -/
inductive SuffixLinks : Record → List Record → Prop where
  | nil (prev : Record) : SuffixLinks prev []
  | cons (prev r : Record) (rs : List Record)
      (h : r.previousContainerHash = prev.containerHash)
      (t : SuffixLinks r rs) : SuffixLinks prev (r :: rs)

inductive ValidPrefix : List Record → Prop where
  | nil : ValidPrefix []
  | cons (r : Record) (rs : List Record)
      (h0 : r.previousContainerHash = Digest.zero)
      (hs : SuffixLinks r rs) : ValidPrefix (r :: rs)

def ValidChain (rs : List Record) : Prop :=
  ValidPrefix rs ∧ ∀ r ∈ rs, contentOk r

/-! Concrete payloads. `proposalHash` stands in for the SHA-256 of the proposal text. -/

def payloadA : Payload :=
  { proposalHash := 1, timestamp := 10, resonance7D := 1 / 2, gematria := 4 / 5,
    moral := 3 / 5, fusion := 1 / 5 }

def payloadB : Payload :=
  { payloadA with proposalHash := 2 }

def payloadC : Payload :=
  { payloadA with proposalHash := 3 }

def recA : Record :=
  { payload := payloadA, previousContainerHash := Digest.zero, containerHash := implHash payloadA }

def recC : Record :=
  { payload := payloadC, previousContainerHash := implHash payloadA,
    containerHash := implHash payloadC }

def recB : Record :=
  { payload := payloadB, previousContainerHash := Digest.zero, containerHash := implHash payloadB }

/-- Same payload and content digest as `recC`, but linked to `recB` instead of `recA`. -/
def recC' : Record :=
  { payload := payloadC, previousContainerHash := implHash payloadB,
    containerHash := implHash payloadC }

theorem valid_ac : ValidChain [recA, recC] := by
  refine ⟨?_, ?_⟩
  · exact ValidPrefix.cons recA [recC] rfl
      (SuffixLinks.cons recA recC [] rfl (SuffixLinks.nil recC))
  · intro r hr
    simp [List.mem_cons] at hr
    rcases hr with rfl | rfl <;> rfl

theorem valid_bc : ValidChain [recB, recC'] := by
  refine ⟨?_, ?_⟩
  · exact ValidPrefix.cons recB [recC'] rfl
      (SuffixLinks.cons recB recC' [] rfl (SuffixLinks.nil recC'))
  · intro r hr
    simp [List.mem_cons] at hr
    rcases hr with rfl | rfl <;> rfl

/-- Finding: altering record 0 and repairing its own content hash does not
    change the content hash of record 1. Both chains are valid. The second
    record's payload and `containerHash` agree; only its pointer moved.
    So content verification of the tail still succeeds. This is because
    `implHash` does not commit to `previousContainerHash`. -/
theorem tail_content_independent_of_earlier_payload :
    recA.payload ≠ recB.payload ∧
    recC.payload = recC'.payload ∧
    recC.containerHash = recC'.containerHash ∧
    contentOk recC ∧ contentOk recC' ∧
    ValidChain [recA, recC] ∧ ValidChain [recB, recC'] := by
  refine ⟨?_, rfl, rfl, rfl, rfl, valid_ac, valid_bc⟩
  simp [recA, recB, payloadA, payloadB]

/-! ### Specification chain: the digest commits to the predecessor

This is not what `governanceToContainer` computes. It is the hash chain for
which "altering a record breaks every recomputed digest from that point on"
is true, and it is proved here so the gap is precise. -/

/-- `specHash prev payload` commits to both. -/
def specHash (prev : Digest) (p : Payload) : Digest :=
  Digest.linked prev p

theorem specHash_injective {d d' : Digest} {p p' : Payload}
    (h : specHash d p = specHash d' p') : d = d' ∧ p = p' := by
  simpa [specHash] using h

def recomputed (prev : Digest) : List Payload → List Digest
  | [] => []
  | p :: ps =>
      let h := specHash prev p
      h :: recomputed h ps

/-- Every corresponding digest differs. -/
def AllDiffer : List Digest → List Digest → Prop
  | [], [] => True
  | a :: as, b :: bs => a ≠ b ∧ AllDiffer as bs
  | _, _ => False

theorem recomputed_length (prev : Digest) (ps : List Payload) :
    (recomputed prev ps).length = ps.length := by
  induction ps generalizing prev with
  | nil => rfl
  | cons p ps ih =>
    simp [recomputed, ih]

theorem allDiffer_of_different_prev (d d' : Digest) (ps : List Payload) (hd : d ≠ d') :
    AllDiffer (recomputed d ps) (recomputed d' ps) := by
  induction ps generalizing d d' with
  | nil => simp [recomputed, AllDiffer]
  | cons p ps ih =>
    simp [recomputed, AllDiffer]
    constructor
    · intro h
      exact hd (specHash_injective h).1
    · apply ih
      intro h
      exact hd (specHash_injective h).1

/-- Altering the head payload makes every recomputed digest from that record
    through the end of the chain differ. With an injective hash, the change
    cannot die out. -/
theorem tamper_breaks_suffix (prev : Digest) (p p' : Payload) (ps : List Payload)
    (hdiff : p ≠ p') :
    AllDiffer (recomputed prev (p :: ps)) (recomputed prev (p' :: ps)) := by
  simp [recomputed, AllDiffer]
  constructor
  · intro h
    exact hdiff (specHash_injective h).2
  · apply allDiffer_of_different_prev
    intro h
    exact hdiff (specHash_injective h).2

/-! ### `verifyContainer` does not recompute a digest -/

/-- `TemporalContainerRegistry.verifyContainer`: compare the stored
    `containerHash` with a caller-supplied expected digest. The payload is
    not an argument. -/
def verifyContainer (stored expected : Digest) : Bool :=
  stored == expected

theorem verifyContainer_iff (stored expected : Digest) :
    verifyContainer stored expected = true ↔ stored = expected := by
  simp [verifyContainer]

/-- A payload substitution that leaves the stored digest in place still
    verifies against that digest. The function never looks at the payload. -/
theorem verify_ignores_payload (stored : Digest) (_p _p' : Payload) :
    verifyContainer stored stored = true := by
  simp [verifyContainer]

theorem verify_rejects_mismatch {stored expected : Digest} (h : stored ≠ expected) :
    verifyContainer stored expected = false := by
  simpa [verifyContainer] using h

/-! ### `storeContainer` really does link the pointers

The contract sets `previousContainerHash = latestContainerHash` and then
advances the tip to the new `containerHash`. The pointer chain is a real
linked list. It is just not covered by the content hash. -/

structure StoredLink where
  containerHash : Digest
  previousContainerHash : Digest
  deriving DecidableEq, Repr

/-- The two assignments at the end of `storeContainer`. -/
def storeContainer (latest newHash : Digest) : StoredLink × Digest :=
  ({ containerHash := newHash, previousContainerHash := latest }, newHash)

theorem store_sets_previous (latest newHash : Digest) :
    (storeContainer latest newHash).1.previousContainerHash = latest := rfl

theorem store_advances_tip (latest newHash : Digest) :
    (storeContainer latest newHash).2 = newHash := rfl

/-! ### `getAncestors` does not walk

```solidity
bytes32 current = _containers[_containerId].previousContainerHash;
for (uint256 i = 0; i < _count; i++) {
    ancestors[i] = current;
    if (current == bytes32(0)) break;
}
```

`current` is never replaced by that ancestor's own `previousContainerHash`. -/

def getAncestors (previous : Digest) (count : Nat) : List Digest :=
  List.replicate count previous

/-- The walk `getAncestors` was commented as doing. -/
def trueAncestors (prevOf : Digest → Digest) (start : Digest) : Nat → List Digest
  | 0 => []
  | n + 1 =>
      let p := prevOf start
      p :: trueAncestors prevOf p n

def stepPrev : Digest → Digest
  | Digest.linked d _ => d
  | _ => Digest.zero

def p0 : Payload := payloadA
def p1 : Payload := payloadB
def p2 : Payload := payloadC

def h0 : Digest := specHash Digest.zero p0
def h1 : Digest := specHash h0 p1
def h2 : Digest := specHash h1 p2

theorem getAncestors_is_constant (previous : Digest) (count : Nat) :
    getAncestors previous count = List.replicate count previous := rfl

theorem ancestors_bug :
    getAncestors h1 2 = [h1, h1] ∧
    trueAncestors stepPrev h2 2 = [h1, h0] ∧
    getAncestors h1 2 ≠ trueAncestors stepPrev h2 2 := by
  refine ⟨?_, ?_, ?_⟩
  · rfl
  · rfl
  · intro h
    have heq : [h1, h1] = [h1, h0] := h
    injection heq with _ htail
    injection htail with h01
    cases (specHash_injective h01).1

end Dynamo.HashChain
