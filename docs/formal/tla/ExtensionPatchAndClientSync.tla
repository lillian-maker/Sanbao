---- MODULE ExtensionPatchAndClientSync ----
(*
 * Leslie Lamport TLA+ formal specification for Sage Subsystems 5 & 6:
 *   - Shared `cordis.local.patch.yml` & generation remint concurrency (mcp.ts vs plugin-install.ts)
 *       BUG-5.1  : plugin-install.toggle hashes patchBytes without trailing '\n' while disk writer appends '\n'
 *       BUG-5.3  : mcpSave and pluginToggle lack cross-module mutex -> concurrent overwrite / lost update
 *       BUG-5.4a : normalizeHttpHeadersToRefs strips 'Bearer ' prefix from Bearer ${credential:MCP_*}
 *   - Renderer client sync monotonicity:
 *       BUG-6.1  : DevicePreferences returns existing saveInFlight and silently drops concurrent patch
 *       BUG-6.2a : actOnSession skips sequence increment -> stale background read overwrites fresh state
 *       BUG-6.3a : refreshAccount has no sequence fence -> stale signed-out read kicks signed-in user out
 *)
EXTENDS Naturals

CONSTANTS Fixed

VARIABLES
    \* Patch & Remint critical section (BUG-5.1, BUG-5.3, BUG-5.4a)
    mcpInCS,
    pluginInCS,
    diskPatchVer,          \* 0..4
    remintDigestMatches,   \* BOOLEAN
    bearerPreserved,       \* BOOLEAN
    \* DevicePreferences concurrent saves (BUG-6.1)
    prefSaveInFlight,      \* BOOLEAN
    themeSaved,            \* BOOLEAN
    densityRequested,      \* BOOLEAN
    densityAcked,          \* BOOLEAN
    densityPersisted,      \* BOOLEAN
    \* Client snapshot monotonicity (BUG-6.2a, BUG-6.3a)
    serverVersion,         \* 1..3
    clientVersion,         \* 1..3
    bgReadVersion,         \* 0..3 (0 = none in flight)
    monotonicViolated      \* BOOLEAN

vars == <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
          prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
          serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

Init ==
    /\ mcpInCS = FALSE
    /\ pluginInCS = FALSE
    /\ diskPatchVer = 0
    /\ remintDigestMatches = TRUE
    /\ bearerPreserved = TRUE
    /\ prefSaveInFlight = FALSE
    /\ themeSaved = FALSE
    /\ densityRequested = FALSE
    /\ densityAcked = FALSE
    /\ densityPersisted = FALSE
    /\ serverVersion = 1
    /\ clientVersion = 1
    /\ bgReadVersion = 0
    /\ monotonicViolated = FALSE

\* --- Patch & Remint writers (BUG-5.1, BUG-5.3, BUG-5.4a) ---
McpBeginSave ==
    /\ ~mcpInCS
    /\ diskPatchVer < 4
    /\ IF Fixed THEN ~pluginInCS ELSE TRUE  \* Fixed: shared local-patch mutex
    /\ mcpInCS' = TRUE
    \* BUG-5.4a: unfixed codec strips 'Bearer ' prefix from Bearer ${credential:MCP_*}
    /\ bearerPreserved' = IF ~Fixed THEN FALSE ELSE TRUE
    /\ UNCHANGED <<pluginInCS, diskPatchVer, remintDigestMatches,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

McpFinishSave ==
    /\ mcpInCS /\ diskPatchVer < 4
    /\ mcpInCS' = FALSE
    /\ diskPatchVer' = diskPatchVer + 1
    /\ UNCHANGED <<pluginInCS, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

PluginBeginToggle ==
    /\ ~pluginInCS
    /\ diskPatchVer < 4
    /\ IF Fixed THEN ~mcpInCS ELSE TRUE  \* Fixed: shared local-patch mutex
    /\ pluginInCS' = TRUE
    /\ UNCHANGED <<mcpInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

