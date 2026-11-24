#!/usr/bin/env bash

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
# shellcheck source=lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

usage() {
  cat <<'EOF'
usage: bash packaging-sage/notarize.sh --app <staging/Sage.app> <--plan|--execute> [--replace]
       bash packaging-sage/notarize.sh --dmg <release/Sage-*.dmg> --app <staging/Sage.app> <--plan|--execute> [--replace]

--plan records the intended notarytool submit / stapler / receipt flow without touching Apple.
--execute submits the target to the notary service, staples the ticket on Accepted, and writes
sage.notarization-receipt.v1 evidence. --dmg additionally rewrites the DMG manifest so its
artifact digest covers the stapled bytes.
EOF
}

app=''
dmg=''
mode=''
replace=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --app)
      [[ $# -ge 2 ]] || die '--app requires a path'
      app="$2"
      shift 2
      ;;
    --dmg)
      [[ $# -ge 2 ]] || die '--dmg requires a path'
      dmg="$2"
      shift 2
      ;;
    --plan)
      [[ -z "$mode" ]] || die 'choose exactly one of --plan or --execute'
      mode='plan'
      shift
      ;;
    --execute)
      [[ -z "$mode" ]] || die 'choose exactly one of --plan or --execute'
      mode='execute'
      shift
      ;;
    --replace)
      replace=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      usage >&2
      die "unknown argument: $1"
      ;;
  esac
done

[[ -n "$mode" ]] || die 'choose exactly one of --plan or --execute'
[[ -n "$app" ]] || die '--app is required'
prepare_output_roots
NOTARIZED="$(config_value signing.notarized)"
[[ "$NOTARIZED" == 'true' ]] || die 'this product config batch is not notarized (signing.notarized != true)'
PROFILE="$(config_value notarization.keychainProfile)"
[[ -n "$PROFILE" ]] || die 'notarization.keychainProfile is required'
DMG_FILE="$(config_value dmg.fileName)"

app="$(canonical_existing_path "$app")"
assert_descendant_path "$app" "$STAGING_ROOT"
[[ "$(basename "$app")" == 'Sage.app' ]] || die 'notarization app source must be named Sage.app'

UUID_PATTERN='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
# Observed 2026-11-25: a 467 MB app zip sat In Progress for ~2h50m on Apple's side before
# Accepted — the submission outlives the local --wait client, so the watchdog must cover
# realistic queue depth, not a fast-path guess. 6h still bounds a genuinely stuck submit.
SUBMIT_TIMEOUT_SECONDS=21600

