# Attribution: Sutherland ports

`schoenfeld-v437.patch` and `schoenfeld-v433.patch` are modifications of
**AndrewVSutherland/schoenfeld-rh-lean** at commit `0e52d7b1`
("Schoenfeld's bound for psi is equivalent to the Riemann hypothesis (Lean v4.35.0)").

That project is licensed under the **Apache License, Version 2.0**. Copies of its `LICENSE`, `NOTICE` and `THIRD_PARTY.md` are included unchanged in this folder. Any fork or checkout the patches are applied to must keep them. The patches themselves do not change LICENSE, NOTICE or THIRD_PARTY.

Modifications (Lookout, Dec 14, 2026), summarised from KT section 5c:
- **v4.37.0-rc1 port:** toolchain and Mathlib rev bumped, `packagesDir` added, manifest updated, 3 API fixes (Pow/Deriv.lean x2, ExpPoly/Growth.lean), and vendored PNT declarations renamed with a `_pnt` suffix to avoid clashes with TauCeti.
- **v4.33.1 backport:** toolchain and Mathlib rev changed, `packagesDir` added, manifest replaced, two module-path changes, and a new `PrimeNumberTheoremAnd/Compat.lean` with compatibility lemmas.
- Lookout reported that no theorem statement changed in either port.

Vendored third-party code inside Sutherland's repo (see THIRD_PARTY.md):
- `PrimeNumberTheoremAnd/` from AlexKontorovich/PrimeNumberTheoremAnd @ `a4fb6989`, Apache-2.0
- `SchoenfeldRH/Converse/PsiBigO.lean` from AIOvernight/rh-prime-error @ `c55887da`, Apache-2.0

---

## NOTICE (verbatim)

Schoenfeld's bound for psi is equivalent to the Riemann hypothesis (Lean 4)
Copyright 2026 Andrew V. Sutherland

Licensed under the Apache License, Version 2.0 (see LICENSE).

This repository includes files from other projects, each under the Apache License, Version 2.0,
with their original copyright headers:

  PrimeNumberTheoremAnd/   from https://github.com/AlexKontorovich/PrimeNumberTheoremAnd
                           (commit a4fb6989b07e9c76b511807ae93e33e25b820e9b), unmodified
  SchoenfeldRH/Converse/PsiBigO.lean
                           from https://github.com/AIOvernight/rh-prime-error
                           (commit c55887da891944dc9f9cc42de53b2216744e746b, file RHPrimeError/Converse.lean),
                           with a provenance comment prepended

See THIRD_PARTY.md for details.

---

## THIRD_PARTY.md (verbatim)

# Third-party code in this repository

| Path | Source | Licence | Changes |
|---|---|---|---|
| `PrimeNumberTheoremAnd/**/*.lean` (62 modules) | https://github.com/AlexKontorovich/PrimeNumberTheoremAnd @ `a4fb6989b07e9c76b511807ae93e33e25b820e9b` | Apache-2.0 (`PrimeNumberTheoremAnd/LICENSE`, copied from upstream) | none: byte-identical, hashes in `PrimeNumberTheoremAnd/UPSTREAM.md` |
| `SchoenfeldRH/Converse/PsiBigO.lean` | https://github.com/AIOvernight/rh-prime-error @ `c55887da891944dc9f9cc42de53b2216744e746b`, file `RHPrimeError/Converse.lean` | Apache-2.0 (`SchoenfeldRH/Converse/LICENSE`, copied from upstream) | an 11-line provenance comment was prepended; the rest is byte-identical (`tail -n +12 SchoenfeldRH/Converse/PsiBigO.lean` equals the original file) |

The copyright and licence headers of these files are unchanged. `PrimeNumberTheoremAnd/UPSTREAM.md` was written for
this repository; it is not an upstream file.

Lake dependency (not in this repository): Mathlib at commit `56a005855ea17e0b0958f73ec801ae140b0a1679` (tag `v4.35.0`)
and its dependencies, as pinned in `lake-manifest.json`.

Everything else in this repository was written for this project and is released under the Apache License 2.0
(`LICENSE`, `NOTICE`).
See README.md, "Provenance", for how it was written.

This repository contains no file from https://github.com/senamakel/erdos-985 (no licence) or
https://github.com/senamakel/schoenfeld-rh (GPL-3.0). The 16 theorem statements and the definition that an earlier
version of this project shared with erdos-985 have been removed; see README.md, "Provenance".
