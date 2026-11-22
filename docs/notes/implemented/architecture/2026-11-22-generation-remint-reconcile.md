# Generation remint: reconcile adoption exclusion (ADR-0518 follow-up)

## Problem

Real-device acceptance of the ADR-0518 remint on the signed DMG exposed two defects.

1. `readArtifactSetDigest` required a bare 64-hex `artifactSetDigest`. The shipped
   `runtime-artifact-attestation.json` carries the canonical `sha256:<64hex>` form, so every
   packaged MCP save refused `remint-attestation-unavailable` before touching the patch file.
   The refusal was honest and fail-closed; the feature was dead on arrival.
2. `reconcileProfileState` (ADR-0335) did not know remint lineage. With an active remint
   generation, the shipped template directory is an "orphan" relative to the pointer. The
   adoption branch verified it and rewrote the pointer back to the template on every boot
   (`profile reconcile adopted` → `bundled profile existing` → `generation reminted`).
   `ensureGenerationPairing` then re-activated the deterministic remint generation, so the
   end state was correct but every boot paid a full template verification plus a remint
   prepare/commit cycle — an adopt/remint ping-pong.

## Decision

1. `readArtifactSetDigest` accepts exactly `sha256:<64 lowercase hex>` — the canonical form
   `verifyRuntimeArtifactAttestation` itself requires (`SHA256_DIGEST` in
   `runtime-artifact-attestation.ts`). Spec fixtures updated to the same shape.
2. The remint-context reader moved from `main/generation-remint.ts` to
   `profile/remint-context.ts` — it verifies a profile receipt row, which is profile-layer
   business. `generation-remint.ts` re-exports it, so existing imports are unchanged.
3. `reconcileProfileState` reads the active generation's remint context (same seal-verified
   reader) and excludes `context.baseGeneration` from adoption candidates. The base is chain
   lineage, not roll-forward debris. A moved template (`manifest.generation` differs from the
   base) still adopts normally; a broken or absent context excludes nothing and fails closed
   toward the old behavior.

## Alternatives considered

- **Teach adoption to prefer the newest viable generation**: rejected — "newest" is not
  evidence; the receipt seal plus the recorded base is.
- **Delete the template generation after first remint**: rejected — the base is the upgrade
  anchor and the GC keep-1 rollback source; deleting it saves nothing (APFS clones share
  blocks) and breaks template-move detection.
- **Skip `reconcileProfileState` entirely for remint roots**: rejected — the reconciler also
  collects kill debris and restores displaced generations; remint lineage needs those heals
  too.

## Consequences

- Packaged MCP save now remints end-to-end on the real DMG: save → new sealed
  `remint-<hash>` generation → pointer activation → restart keeps pairing → session send
  passes the matrix gate; delete of the last row removes the patch file and keeps the clean
  pairing.
- Boot with an active remint generation and unchanged template logs no adopt/remint lines
  and performs no generation writes.
- Template move (new DMG) still rides: reconcile adopts the new template generation, then
  `ensureGenerationPairing` remints once on the new base.
- Evidence: `packaging-sage/staging/walkthrough-w9/` live run — save `state: saved`,
  generations `remint-93025976…` + `sage-0-1-16-build-1-arm64`, delete `state: deleted`,
  patch file absent afterwards, `/.sage/session/send` answers `protected-effect-unavailable`
  (past the matrix gate) in both states.