# Everything this function prints on stdout is captured as the submission id, so diagnostics
# go to stderr and tool output is appended to the retained submit log. The submit target and
# the staple target differ for the app leg: notarytool consumes the ditto zip, but stapler
# only accepts .app/.dmg/.pkg — stapling the zip would be a silent no-op.
submit_and_staple() {
  local target="$1"
  local kind="$2"
  local work="$3"
  local staple_target="$4"
  local submit_log="$work/notarytool-submit.log"
  local submit_pid
  local elapsed=0
  local submit_status=0
  local state

  # notarytool has no client-side deadline; poll the child state (a zombie still answers
  # kill -0, so ps stat is the honest liveness probe) under an explicit watchdog.
  xcrun notarytool submit "$target" --keychain-profile "$PROFILE" --wait > "$submit_log" 2>&1 &
  submit_pid=$!
  while :; do
    state="$(ps -p "$submit_pid" -o stat= 2>/dev/null | tr -d '[:space:]')"
    [[ -z "$state" || "$state" == Z* ]] && break
    if [[ "$elapsed" -ge "$SUBMIT_TIMEOUT_SECONDS" ]]; then
      kill "$submit_pid" 2>/dev/null || true
      wait "$submit_pid" 2>/dev/null || true
      printf '[sage-packaging] ERROR: notarytool submission exceeded %ss for %s; submit log: %s\n' \
        "$SUBMIT_TIMEOUT_SECONDS" "$kind" "$submit_log" >&2
      return 1
    fi
    sleep 5
    elapsed=$((elapsed + 5))
  done
  wait "$submit_pid" || submit_status=$?
  if [[ "$submit_status" -ne 0 ]]; then
    printf '[sage-packaging] ERROR: notarytool submit failed for %s (status %s); submit log: %s\n' \
      "$kind" "$submit_status" "$submit_log" >&2
    return "$submit_status"
  fi

  local submission_id
  submission_id="$(grep -oE "$UUID_PATTERN" "$submit_log" | head -n 1 || true)"
  if [[ -z "$submission_id" ]]; then
    printf '[sage-packaging] ERROR: notarytool output carried no submission id; submit log: %s\n' "$submit_log" >&2
    return 1
  fi
  local status_line
  status_line="$(grep -iE 'status:' "$submit_log" | tail -n 1 || true)"
  if [[ "$status_line" != *[Aa]ccepted* ]]; then
    local diagnostic="$STAGING_ROOT/notarization-failure-$kind-$(printf '%s' "$submission_id" | tr '[:upper:]' '[:lower:]').log"
    if xcrun notarytool log "$submission_id" --keychain-profile "$PROFILE" > "$diagnostic" 2>&1; then
      printf '[sage-packaging] ERROR: notarization %s submission %s was not Accepted (%s); diagnostic: %s\n' \
        "$kind" "$submission_id" "$status_line" "$diagnostic" >&2
    else
      printf '[sage-packaging] ERROR: notarization %s submission %s was not Accepted (%s); notarytool log fetch failed; submit log: %s\n' \
        "$kind" "$submission_id" "$status_line" "$submit_log" >&2
    fi
    return 1
  fi

  if ! xcrun stapler staple "$staple_target" >> "$submit_log" 2>&1; then
    printf '[sage-packaging] ERROR: stapler staple failed for %s; submit log: %s\n' "$kind" "$submit_log" >&2
    return 1
  fi
  if ! xcrun stapler validate "$staple_target" >> "$submit_log" 2>&1; then
    printf '[sage-packaging] ERROR: stapler validate failed for %s; submit log: %s\n' "$kind" "$submit_log" >&2
    return 1
  fi
  printf '%s\n' "$submission_id"
}

notarize_app() {
  local signing_receipt="$app.signing-receipt.json"
  local notarization_receipt="$app.notarization-receipt.json"
  [[ -f "$signing_receipt" && ! -L "$signing_receipt" ]] \
    || die 'Sage.app.signing-receipt.json is required; run the explicit signing step first'
  assert_descendant_path "$notarization_receipt" "$STAGING_ROOT"
  if [[ -e "$notarization_receipt" || -L "$notarization_receipt" ]]; then
    [[ "$replace" -eq 1 ]] \
      || die 'Sage.app.notarization-receipt.json already exists; pass --replace to resubmit'
  fi

  if [[ "$mode" == 'plan' ]]; then
    say 'notarization plan (app): ditto zip -> notarytool submit --wait -> stapler staple -> stapler validate -> write/verify notarization receipt'
    return 0
  fi

  require_command codesign
  require_command ditto
  require_command xcrun
  # Pre-staple proof: the signing receipt's tree digest must still match the live app, which
  # also proves the app has not already been stapled.
  node "$PACKAGING_SAGE_ROOT/scripts/verify-signing-receipt.mjs" "$app" "$signing_receipt"
  codesign --verify --deep --strict "$app" || die 'Sage.app seal is invalid before notarization'

  local work
  work="$(mktemp -d "$STAGING_ROOT/.notarize-app.XXXXXX")"
  chmod 700 "$work"
  local submission_id
  if ! ditto -c -k --keepParent "$app" "$work/Sage-app.zip"; then
    remove_owned_path "$work" "$STAGING_ROOT" || true
    die 'failed to package Sage.app for notarytool submission'
  fi
  if ! submission_id="$(submit_and_staple "$work/Sage-app.zip" app "$work" "$app")"; then
    remove_owned_path "$work" "$STAGING_ROOT" || true
    die 'app notarization failed'
  fi
  remove_owned_path "$work" "$STAGING_ROOT" || true

  node "$PACKAGING_SAGE_ROOT/scripts/write-notarization-receipt.mjs" \
    "$app" app "$submission_id" "$notarization_receipt"
  node "$PACKAGING_SAGE_ROOT/scripts/verify-notarization-receipt.mjs" "$app" "$notarization_receipt"
  node "$PACKAGING_SAGE_ROOT/scripts/verify-signing-receipt.mjs" \
    "$app" "$signing_receipt" "$notarization_receipt"
  say "notarized and stapled ${app#$REPO_ROOT/} (submission $submission_id)"
}

