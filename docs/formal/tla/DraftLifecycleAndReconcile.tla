---- MODULE DraftLifecycleAndReconcile ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystem 5 (Stage 4):
 *   - Draft custody lifecycle & reconcile (draft-store.ts / new-matter.tsx)
 *   - Per-matter send() vs stop() serialization & pause re-check (session-channel.ts)
 *   - Turn-close / control-close monotonic clock clamping on NTP rollback (session-turn-close.ts)
 *
 * Parameter `Fixed`:
 *   - Fixed = FALSE reproduces pre-fix bugs:
 *       BUG-5.1 : UNKNOWN draft allows direct retry convert without reconcile -> double matter commit
 *       BUG-5.2 : Draft update preserves stale confirmation -> converts unconfirmed edits
 *       BUG-5.3 : send() and stop() race across async setup -> prompt dispatched while paused
 *       BUG-5.4 : Minor wall-clock rollback causes turn-close domain rejection -> attempt stranded OPEN
 *   - Fixed = TRUE proves all safety invariants and liveness properties hold exhaustively.
 *)
EXTENDS Naturals

CONSTANTS Fixed

VARIABLES
    \* Draft custody
    draftState,           \* {"NONE", "OPEN", "CONFIRM_READY", "CONVERTING", "UNKNOWN", "CONVERTED", "CANCELLED"}
    draftVersion,         \* 0..2
    confirmVersion,       \* 0..2
    matterCreatedCount,   \* 0..2
    reconcileFound,       \* BOOLEAN
    \* Per-matter send() vs stop()
    sendPhase,            \* {"IDLE", "SETUP", "DISPATCHED", "DEFERRED"}
    stopPhase,            \* {"IDLE", "PAUSING", "STOPPED"}
    paused,               \* BOOLEAN
    dispatchedWhilePaused,\* BOOLEAN
    \* Turn-close clock monotonicity
    turnEnded,            \* BOOLEAN
    clockRolledBack,      \* BOOLEAN
    attemptState          \* {"OPEN", "CLOSED"}

vars == <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
          sendPhase, stopPhase, paused, dispatchedWhilePaused,
          turnEnded, clockRolledBack, attemptState>>

TypeOK ==
    /\ draftState \in {"NONE", "OPEN", "CONFIRM_READY", "CONVERTING", "UNKNOWN", "CONVERTED", "CANCELLED"}
    /\ draftVersion \in 0..2
    /\ confirmVersion \in 0..2
    /\ matterCreatedCount \in 0..2
    /\ reconcileFound \in BOOLEAN
    /\ sendPhase \in {"IDLE", "SETUP", "DISPATCHED", "DEFERRED"}
    /\ stopPhase \in {"IDLE", "PAUSING", "STOPPED"}
    /\ paused \in BOOLEAN
    /\ dispatchedWhilePaused \in BOOLEAN
    /\ turnEnded \in BOOLEAN
    /\ clockRolledBack \in BOOLEAN
    /\ attemptState \in {"OPEN", "CLOSED"}

Init ==
    /\ draftState = "NONE"
    /\ draftVersion = 0
    /\ confirmVersion = 0
    /\ matterCreatedCount = 0
    /\ reconcileFound = FALSE
    /\ sendPhase = "IDLE"
    /\ stopPhase = "IDLE"
    /\ paused = FALSE
    /\ dispatchedWhilePaused = FALSE
    /\ turnEnded = FALSE
    /\ clockRolledBack = FALSE
    /\ attemptState = "OPEN"

\* --- Draft lifecycle actions ---

CreateDraft ==
    /\ draftState = "NONE"
    /\ draftState' = "OPEN"
    /\ draftVersion' = 1
    /\ UNCHANGED <<confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

PrepareConfirm ==
    /\ draftState = "OPEN"
    /\ draftState' = "CONFIRM_READY"
    /\ confirmVersion' = draftVersion
    /\ UNCHANGED <<draftVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

UpdateDraft ==
    /\ draftState \in {"OPEN", "CONFIRM_READY"}
    /\ draftVersion < 2
    /\ draftVersion' = draftVersion + 1
    /\ IF Fixed THEN
           /\ draftState' = "OPEN"
           /\ confirmVersion' = 0
       ELSE
           \* BUG-5.2: keeps stale CONFIRM_READY + old confirmVersion after edit
           /\ UNCHANGED <<draftState, confirmVersion>>
    /\ UNCHANGED <<matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

BeginConvert ==
    /\ IF Fixed THEN
           draftState = "CONFIRM_READY" /\ confirmVersion = draftVersion
       ELSE
           \* BUG-5.1: also allows blind retry from UNKNOWN without reconcile
           draftState \in {"CONFIRM_READY", "UNKNOWN"}
    /\ draftState' = "CONVERTING"
    /\ UNCHANGED <<draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

ConvertSucceed ==
    /\ draftState = "CONVERTING"
    /\ matterCreatedCount < 2
    /\ draftState' = "CONVERTED"
    /\ matterCreatedCount' = matterCreatedCount + 1
    /\ reconcileFound' = TRUE
    /\ UNCHANGED <<draftVersion, confirmVersion,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

\* Conversion outcome lost over IPC: matter may have been created on disk or not.
ConvertUnknown(landed) ==
    /\ draftState = "CONVERTING"
    /\ matterCreatedCount < 2
    /\ draftState' = "UNKNOWN"
    /\ matterCreatedCount' = IF landed THEN matterCreatedCount + 1 ELSE matterCreatedCount
    /\ reconcileFound' = IF landed THEN TRUE ELSE reconcileFound
    /\ UNCHANGED <<draftVersion, confirmVersion,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

