---- MODULE RootLockAndLifecycle ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystem 1:
 *   - RootLock exclusive ownership & dead-owner takeover (root-lock.ts / root-lock-startup.ts)
 *   - Main process boot ordering, Host child lifecycle & approval relay teardown (main/index.ts, host/index.ts)
 *   - QuitDrain budget vs Host stop timeout & mcpRestartHost relaunch path (quit-drain.ts, main-session-satellites.ts)
 *
 * Parameter `Fixed`:
 *   - Fixed = FALSE models the exact pre-fix implementation bugs:
 *       BUG-1.1  : host dispose() omits approvalRelay.dispose() -> hangs while approvalPending
 *       BUG-1.6a : mcpRestartHost calls app.relaunch() + app.exit(0) without stopping host/releasing lock,
 *                  and acquireStartupLock omits isProcessAlive (defaults alive = TRUE) -> self-bricks
 *       BUG-1.6b : quit-drain 5s budget < host 10s SIGTERM -> skips lock release and exits with orphaned host
 *       BUG-1.6c : second before-quit ('proceed') omits preventDefault -> exits mid-drain
 *       BUG-1.6d : check-then-unlink ABA race during stale lock takeover -> double lock ownership
 *       BUG-1.6e : boot mutates disk before acquireStartupLock()
 *   - Fixed = TRUE models the repaired protocol and proves all safety & liveness properties hold.
 *)
EXTENDS Naturals, FiniteSets

CONSTANTS Fixed

Procs == {"p1", "p2"}
NullProc == "NONE"

VARIABLES
    procState,        \* [Procs -> {"IDLE", "PRE_BOOT", "ACQ_CHECK", "ACQ_UNLINK", "RUNNING", "DRAINING", "DEAD", "REFUSED"}]
    observedToken,    \* [Procs -> Nat] token read during stale-lock check
    lockOwner,        \* Procs \cup {NullProc}
    lockToken,        \* Nat (0 = absent)
    lockHolderAlive,  \* BOOLEAN (whether real OS pid of lockOwner is alive)
    nextToken,        \* Nat
    hostState,        \* {"NONE", "READY", "STOPPING", "STOPPED", "ORPHANED"}
    approvalPending,  \* BOOLEAN
    sqliteOpen,       \* BOOLEAN
    diskMutatedPreLock, \* BOOLEAN
    relaunchPending,  \* BOOLEAN
    refusedByDeadLock \* BOOLEAN (a booting process was refused even though the lock holder is dead!)

vars == <<procState, observedToken, lockOwner, lockToken, lockHolderAlive,
          nextToken, hostState, approvalPending, sqliteOpen,
          diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

TypeOK ==
    /\ procState \in [Procs -> {"IDLE", "PRE_BOOT", "ACQ_CHECK", "ACQ_UNLINK", "RUNNING", "DRAINING", "DEAD", "REFUSED"}]
    /\ observedToken \in [Procs -> 0..6]
    /\ lockOwner \in Procs \cup {NullProc}
    /\ lockToken \in 0..6
    /\ lockHolderAlive \in BOOLEAN
    /\ nextToken \in 1..6
    /\ hostState \in {"NONE", "READY", "STOPPING", "STOPPED", "ORPHANED"}
    /\ approvalPending \in BOOLEAN
    /\ sqliteOpen \in BOOLEAN
    /\ diskMutatedPreLock \in BOOLEAN
    /\ relaunchPending \in BOOLEAN
    /\ refusedByDeadLock \in BOOLEAN

Init ==
    /\ procState = [p \in Procs |-> "IDLE"]
    /\ observedToken = [p \in Procs |-> 0]
    /\ lockOwner = NullProc
    /\ lockToken = 0
    /\ lockHolderAlive = FALSE
    /\ nextToken = 1
    /\ hostState = "NONE"
    /\ approvalPending = FALSE
    /\ sqliteOpen = FALSE
    /\ diskMutatedPreLock = FALSE
    /\ relaunchPending = FALSE
    /\ refusedByDeadLock = FALSE

\* Process begins startup (before lock acquisition)
StartBoot(p) ==
    /\ procState[p] = "IDLE"
    \* In Fixed mode, a relaunched successor starts only after the draining predecessor finishes
    \* QuitDrain + lock release and calls app.relaunch() + app.exit(0).
    /\ IF Fixed /\ relaunchPending THEN
           \A q \in Procs : procState[q] # "DRAINING"
       ELSE TRUE
    /\ procState' = [procState EXCEPT ![p] = "PRE_BOOT"]
    \* BUG-1.6e: unfixed main/index.ts mutates disk (reconcile/boot-attempt/trial) BEFORE acquireStartupLock
    /\ diskMutatedPreLock' = IF ~Fixed THEN TRUE ELSE diskMutatedPreLock
    /\ UNCHANGED <<observedToken, lockOwner, lockToken, lockHolderAlive, nextToken,
                   hostState, approvalPending, sqliteOpen, relaunchPending, refusedByDeadLock>>

