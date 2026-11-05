import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export type WriteResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: 'persistence-unavailable' }

export function quarantineCorruptFile(filePath: string): void {
  try {
    renameSync(filePath, `${filePath}.corrupt-${randomUUID()}`)
  } catch {}
}

export function readJsonArrayWithCorruptBackup<T>(filePath: string): readonly T[] {
  if (!existsSync(filePath)) return []
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
    if (!Array.isArray(parsed)) {
      quarantineCorruptFile(filePath)
      return []
    }
    return parsed as T[]
  } catch {
    quarantineCorruptFile(filePath)
    return []
  }
}

export function writeAtomicJson0600(filePath: string, value: unknown): WriteResult {
  const tmp = `${filePath}.${randomUUID()}.tmp`
  try {
    mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 })
    writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(tmp, filePath)
    return { ok: true }
  } catch {
    try { rmSync(tmp, { force: true }) } catch {}
    return { ok: false, code: 'persistence-unavailable' }
  }
}

export function appendBoundedJsonArray0600<T>(
  filePath: string,
  item: T,
  maxItems = 200,
): { readonly ok: true; readonly rows: readonly T[] } | { readonly ok: false; readonly code: 'persistence-unavailable' } {
  const next = [...readJsonArrayWithCorruptBackup<T>(filePath), item].slice(-maxItems)
  const written = writeAtomicJson0600(filePath, next)
  if (!written.ok) return written
  return { ok: true, rows: next }
}

export function loadPersistedArray<T>(filePath: string | undefined, key: string): T[] {
  if (filePath === undefined || !existsSync(filePath)) return []
  try {
    const raw = readFileSync(filePath)
    const text = raw.toString('utf8')
    if (!Buffer.from(text, 'utf8').equals(raw)) {
      quarantineCorruptFile(filePath)
      return []
    }
    const parsed: unknown = JSON.parse(text)
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray((parsed as Record<string, unknown>)[key])) {
      return (parsed as Record<string, T[]>)[key] ?? []
    }
    quarantineCorruptFile(filePath)
  } catch {
    quarantineCorruptFile(filePath)
  }
  return []
}

export function savePersistedArray(filePath: string | undefined, key: string, rows: readonly unknown[]): WriteResult {
  if (filePath === undefined) return { ok: true }
  return writeAtomicJson0600(filePath, { schemaVersion: 1, [key]: rows })
}
