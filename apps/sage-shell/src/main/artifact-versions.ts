/** R13: artifact version history and diff over the ONE version the artifact store has actually
 *  confirmed readable. No second version store is invented here: `record.version` is the only
 *  version main holds, so the list has at most one row, and a diff either names that same version
 *  on both sides (empty hunks, with the reason stated) or reports the missing version by name. */
import type { ArtifactDiff, ArtifactVersionList } from '../appservice/contracts.js'

import type { ArtifactRecord } from './artifacts.js'

export interface ArtifactVersionPorts {
  readonly artifactVersions: (request: { readonly artifactId: string }) => ArtifactVersionList
  readonly artifactDiff: (request: {
    readonly artifactId: string
    readonly fromVersion: string
    readonly toVersion: string
  }) => ArtifactDiff
}

export function createArtifactVersions(recordFor: (artifactId: string) => ArtifactRecord | undefined): ArtifactVersionPorts {
  return {
    artifactVersions: (request) => {
      const record = recordFor(request.artifactId)
      if (record === undefined) return { state: 'unavailable', reason: 'artifact-unknown' }
      return {
        state: 'read',
        versions: [{
          artifactId: record.artifactId,
          version: record.version,
          savedAt: record.observedAt,
          size: record.bytes,
        }],
      }
    },
    artifactDiff: (request) => {
      const record = recordFor(request.artifactId)
      if (record === undefined) return { state: 'unavailable', reason: 'artifact-unknown' }
      if (request.fromVersion !== record.version || request.toVersion !== record.version) {
        return { state: 'unavailable', reason: 'artifact-version-unknown' }
      }
      return {
        state: 'read',
        artifactId: record.artifactId,
        fromVersion: request.fromVersion,
        toVersion: request.toVersion,
        hunks: [],
        note: '只保留一个已确认可读的版本，没有更早版本可比较。',
      }
    },
  }
}

/** R13: both DTOs are closed; the validators live with the producer so a wire change cannot
 *  update one half. */
export function isArtifactVersionList(value: unknown): value is ArtifactVersionList {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state'])
      && (record.reason === 'artifact-unknown' || record.reason === 'artifact-versions-unavailable')
  }
  if (record.state !== 'read' || !hasExactKeys(record, ['state', 'versions']) || !Array.isArray(record.versions)) return false
  return record.versions.every((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false
    const row = entry as Record<string, unknown>
    return hasExactKeys(row, ['artifactId', 'savedAt', 'size', 'version'])
      && typeof row.artifactId === 'string' && row.artifactId !== ''
      && typeof row.version === 'string' && row.version !== ''
      && typeof row.savedAt === 'string' && row.savedAt !== ''
      && (row.size === null || (Number.isSafeInteger(row.size) && (row.size as number) >= 0))
  })
}

export function isArtifactDiff(value: unknown): value is ArtifactDiff {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state'])
      && (record.reason === 'artifact-unknown'
        || record.reason === 'artifact-version-unknown'
        || record.reason === 'artifact-versions-unavailable')
  }
  if (record.state !== 'read'
    || !hasExactKeys(record, ['artifactId', 'fromVersion', 'hunks', 'note', 'state', 'toVersion'])
    || !Array.isArray(record.hunks)) return false
  if (typeof record.artifactId !== 'string' || record.artifactId === '') return false
  if (typeof record.fromVersion !== 'string' || record.fromVersion === '') return false
  if (typeof record.toVersion !== 'string' || record.toVersion === '') return false
  if (record.note !== null && typeof record.note !== 'string') return false
  return record.hunks.every((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false
    const hunk = entry as Record<string, unknown>
    return hasExactKeys(hunk, ['kind', 'text'])
      && (hunk.kind === 'added' || hunk.kind === 'removed' || hunk.kind === 'unchanged')
      && typeof hunk.text === 'string'
  })
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}
