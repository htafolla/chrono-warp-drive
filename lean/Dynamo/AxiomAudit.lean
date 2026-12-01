import Dynamo.HashChain
import Dynamo.Fingerprint
import Dynamo.Fnv
import Dynamo.Gematria
import Dynamo.Weights
import Dynamo.BlackHole
import Dynamo.Kuramoto
import Dynamo.Calibration
import Dynamo.CodexClaims
import Dynamo.ExpertProposals
import Dynamo.DerivedTimestamp
import Lean

open Lean Elab Command

/-!
Fail the build if any declaration under the `Dynamo` namespace depends on an
axiom other than the standard three. This rejects `sorry` (`sorryAx`) and
`native_decide` (`Lean.ofReduceBool`).
-/

elab "dynamo_axiom_audit" : command => do
  let env ← getEnv
  let allowed := [`propext, `Classical.choice, `Quot.sound]
  for (n, ci) in env.constants.map₁.toList ++ env.constants.map₂.toList do
    if n.getRoot == `Dynamo then
      match ci with
      | .thmInfo _ | .defnInfo _ =>
          let axs ← collectAxioms n
          for ax in axs do
            if !allowed.contains ax then
              logError m!"{n} depends on axiom {ax}"
      | _ => pure ()

dynamo_axiom_audit
