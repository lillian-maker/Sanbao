---- MODULE SessionAttemptAndApprovals ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystems 3 & 4:
 *   - SessionPromptPersistence (Step 9/10) + SessionSendReconcile + crash recovery (BUG-3.3)
 *   - BusinessMatterEventStore SQLite BEGIN IMMEDIATE + rollback discipline (BUG-4.1)
 *   - DraftStore + DraftCustodyDispatch unknown-attempt reconciliation (BUG-4.2)
 *   - Approvals answer/withdraw concurrency & stale read race (BUG-3.1a/b)
 *   - SessionChannel followLive sawTurnEnd across Turn 1 -> Turn 2 (BUG-3.2b)
 *)
EXTENDS Naturals

CONSTANTS Fixed

VARIABLES
    \* Event store SQLite transaction state (BUG-4.1)
    txOpen,
    storeOpDone,
    \* Session attempt persistence & reconcile (BUG-3.3)
    attemptState,     \* {"NONE", "PERSISTED_UNSENT", "DISPATCHED"}
    foldState,        \* {"no-session", "idle", "executing"}
    restarted,        \* BOOLEAN
    \* Draft custody reconciliation (BUG-4.2)
    draftState,       \* {"EDITING", "DISPATCHING", "UNKNOWN", "CONVERTED"}
    custodySettled,   \* BOOLEAN
    \* Approvals concurrency (BUG-3.1a/b)
    approvalLive,     \* BOOLEAN
    approvalInFlight, \* BOOLEAN
    approvalLapsed,   \* BOOLEAN
    receiptCount,     \* 0..3
    staleReadActive,  \* BOOLEAN
    \* Multi-turn followLive (BUG-3.2b)
    turnNumber,       \* 1..2
    sawTurnEnd,       \* BOOLEAN
    streamClosedEarly \* BOOLEAN

vars == <<txOpen, storeOpDone, attemptState, foldState, restarted,
          draftState, custodySettled, approvalLive, approvalInFlight,
          approvalLapsed, receiptCount, staleReadActive,
          turnNumber, sawTurnEnd, streamClosedEarly>>

Init ==
    /\ txOpen = FALSE
    /\ storeOpDone = TRUE
    /\ attemptState = "NONE"
    /\ foldState = "no-session"
    /\ restarted = FALSE
    /\ draftState = "EDITING"
    /\ custodySettled = FALSE
    /\ approvalLive = TRUE
    /\ approvalInFlight = FALSE
    /\ approvalLapsed = FALSE
    /\ receiptCount = 0
    /\ staleReadActive = FALSE
    /\ turnNumber = 1
    /\ sawTurnEnd = FALSE
    /\ streamClosedEarly = FALSE

\* --- SQLite Event Store (BUG-4.1) ---
BeginStoreWrite ==
    /\ ~txOpen /\ storeOpDone
    /\ txOpen' = TRUE
    /\ storeOpDone' = FALSE
    /\ UNCHANGED <<attemptState, foldState, restarted, draftState, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

StoreBoundaryError ==
    /\ txOpen /\ ~storeOpDone
    /\ storeOpDone' = TRUE
    \* BUG-4.1: unfixed catch throws BusinessMatterEventStoreError WITHOUT calling rollback()
    /\ txOpen' = IF ~Fixed THEN TRUE ELSE FALSE
    /\ UNCHANGED <<attemptState, foldState, restarted, draftState, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

\* --- Session Attempt Persistence + Reconcile (BUG-3.3) ---
PersistAttemptStep9 ==
    /\ attemptState = "NONE"
    /\ foldState = "no-session"
    /\ attemptState' = "PERSISTED_UNSENT"
    /\ UNCHANGED <<txOpen, storeOpDone, foldState, restarted, draftState, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

CrashBeforeStep10 ==
    /\ attemptState = "PERSISTED_UNSENT"
    /\ ~restarted
    /\ restarted' = TRUE
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, draftState, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

ReconcileAttempt ==
    /\ attemptState = "PERSISTED_UNSENT"
    /\ restarted
    /\ IF ~Fixed THEN
           \* BUG-3.3: foldState = "no-session" returns 'kept' BEFORE checking predatesBoot!
           UNCHANGED attemptState
       ELSE
           \* Fixed: predatesBoot checked BEFORE foldState === 'no-session', reconciling orphan attempt
           attemptState' = "NONE"
    /\ UNCHANGED <<txOpen, storeOpDone, foldState, restarted, draftState, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

\* --- Draft Custody Reconciliation (BUG-4.2) ---
DispatchDraft ==
    /\ draftState = "EDITING"
    /\ draftState' = "DISPATCHING"
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

DraftDispatchTimeoutButSettled ==
    /\ draftState = "DISPATCHING"
    /\ draftState' = "UNKNOWN"
    /\ custodySettled' = TRUE
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

