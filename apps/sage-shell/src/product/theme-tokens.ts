/**
 * Sage-owned semantic theme tokens.
 *
 * Literal palette values live here so renderer styles can consume semantic CSS variables without
 * creating a second palette. The `unknown` selector is intentionally only a visual fallback: it
 * follows the browser's system color-scheme media query without changing the authoritative
 * `data-sage-theme-effective="unknown"` observation.
 */

import { SAGE_APPROVED_PAINTS } from './theme-paints.js'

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
  // ADR-0440 / B7-3: the second saturated colour the style matrix uses (new-acid for 新锐,
  // orange-red for 极简). It exists so a style does not overload `brand` with two different jobs:
  // 极简 keeps `brand` black for controls and still needs one signal colour for badges.
  'accent',
  'primary',
  'primary-text',
  'unread',
  'unread-text',
  'attachment',
  'link',
  'field-border',
  'canvas-tertiary',
  'radius',
  'shadow',
  'spacing',
  'motion',
] as const)

export type SageThemeTokenName = (typeof SAGE_THEME_TOKEN_NAMES)[number]
export type SageResolvedTheme = 'light' | 'dark'
export type SageThemeTokens = Readonly<Record<SageThemeTokenName, string>>

// Figma 最终版（2026-11-06，锁定版本 2418744910092471861）实测调色板：颜色值逐节点取自
// figma.json 的 fills/strokes/text 样本（.scratch/figma-sync/palette-extract.json）。
// 语义角色：ink/muted/faint = 正文三级文字；#edf2f8 = 内容卡与选中面；#ebf1f8 = 选项 chip 与
// 徽标底；#dce5ee = 卡片/输入框描边；#eaf0f5 = 1px 发丝线；action = 实心品牌主按钮（白字）。
const LIGHT_THEME_TOKENS: SageThemeTokens = Object.freeze({
  canvas: '#ffffff',
  sidebar: '#f6f8fc',
  surface: '#ffffff',
  raised: '#edf2f8',
  overlay: '#edf2f8',
  bubble: '#ebf1f8',
  highlight: '#14243a',
  ink: '#16283c',
  muted: '#526578',
  faint: '#63758a',
  quaternary: '#b9c5d1',
  divider: '#dce5ee',
  'divider-hairline': '#eaf0f5',
  border: '#dce5ee',
  'border-tertiary': '#eaf0f5',
  'brand-border': '#7396bc',
  brand: '#396397',
  focus: '#396397',
  success: '#2e7d5b',
  warning: '#9a5b13',
  danger: '#b44949',
  action: '#396397',
  'action-hover': '#2e5384',
  'action-pressed': '#274670',
  'action-text': '#ffffff',
  'brand-action': '#396397',
  'brand-action-hover': '#4a76ad',
  'tag-text': '#396397',
  disabled: '#edf2f8',
  'disabled-text': '#b9c5d1',
  accent: '#9a5b13',
  primary: '#396397',
  'primary-text': '#ffffff',
  unread: '#ebf1f8',
  'unread-text': '#396397',
  attachment: '#edf2f8',
  link: '#396397',
  'field-border': '#396397',
  'canvas-tertiary': '#63758a',
  radius: '14px',
  shadow: '0 8px 24px rgba(22, 40, 60, 0.06)',
  spacing: '8px',
  motion: '140ms ease-out',
})

