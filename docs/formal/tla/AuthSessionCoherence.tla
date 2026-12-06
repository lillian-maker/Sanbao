---- MODULE AuthSessionCoherence ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystem 2:
 *   - TokenVault + OidcAdapter + IdentitySessionManager + DeviceAuthFacade + Logout + ApprovalGrants
 *
 * Parameter `Fixed`:
 *   - Fixed = FALSE models pre-fix bugs:
 *       BUG-2.2a : successful token refresh calls invalidate() -> deviceAuthEnded = "identity-lost"
 *                  while vaultStatus stays "signed-in" (deterministic production deadlock)
 *       BUG-2.1a : OIDC flow f1 finally block checks `vaultStatus = "pending"` without flow identity,
 *                  killing concurrent flow f2
 *       BUG-2.2b : refresh failure ignores clearIfCurrent(lease) and kills newer epoch
 *       BUG-2.5  : logout awaits network revoke BEFORE clearing vault -> old session still admitted
 *                  during revoke window, and later unconditional signOut() kills newer relogin
 *       BUG-2.3a : raw ASCII string expiry check (`'Z' > '.'`) allows expired grant to remain live
 *   - Fixed = TRUE models the repaired epoch/flow-fenced state machine.
 *)
EXTENDS Naturals

CONSTANTS Fixed

Flows == {"f1", "f2"}
NullFlow == "NONE"

VARIABLES
    vaultStatus,       \* {"signed-out", "pending", "signed-in"}
    vaultEpoch,        \* 0..4
    pendingFlow,       \* Flows \cup {NullFlow}
    deviceAuthEnded,   \* {"NONE", "sign-out", "identity-lost"}
    flowState,         \* [Flows -> {"IDLE", "PENDING", "ABORTING", "DONE"}]
    refreshState,      \* {"IDLE", "IN_FLIGHT"}
    refreshLeaseEpoch, \* 0..4
    logoutState,       \* {"IDLE", "REVOKING"}
    logoutLeaseEpoch,  \* 0..4
    admittedAfterLogout, \* BOOLEAN
    expiredGrantLive   \* BOOLEAN

vars == <<vaultStatus, vaultEpoch, pendingFlow, deviceAuthEnded, flowState,
          refreshState, refreshLeaseEpoch, logoutState, logoutLeaseEpoch,
          admittedAfterLogout, expiredGrantLive>>

Init ==
    /\ vaultStatus = "signed-out"
    /\ vaultEpoch = 0
    /\ pendingFlow = NullFlow
    /\ deviceAuthEnded = "NONE"
    /\ flowState = [f \in Flows |-> "IDLE"]
    /\ refreshState = "IDLE"
    /\ refreshLeaseEpoch = 0
    /\ logoutState = "IDLE"
    /\ logoutLeaseEpoch = 0
    /\ admittedAfterLogout = FALSE
    /\ expiredGrantLive = FALSE

\* Start an OIDC login flow
StartLogin(f) ==
    /\ flowState[f] = "IDLE"
    /\ vaultStatus = "signed-out"
    /\ vaultEpoch < 4
    /\ vaultStatus' = "pending"
    /\ pendingFlow' = f
    /\ flowState' = [flowState EXCEPT ![f] = "PENDING"]
    /\ UNCHANGED <<vaultEpoch, deviceAuthEnded, refreshState, refreshLeaseEpoch,
                   logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* Cancel/signOut while a login flow is pending (flow stays alive until its finally runs)
CancelPendingLogin(f) ==
    /\ flowState[f] = "PENDING"
    /\ vaultStatus = "pending"
    /\ pendingFlow = f
    /\ vaultStatus' = "signed-out"
    /\ pendingFlow' = NullFlow
    /\ flowState' = [flowState EXCEPT ![f] = "ABORTING"]
    /\ UNCHANGED <<vaultEpoch, deviceAuthEnded, refreshState, refreshLeaseEpoch,
                   logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* Aborted login flow enters finally block