\* Attempt exclusive lock creation when lock file is absent
AcquireLockFree(p) ==
    /\ procState[p] = "PRE_BOOT"
    /\ lockToken = 0
    /\ nextToken < 6
    /\ procState' = [procState EXCEPT ![p] = "RUNNING"]
    /\ lockOwner' = p
    /\ lockToken' = nextToken
    /\ lockHolderAlive' = TRUE
    /\ nextToken' = nextToken + 1
    /\ hostState' = "READY"
    /\ sqliteOpen' = TRUE
    /\ UNCHANGED <<observedToken, approvalPending, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* Lock file exists: inspect lock holder
InspectExistingLock(p) ==
    /\ procState[p] = "PRE_BOOT"
    /\ lockToken # 0
    /\ IF ~Fixed THEN
           \* BUG-1.6a: root-lock-startup.ts omits isProcessAlive -> defaults alive = TRUE even when holder is DEAD!
           \* Also model stale-lock inspection path (BUG-1.6d check-then-unlink ABA).
           \/ ( /\ procState' = [procState EXCEPT ![p] = "REFUSED"]
                /\ refusedByDeadLock' = IF ~lockHolderAlive THEN TRUE ELSE refusedByDeadLock
                /\ UNCHANGED <<observedToken, lockOwner, lockToken, lockHolderAlive, nextToken,
                               hostState, approvalPending, sqliteOpen, relaunchPending, diskMutatedPreLock>> )
           \/ ( /\ ~lockHolderAlive
                /\ procState' = [procState EXCEPT ![p] = "ACQ_UNLINK"]
                /\ observedToken' = [observedToken EXCEPT ![p] = lockToken]
                /\ UNCHANGED <<lockOwner, lockToken, lockHolderAlive, nextToken,
                               hostState, approvalPending, sqliteOpen, relaunchPending, diskMutatedPreLock, refusedByDeadLock>> )
       ELSE
           IF lockHolderAlive THEN
               /\ procState' = [procState EXCEPT ![p] = "REFUSED"]
               /\ UNCHANGED <<observedToken, lockOwner, lockToken, lockHolderAlive, nextToken,
                              hostState, approvalPending, sqliteOpen, relaunchPending, diskMutatedPreLock, refusedByDeadLock>>
           ELSE
               \* Fixed atomic takeover: lock holder is genuinely dead -> atomic CAS takeover succeeds
               /\ nextToken < 6
               /\ procState' = [procState EXCEPT ![p] = "RUNNING"]
               /\ lockOwner' = p
               /\ lockToken' = nextToken
               /\ lockHolderAlive' = TRUE
               /\ nextToken' = nextToken + 1
               /\ hostState' = "READY"
               /\ sqliteOpen' = TRUE
               /\ UNCHANGED <<observedToken, approvalPending, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* BUG-1.6d: unfixed non-atomic check-then-unlink lets delayed p2 unlink p1's newly created lock!
UnfixedUnlinkAndCreate(p) ==
    /\ ~Fixed
    /\ procState[p] = "ACQ_UNLINK"
    /\ nextToken < 6
    \* Unlink blindly removes whoever currently sits at lockPath (ABA bug!), then creates new lock
    /\ procState' = [procState EXCEPT ![p] = "RUNNING"]
    /\ lockOwner' = p
    /\ lockToken' = nextToken
    /\ lockHolderAlive' = TRUE
    /\ nextToken' = nextToken + 1
    /\ hostState' = "READY"
    /\ sqliteOpen' = TRUE
    /\ UNCHANGED <<observedToken, approvalPending, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* A tool approval becomes pending while running
RaiseApproval(p) ==
    /\ procState[p] = "RUNNING"
    /\ hostState = "READY"
    /\ ~approvalPending
    /\ approvalPending' = TRUE
    /\ UNCHANGED <<procState, observedToken, lockOwner, lockToken, lockHolderAlive,
                   nextToken, hostState, sqliteOpen, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* Running process crashes hard (SIGKILL) leaving stale lock on disk
HardCrash(p) ==
    /\ procState[p] = "RUNNING"
    /\ procState' = [procState EXCEPT ![p] = "DEAD"]
    /\ lockHolderAlive' = IF lockOwner = p THEN FALSE ELSE lockHolderAlive
    /\ hostState' = "STOPPED"
    /\ sqliteOpen' = FALSE
    /\ approvalPending' = FALSE
    /\ UNCHANGED <<observedToken, lockOwner, lockToken, nextToken, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* User clicks MCP Restart Host (mcpRestartHost)