// Figma 深色模式（S096–S098）实测：canvas #0f151c、sidebar #141b24、卡片 #1d2631/#1c2a3b、
// 最高表面 #2a3644；正文 #e6edf5/#a7b4c2/#8593a3；主按钮 #4a76ad 白字；品牌胶囊 #396397。
// 语义徽标（#fbf3e6/#9a5b13、#e6f2ec/#2e7d5b）在深色下保持浅底深字。
const DARK_THEME_TOKENS: SageThemeTokens = Object.freeze({
  canvas: '#0f151c',
  sidebar: '#141b24',
  surface: '#1d2631',
  raised: '#1c2a3b',
  overlay: '#2a3644',
  bubble: '#2a3644',
  highlight: '#e6edf5',
  ink: '#e6edf5',
  muted: '#a7b4c2',
  faint: '#8593a3',
  quaternary: '#3a4757',
  divider: '#2a3644',
  'divider-hairline': '#1f2933',
  border: '#2a3644',
  'border-tertiary': '#1f2933',
  'brand-border': '#4a76ad',
  brand: '#4a76ad',
  focus: '#4a76ad',
  success: '#2e7d5b',
  warning: '#9a5b13',
  danger: '#f19b9b',
  action: '#4a76ad',
  'action-hover': '#5b90c4',
  'action-pressed': '#396397',
  'action-text': '#ffffff',
  'brand-action': '#396397',
  'brand-action-hover': '#4a76ad',
  'tag-text': '#e6edf5',
  disabled: '#2a3644',
  'disabled-text': '#3a4757',
  accent: '#9a5b13',
  primary: '#4a76ad',
  'primary-text': '#ffffff',
  unread: '#2a3644',
  'unread-text': '#4a76ad',
  attachment: '#1c2a3b',
  link: '#4a76ad',
  'field-border': '#4a76ad',
  'canvas-tertiary': '#8593a3',
  radius: '14px',
  shadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
  spacing: '8px',
  motion: '140ms ease-out',
})

export const SAGE_THEME_TOKENS: Readonly<Record<SageResolvedTheme, SageThemeTokens>> = Object.freeze({
  light: LIGHT_THEME_TOKENS,
  dark: DARK_THEME_TOKENS,
})

/**
 * ADR-0440 / B7-3: the four named visual styles plus dark mode, from Figma frames 84-98.
 *
 * These are OVERLAYS, not a second palette. Each style only names the roles that make it
 * recognisable; every role it does not name falls through to the pinned light/dark palette above.
 * That keeps one owner (D1 of ADR-0257) while making "新锐·电光" expressible, and it means a future
 * token addition does not force four more literals.
 *
 * Every value below was sampled from the shipped frame PNG at
 * `assets/figma-reference/2026-11-06-final/` — measured, not chosen:
 *   - canvas / sidebar / brand / accent came from a full-row histogram of the frame
 *   - `canvas` is the most frequent surface colour on the body row
 *   - `sidebar` is the most frequent colour down the left rail
 *   - `brand` is the dominant saturated colour in the upper band (badges, update button, links)
 *   - `accent` is the second, deliberately different saturated colour where the design uses one
 */
export const SAGE_STYLE_NAMES = Object.freeze([
  'sage',
  'sharp-electric',
  'fashion-editorial',
  'comfortable-legible',
  'minimal-focus',
  'dark',
] as const)

export type SageStyleName = (typeof SAGE_STYLE_NAMES)[number]

/** Human labels, matching the frame notes verbatim so the selector and the design agree. */
export const SAGE_STYLE_LABELS: Readonly<Record<SageStyleName, string>> = Object.freeze({
  sage: '标准',
  'sharp-electric': '新锐 · 电光',
  'fashion-editorial': '时尚 · 编辑',
  'comfortable-legible': '舒适 · 易读',
  'minimal-focus': '极简 · 专注',
  dark: '深色模式',
})

/** Only the roles a style actually restates. Absent roles fall through to the base palette. */
export type SageStyleOverlay = Readonly<Partial<Record<SageThemeTokenName, string>>>

/** Frame 84-86: cold lavender rail, electric violet brand, acid-lime second accent, big radii. */
const SHARP_ELECTRIC: SageStyleOverlay = Object.freeze({
  canvas: '#ffffff',
  sidebar: '#f8f7ff',
  surface: '#ffffff',
  raised: '#f4f3ff',
  overlay: '#e6e2ff',
  bubble: '#f3f1ff',
  highlight: '#1a1939',
  ink: '#26244a',
  muted: '#5b5776',
  faint: '#6f6b8c',
  quaternary: '#8a86a6',
  divider: '#e9e6f8',
  'divider-hairline': '#f3f1ff',
  border: '#e9e6f8',
  'border-tertiary': '#ded9f5',
  'brand-border': '#b3a8fa',
  brand: '#6f5bf7',
  focus: '#6f5bf7',
  action: '#edeaff',
  'action-hover': '#b3a8fa',
  'action-pressed': '#9c8ff8',
  'action-text': '#26244a',
  'brand-action': '#6f5bf7',
  'brand-action-hover': '#5c47f5',
  'tag-text': '#4f3fbd',
  accent: '#cff240',
  radius: '18px',
  shadow: '0 6px 20px rgba(111, 91, 247, 0.10)',
  motion: '160ms ease-out',
})