AbortFlowFinally(f) ==
    /\ flowState[f] = "ABORTING"
    /\ flowState' = [flowState EXCEPT ![f] = "DONE"]
    /\ IF ~Fixed THEN
           \* BUG-2.1a: checks only `vaultStatus = "pending"`, destroying another flow f2!
           /\ vaultStatus' = IF vaultStatus = "pending" THEN "signed-out" ELSE vaultStatus
           /\ pendingFlow' = IF vaultStatus = "pending" THEN NullFlow ELSE pendingFlow
       ELSE
           \* Fixed: only clears pending state if THIS flow still owns it
           /\ vaultStatus' = IF vaultStatus = "pending" /\ pendingFlow = f THEN "signed-out" ELSE vaultStatus
           /\ pendingFlow' = IF vaultStatus = "pending" /\ pendingFlow = f THEN NullFlow ELSE pendingFlow
    /\ UNCHANGED <<vaultEpoch, deviceAuthEnded, refreshState, refreshLeaseEpoch,
                   logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* Complete OIDC login successfully
CompleteLogin(f) ==
    /\ flowState[f] = "PENDING"
    /\ vaultStatus = "pending"
    /\ pendingFlow = f
    /\ vaultEpoch < 4
    /\ vaultStatus' = "signed-in"
    /\ vaultEpoch' = vaultEpoch + 1
    /\ pendingFlow' = NullFlow
    /\ deviceAuthEnded' = "NONE"
    /\ flowState' = [flowState EXCEPT ![f] = "DONE"]
    /\ UNCHANGED <<refreshState, refreshLeaseEpoch, logoutState, logoutLeaseEpoch,
                   admittedAfterLogout, expiredGrantLive>>

\* Token nears expiry -> start refresh
StartRefresh ==
    /\ vaultStatus = "signed-in"
    /\ refreshState = "IDLE"
    /\ refreshState' = "IN_FLIGHT"
    /\ refreshLeaseEpoch' = vaultEpoch
    /\ UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, deviceAuthEnded, flowState,
                   logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* Refresh succeeds
RefreshSucceed ==
    /\ refreshState = "IN_FLIGHT"
    /\ refreshState' = "IDLE"
    /\ IF vaultStatus = "signed-in" /\ vaultEpoch = refreshLeaseEpoch THEN
           IF ~Fixed THEN
               \* BUG-2.2a: calls deps.invalidate() -> deviceAuth.endSession('identity-lost') while vault stays signed-in!
               /\ deviceAuthEnded' = "identity-lost"
               /\ UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, flowState, refreshLeaseEpoch,
                              logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>
           ELSE
               \* Fixed: refresh success updates token material and preserves deviceAuth session
               /\ deviceAuthEnded' = "NONE"
               /\ UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, flowState, refreshLeaseEpoch,
                              logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>
       ELSE
           UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, deviceAuthEnded, flowState,
                       refreshLeaseEpoch, logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* Refresh fails
RefreshFail ==
    /\ refreshState = "IN_FLIGHT"
    /\ refreshState' = "IDLE"
    /\ IF ~Fixed THEN
           \* BUG-2.2b: fail() ignores clearIfCurrent return value -> invalidates even a NEWER epoch!
           /\ vaultStatus' = IF vaultEpoch = refreshLeaseEpoch THEN "signed-out" ELSE vaultStatus
           /\ deviceAuthEnded' = "identity-lost"
       ELSE
           \* Fixed: only invalidate if clearIfCurrent(lease) matched current epoch
           /\ IF vaultStatus = "signed-in" /\ vaultEpoch = refreshLeaseEpoch THEN
                  /\ vaultStatus' = "signed-out"
                  /\ deviceAuthEnded' = "identity-lost"
              ELSE
                  /\ UNCHANGED <<vaultStatus, deviceAuthEnded>>
    /\ UNCHANGED <<vaultEpoch, pendingFlow, flowState, refreshLeaseEpoch,
                   logoutState, logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* User clicks Logout
