import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { SAGE_DESKTOP_CSS } from '../../src/product/app/desktop/styles.js'

const DESKTOP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'product', 'app', 'desktop')

function walkTsx(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkTsx(full, out)
    else if (entry.name.endsWith('.tsx')) out.push(full)
  }
  return out
}

describe('ADR-0632 zero static orphan CSS classes across desktop TSX', () => {
  it('defines a rule in SAGE_DESKTOP_CSS for every static className token used under desktop/', () => {
    const defined = new Set([...SAGE_DESKTOP_CSS.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/gu)].map((m) => m[1]!))
    const orphans: string[] = []
    for (const file of walkTsx(DESKTOP_DIR)) {
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(/className="([^"{}]+)"/gu)) {
        for (const token of match[1]!.trim().split(/\s+/u)) {
          if (token === '' || defined.has(token)) continue
          orphans.push(`${relative(DESKTOP_DIR, file)}: .${token}`)
        }
      }
    }
    expect(orphans).toEqual([])
  })
})