ReconcileUnknown ==
    /\ draftState = "UNKNOWN"
    /\ IF reconcileFound THEN
           draftState' = "CONVERTED"
       ELSE
           /\ draftState' = "OPEN"
           /\ confirmVersion' = 0
    /\ IF reconcileFound THEN UNCHANGED confirmVersion ELSE TRUE
    /\ UNCHANGED <<draftVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

CancelDraft ==
    /\ draftState \in {"OPEN", "CONFIRM_READY"}
    /\ draftState' = "CANCELLED"
    /\ UNCHANGED <<draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

\* --- Per-matter send() vs stop() serialization ---

StartSend ==
    /\ sendPhase = "IDLE"
    /\ ~paused
    /\ IF Fixed THEN stopPhase # "PAUSING" ELSE TRUE
    /\ sendPhase' = "SETUP"
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

SendWhenPaused ==
    /\ sendPhase = "IDLE"
    /\ paused
    /\ IF Fixed THEN stopPhase # "PAUSING" ELSE TRUE
    /\ sendPhase' = "DEFERRED"
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   stopPhase, paused, dispatchedWhilePaused,
                   turnEnded, clockRolledBack, attemptState>>

FinishSend ==
    /\ sendPhase = "SETUP"
    /\ IF Fixed THEN
           IF paused THEN
               /\ sendPhase' = "DEFERRED"
               /\ UNCHANGED dispatchedWhilePaused
           ELSE
               /\ sendPhase' = "DISPATCHED"
               /\ UNCHANGED dispatchedWhilePaused
       ELSE
           \* BUG-5.3: dispatches without re-checking pause or serializing with stop()
           /\ sendPhase' = "DISPATCHED"
           /\ dispatchedWhilePaused' = IF paused THEN TRUE ELSE dispatchedWhilePaused
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   stopPhase, paused, turnEnded, clockRolledBack, attemptState>>

BeginStop ==
    /\ stopPhase = "IDLE"
    \* Fixed serializes stop() after in-flight send() per matter.
    /\ IF Fixed THEN sendPhase # "SETUP" ELSE TRUE
    /\ stopPhase' = "PAUSING"
    /\ paused' = TRUE
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, dispatchedWhilePaused, turnEnded, clockRolledBack, attemptState>>

FinishStop ==
    /\ stopPhase = "PAUSING"
    /\ stopPhase' = "STOPPED"
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, paused, dispatchedWhilePaused, turnEnded, clockRolledBack, attemptState>>

\* External store.pause() while send() is mid-setup (defense-in-depth check).
ExternalPause ==
    /\ ~paused
    /\ sendPhase = "SETUP"
    /\ paused' = TRUE
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, dispatchedWhilePaused, turnEnded, clockRolledBack, attemptState>>

\* --- Turn-close monotonic clock clamping ---

ObserveTurnEnd(rolledBack) ==
    /\ ~turnEnded
    /\ turnEnded' = TRUE
    /\ clockRolledBack' = rolledBack
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused, attemptState>>

CloseAttemptOnTurnEnd ==
    /\ turnEnded
    /\ attemptState = "OPEN"
    /\ IF Fixed THEN
           \* Clamps occurredAt >= lastOccurredAt -> always succeeds!
           attemptState' = "CLOSED"
       ELSE
           \* BUG-5.4: rejects occurredAt < lastOccurredAt and leaves attempt OPEN forever
           IF clockRolledBack THEN UNCHANGED attemptState ELSE attemptState' = "CLOSED"
    /\ UNCHANGED <<draftState, draftVersion, confirmVersion, matterCreatedCount, reconcileFound,
                   sendPhase, stopPhase, paused, dispatchedWhilePaused, turnEnded, clockRolledBack>>

DoneStutter ==
    /\ attemptState = "CLOSED"
    /\ sendPhase \in {"DISPATCHED", "DEFERRED"}
    /\ stopPhase = "STOPPED"
    /\ draftState \in {"CONVERTED", "CANCELLED"}
    /\ UNCHANGED vars

Next ==
    \/ CreateDraft
    \/ PrepareConfirm
    \/ UpdateDraft
    \/ BeginConvert
    \/ ConvertSucceed
    \/ ConvertUnknown(TRUE)
    \/ ConvertUnknown(FALSE)
    \/ ReconcileUnknown
    \/ CancelDraft
    \/ StartSend
    \/ SendWhenPaused
    \/ FinishSend
    \/ BeginStop
    \/ FinishStop
    \/ ExternalPause
    \/ ObserveTurnEnd(FALSE)
    \/ ObserveTurnEnd(TRUE)
    \/ CloseAttemptOnTurnEnd
    \/ DoneStutter

Fairness ==
    /\ WF_vars(CloseAttemptOnTurnEnd)
    /\ WF_vars(FinishSend)
    /\ WF_vars(FinishStop)
    /\ WF_vars(ReconcileUnknown)

Spec == Init /\ [][Next]_vars /\ Fairness

\* --- Safety Invariants ---
Inv_SingleConversionCommit == matterCreatedCount <= 1
Inv_ConfirmMatchesDraftVersion == (draftState = "CONVERTED") => (confirmVersion = draftVersion)
Inv_NoSendAfterStopRace == ~dispatchedWhilePaused

\* --- Liveness Property ---
Live_EndedTurnClosesAttempt == [](turnEnded => <>(attemptState = "CLOSED"))

====
