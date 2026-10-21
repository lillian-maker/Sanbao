/** Wave voice (2026-10-21): the locally stored settings families behind `/.sage/settings`.
 *
 * One sealed device document at `<root>/preferences/settings.v1` (schema `sage.settings.v1`,
 * mode 0600, shared `.device-key` with the display preferences), written atomically. The wire
 * parser lives in appservice/contracts.ts and is reused here, so what the route accepts and
 * what the file stores can never drift apart. A save failure is a refusal (undefined), never a
 * silent keep — the surface reverts to the stored value on its next read.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  readVoiceSettingsValues,
  type SettingsStatus,
  type VoiceSettingsValues,
} from '../appservice/contracts.js'

import { createDeviceSealer } from './draft-store.js'

export interface SettingsStoreDeps {
  readonly file: string
  readonly now: () => string
  readonly randomKey: () => Buffer
}

export interface SettingsWriteRequest {
  readonly family: 'voice'
  readonly patch: Partial<VoiceSettingsValues>
}

export interface SettingsStore {
  readonly snapshot: () => SettingsStatus
  /** Merge one validated patch and return the new snapshot; undefined means the write failed. */
  readonly save: (request: SettingsWriteRequest) => SettingsStatus | undefined
}

const FILE_VERSION = 'sage.settings.v1'

export function createSettings(deps: SettingsStoreDeps): SettingsStore {
  const sealer = createDeviceSealer({
    keyFile: join(deps.file, '..', '.device-key'),
    directory: join(deps.file, '..'),
    randomKey: deps.randomKey,
  })

  const read = (): SettingsStatus => {
    const empty: SettingsStatus = { families: { voice: readVoiceSettingsValues(null) }, savedAt: null }
    if (!existsSync(deps.file)) return empty
    try {
      if (statSync(deps.file).size > 64 * 1024) return empty
      const opened = sealer.open(readFileSync(deps.file))
      if (opened === null || typeof opened !== 'object' || Array.isArray(opened)) return empty
      const record = opened as Record<string, unknown>
      if (record.schemaVersion !== FILE_VERSION || typeof record.savedAt !== 'string') return empty
      const families = record.families
      const voice = families !== null && typeof families === 'object' && !Array.isArray(families)
        ? (families as Record<string, unknown>).voice
        : null
      return { families: { voice: readVoiceSettingsValues(voice) }, savedAt: record.savedAt }
    } catch {
      return empty
    }
  }

  return {
    snapshot: read,
    save(request) {
      const current = read()
      const values = readVoiceSettingsValues({
        ...current.families.voice,
        ...request.patch,
      })
      const savedAt = deps.now()
      try {
        mkdirSync(join(deps.file, '..'), { recursive: true, mode: 0o700 })
        const temporary = `${deps.file}.tmp`
        writeFileSync(temporary, sealer.seal({
          schemaVersion: FILE_VERSION,
          families: { voice: values },
          savedAt,
        }), { mode: 0o600 })
        renameSync(temporary, deps.file)
      } catch {
        return undefined
      }
      return { families: { voice: values }, savedAt }
    },
  }
}
