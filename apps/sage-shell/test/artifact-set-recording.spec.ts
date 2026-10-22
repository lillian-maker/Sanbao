import { describe, expect, it } from 'vitest'

import {
  REOBSERVATION_FIXTURE_REL_PATH,
  compareArtifactSetDigest,
  readRecordedArtifactSetDigest,
} from '../src/profile/artifact-set-recording.js'

/**
 * The recorded artifact-set digest is what a materialized root is measured against.
 *
 * These cases exist because the pair-pinning failure recurred four times, and each time the only
 * detector was a real send answering `matrix-pair-not-found`. A comparison that silently passes —
 * on a missing recording, on a malformed one, or on any observed value — would be worse than no
 * comparison: it would look like coverage.
 */
describe('the shipped artifact-set recording', () => {
  const digest = `sha256:${'a'.repeat(64)}`

  it('reads the digest from the recording the matrix was published against', () => {
    const recorded = readRecordedArtifactSetDigest((path) =>
      path === REOBSERVATION_FIXTURE_REL_PATH
        ? JSON.stringify({ descriptor: { host: { artifactDigest: digest } } })
        : null)
    expect(recorded).toEqual({ artifactSetDigest: digest, expectedFrom: REOBSERVATION_FIXTURE_REL_PATH })
  })

  it('answers undefined, never a vacuous pass, when the recording cannot be trusted', () => {
    // Missing, unparseable, wrongly shaped, and wrongly typed digests are all "no expectation".
    expect(readRecordedArtifactSetDigest(() => null)).toBeUndefined()
    expect(readRecordedArtifactSetDigest(() => '')).toBeUndefined()
    expect(readRecordedArtifactSetDigest(() => 'not json')).toBeUndefined()
    expect(readRecordedArtifactSetDigest(() => JSON.stringify({}))).toBeUndefined()
    expect(readRecordedArtifactSetDigest(() => JSON.stringify({ descriptor: {} }))).toBeUndefined()
    expect(readRecordedArtifactSetDigest(() => JSON.stringify({ descriptor: { host: {} } }))).toBeUndefined()
    // A digest that is not the canonical `sha256:<64 hex>` form is not an expectation either.
    expect(readRecordedArtifactSetDigest(() =>
      JSON.stringify({ descriptor: { host: { artifactDigest: 'sha256:short' } } }))).toBeUndefined()
  })

  it('says yes only for an identical digest', () => {
    const recorded = { artifactSetDigest: digest, expectedFrom: 'test' }
    expect(compareArtifactSetDigest(digest, recorded)).toBeNull()
  })

  it('rejects a one-character difference rather than treating digests as近似', () => {
    const recorded = { artifactSetDigest: digest, expectedFrom: 'test' }
    const different = `sha256:${'a'.repeat(63)}b`
    const message = compareArtifactSetDigest(different, recorded)
    expect(message).not.toBeNull()
    expect(message).toContain('does not match')
    expect(message).toContain(different)
    expect(message).toContain(recorded.artifactSetDigest)
  })

  it('rejects the digest a pre-fix developer root actually reported', () => {
    // The historical value is the point: this is the exact byte difference that made
    // `POST /.sage/session/send` answer `matrix-pair-not-found` on every dev machine.
    const packaged = { artifactSetDigest: digest, expectedFrom: 'test' }
    const preFixDevRoot = 'sha256:3520888f787e3ca6bc5dd8b7072cb9d13bcd71e49de5f9432b284613831909b9'
    expect(compareArtifactSetDigest(preFixDevRoot, packaged)).not.toBeNull()
  })
})
