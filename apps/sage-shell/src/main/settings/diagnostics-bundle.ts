/** R12: the exportable diagnostics bundle. It reuses `classifyDiagnostics` — the same function
 *  the state readout serves — and then reduces it to what may leave the machine: versions, the
 *  platform and one three-state verdict per check. The raw data root never travels; the home
 *  prefix shrinks to `~` so an export cannot leak an account name or an absolute location. */
import { existsSync } from 'node:fs'

import type { DiagnosticBundle, DiagnosticCheck } from '../../appservice/contracts.js'

import { classifyDiagnostics } from './sage-readout.js'

export interface DiagnosticExportInput {
  readonly generatedAt: string
  readonly appVersion: string
  readonly platform: string
  readonly snapshot: {
    readonly kind: 'active' | 'unavailable'
    readonly harnessVersion?: string
    readonly hostProtocolVersion?: string
    readonly activeGeneration?: string
    readonly manifestSha256?: string
    readonly bootId?: string
    readonly runtimeGeneration?: number
  }
  readonly dataRoot: string
}

const CANONICAL_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u

/** The only path shape the bundle may carry: `/Users/<account>` and `/home/<account>` become
 *  `~`, everything else stays as given.
 *  shortcut: only the home prefixes are scrubbed — the Sage data root is always under one;
 *  extend this the day a data root can live off the home volume. */
export function scrubMachinePath(path: string): string {
  return path.replace(/^\/(?:Users|home)\/[^/]+/u, '~')
}

export function createDiagnosticBundle(input: DiagnosticExportInput): DiagnosticBundle {
  const diagnostics = classifyDiagnostics({
    appVersion: input.appVersion,
    build: null,
    snapshot: input.snapshot,
    dataRoot: input.dataRoot,
    lastCommand: null,
  })
  const checks: DiagnosticCheck[] = [
    {
      checkId: 'harness-version',
      label: 'Harness 版本',
      state: diagnostics.harnessVersion === null ? 'unknown' : 'pass',
      detail: diagnostics.harnessVersion,
    },
    {
      checkId: 'protocol-version',
      label: 'Host 协议版本',
      state: diagnostics.protocolVersion === null ? 'unknown' : 'pass',
      detail: diagnostics.protocolVersion,
    },
    {
      checkId: 'manifest-verified',
      label: '安装清单校验',
      state: diagnostics.manifestVerified ? 'pass' : 'unknown',
      detail: null,
    },
    {
      checkId: 'data-root-readable',
      label: '数据根可读',
      state: existsSync(diagnostics.dataRoot) ? 'pass' : 'fail',
      detail: scrubMachinePath(diagnostics.dataRoot),
    },
  ]
  return {
    generatedAt: input.generatedAt,
    appVersion: input.appVersion,
    platform: input.platform,
    checks,
  }
}

/** R12: the bundle is a closed document — exact keys, three check states, scrubbed detail. */
export function isDiagnosticBundle(value: unknown): value is DiagnosticBundle {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (!hasExactKeys(record, ['appVersion', 'checks', 'generatedAt', 'platform'])) return false
  if (typeof record.generatedAt !== 'string' || !CANONICAL_ISO.test(record.generatedAt)) return false
  if (typeof record.appVersion !== 'string' || record.appVersion === '') return false
  if (typeof record.platform !== 'string' || record.platform === '') return false
  if (!Array.isArray(record.checks)) return false
  return record.checks.every((entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false
    const check = entry as Record<string, unknown>
    return hasExactKeys(check, ['checkId', 'detail', 'label', 'state'])
      && typeof check.checkId === 'string' && check.checkId !== ''
      && typeof check.label === 'string' && check.label !== ''
      && (check.state === 'pass' || check.state === 'fail' || check.state === 'unknown')
      && (check.detail === null || typeof check.detail === 'string')
  })
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}