StartLogout ==
    /\ vaultStatus = "signed-in"
    /\ logoutState = "IDLE"
    /\ logoutLeaseEpoch' = vaultEpoch
    /\ IF ~Fixed THEN
           \* BUG-2.5: awaits network revoke BEFORE clearing vault!
           /\ logoutState' = "REVOKING"
           /\ UNCHANGED <<vaultStatus, deviceAuthEnded>>
       ELSE
           \* Fixed: clears vault & ends deviceAuth IMMEDIATELY, then revokes token in background
           /\ vaultStatus' = "signed-out"
           /\ deviceAuthEnded' = "sign-out"
           /\ logoutState' = "REVOKING"
    /\ UNCHANGED <<vaultEpoch, pendingFlow, flowState, refreshState, refreshLeaseEpoch,
                   admittedAfterLogout, expiredGrantLive>>

\* Protected request arrives while logout network revoke is still in flight
ProtectedReqDuringLogout ==
    /\ logoutState = "REVOKING"
    /\ vaultStatus = "signed-in"
    /\ vaultEpoch = logoutLeaseEpoch
    /\ admittedAfterLogout' = TRUE
    /\ UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, deviceAuthEnded, flowState,
                   refreshState, refreshLeaseEpoch, logoutState, logoutLeaseEpoch, expiredGrantLive>>

\* Logout network revoke finishes
FinishLogout ==
    /\ logoutState = "REVOKING"
    /\ logoutState' = "IDLE"
    /\ IF ~Fixed THEN
           \* BUG-2.5: unconditional vault.signOut() kills any newer relogin epoch!
           /\ vaultStatus' = "signed-out"
           /\ deviceAuthEnded' = "sign-out"
       ELSE
           \* Fixed: vault was already cleared synchronously on StartLogout; never touch newer epoch
           /\ UNCHANGED <<vaultStatus, deviceAuthEnded>>
    /\ UNCHANGED <<vaultEpoch, pendingFlow, flowState, refreshState, refreshLeaseEpoch,
                   logoutLeaseEpoch, admittedAfterLogout, expiredGrantLive>>

\* BUG-2.3a: Evaluate an expired grant whose expiresAt is second-precision UTC ("...00Z") against ms-precision now ("...00.500Z")
CheckExpiredGrant ==
    /\ ~expiredGrantLive
    /\ IF ~Fixed THEN
           \* Raw ASCII `'Z' > '.'` evaluates TRUE -> expired grant stays live!
           expiredGrantLive' = TRUE
       ELSE
           \* Epoch-ms numeric comparison evaluates FALSE -> expired grant rejected
           expiredGrantLive' = FALSE
    /\ UNCHANGED <<vaultStatus, vaultEpoch, pendingFlow, deviceAuthEnded, flowState,
                   refreshState, refreshLeaseEpoch, logoutState, logoutLeaseEpoch, admittedAfterLogout>>

Next ==
    \/ \E f \in Flows :
        \/ StartLogin(f)
        \/ CancelPendingLogin(f)
        \/ AbortFlowFinally(f)
        \/ CompleteLogin(f)
    \/ StartRefresh
    \/ RefreshSucceed
    \/ RefreshFail
    \/ StartLogout
    \/ ProtectedReqDuringLogout
    \/ FinishLogout
    \/ CheckExpiredGrant

Spec == Init /\ [][Next]_vars

\* ================= SAFETY INVARIANTS =================

\* A signed-in vault must never be simultaneously locked out by deviceAuthEnded
Inv_VaultDeviceAuthCoherence ==
    (vaultStatus = "signed-in") => (deviceAuthEnded = "NONE")

\* A pending flow f2 must never have its pending vault wiped by an older aborted flow f1
Inv_FlowIsolation ==
    \A f \in Flows : (flowState[f] = "PENDING") => (vaultStatus = "pending" /\ pendingFlow = f)

\* Once logout starts, no protected request under the logged-out epoch may be admitted
Inv_LogoutRevokesImmediately ==
    ~admittedAfterLogout

\* Expired approval grant must never be considered live
Inv_GrantExpirySoundness ==
    ~expiredGrantLive

====
