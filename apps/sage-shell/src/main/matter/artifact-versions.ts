/** R13 + Wave 3 F07 (ADR-0521): artifact version history and two-version line diff over
 *  confirmed snapshots in `ArtifactRecord.history` (falling back to `[record.version]` when
 *  a record predates multi-snapshot tracking). */
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs'
import type {
  ArtifactAllListResult,
  ArtifactCard,
  ArtifactDiff,
  ArtifactExportResult,
  ArtifactKind,
  ArtifactVersionList,
} from '../../appservice/contracts.js'

import type { ArtifactRecord } from './artifacts.js'

const MAX_ARTIFACT_EXPORT_BYTES = 4 * 1024 * 1024
const TEXT_EXPORT_KINDS = new Set<ArtifactKind>(['markdown', 'csv', 'html', 'code', 'text'])

function mimeTypeForArtifact(kind: ArtifactKind, name: string): string {
  const lower = name.toLowerCase()
  if (kind === 'markdown' || lower.endsWith('.md')) return 'text/markdown;charset=utf-8'
  if (kind === 'csv' || lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'text/csv;charset=utf-8'
  if (kind === 'html' || lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html;charset=utf-8'
  if (kind === 'code' || kind === 'text') return 'text/plain;charset=utf-8'
  if (kind === 'pdf' || lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.svg')) return 'image/svg+xml'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return 'application/octet-stream'
}

export interface ArtifactVersionPorts {
  readonly artifactVersions: (request: { readonly artifactId?: string }) => ArtifactVersionList
  readonly artifactDiff: (request: {
    readonly artifactId: string
    readonly fromVersion: string
    readonly toVersion: string
  }) => ArtifactDiff
  readonly artifactExport: (request: { readonly artifactId: string }) => ArtifactExportResult
  readonly artifactListAll: () => ArtifactAllListResult
}

function buildLineDiffHunks(
  fromText: string,
  toText: string,
): readonly { readonly kind: 'added' | 'removed' | 'unchanged'; readonly text: string }[] {
  if (fromText === toText) return []
  const fromLines = fromText.replace(/\r\n?/gu, '\n').split('\n')
  const toLines = toText.replace(/\r\n?/gu, '\n').split('\n')
  const maxLines = Math.max(fromLines.length, toLines.length)
  const hunks: { kind: 'added' | 'removed' | 'unchanged'; text: string }[] = []
  for (let i = 0; i < Math.min(maxLines, 120); i += 1) {
    const a = fromLines[i]
    const b = toLines[i]
    if (a === b && a !== undefined) {
      hunks.push({ kind: 'unchanged', text: a })
    } else {
      if (a !== undefined) hunks.push({ kind: 'removed', text: a })
      if (b !== undefined) hunks.push({ kind: 'added', text: b })
    }
  }
  return hunks
}

export function createArtifactVersions(
  recordFor: (artifactId: string) => ArtifactRecord | undefined,
  listAllCards?: () => readonly (ArtifactCard & { readonly matterRef: string })[],
): ArtifactVersionPorts {
  return {
    artifactVersions: (request) => {
      const record = recordFor(request.artifactId ?? '')
      if (record === undefined) return { state: 'unavailable', reason: 'artifact-unknown' }
      const history = record.history !== undefined && record.history.length > 0
        ? record.history
        : [{ version: record.version, savedAt: record.observedAt, size: record.bytes }]
      return {
        state: 'read',
        versions: history.map((h) => ({
          artifactId: record.artifactId,
          version: h.version,
          savedAt: h.savedAt,
          size: h.size,
        })),
      }
    },
    artifactDiff: (request) => {
      const record = recordFor(request.artifactId)
      if (record === undefined) return { state: 'unavailable', reason: 'artifact-unknown' }
      const history = record.history
      if (history !== undefined && history.length > 0) {
        const fromSnap = history.find((h) => h.version === request.fromVersion)
        const toSnap = history.find((h) => h.version === request.toVersion)
        if (fromSnap === undefined || toSnap === undefined) {
          return { state: 'unavailable', reason: 'artifact-version-unknown' }
        }
        if (fromSnap.version === toSnap.version) {
          return {
            state: 'read',
            artifactId: record.artifactId,
            fromVersion: request.fromVersion,
            toVersion: request.toVersion,
            hunks: [],
            note: history.length === 1 ? '只保留一个已确认可读的版本，没有更早版本可比较。' : null,
          }
        }
        if (fromSnap.snapshotText === undefined || toSnap.snapshotText === undefined) {
          return {
            state: 'read',
            artifactId: record.artifactId,
            fromVersion: request.fromVersion,
            toVersion: request.toVersion,
            hunks: [],
            note: '二进制或超长版本仅记录元数据，不支持逐行文本对比。',
          }
        }
        return {
          state: 'read',
          artifactId: record.artifactId,
          fromVersion: request.fromVersion,
          toVersion: request.toVersion,
          hunks: buildLineDiffHunks(fromSnap.snapshotText, toSnap.snapshotText),
          note: null,
        }
      }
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
    artifactExport: (request) => {
      const record = recordFor(request.artifactId)
      if (record === undefined) return { state: 'unavailable', reason: 'artifact-unknown' }
      const mimeType = mimeTypeForArtifact(record.kind, record.name)
      const isText = TEXT_EXPORT_KINDS.has(record.kind)
      if (record.path !== '' && existsSync(record.path)) {
        try {
          if (lstatSync(record.path).isSymbolicLink()) {
            return { state: 'unavailable', reason: 'artifact-symlink-refused' }
          }
          const st = statSync(record.path)
          if (st.size > MAX_ARTIFACT_EXPORT_BYTES) {
            return { state: 'unavailable', reason: 'artifact-too-large' }
          }
          const buf = readFileSync(record.path)
          return {
            state: 'read',
            artifactId: record.artifactId,
            name: record.name,
            mimeType,
            encoding: isText ? 'utf8' : 'base64',
            content: buf.toString(isText ? 'utf8' : 'base64'),
            bytes: buf.byteLength,
          }
        } catch {
          return { state: 'unavailable', reason: 'artifact-content-unavailable' }
        }
      }
      const fallbackText = record.history?.at(-1)?.snapshotText
      if (fallbackText !== undefined) {
        const buf = Buffer.from(fallbackText, 'utf8')
        if (buf.byteLength > MAX_ARTIFACT_EXPORT_BYTES) {
          return { state: 'unavailable', reason: 'artifact-too-large' }
        }
        return {
          state: 'read',
          artifactId: record.artifactId,
          name: record.name,
          mimeType,
          encoding: 'utf8',
          content: fallbackText,
          bytes: buf.byteLength,
        }
      }
      return { state: 'unavailable', reason: 'artifact-content-unavailable' }
    },
    artifactListAll: () => ({
      state: 'read',
      cards: listAllCards === undefined ? [] : [...listAllCards()],
    }),
  }
}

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

export function isArtifactExportResult(value: unknown): value is ArtifactExportResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state'])
      && (record.reason === 'artifact-unknown'
        || record.reason === 'artifact-symlink-refused'
        || record.reason === 'artifact-too-large'
        || record.reason === 'artifact-content-unavailable'
        || record.reason === 'artifact-versions-unavailable')
  }
  if (record.state !== 'read'
    || !hasExactKeys(record, ['artifactId', 'bytes', 'content', 'encoding', 'mimeType', 'name', 'state'])) return false
  return typeof record.artifactId === 'string' && record.artifactId !== ''
    && typeof record.name === 'string' && record.name !== ''
    && typeof record.mimeType === 'string' && record.mimeType !== ''
    && (record.encoding === 'utf8' || record.encoding === 'base64')
    && typeof record.content === 'string'
    && typeof record.bytes === 'number' && Number.isSafeInteger(record.bytes) && record.bytes >= 0
}

export function isArtifactAllListResult(value: unknown): value is ArtifactAllListResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return hasExactKeys(record, ['reason', 'state']) && record.reason === 'artifact-versions-unavailable'
  }
  if (record.state !== 'read' || !hasExactKeys(record, ['cards', 'state']) || !Array.isArray(record.cards)) return false
  return record.cards.every((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false
    const row = entry as Record<string, unknown>
    return typeof row.artifactId === 'string' && row.artifactId !== ''
      && typeof row.matterRef === 'string' && row.matterRef !== ''
      && typeof row.name === 'string' && row.name !== ''
      && typeof row.kind === 'string'
      && typeof row.version === 'string' && row.version !== ''
      && typeof row.state === 'string'
      && typeof row.observedAt === 'string'
  })
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}
