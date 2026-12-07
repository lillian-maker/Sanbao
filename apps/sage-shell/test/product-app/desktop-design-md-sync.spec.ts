import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { resolveSageStyleTokens } from '../../src/product/theme-tokens.js'
import { SAGE_DESKTOP_CSS } from '../../src/product/app/desktop/styles.js'
import { SAGE_DESKTOP_CRAFT_CSS } from '../../src/product/app/desktop/ui/styles-craft.js'

const SHELL_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DESIGN_MD_PATH = join(SHELL_ROOT, 'DESIGN.md')
const CRAFT_PATH = join(SHELL_ROOT, 'src', 'product', 'app', 'desktop', 'ui', 'styles-craft.ts')

function parseFrontmatterColors(md: string): Record<string, string> {
  const fmMatch = md.match(/^---\n([\s\S]*?)\n---/u)
  if (fmMatch === null) throw new Error('DESIGN.md missing YAML frontmatter')
  const colorsBlock = fmMatch[1]!.match(/^colors:\n((?:  [^\n]+\n)+)/mu)
  if (colorsBlock === null) throw new Error('DESIGN.md missing colors map')
  const out: Record<string, string> = {}
  for (const line of colorsBlock[1]!.trimEnd().split('\n')) {
    const m = line.match(/^\s{2}([a-z0-9-]+):\s*"(#[0-9a-fA-F]{6})"/u)
    if (m !== null) out[m[1]!] = m[2]!.toLowerCase()
  }
  return out
}

describe('ADR-0635 DESIGN.md single-source sync and Wave 1 craft guardrails', () => {
  it('keeps DESIGN.md YAML color tokens 1:1 synced with resolved fashion-editorial light and dark tokens', () => {
    const md = readFileSync(DESIGN_MD_PATH, 'utf8')
    const colors = parseFrontmatterColors(md)
    const light = resolveSageStyleTokens('fashion-editorial', 'light')
    const dark = resolveSageStyleTokens('fashion-editorial', 'dark')

    expect(colors.primary).toBe(light.primary)
    expect(colors['on-primary']).toBe(light['primary-text'])
    expect(colors['primary-hover']).toBe(light['brand-action-hover'])
    expect(colors.brand).toBe(light.brand)
    expect(colors.unread).toBe(light.unread)
    expect(colors['on-brand']).toBe(light['unread-text'])
    expect(colors.canvas).toBe(light.canvas)
    expect(colors.sidebar).toBe(light.sidebar)
    expect(colors.surface).toBe(light.surface)
    expect(colors.raised).toBe(light.raised)
    expect(colors.overlay).toBe(light.overlay)
    expect(colors.ink).toBe(light.ink)
    expect(colors.muted).toBe(light.muted)
    expect(colors.faint).toBe(light.faint)
    expect(colors.border).toBe(light.border)
    expect(colors['border-tertiary']).toBe(light['border-tertiary'])
    expect(colors.success).toBe(light.success)
    expect(colors.warning).toBe(light.warning)
    expect(colors.danger).toBe(light.danger)

    expect(colors['dark-canvas']).toBe(dark.canvas)
    expect(colors['dark-sidebar']).toBe(dark.sidebar)
    expect(colors['dark-surface']).toBe(dark.surface)
    expect(colors['dark-raised']).toBe(dark.raised)
    expect(colors['dark-overlay']).toBe(dark.overlay)
    expect(colors['dark-ink']).toBe(dark.ink)
    expect(colors['dark-muted']).toBe(dark.muted)
    expect(colors['dark-primary']).toBe(dark.primary)
    expect(colors['dark-on-primary']).toBe(dark['primary-text'])
    expect(colors['dark-brand']).toBe(dark.brand)
    expect(colors['dark-success']).toBe(dark.success)
    expect(colors['dark-warning']).toBe(dark.warning)
    expect(colors['dark-danger']).toBe(dark.danger)
  })

  it('enforces perceptual oklab mixing (zero in-oklch neutral bug, zero legacy in-srgb mixes) and Wave 1 a11y/craft floors', () => {
    const craftLines = readFileSync(CRAFT_PATH, 'utf8').split('\n').length
    expect(craftLines).toBeLessThan(220)
    expect(SAGE_DESKTOP_CRAFT_CSS).not.toContain('/*')
    expect(SAGE_DESKTOP_CSS).toContain(SAGE_DESKTOP_CRAFT_CSS)
    expect(SAGE_DESKTOP_CSS).not.toContain('color-mix(in oklch')
    expect(SAGE_DESKTOP_CSS).not.toContain('color-mix(in srgb')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@media (prefers-contrast: more)')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@media (forced-colors: active)')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('@media (prefers-reduced-transparency: reduce)')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('font-kerning: normal')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('font-optical-sizing: auto')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('overscroll-behavior: none')
    expect(SAGE_DESKTOP_CRAFT_CSS).toContain('.sage-desktop .conversation { scroll-behavior: auto')
  })
})