PluginFinishToggle ==
    /\ pluginInCS /\ diskPatchVer < 4
    /\ pluginInCS' = FALSE
    /\ diskPatchVer' = diskPatchVer + 1
    \* BUG-5.1: unfixed toggle hashes without trailing '\n' while atomic writer appends '\n'
    /\ remintDigestMatches' = IF ~Fixed THEN FALSE ELSE TRUE
    /\ UNCHANGED <<mcpInCS, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

\* --- DevicePreferences concurrent save (BUG-6.1) ---
StartThemeSave ==
    /\ ~prefSaveInFlight /\ ~themeSaved
    /\ prefSaveInFlight' = TRUE
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

ConcurrentDensitySave ==
    /\ prefSaveInFlight /\ ~densityRequested
    /\ densityRequested' = TRUE
    /\ IF ~Fixed THEN
           \* BUG-6.1: returns existing theme save promise -> drops density patch & acks saved!
           /\ densityAcked' = TRUE
           /\ UNCHANGED densityPersisted
       ELSE
           \* Fixed: queues/merges pending patch and flushes after current in-flight save completes
           /\ UNCHANGED <<densityAcked, densityPersisted>>
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

FinishPrefSave ==
    /\ prefSaveInFlight
    /\ themeSaved' = TRUE
    /\ IF Fixed /\ densityRequested THEN
           /\ densityPersisted' = TRUE
           /\ densityAcked' = TRUE
           /\ prefSaveInFlight' = FALSE
       ELSE
           /\ prefSaveInFlight' = FALSE
           /\ UNCHANGED <<densityAcked, densityPersisted>>
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   densityRequested, serverVersion, clientVersion, bgReadVersion, monotonicViolated>>

\* --- Client Snapshot Monotonicity (BUG-6.2a, BUG-6.3a) ---
StartBackgroundRead ==
    /\ bgReadVersion = 0
    /\ bgReadVersion' = serverVersion
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion, clientVersion, monotonicViolated>>

UserActionAdvancesState ==
    /\ serverVersion < 3
    /\ serverVersion' = serverVersion + 1
    /\ clientVersion' = serverVersion + 1
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   bgReadVersion, monotonicViolated>>

BackgroundReadReturns ==
    /\ bgReadVersion # 0
    /\ bgReadVersion' = 0
    /\ IF ~Fixed THEN
           \* BUG-6.2a / BUG-6.3a: lacks sequence fence -> stale read overwrites newer clientVersion!
           /\ IF bgReadVersion < clientVersion THEN monotonicViolated' = TRUE ELSE UNCHANGED monotonicViolated
           /\ clientVersion' = bgReadVersion
       ELSE
           \* Fixed: monotonic sequence drops stale background read
           /\ UNCHANGED <<clientVersion, monotonicViolated>>
    /\ UNCHANGED <<mcpInCS, pluginInCS, diskPatchVer, remintDigestMatches, bearerPreserved,
                   prefSaveInFlight, themeSaved, densityRequested, densityAcked, densityPersisted,
                   serverVersion>>

Next ==
    \/ McpBeginSave
    \/ McpFinishSave
    \/ PluginBeginToggle
    \/ PluginFinishToggle
    \/ StartThemeSave
    \/ ConcurrentDensitySave
    \/ FinishPrefSave
    \/ StartBackgroundRead
    \/ UserActionAdvancesState
    \/ BackgroundReadReturns

Spec == Init /\ [][Next]_vars

\* ================= SAFETY INVARIANTS =================

Inv_PatchSingleWriter ==
    ~(mcpInCS /\ pluginInCS)

Inv_PatchDigestCoherent ==
    remintDigestMatches

Inv_BearerPrefixPreserved ==
    bearerPreserved

Inv_NoDroppedPreferencePatch ==
    (~prefSaveInFlight /\ densityAcked) => densityPersisted

Inv_MonotonicClientProjection ==
    ~monotonicViolated

====
