---- MODULE AutomationAndProfileReconcile ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystem 6 (Stage 4):
 *   - Post-ready Host runtime-invalidated pending request drain (host-process.ts)
 *   - Automation scheduler single-flight tick & post-stop commit fence (automation-scheduler.ts)
 *   - Profile generation staging, TOCTOU attestation & atomic active swap (materialize.ts / runtime-artifact-attestation.ts)
 *
 * Parameter `Fixed`:
 *   - Fixed = FALSE reproduces pre-fix bugs:
 *       BUG-6.1 : Post-ready runtime-invalidated invalidates snapshot without failing pending/bridgePending -> hangs
 *       BUG-6.2 : Concurrent scheduler ticks overlap and an in-flight run still commits after stop()
 *       BUG-6.3 : Profile activation swaps pointer without requiring completed clean attestation
 *   - Fixed = TRUE proves all safety invariants and liveness properties hold exhaustively.
 *)
EXTENDS Naturals

CONSTANTS Fixed

VARIABLES
    \* Host runtime-invalidated pending drain
    hostPhase,      \* {"READY", "INVALIDATED"}
    pendingCalls,   \* 0..2
    \* Automation scheduler concurrency
    schedState,     \* {"STOPPED", "RUNNING"}
    execInFlight,   \* 0..2
    postStopCommit, \* BOOLEAN
    \* Profile generation activation & attestation
    activeGen,      \* {"g1", "g2"}
    stagedGen,      \* {"NONE", "BUILDING", "ATTESTED", "TAMPERED"}
    activeAttested  \* BOOLEAN

vars == <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit,
          activeGen, stagedGen, activeAttested>>

TypeOK ==
    /\ hostPhase \in {"READY", "INVALIDATED"}
    /\ pendingCalls \in 0..2
    /\ schedState \in {"STOPPED", "RUNNING"}
    /\ execInFlight \in 0..2
    /\ postStopCommit \in BOOLEAN
    /\ activeGen \in {"g1", "g2"}
    /\ stagedGen \in {"NONE", "BUILDING", "ATTESTED", "TAMPERED"}
    /\ activeAttested \in BOOLEAN

Init ==
    /\ hostPhase = "READY"
    /\ pendingCalls = 0
    /\ schedState = "STOPPED"
    /\ execInFlight = 0
    /\ postStopCommit = FALSE
    /\ activeGen = "g1"
    /\ stagedGen = "NONE"
    /\ activeAttested = TRUE

\* --- Host process & post-ready invalidation ---

StartBridgeCall ==
    /\ hostPhase = "READY"
    /\ pendingCalls < 2
    /\ pendingCalls' = pendingCalls + 1
    /\ UNCHANGED <<hostPhase, schedState, execInFlight, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

CompleteBridgeCall ==
    /\ hostPhase = "READY"
    /\ pendingCalls > 0
    /\ pendingCalls' = pendingCalls - 1
    /\ UNCHANGED <<hostPhase, schedState, execInFlight, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

HostRuntimeInvalidated ==
    /\ hostPhase = "READY"
    /\ hostPhase' = "INVALIDATED"
    /\ IF Fixed THEN
           \* Fixed calls this.fail(..., 'invalidated') -> drains pending & bridgePending atomically
           pendingCalls' = 0
       ELSE
           \* BUG-6.1: only calls invalidateSnapshot(), leaving in-flight calls hanging
           UNCHANGED pendingCalls
    /\ UNCHANGED <<schedState, execInFlight, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

\* --- Automation scheduler ---

SchedulerStart ==
    /\ schedState = "STOPPED"
    /\ schedState' = "RUNNING"
    /\ UNCHANGED <<hostPhase, pendingCalls, execInFlight, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

SchedulerTick ==
    /\ schedState = "RUNNING"
    /\ IF Fixed THEN execInFlight = 0 ELSE execInFlight < 2
    /\ execInFlight' = execInFlight + 1
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

SchedulerStop ==
    /\ schedState = "RUNNING"
    /\ schedState' = "STOPPED"
    /\ UNCHANGED <<hostPhase, pendingCalls, execInFlight, postStopCommit,
                   activeGen, stagedGen, activeAttested>>

SchedulerExecFinish ==
    /\ execInFlight > 0
    /\ execInFlight' = execInFlight - 1
    /\ IF Fixed THEN
           \* Fixed fences commits behind schedState = "RUNNING"
           UNCHANGED postStopCommit
       ELSE
           \* BUG-6.2: commits even after stop()
           postStopCommit' = IF schedState = "STOPPED" THEN TRUE ELSE postStopCommit
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, activeGen, stagedGen, activeAttested>>

\* --- Profile generation materialize & attestation ---

StartMaterialize ==
    /\ stagedGen = "NONE"
    /\ activeGen = "g1"
    /\ stagedGen' = "BUILDING"
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit,
                   activeGen, activeAttested>>

AttestPass ==
    /\ stagedGen = "BUILDING"
    /\ stagedGen' = "ATTESTED"
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit,
                   activeGen, activeAttested>>

AttestDetectTamper ==
    /\ stagedGen = "BUILDING"
    /\ stagedGen' = "TAMPERED"
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit,
                   activeGen, activeAttested>>

ActivateStagedGeneration ==
    /\ activeGen = "g1"
    /\ IF Fixed THEN
           /\ stagedGen = "ATTESTED"
           /\ activeGen' = "g2"
           /\ stagedGen' = "NONE"
           /\ activeAttested' = TRUE
       ELSE
           \* BUG-6.3: activates before attestation or despite tamper
           /\ stagedGen \in {"BUILDING", "ATTESTED", "TAMPERED"}
           /\ activeGen' = "g2"
           /\ activeAttested' = (stagedGen = "ATTESTED")
           /\ stagedGen' = "NONE"
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit>>

AbortTamperedStage ==
    /\ stagedGen = "TAMPERED"
    /\ stagedGen' = "NONE"
    /\ UNCHANGED <<hostPhase, pendingCalls, schedState, execInFlight, postStopCommit,
                   activeGen, activeAttested>>

IdleStutter ==
    /\ pendingCalls = 0
    /\ execInFlight = 0
    /\ UNCHANGED vars

Next ==
    \/ StartBridgeCall
    \/ CompleteBridgeCall
    \/ HostRuntimeInvalidated
    \/ SchedulerStart
    \/ SchedulerTick
    \/ SchedulerStop
    \/ SchedulerExecFinish
    \/ StartMaterialize
    \/ AttestPass
    \/ AttestDetectTamper
    \/ ActivateStagedGeneration
    \/ AbortTamperedStage
    \/ IdleStutter

Fairness ==
    /\ WF_vars(CompleteBridgeCall)
    /\ WF_vars(HostRuntimeInvalidated)
    /\ WF_vars(SchedulerExecFinish)

Spec == Init /\ [][Next]_vars /\ Fairness

\* --- Safety Invariants ---
Inv_NoHangingPendingAfterInvalidation == (hostPhase = "INVALIDATED") => (pendingCalls = 0)
Inv_NoDoubleScheduleRun == execInFlight <= 1
Inv_NoPostStopCommit == ~postStopCommit
Inv_ActiveProfileAlwaysAttested == activeAttested

\* --- Liveness Property ---
Live_PendingAlwaysSettles == [](pendingCalls > 0 => <>(pendingCalls = 0))

====
