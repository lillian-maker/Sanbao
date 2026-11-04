import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export function readJsonArrayWithCorruptBackup<T>(filePath: string): readonly T[] {
  if (!existsSync(filePath)) return []
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    try { renameSync(filePath, `${filePath}.corrupt-${String(Date.now())}`) } catch {}
    return []
  }
}

export function writeAtomicJson0600(filePath: string, value: unknown): boolean {
  const tmp = `${filePath}.${randomUUID()}.tmp`
  try {
    mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 })
    writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(tmp, filePath)
    return true
  } catch {
    try { rmSync(tmp, { force: true }) } catch {}
    return false
  }
}

export function appendBoundedJsonArray0600<T>(filePath: string, item: T, maxItems = 200): readonly T[] {
  const next = [...readJsonArrayWithCorruptBackup<T>(filePath), item].slice(-maxItems)
  writeAtomicJson0600(filePath, next)
  return next
}
