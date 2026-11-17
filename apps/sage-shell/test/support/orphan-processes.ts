import { execFileSync } from 'node:child_process'

import { expect } from 'vitest'

/** Every live process whose command line names one of these roots. */
export function orphanLines(...roots: readonly string[]): string[] {
  const listing = execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' })
  return listing.split('\n').filter((line) => roots.some((root) => root !== '' && line.includes(root)))
}

/**
 * Bounded wait for the app and its host to finish exiting (A09/A10).
 *
 * Five specs sampled a fixed 300–500 ms window and then asserted "no orphan process". That encoded
 * "the host boots and exits within the window". Measured 2026-11-18: the 53 generated expert
 * presets add ~1.8 s to boot, so a healthy product read as an orphan in whichever spec happened to
 * sample first — the failure moved from `all-pages-sweep` to `desktop-first-run` between runs.
 *
 * A bounded wait keeps the assertion's meaning — nothing tied to these roots may survive — without
 * coupling it to boot cost. A process that truly leaks still fails, because the deadline is finite.
 */
export async function expectNoOrphans(roots: readonly string[], label: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  let lines = orphanLines(...roots)
  while (lines.length > 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100))
    lines = orphanLines(...roots)
  }
  expect(lines, label).toEqual([])
}
