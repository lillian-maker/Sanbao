# Generation remint: attestation generation rebind + in-place repair (ADR-0518 follow-up)

## Problem

Packaged acceptance of the ADR-0518 remint (dmg08 root) exposed a third defect in the same
chain: the remint `cp` clone carried `runtime-artifact-attestation.json` verbatim, but that
file's `generation` field binds the generation name it was minted for. The reminted
generation therefore failed `verifyRuntimeArtifactAttestation` with
`generation-binding-mismatch` on every runtime-inventory read — the same dead-end the
remint was built to remove, one layer deeper. Named runtime refusal observed:
`artifact-attestation-invalid` inside the projection provider, collapsing session send to
`protected-effect-unavailable`.

Two populations needed an answer:

1. **New remints** must write an attestation bound to the new generation name.
2. **Already-placed buggy generations** (any root that saved an MCP row under the pre-fix
   build, including the dmg08 acceptance root) occupy the deterministic remint name with a
   seal-valid context but a stale attestation — replay and boot both have to heal them or
   those installs stay broken forever.

## Decision

1. `runtime-artifact-attestation.ts` exports `writeRuntimeArtifactAttestation`: the same
   canonical body + 0600 seal write as `createRuntimeArtifactAttestation`, minus the
   artifact-tree scan. `create…` now delegates to it after `inspectInstalledArtifactSetOnce`,
   so there is still exactly one writer.
2. `prepareGenerationRemint` reads all three digest fields from the source attestation
   (`artifactSetDigest`, `installerMetadataDigest`, `ownedProfileDigest` — format-checked,
   `sha256:<64hex>`), then after the clone+mint writes a FRESH attestation for the new
   generation name. The three digests carry over: the tree is a byte-copy the source receipt
   already sealed, `ownedProfileDigest` only covers plan-copied files the remint does not
   change, and `verifyRuntimeArtifactAttestation` re-observes the tree and fails closed on
   any drift — carrying claims is not carrying trust.
3. `runtime-artifact-attestation.json` joins `REMINT_OWNED_PATHS`, so the reseal replaces
   its receipt row instead of carrying the source row verbatim.
4. `ensureGenerationPairing` gains a repair pass: remint + in-sync now also compares the
   attestation's declared `generation` field against the active generation (one small file
   read, no tree scan). On mismatch — provable only because the remint-context seal already
   vouches for provenance — `resealGenerationAttestation` rewrites the attestation, reseals
   the receipt, and flips the pointer (`repaired` outcome). The same repair runs inside
   `prepareGenerationRemint`'s `alreadyPlaced` replay branch, so a staged-but-broken
   occupant heals instead of conflicting. Plain generations get no repair: no provenance
   proof, honest refusal stands.

## Alternatives considered

- **Regenerate the attestation by re-scanning the artifact tree** (`createRuntimeArtifactAttestation`
  on the clone): rejected — ~38k-file pnpm tree scan per MCP save, and it would re-derive
  identical digests the source receipt already sealed. The verify path re-observes anyway.
- **New generation name for repaired remints** (e.g. `remint-…-r2`): rejected — breaks the
  deterministic-name idempotence that makes replay safe, and the context seal already proves
  the occupant is ours to fix.
- **Repair plain generations too**: rejected — without a remint-context seal there is no
  provenance proof that the generation is a remint product; mutating a shipped-template
  receipt in place would weaken the immutability story for zero observed need.
- **Leave broken generations to fail closed**: rejected — every root that saved an MCP row
  under the buggy build would stay permanently unavailable after upgrading; that is the
  exact failure class this workstream exists to remove.

## Consequences

- Reminted generations now carry a self-consistent attestation: `generation` matches the
  generation name, `artifactAttestationDigest` covers the new canonical body, and the
  manifest row seals the new bytes.
- `EnsurePairingOutcome` gains `repaired`; boot logs `generation attestation repaired`.
- First boot on a root holding a pre-fix remint performs one attestation rewrite + receipt
  reseal + pointer flip, then reports in-sync — self-healing without user action.
- `writeRuntimeArtifactAttestation` trusts caller-asserted digests; its only production
  caller is remint (source attestation already seal-verified upstream) and the repair path
  (same provenance). Any future caller must hold equivalent evidence.
- Spec coverage: remint spec asserts the new attestation's `generation` field, and a
  simulated pre-fix generation (stale generation field, valid digests) is repaired to
  in-sync with the pointer manifest seal tracking the resealed receipt.
