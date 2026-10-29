/**
 * The one place that answers "does this freshly materialized root still match the runtime the
 * shipped compatibility matrix pins?"
 *
 * ## Why this exists as its own module
 *
 * The pair-pinning failure has recurred four times (77c41ff1 → 492591cb → 672c7099 → 754d061d):
 * a freshly built artifact set observed a `runtimeDescriptorDigest` the published matrix could
 * never match, so `POST /.sage/session/send` answered `matrix-pair-not-found` — first on one root,
 * then on the other, alternating with each re-publish.
 *
 * The `sage-profile-normalization` gate proves there is one normalization implementation and that
 * every install path runs it. That is necessary but not sufficient: it cannot see the bytes. The
 * missing half is a comparison against the published recording, and both places that already
 * computed an `artifactSetDigest` are the natural (and free) homes for it.
 *
 * ## What it compares, and what it deliberately does not
 *
 * It compares `artifactSetDigest` — the installed artifact set — against the recording the shipped
 * matrix was built from. It does NOT compare the whole `runtimeDescriptorDigest`: that digest also
 * covers provider/model/preset/capability-face fields that legitimately move without any install
 * change, and failing on those would make this check cry wolf on every product change. A
 * `artifactSetDigest` mismatch means the installed bytes differ, which is exactly the class that
 * silently invalidated the pinned pair four times.
 */

/** The shipped recording every materialized root is measured against. */
export const REOBSERVATION_FIXTURE_REL_PATH = 'apps/sage-shell/test/support/reobs-runtime-inventory.json'

export interface ArtifactDigestRecord {
  /** `sha256:` form, as the attestation and the recording both use. */
  readonly artifactSetDigest: string
  /** Repo-relative origin of the expectation, so a failure names where it came from. */
  readonly expectedFrom: string
}

/**
 * The recorded artifact-set digest. Returns `undefined` when the recording is missing or carries
 * no digest — an unreadable expectation is not a pass, and the caller must decide how loudly to
 * fail (the packaging chain refuses; the local CLI warns).
 */
export function readRecordedArtifactSetDigest(readFile: (path: string) => string | null): ArtifactDigestRecord | undefined {
  const text = readFile(REOBSERVATION_FIXTURE_REL_PATH)
  if (text === null || text === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object') return undefined
  const descriptor = (parsed as { descriptor?: unknown }).descriptor
  if (descriptor === null || typeof descriptor !== 'object') return undefined
  const host = (descriptor as { host?: unknown }).host
  if (host === null || typeof host !== 'object') return undefined
  const digest = (host as { artifactDigest?: unknown }).artifactDigest
  if (typeof digest !== 'string' || !/^sha256:[0-9a-f]{64}$/u.test(digest)) return undefined
  return { artifactSetDigest: digest, expectedFrom: REOBSERVATION_FIXTURE_REL_PATH }
}

/**
 * Compare one observed artifact-set digest against the recorded one.
 *
 * @returns `null` when they agree, or a message naming both digests and the next step.
 */
export function compareArtifactSetDigest(
  observed: string,
  recorded: ArtifactDigestRecord,
): string | null {
  if (observed === recorded.artifactSetDigest) return null
  return [
    'the materialized artifact set does not match the runtime the shipped compatibility matrix pins',
    `  observed: ${observed}`,
    `  recorded: ${recorded.artifactSetDigest}`,
    `  recorded in: ${recorded.expectedFrom}`,
    '',
    'Sending a message from this root would answer matrix-pair-not-found.',
    'The install paths now share one normalization, so a mismatch here means the recording is stale',
    'or the install inputs moved (dependencies, lockfile, pnpm version, projection policy).',
    'Re-record and re-publish per ADR-0326 before treating this build as shippable.',
  ].join('\n')
}

export interface RecordedOverlayAndCapabilityFacts {
  readonly overlayPolicyDigest: string
  readonly capabilities: readonly unknown[]
  readonly observedAt: string
  readonly expectedFrom: string
}

export function readRecordedOverlayAndCapabilityFacts(
  readFile: (path: string) => string | null,
): RecordedOverlayAndCapabilityFacts | undefined {
  const text = readFile(REOBSERVATION_FIXTURE_REL_PATH)
  if (text === null || text === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object') return undefined
  const descriptor = (parsed as { descriptor?: unknown }).descriptor
  const evidence = (parsed as { evidence?: unknown }).evidence
  if (descriptor === null || typeof descriptor !== 'object' || evidence === null || typeof evidence !== 'object') {
    return undefined
  }
  const overlayPolicyDigest = (descriptor as { overlayPolicyDigest?: unknown }).overlayPolicyDigest
  const capabilities = (descriptor as { capabilities?: unknown }).capabilities
  const observedAt = (evidence as { observedAt?: unknown }).observedAt
  if (
    typeof overlayPolicyDigest !== 'string'
    || !/^sha256:[0-9a-f]{64}$/u.test(overlayPolicyDigest)
    || !Array.isArray(capabilities)
    || typeof observedAt !== 'string'
    || observedAt.trim() === ''
    || Number.isNaN(Date.parse(observedAt))
  ) {
    return undefined
  }
  return {
    overlayPolicyDigest,
    capabilities,
    observedAt,
    expectedFrom: REOBSERVATION_FIXTURE_REL_PATH,
  }
}

export function compareOverlayAndCapabilityFacts(
  observed: {
    readonly overlayPolicyDigest: string
    readonly capabilities: readonly unknown[]
  },
  recorded: RecordedOverlayAndCapabilityFacts,
): string | null {
  if (observed.overlayPolicyDigest !== recorded.overlayPolicyDigest) {
    return [
      `OVERLAY STALE: computed overlayPolicyDigest=${observed.overlayPolicyDigest} recorded=${recorded.overlayPolicyDigest}.`,
      `  recorded in: ${recorded.expectedFrom}`,
      'Re-publish via ADR-0326 D3; the target semantic half would not match.',
    ].join('\n')
  }
  const computedFace = JSON.stringify(observed.capabilities)
  const recordedFace = JSON.stringify(recorded.capabilities)
  if (computedFace !== recordedFace) {
    return [
      `CAPABILITY STALE: computed face=${computedFace} recorded=${recordedFace}.`,
      `  recorded in: ${recorded.expectedFrom}`,
      'Re-publish via ADR-0326 D3; the descriptor capability face would not match.',
    ].join('\n')
  }
  return null
}
