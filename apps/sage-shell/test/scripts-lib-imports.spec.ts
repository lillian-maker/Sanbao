/** Every built module a maintenance script loads must have a source file (ADR-0557).
 *
 *  The scripts under `scripts/` import the build output by path — `lib('main/x.js')` through a
 *  local helper, or a literal `../lib/main/x.js`. No gate runs these scripts, so a source file
 *  that moves leaves them pointing at nothing until someone runs one by hand. */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))

function sourceOf(libPath: string): string | undefined {
  const stem = libPath.replace(/\.(?:js|cjs)$/u, '')
  return ['.ts', '.tsx', '.cts', '.js'].map((ext) => join(shellRoot, 'src', stem + ext)).find((file) => existsSync(file))
}

describe('maintenance scripts load built modules that still have a source', () => {
  it('resolves every lib path named in scripts/*.mjs', () => {
    const scripts = readdirSync(join(shellRoot, 'scripts')).filter((name) => name.endsWith('.mjs'))
    const references: string[] = []
    const missing: string[] = []
    for (const script of scripts) {
      const text = readFileSync(join(shellRoot, 'scripts', script), 'utf8')
      const paths = [
        ...[...text.matchAll(/\blib\(\s*['"]([^'"]+\.c?js)['"]\s*\)/gu)].map((match) => match[1]!),
        ...[...text.matchAll(/['"]\.\.\/lib\/([^'"]+\.c?js)['"]/gu)].map((match) => match[1]!),
      ]
      for (const path of paths) {
        references.push(`${script}: ${path}`)
        if (sourceOf(path) === undefined) missing.push(`${script}: lib/${path}`)
      }
    }
    // An empty scan would pass without reading anything.
    expect(references.length).toBeGreaterThan(30)
    expect(missing).toEqual([])
  })
})
