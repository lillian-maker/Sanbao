/**
 * Sage-owned semantic theme tokens.
 *
 * Literal palette values live here so renderer styles can consume semantic CSS variables without
 * creating a second palette. The `unknown` selector is intentionally only a visual fallback: it
 * follows the browser's system color-scheme media query without changing the authoritative
 * `data-sage-theme-effective="unknown"` observation.
 */

export const SAGE_THEME_TOKEN_NAMES = Object.freeze([
  'canvas',
  'sidebar',
  'surface',
  'raised',
  'overlay',
  'bubble',
  'highlight',
  'ink',
  'muted',
  'faint',
  'quaternary',
  'divider',
  'divider-hairline',
  'border',
  'border-tertiary',
  'brand-border',
  'brand',
  'focus',
  'success',
  'warning',
  'danger',
  'action',
  'action-hover',
  'action-pressed',
  'action-text',
  'brand-action',
  'brand-action-hover',
  'tag-text',
  'disabled',
  'disabled-text',
  'radius',
  'shadow',
  'spacing',
  'motion',
] as const)

export type SageThemeTokenName = (typeof SAGE_THEME_TOKEN_NAMES)[number]
export type SageResolvedTheme = 'light' | 'dark'
export type SageThemeTokens = Readonly<Record<SageThemeTokenName, string>>

// Sage 2.0 UI Kit (2026-10-22 DESIGN_SPEC.md & tokens.json): light blue sidebar (#f1f7fc) with
// pure white canvas/surface (#ffffff) in light mode; pure black canvas (#000000) with dark neutral
// sidebar (#0d0d0f) and card surface (#151517) in dark mode. Action text stays #14243a across both.
const LIGHT_THEME_TOKENS: SageThemeTokens = Object.freeze({
  canvas: '#ffffff',
  sidebar: '#f1f7fc',
  surface: '#ffffff',
  raised: '#f4f7fb',
  overlay: '#d4e5f5',
  bubble: '#eef5fc',
  highlight: '#14243a',
  ink: '#202b38',
  muted: '#526171',
  faint: '#63758a',
  quaternary: '#7b8c9f',
  divider: '#e2e9f0',
  'divider-hairline': '#eef5fc',
  border: '#e2e9f0',
  'border-tertiary': '#dce5ef',
  'brand-border': '#aec8e2',
  brand: '#396397',
  focus: '#396397',
  success: '#246b50',
  warning: '#935011',
  danger: '#b44949',
  action: '#e7f1fb',
  'action-hover': '#aec8e2',
  'action-pressed': '#9fbfde',
  'action-text': '#14243a',
  'brand-action': '#aec8e2',
  'brand-action-hover': '#9fbfde',
  'tag-text': '#526b85',
  disabled: '#eff3f7',
  'disabled-text': '#7b8c9f',
  radius: '13px',
  shadow: '0 4px 16px rgba(20, 36, 58, 0.04)',
  spacing: '8px',
  motion: '140ms ease-out',
})

const DARK_THEME_TOKENS: SageThemeTokens = Object.freeze({
  canvas: '#000000',
  sidebar: '#0d0d0f',
  surface: '#151517',
  raised: '#121214',
  overlay: '#2c3d52',
  bubble: '#28282d',
  highlight: '#edf3f9',
  ink: '#edf3fa',
  muted: '#b7bac4',
  faint: '#a1b5ce',
  quaternary: '#8293a9',
  divider: '#303034',
  'divider-hairline': '#28282d',
  border: '#303034',
  'border-tertiary': '#36363b',
  'brand-border': '#7396bc',
  brand: '#aec8e2',
  focus: '#aec8e2',
  success: '#91c8ab',
  warning: '#dfc28c',
  danger: '#f19b9b',
  action: '#aec8e2',
  'action-hover': '#bed5eb',
  'action-pressed': '#9cbad9',
  'action-text': '#14243a',
  'brand-action': '#aec8e2',
  'brand-action-hover': '#bed5eb',
  'tag-text': '#b8cce3',
  disabled: '#232d3a',
  'disabled-text': '#8293a9',
  radius: '13px',
  shadow: '0 0 0 1px rgba(255, 255, 255, 0.08)',
  spacing: '8px',
  motion: '140ms ease-out',
})

