import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const shellRoot = fileURLToPath(new URL('../', import.meta.url))

describe('product app tsx boundary guard (ADR-0261)', () => {
  it('keeps src/product/app/**/*.tsx inside the product boundary vocabulary', () => {
    const appRoot = join(shellRoot, 'src/product/app')
    const tsxFiles = readdirSync(appRoot, { recursive: true }).filter((entry) => entry.endsWith('.tsx'))
    expect(tsxFiles.length).toBeGreaterThan(0)
    const forbidden = ['@deepseek-ai/', 'ctx.get(', 'localStorage', '__DSH_TRANSPORT__', 'data-sanbao-composer', '../host/']
    for (const entry of tsxFiles) {
      const text = readFileSync(join(appRoot, entry), 'utf8')
      for (const token of forbidden) {
        expect(text, `src/product/app/${entry} crosses the product boundary with ${JSON.stringify(token)}`).not.toContain(token)
      }
    }
  })
})