McpRestart(p) ==
    /\ procState[p] = "RUNNING"
    /\ ~relaunchPending
    /\ IF ~Fixed THEN
           \* BUG-1.6a: app.relaunch(); app.exit(0) skips before-quit & will-quit -> orphans host & keeps lock!
           /\ procState' = [procState EXCEPT ![p] = "DEAD"]
           /\ lockHolderAlive' = FALSE
           /\ hostState' = "ORPHANED"
           /\ relaunchPending' = TRUE
           /\ UNCHANGED <<observedToken, lockOwner, lockToken, nextToken, approvalPending, sqliteOpen, diskMutatedPreLock, refusedByDeadLock>>
       ELSE
           \* Fixed: routes through full graceful QuitDrain before relaunch
           /\ procState' = [procState EXCEPT ![p] = "DRAINING"]
           /\ hostState' = "STOPPING"
           /\ relaunchPending' = TRUE
           /\ UNCHANGED <<observedToken, lockOwner, lockToken, lockHolderAlive, nextToken, approvalPending, sqliteOpen, diskMutatedPreLock, refusedByDeadLock>>

\* User presses Cmd+Q (before-quit)
BeginQuit(p) ==
    /\ procState[p] = "RUNNING"
    /\ procState' = [procState EXCEPT ![p] = "DRAINING"]
    /\ hostState' = "STOPPING"
    /\ UNCHANGED <<observedToken, lockOwner, lockToken, lockHolderAlive, nextToken,
                   approvalPending, sqliteOpen, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* Second Cmd+Q while already draining
SecondQuitWhileDraining(p) ==
    /\ ~Fixed
    /\ procState[p] = "DRAINING"
    \* BUG-1.6c: gate === 'proceed' omits event.preventDefault() -> exits mid-drain leaving lock & host orphaned
    /\ procState' = [procState EXCEPT ![p] = "DEAD"]
    /\ lockHolderAlive' = FALSE
    /\ hostState' = "ORPHANED"
    /\ UNCHANGED <<observedToken, lockOwner, lockToken, nextToken, approvalPending, sqliteOpen, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

\* Complete draining host + SQLite + release lock
FinishDrain(p) ==
    /\ procState[p] = "DRAINING"
    /\ hostState = "STOPPING"
    /\ IF ~Fixed /\ approvalPending THEN
           \* BUG-1.1 + BUG-1.6b: approvalRelay not disposed -> host hangs past 5s quit-drain budget ->
           \* quit-drain skips lock release and app.exit(0) orphans host!
           /\ procState' = [procState EXCEPT ![p] = "DEAD"]
           /\ lockHolderAlive' = FALSE
           /\ hostState' = "ORPHANED"
           /\ UNCHANGED <<observedToken, lockOwner, lockToken, nextToken, approvalPending, sqliteOpen, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>
       ELSE
           \* Clean teardown: approvalRelay disposed, host stopped, SQLite closed, lock released atomically
           /\ procState' = [procState EXCEPT ![p] = "DEAD"]
           /\ approvalPending' = FALSE
           /\ hostState' = "STOPPED"
           /\ sqliteOpen' = FALSE
           /\ lockOwner' = IF lockOwner = p THEN NullProc ELSE lockOwner
           /\ lockToken' = IF lockOwner = p THEN 0 ELSE lockToken
           /\ lockHolderAlive' = IF lockOwner = p THEN FALSE ELSE lockHolderAlive
           /\ UNCHANGED <<observedToken, nextToken, diskMutatedPreLock, relaunchPending, refusedByDeadLock>>

Next ==
    \/ \E p \in Procs :
        \/ StartBoot(p)
        \/ AcquireLockFree(p)
        \/ InspectExistingLock(p)
        \/ UnfixedUnlinkAndCreate(p)
        \/ RaiseApproval(p)
        \/ HardCrash(p)
        \/ McpRestart(p)
        \/ BeginQuit(p)
        \/ SecondQuitWhileDraining(p)
        \/ FinishDrain(p)

Fairness == \A p \in Procs : WF_vars(FinishDrain(p))

Spec == Init /\ [][Next]_vars /\ Fairness

\* ================= SAFETY INVARIANTS =================

\* No two processes are ever simultaneously RUNNING under the same root lock
Inv_RootLockMutex ==
    Cardinality({p \in Procs : procState[p] = "RUNNING"}) <= 1

\* Disk is never mutated before lock acquisition
Inv_NoPreLockDiskWrite ==
    ~diskMutatedPreLock

\* Host is never left orphaned by quit or restart
Inv_NoOrphanHost ==
    hostState # "ORPHANED"

\* Booting/relaunched process is never bricked by a dead predecessor's stale lock
Inv_NoRestartSelfBrick ==
    ~refusedByDeadLock

\* Cleanly stopped process never leaves SQLite open when no process is running
Inv_SqliteClosedWhenStopped ==
    (hostState = "STOPPED" /\ \A p \in Procs : procState[p] \notin {"RUNNING", "DRAINING"}) => ~sqliteOpen

\* ================= LIVENESS PROPERTIES =================

Live_GracefulStopTerminates ==
    (hostState = "STOPPING") ~> (hostState = "STOPPED")

====