/** Frame 87-89: warm paper, crimson markers, near-square corners, hard black input outline. */
const FASHION_EDITORIAL: SageStyleOverlay = Object.freeze({
  canvas: '#fcfbf9',
  sidebar: '#f6f3ee',
  surface: '#fcfbf9',
  raised: '#f7f4ef',
  overlay: '#efe9e1',
  bubble: '#f6f3ee',
  highlight: '#151515',
  ink: '#1f1c19',
  muted: '#5f5850',
  faint: '#736b62',
  quaternary: '#8d8579',
  divider: '#e7e0d6',
  'divider-hairline': '#f2ede5',
  border: '#e7e0d6',
  'border-tertiary': '#ddd4c7',
  'brand-border': '#d5273c',
  brand: '#d5273c',
  focus: '#151515',
  action: '#f0e9e0',
  'action-hover': '#ddd4c7',
  'action-pressed': '#d0c5b5',
  'action-text': '#1f1c19',
  'brand-action': '#151515',
  'brand-action-hover': '#2b2b2b',
  'tag-text': '#6b3f2e',
  accent: '#d5273c',
  radius: '3px',
  shadow: '0 1px 0 rgba(21, 21, 21, 0.10)',
  motion: '110ms linear',
})

/** Frame 90-92: soft warm white, deep teal throughout, medium radii, generous leading. */
const COMFORTABLE_LEGIBLE: SageStyleOverlay = Object.freeze({
  canvas: '#ffffff',
  sidebar: '#f9f8f5',
  surface: '#ffffff',
  raised: '#f7f6f2',
  overlay: '#e4e9e5',
  bubble: '#f4f7f4',
  highlight: '#192a28',
  ink: '#22322f',
  muted: '#536461',
  faint: '#677874',
  quaternary: '#7f8f8b',
  divider: '#e5e8e3',
  'divider-hairline': '#f2f4f0',
  border: '#e5e8e3',
  'border-tertiary': '#d8ddd6',
  'brand-border': '#7fb3b8',
  brand: '#07717e',
  focus: '#07717e',
  action: '#e8f2f3',
  'action-hover': '#bad8db',
  'action-pressed': '#a3cbcf',
  'action-text': '#192a28',
  'brand-action': '#07717e',
  'brand-action-hover': '#05606b',
  'tag-text': '#0a5b64',
  accent: '#07717e',
  radius: '12px',
  shadow: '0 4px 14px rgba(7, 113, 126, 0.08)',
  motion: '170ms ease-out',
})

/** Frame 93-95: neutral white, almost no colour, orange-red only on badges, small radii. */
const MINIMAL_FOCUS: SageStyleOverlay = Object.freeze({
  canvas: '#ffffff',
  sidebar: '#fbfbfb',
  surface: '#ffffff',
  raised: '#f7f7f7',
  overlay: '#ececec',
  bubble: '#f4f4f4',
  highlight: '#0a0a0a',
  ink: '#111111',
  muted: '#5a5a5a',
  faint: '#6e6e6e',
  quaternary: '#8a8a8a',
  divider: '#e8e8e8',
  'divider-hairline': '#f2f2f2',
  border: '#e8e8e8',
  'border-tertiary': '#dcdcdc',
  'brand-border': '#c9c9c9',
  brand: '#111111',
  focus: '#111111',
  action: '#ededed',
  'action-hover': '#dcdcdc',
  'action-pressed': '#cccccc',
  'action-text': '#111111',
  'brand-action': '#111111',
  'brand-action-hover': '#2a2a2a',
  'tag-text': '#4a4a4a',
  accent: '#ff7227',
  radius: '7px',
  shadow: 'none',
  motion: '100ms linear',
})

/** Frame 96-98 深色模式：与 DARK_THEME_TOKENS 同一 Figma 实测调色板，并补齐语义/禁用角色，
 *  使深色样式在任何 theme-effective 下都不回落到亮色语义值。 */
