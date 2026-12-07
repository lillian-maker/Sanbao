/** R13/F10 (帧 56): read-only artifact version history and the two-version diff.
 *  Both routes are device-local GETs; `unavailable` names its reason and never renders
 *  as an empty history. The diff is an observation — it writes nothing back.
 *  Wire types come from appservice/contracts.ts — the renderer never re-declares them. */
import { SAGE_REQUEST_TIMEOUT_MS } from '../../../contracts.js'
import type {
  ArtifactAllListResult,
  ArtifactDiff,
  ArtifactExportResult,
  ArtifactVersionList,
} from '../../../../appservice/contracts.js'
import { isRecord } from '../../../../base/record.js'

async function getJson(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(SAGE_REQUEST_TIMEOUT_MS) })
    return await response.json().catch(() => undefined)
  } catch {
    return undefined
  }
}

export async function fetchArtifactVersions(artifactId: string): Promise<ArtifactVersionList> {
  const body = await getJson(`/.sage/artifacts/versions?artifactId=${encodeURIComponent(artifactId)}`)
  if (!isRecord(body)) return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
  if (body.state === 'unavailable' && typeof body.reason === 'string') {
    return { state: 'unavailable', reason: body.reason as 'artifact-unknown' | 'artifact-versions-unavailable' }
  }
  if (body.state === 'read' && Array.isArray(body.versions)) {
    return body as unknown as ArtifactVersionList
  }
  return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
}

export async function fetchArtifactDiff(artifactId: string, fromVersion: string, toVersion: string): Promise<ArtifactDiff> {
  const query = `artifactId=${encodeURIComponent(artifactId)}&from=${encodeURIComponent(fromVersion)}&to=${encodeURIComponent(toVersion)}`
  const body = await getJson(`/.sage/artifacts/diff?${query}`)
  if (!isRecord(body)) return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
  if (body.state === 'unavailable' && typeof body.reason === 'string') {
    return { state: 'unavailable', reason: body.reason as 'artifact-unknown' | 'artifact-version-unknown' | 'artifact-versions-unavailable' }
  }
  if (body.state === 'read' && Array.isArray(body.hunks)) {
    return body as unknown as ArtifactDiff
  }
  return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
}

export async function fetchAllDesktopArtifacts(): Promise<ArtifactAllListResult> {
  const body = await getJson('/.sage/artifacts/versions?scope=all')
  if (!isRecord(body)) return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
  if (body.state === 'unavailable' && typeof body.reason === 'string') {
    return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
  }
  if (body.state === 'read' && Array.isArray(body.cards)) {
    return body as unknown as ArtifactAllListResult
  }
  return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
}

export async function exportDesktopArtifact(artifactId: string): Promise<ArtifactExportResult> {
  if (artifactId === '') return { state: 'unavailable', reason: 'artifact-unknown' }
  const body = await getJson(`/.sage/artifacts/versions?artifactId=${encodeURIComponent(artifactId)}&download=1`)
  if (!isRecord(body)) return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
  if (body.state === 'unavailable' && typeof body.reason === 'string') {
    return body as unknown as ArtifactExportResult
  }
  if (
    body.state === 'read'
    && typeof body.artifactId === 'string'
    && typeof body.name === 'string'
    && typeof body.mimeType === 'string'
    && (body.encoding === 'utf8' || body.encoding === 'base64')
    && typeof body.content === 'string'
    && typeof body.bytes === 'number'
  ) {
    return body as unknown as ArtifactExportResult
  }
  return { state: 'unavailable', reason: 'artifact-versions-unavailable' }
}
