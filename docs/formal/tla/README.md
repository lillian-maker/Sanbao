# Sage Formal Verification Suite (TLA+ / TLC)

Executable Leslie Lamport TLA+ specifications verifying the 6 highest-risk implicit state-machine families in `apps/sage-shell`. Every specification ships paired `.buggy.cfg` (`Fixed = FALSE`, reproducing pre-fix counterexamples) and `.fixed.cfg` (`Fixed = TRUE`, exhaustively verified with zero invariant or liveness violations by TLC 2.19).

## Verified Models

| Spec | Subsystems Covered | Pre-Fix RED (`Fixed = FALSE`) | Post-Fix GREEN (`Fixed = TRUE`) |
| --- | --- | --- | --- |
| `RootLockAndLifecycle.tla` | `root-lock.ts`, `quit-drain.ts`, `main/index.ts`, `host/index.ts` | Violates `Inv_NoPreLockDiskWrite` & liveness (197 states) | 139 states generated, 80 distinct, temporal property verified (`-deadlock`), **0 errors** |
| `AuthSessionCoherence.tla` | `token-vault.ts`, `identity-session-manager.ts`, `oidc-adapter.ts`, `device-auth-facade.ts`, `app-service.ts`, `approval-grants.ts` | Violates all 4 safety invariants (1,226 states) | 323 states generated, 105 distinct, **0 errors** |
| `SessionAttemptAndApprovals.tla` | `session-channel.ts`, `approvals.ts`, `session-send-reconcile.ts`, `business-matter.ts`, `draft-store.ts`, `business-matter-event-store.ts` | Violates all 4 safety invariants + both temporal liveness properties (8,533 states) | 2,737 states generated, 576 distinct, 2 temporal properties verified, **0 errors** |
| `ExtensionPatchAndClientSync.tla` | `mcp.ts`, `plugin-install.ts`, `generation-remint.ts`, `mcp-config-codec.ts`, `device-preferences.ts`, `session-controller.ts`, `page.tsx` | Violates all 5 safety invariants (14,951 states) | 2,099 states generated, 585 distinct, **0 errors** |
| `DraftLifecycleAndReconcile.tla` | `draft-store.ts`, `session-channel.ts` (`send`/`stop` serialization), `session-turn-close.ts`, `session-control-close.ts` | Violates `Inv_NoSendAfterStopRace`, `Inv_SingleConversionCommit`, `Inv_ConfirmMatchesDraftVersion` & clock-rollback liveness | 2,863 states generated, 935 distinct, temporal property & deadlock-freedom verified, **0 errors** |
| `AutomationAndProfileReconcile.tla` | `host-process.ts` (post-ready `runtime-invalidated` drain), `automation-scheduler.ts`, `profile/materialize.ts`, `runtime-artifact-attestation.ts` | Violates `Inv_NoHangingPendingAfterInvalidation`, `Inv_NoDoubleScheduleRun`, `Inv_NoPostStopCommit`, `Inv_ActiveProfileAlwaysAttested` | 381 states generated, 80 distinct, temporal property & deadlock-freedom verified, **0 errors** |

## Reproduction Commands

Requires Java 21+ and `tla2tools.jar` (TLC 2.19):

```bash
java -XX:+UseParallelGC -cp tla2tools.jar tlc2.TLC -deadlock -workers auto -cleanup \
  -config docs/formal/tla/RootLockAndLifecycle.fixed.cfg docs/formal/tla/RootLockAndLifecycle.tla

for spec in AuthSessionCoherence SessionAttemptAndApprovals ExtensionPatchAndClientSync DraftLifecycleAndReconcile AutomationAndProfileReconcile; do
  java -XX:+UseParallelGC -cp tla2tools.jar tlc2.TLC -workers auto -cleanup \
    -config "docs/formal/tla/${spec}.fixed.cfg" "docs/formal/tla/${spec}.tla"
done
```

To reproduce pre-fix counterexample traces, replace `.fixed.cfg` with `.buggy.cfg`.

## Code Regression Mapping

All fixes proven by these 6 models are covered by unit regressions in `apps/sage-shell/test/tla-state-machine-regressions.spec.ts` and `apps/sage-shell/test/host-process.spec.ts`.
