import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { packagingRoot } from '../scripts/lib.mjs'

// First-run catch (2026-10-10): macOS ships bash 3.2 as `env bash`, where `"${arr[@]}"` on an
// EMPTY array under `set -u` aborts with "unbound variable" — the signing script died on its
// normal empty-recovery-root path. The bash-3.2-safe idiom is `${arr[@]+"${arr[@]}"}`; this scan
// keeps every packaging shell script on it (mechanism over review), because the DMG chain runs
// on macOS, where 3.2 is the default interpreter.

const offenders = []
function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'staging' || entry.name === 'release') continue
      walk(path)
      continue
    }
    if (!entry.name.endsWith('.sh')) continue
    const source = readFileSync(path, 'utf8')
    const lines = source.split('\n')
    for (const [index, line] of lines.entries()) {
      // Any "${name[@]}" must sit inside the guarded form ${name[@]+"${name[@]}"} on the same line.
      for (const match of line.matchAll(/"?\$\{([A-Za-z_][A-Za-z0-9_]*)\[@\]\}/gu)) {
        const before = line.slice(Math.max(0, match.index - 40), match.index + match[0].length)
        const guarded = before.includes(`\${${match[1]}[@]+`)
        if (!guarded) offenders.push(`${path.replace(packagingRoot, 'packaging-sage')}:${index + 1}: ${line.trim()}`)
      }
    }
  }
}
const start = statSync(packagingRoot).isDirectory() ? packagingRoot : undefined
assert.ok(start !== undefined)
walk(packagingRoot)
assert.deepEqual(offenders, [], `unguarded bash-3.2-unsafe array expansions:\n${offenders.join('\n')}`)

// ADR-0364 D3/D5: no packaging shell script may copy, move, ditto, rsync, or install into
// /Applications; the only permitted /Applications reference in shell scripts is the DMG volume
// drag-install symlink (`ln -s /Applications "$payload/Applications"`).
const applicationsInstallViolations = []
function scanApplicationsWrites(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'staging' || entry.name === 'release' || entry.name === 'tests') continue
      scanApplicationsWrites(path)
      continue
    }
    if (!entry.name.endsWith('.sh')) continue
    const lines = readFileSync(path, 'utf8').split('\n')
    for (const [index, rawLine] of lines.entries()) {
      const line = rawLine.trim()
      if (line.startsWith('#') || !line.includes('/Applications')) continue
      if (line === 'ln -s /Applications "$payload/Applications"') continue
      applicationsInstallViolations.push(`${path.replace(packagingRoot, 'packaging-sage')}:${index + 1}: ${line}`)
    }
  }
}
scanApplicationsWrites(packagingRoot)
assert.deepEqual(
  applicationsInstallViolations,
  [],
  `packaging shell scripts must never write to /Applications:\n${applicationsInstallViolations.join('\n')}`,
)
process.stdout.write('[sage-packaging] bash 3.2 array-expansion safety verified\n')
