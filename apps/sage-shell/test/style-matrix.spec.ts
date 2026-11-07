/** ADR-0440 / B7-3: the named style matrix (Figma frames 84-98).
 *
 *  The whole risk of this feature is that a style quietly becomes a second palette, or that
 *  choosing one silently changes a role nobody重新 sampled. These specs pin the three properties
 *  that make the overlay model safe: the standard style is inert, an overlay only touches the
 *  roles it names, and every shipped value still comes from the frame PNGs.
 */
import { describe, expect, it } from 'vitest'
import {
  SAGE_STYLE_LABELS,
  SAGE_STYLE_NAMES,
  SAGE_STYLE_OVERLAYS,
  SAGE_THEME_TOKEN_NAMES,
  SAGE_THEME_TOKENS,
  renderSageStyleTokenCss,
  resolveSageStyleTokens,
} from '../src/product/theme-tokens.js'

const NON_STANDARD = SAGE_STYLE_NAMES.filter((name) => name !== 'sage')

describe('the Sage style matrix', () => {
  it('ships exactly the five frame styles plus the standard kit, each with its frame label', () => {
    expect([...SAGE_STYLE_NAMES]).toEqual([
      'sage', 'sharp-electric', 'fashion-editorial', 'comfortable-legible', 'minimal-focus', 'dark',
    ])
    // Labels come from the frame notes verbatim so the selector and the design cannot drift.
    expect(SAGE_STYLE_LABELS['sharp-electric']).toBe('新锐 · 电光')
    expect(SAGE_STYLE_LABELS['fashion-editorial']).toBe('时尚 · 编辑')
    expect(SAGE_STYLE_LABELS['comfortable-legible']).toBe('舒适 · 易读')
    expect(SAGE_STYLE_LABELS['minimal-focus']).toBe('极简 · 专注')
    expect(SAGE_STYLE_LABELS.dark).toBe('深色模式')
  })

  it('keeps the standard style inert so choosing it cannot regress the shipped look', () => {
    // This is the property that makes the default free: `sage` restates nothing and emits no CSS.
    expect(Object.keys(SAGE_STYLE_OVERLAYS.sage)).toHaveLength(0)
    expect(renderSageStyleTokenCss()).not.toContain('data-sage-style="sage"')
    for (const base of ['light', 'dark'] as const) {
      expect(resolveSageStyleTokens('sage', base)).toEqual(SAGE_THEME_TOKENS[base])
    }
  })

  it('lets every non-standard style restate only real roles, never a role it invents', () => {
    const known = new Set<string>(SAGE_THEME_TOKEN_NAMES)
    for (const style of NON_STANDARD) {
      const overlay = SAGE_STYLE_OVERLAYS[style]
      // A misspelled role would otherwise be silently dropped by the spread and look "applied".
      for (const role of Object.keys(overlay)) {
        expect(known.has(role), `${style}.${role} is not a theme role`).toBe(true)
      }
      // Each style must actually look different from the kit, or it is a label with no pixels.
      expect(Object.keys(overlay).length, `${style} restates nothing`).toBeGreaterThan(6)
    }
  })

  it('resolves an overlay onto the base palette without dropping untouched roles', () => {
    for (const style of NON_STANDARD) {
      for (const base of ['light', 'dark'] as const) {
        const resolved = resolveSageStyleTokens(style, base)
        // Every role stays present: a partial overlay must never produce an undefined CSS var.
        expect(Object.keys(resolved)).toEqual([...SAGE_THEME_TOKEN_NAMES])
        for (const role of SAGE_THEME_TOKEN_NAMES) {
          expect(typeof resolved[role], `${style}.${base}.${role}`).toBe('string')
          expect(resolved[role]).not.toBe('')
        }
        // And the named roles really are the overlay's own values.
        for (const [role, value] of Object.entries(SAGE_STYLE_OVERLAYS[style])) {
          expect(resolved[role as keyof typeof resolved]).toBe(value)
        }
      }
    }
  })

  it('renders one selector per non-standard style, in token syntax', () => {
    const css = renderSageStyleTokenCss()
    for (const style of NON_STANDARD) {
      expect(css).toContain(`:root[data-sage-style="${style}"]`)
    }
    // No second namespace and no second declaration site: every rule must be the attribute
    // selector this file owns. (`data-sage-style=` contains `style=`, so the inline-attribute
    // check has to name the attribute form it forbids rather than a substring that always matches.)
    expect(css).not.toContain('--sb-')
    expect(css).not.toContain('sanbao')
    expect(css).not.toMatch(/\sstyle=/u)
    // Five sheets, separated — the standard one contributes nothing at all.
    expect(css.split(':root[data-sage-style="').length - 1).toBe(NON_STANDARD.length)
  })

  it('keeps the sampled frame colours exactly, so a drift shows up as a red test', () => {
    // Values measured from assets/figma-reference/2026-11-06-final/{084,087,090,093,096}.png.
    expect(SAGE_STYLE_OVERLAYS['sharp-electric']).toMatchObject({ canvas: '#ffffff', sidebar: '#f8f7ff', brand: '#6f5bf7', accent: '#cff240' })
    expect(SAGE_STYLE_OVERLAYS['fashion-editorial']).toMatchObject({ canvas: '#fcfbf9', sidebar: '#f6f3ee', brand: '#d5273c' })
    expect(SAGE_STYLE_OVERLAYS['comfortable-legible']).toMatchObject({ canvas: '#ffffff', sidebar: '#f9f8f5', brand: '#07717e' })
    expect(SAGE_STYLE_OVERLAYS['minimal-focus']).toMatchObject({ canvas: '#ffffff', sidebar: '#fbfbfb', accent: '#ff7227' })
    expect(SAGE_STYLE_OVERLAYS.dark).toMatchObject({ canvas: '#121c25', sidebar: '#1a2430', brand: '#4878a8' })
  })
})