const DARK_MODE_STYLE: SageStyleOverlay = Object.freeze({
  canvas: '#0f151c',
  sidebar: '#141b24',
  surface: '#1d2631',
  raised: '#1c2a3b',
  overlay: '#2a3644',
  bubble: '#2a3644',
  highlight: '#e6edf5',
  ink: '#e6edf5',
  muted: '#a7b4c2',
  faint: '#8593a3',
  quaternary: '#3a4757',
  divider: '#2a3644',
  'divider-hairline': '#1f2933',
  border: '#2a3644',
  'border-tertiary': '#1f2933',
  'brand-border': '#4a76ad',
  brand: '#4a76ad',
  focus: '#4a76ad',
  success: '#2e7d5b',
  warning: '#9a5b13',
  danger: '#f19b9b',
  action: '#4a76ad',
  'action-hover': '#5b90c4',
  'action-pressed': '#396397',
  'action-text': '#ffffff',
  'brand-action': '#396397',
  'brand-action-hover': '#4a76ad',
  'tag-text': '#e6edf5',
  disabled: '#2a3644',
  'disabled-text': '#3a4757',
  accent: '#9a5b13',
  primary: '#4a76ad',
  'primary-text': '#ffffff',
  unread: '#2a3644',
  'unread-text': '#4a76ad',
  attachment: '#1c2a3b',
  link: '#4a76ad',
  'field-border': '#4a76ad',
  'canvas-tertiary': '#8593a3',
  radius: '14px',
  shadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
  motion: '140ms ease-out',
})

/** `sage` restates nothing: it is the pinned Sage 2.0 kit exactly as shipped. */
export const SAGE_STYLE_OVERLAYS: Readonly<Record<SageStyleName, SageStyleOverlay>> = Object.freeze({
  sage: Object.freeze({}),
  'sharp-electric': SHARP_ELECTRIC,
  'fashion-editorial': FASHION_EDITORIAL,
  'comfortable-legible': COMFORTABLE_LEGIBLE,
  'minimal-focus': MINIMAL_FOCUS,
  dark: DARK_MODE_STYLE,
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
  const tokens = resolveSageStyleTokens('sage', theme)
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

// A2 preserves the old dark surface/interaction defaults before applying approved paints.
const DARK_SURFACE_ROLES = [
  'canvas', 'sidebar', 'surface', 'raised', 'overlay', 'bubble',
  'highlight', 'ink', 'muted', 'faint', 'quaternary',
  'divider', 'divider-hairline', 'border', 'border-tertiary',
] as const

function darkStyleOverlay(style: SageStyleName): SageStyleOverlay {
  if (style === 'sage' || style === 'dark') return {}
  const darkTokens = SAGE_THEME_TOKENS.dark
  return {
    ...Object.fromEntries(DARK_SURFACE_ROLES.map(name => [name, darkTokens[name]])),
    action: SAGE_STYLE_OVERLAYS[style].brand ?? darkTokens.action,
    'action-text': '#ffffff',
  }
}

function renderExplicitStyle(style: SageStyleName): string {
  return (['light', 'dark'] as const).map(base => {
    const declarations = Object.entries(resolveSageStyleTokens(style, base))
      .map(([name, value]) => `  --sage-${name}: ${value};`).join('\n')
    return `html[data-sage-theme-effective="${base}"][data-sage-style="${style}"] {\n${declarations}\n}\n`
      + `@media (prefers-color-scheme: ${base}) {\n`
      + `  html[data-sage-theme-effective="unknown"][data-sage-style="${style}"],\n`
      + `  html:not([data-sage-theme-effective])[data-sage-style="${style}"] {\n${declarations}\n  }\n}`
  }).join('\n')
}

/** Render the style overlay sheet, keyed on a root attribute so no JS component owns colour. */
export function renderSageStyleTokenCss(): string {
  return SAGE_STYLE_NAMES
    .map((style) => renderExplicitStyle(style))
    .filter((sheet) => sheet !== '')
    .join('\n\n')
}

/** Resolve one style against its base palette — the read used by tests and by the settings UI. */
export function resolveSageStyleTokens(style: SageStyleName, base: SageResolvedTheme): SageThemeTokens {
  const overlay = SAGE_STYLE_OVERLAYS[style]
  const tokens = SAGE_THEME_TOKENS[base]
  const resolved = { ...tokens }
  for (const name of SAGE_THEME_TOKEN_NAMES) {
    const value = overlay[name]
    if (value !== undefined) resolved[name] = value
  }
  if (base === 'dark') Object.assign(resolved, darkStyleOverlay(style))
  if (style !== 'dark') Object.assign(resolved, SAGE_APPROVED_PAINTS[style][base])
  return Object.freeze(resolved)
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