ReconcileUnknownDraft ==
    /\ draftState = "UNKNOWN"
    /\ custodySettled
    /\ IF ~Fixed THEN
           \* BUG-4.2: settleAttempt rejects attempt.state === 'unknown' for prepared drafts!
           UNCHANGED draftState
       ELSE
           \* Fixed: settleAttempt accepts {'dispatching', 'unknown'} when draftVersion matches
           draftState' = "CONVERTED"
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, custodySettled,
                   approvalLive, approvalInFlight, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

\* --- Approvals Answer / Withdraw / Read Race (BUG-3.1a/b) ---
StartApprovalAnswer ==
    /\ approvalLive /\ ~approvalInFlight /\ receiptCount < 3
    /\ approvalInFlight' = TRUE
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLive, approvalLapsed, receiptCount,
                   staleReadActive, turnNumber, sawTurnEnd, streamClosedEarly>>

CompleteApprovalAnswer ==
    /\ approvalInFlight /\ receiptCount < 3
    /\ approvalInFlight' = FALSE
    /\ approvalLive' = FALSE
    /\ receiptCount' = receiptCount + 1
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLapsed, staleReadActive,
                   turnNumber, sawTurnEnd, streamClosedEarly>>

ConcurrentWithdraw ==
    /\ approvalLive /\ receiptCount < 3
    /\ IF ~Fixed THEN
           \* BUG-3.1a: withdraw() does not guard on approvalInFlight -> double submission!
           /\ receiptCount' = receiptCount + 1
           /\ UNCHANGED <<approvalInFlight, approvalLive>>
       ELSE
           \* Fixed: withdraw() shares inFlight guard and rejects while answer is in flight
           /\ ~approvalInFlight
           /\ approvalLive' = FALSE
           /\ receiptCount' = receiptCount + 1
           /\ UNCHANGED approvalInFlight
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLapsed, staleReadActive,
                   turnNumber, sawTurnEnd, streamClosedEarly>>

StaleApprovalReadArrives ==
    /\ approvalLive /\ ~staleReadActive
    /\ staleReadActive' = TRUE
    /\ IF ~Fixed THEN
           \* BUG-3.1b: older read returning [] overwrites newer live pending -> marks live approval lapsed!
           approvalLapsed' = TRUE
       ELSE
           \* Fixed: monotonic read sequence drops stale response
           UNCHANGED approvalLapsed
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLive, approvalInFlight, receiptCount,
                   turnNumber, sawTurnEnd, streamClosedEarly>>

\* --- Multi-turn followLive (BUG-3.2b) ---
Turn1Ends ==
    /\ turnNumber = 1 /\ ~sawTurnEnd
    /\ sawTurnEnd' = TRUE
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLive, approvalInFlight, approvalLapsed,
                   receiptCount, staleReadActive, turnNumber, streamClosedEarly>>

Turn2Starts ==
    /\ turnNumber = 1 /\ sawTurnEnd
    /\ turnNumber' = 2
    /\ IF ~Fixed THEN
           \* BUG-3.2b: turn/start fails to reset sawTurnEnd -> first 150ms idle closes stream!
           /\ UNCHANGED sawTurnEnd
           /\ streamClosedEarly' = TRUE
       ELSE
           \* Fixed: turn/start resets sawTurnEnd = FALSE
           /\ sawTurnEnd' = FALSE
           /\ streamClosedEarly' = FALSE
    /\ UNCHANGED <<txOpen, storeOpDone, attemptState, foldState, restarted, draftState,
                   custodySettled, approvalLive, approvalInFlight, approvalLapsed,
                   receiptCount, staleReadActive>>

Next ==
    \/ BeginStoreWrite
    \/ StoreBoundaryError
    \/ PersistAttemptStep9
    \/ CrashBeforeStep10
    \/ ReconcileAttempt
    \/ DispatchDraft
    \/ DraftDispatchTimeoutButSettled
    \/ ReconcileUnknownDraft
    \/ StartApprovalAnswer
    \/ CompleteApprovalAnswer
    \/ ConcurrentWithdraw
    \/ StaleApprovalReadArrives
    \/ Turn1Ends
    \/ Turn2Starts

Fairness ==
    /\ WF_vars(ReconcileAttempt)
    /\ WF_vars(ReconcileUnknownDraft)

Spec == Init /\ [][Next]_vars /\ Fairness

\* ================= SAFETY INVARIANTS =================

Inv_SqliteNoLeakedTx ==
    storeOpDone => ~txOpen

Inv_AtMostOneApprovalReceipt ==
    receiptCount <= 1

Inv_PendingAndLapsedDisjoint ==
    ~(approvalLive /\ approvalLapsed)

Inv_Turn2StreamNotPrematurelyClosed ==
    ~streamClosedEarly

\* ================= LIVENESS PROPERTIES =================

Live_OrphanAttemptRecovers ==
    (attemptState = "PERSISTED_UNSENT" /\ restarted) ~> (attemptState = "NONE")

Live_UnknownDraftReconciles ==
    (draftState = "UNKNOWN" /\ custodySettled) ~> (draftState = "CONVERTED")

====