export const SAGE_THEME_TOKENS: Readonly<Record<SageResolvedTheme, SageThemeTokens>> = Object.freeze({
  light: LIGHT_THEME_TOKENS,
  dark: DARK_THEME_TOKENS,
})

/** Geometry-only density roles stay independent from the light/dark palette. */
export const SAGE_DENSITY_TOKEN_NAMES = Object.freeze([
  'nav-item-padding',
  'main-padding',
  'card-padding',
  'row-gap',
  'control-min-height',
] as const)

export type SageDensityTokenName = (typeof SAGE_DENSITY_TOKEN_NAMES)[number]
export type SageResolvedDensity = 'comfortable' | 'compact'
export type SageDensityTokens = Readonly<Record<SageDensityTokenName, string>>

const COMFORTABLE_DENSITY_TOKENS: SageDensityTokens = Object.freeze({
  'nav-item-padding': '.72rem .75rem',
  'main-padding': '1.5rem clamp(1.25rem, 4vw, 4rem) 2rem',
  'card-padding': '1.25rem',
  'row-gap': '.55rem',
  'control-min-height': '2.5rem',
})

const COMPACT_DENSITY_TOKENS: SageDensityTokens = Object.freeze({
  'nav-item-padding': '.5rem .6rem',
  'main-padding': '1rem clamp(.9rem, 3vw, 2.5rem) 1.25rem',
  'card-padding': '1rem',
  'row-gap': '.4rem',
  'control-min-height': '2rem',
})

export const SAGE_DENSITY_TOKENS: Readonly<Record<SageResolvedDensity, SageDensityTokens>> = Object.freeze({
  comfortable: COMFORTABLE_DENSITY_TOKENS,
  compact: COMPACT_DENSITY_TOKENS,
})

function renderDeclarations(theme: SageResolvedTheme, indentation = '  '): string {
  const tokens = SAGE_THEME_TOKENS[theme]
  return [
    `${indentation}color-scheme: ${theme};`,
    ...SAGE_THEME_TOKEN_NAMES.map((name) => `${indentation}--sage-${name}: ${tokens[name]};`),
  ].join('\n')
}

function renderExplicitTheme(theme: SageResolvedTheme): string {
  return `:root[data-sage-theme-effective="${theme}"] {\n${renderDeclarations(theme)}\n}`
}

function renderSystemFallback(theme: SageResolvedTheme): string {
  return [
    `@media (prefers-color-scheme: ${theme}) {`,
    '  :root[data-sage-theme-effective="unknown"],',
    '  :root:not([data-sage-theme-effective]) {',
    renderDeclarations(theme, '    '),
    '  }',
    '}',
  ].join('\n')
}

/** Render the complete token sheet for the Sage product document. */
export function renderSageThemeTokenCss(): string {
  return [
    renderExplicitTheme('light'),
    renderExplicitTheme('dark'),
    renderSystemFallback('light'),
    renderSystemFallback('dark'),
  ].join('\n\n')
}

function renderDensityDeclarations(density: SageResolvedDensity, indentation = '  '): string {
  const tokens = SAGE_DENSITY_TOKENS[density]
  return SAGE_DENSITY_TOKEN_NAMES
    .map((name) => `${indentation}--sage-density-${name}: ${tokens[name]};`)
    .join('\n')
}

function renderExplicitDensity(density: SageResolvedDensity): string {
  return `:root[data-sage-density="${density}"] {\n${renderDensityDeclarations(density)}\n}`
}

function renderUnknownDensityFallback(): string {
  return [
    ':root[data-sage-density="unknown"],',
    ':root:not([data-sage-density]) {',
    renderDensityDeclarations('comfortable'),
    '}',
  ].join('\n')
}

/** Render density geometry without changing theme, typography, or business state. */
export function renderSageDensityTokenCss(): string {
  return [
    renderExplicitDensity('comfortable'),
    renderExplicitDensity('compact'),
    renderUnknownDensityFallback(),
  ].join('\n\n')
}