notarize_dmg() {
  local release_dmg="$dmg"
  local dmg_manifest="$release_dmg.manifest.json"
  local dmg_notarization_receipt="$release_dmg.notarization-receipt.json"
  local installed_root="$STAGING_ROOT/installed-copy"
  local installed_app="$installed_root/Sage.app"
  local installed_notarization_receipt="$installed_root/Sage.app.notarization-receipt.json"

  [[ "$(basename "$release_dmg")" == "$DMG_FILE" ]] \
    || die "DMG filename must be $DMG_FILE; observed $(basename "$release_dmg")"
  [[ -f "$release_dmg" && ! -L "$release_dmg" ]] || die "release DMG is missing: $release_dmg"
  [[ -f "$dmg_manifest" && ! -L "$dmg_manifest" ]] \
    || die 'DMG manifest is missing; run dmg.sh --execute first'
  assert_descendant_path "$dmg_notarization_receipt" "$RELEASE_ROOT"
  [[ -d "$installed_app" && ! -L "$installed_app" ]] \
    || die 'installed-copy evidence is missing; run dmg.sh --execute first'
  [[ -f "$installed_notarization_receipt" && ! -L "$installed_notarization_receipt" ]] \
    || die 'installed-copy notarization receipt is missing; the app must be notarized before dmg.sh'
  if [[ -e "$dmg_notarization_receipt" || -L "$dmg_notarization_receipt" ]]; then
    [[ "$replace" -eq 1 ]] \
      || die "$dmg_notarization_receipt already exists; pass --replace to resubmit"
  fi

  if [[ "$mode" == 'plan' ]]; then
    say 'notarization plan (dmg): notarytool submit --wait -> stapler staple -> stapler validate -> write/verify receipt -> rewrite DMG manifest'
    return 0
  fi

  require_command xcrun
  node "$PACKAGING_SAGE_ROOT/scripts/verify-notarization-receipt.mjs" \
    "$installed_app" "$installed_notarization_receipt"

  local work
  work="$(mktemp -d "$STAGING_ROOT/.notarize-dmg.XXXXXX")"
  chmod 700 "$work"
  local submission_id
  if ! submission_id="$(submit_and_staple "$release_dmg" dmg "$work" "$release_dmg")"; then
    remove_owned_path "$work" "$STAGING_ROOT" || true
    die 'DMG notarization failed'
  fi

  # Stapling rewrote the DMG bytes, so the manifest written by dmg.sh is stale. Rebuild the
  # source manifest from the staged app and re-issue the receipt against the stapled image.
  node "$PACKAGING_SAGE_ROOT/scripts/write-manifest.mjs" "$app" "$work/source-app.manifest.json" signed
  node "$PACKAGING_SAGE_ROOT/scripts/write-dmg-receipt.mjs" \
    "$release_dmg" \
    "$work/source-app.manifest.json" \
    "$installed_root/Sage.app.manifest.json" \
    "$installed_root/Sage.app.signing-receipt.json" \
    "$installed_root/volume-inventory.json" \
    "$dmg_manifest" \
    "$installed_notarization_receipt"
  remove_owned_path "$work" "$STAGING_ROOT" || true

  node "$PACKAGING_SAGE_ROOT/scripts/write-notarization-receipt.mjs" \
    "$release_dmg" dmg "$submission_id" "$dmg_notarization_receipt"
  node "$PACKAGING_SAGE_ROOT/scripts/verify-notarization-receipt.mjs" \
    "$release_dmg" "$dmg_notarization_receipt"
  say "notarized and stapled ${release_dmg#$REPO_ROOT/} (submission $submission_id); manifest rewritten for stapled bytes"
}

if [[ -n "$dmg" ]]; then
  dmg="$(canonical_existing_path "$dmg")"
  assert_descendant_path "$dmg" "$RELEASE_ROOT"
  notarize_dmg
else
  notarize_app
fi
