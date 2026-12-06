---
name: Sage Desktop
description: Task-oriented editorial desktop studio unifying 5 triadic themes (palette × typography × 53 employee portraits), atmospheric floating chrome, hairline tonal elevation, and Chromium 136+ CSS primitives.
colors:
  primary: "#111111"
  on-primary: "#ffffff"
  primary-hover: "#262626"
  brand: "#c8102e"
  on-brand: "#ffffff"
  canvas: "#fbfaf7"
  sidebar: "#f3f0ea"
  surface: "#ffffff"
  raised: "#f4f0e8"
  overlay: "#ece8e0"
  ink: "#111111"
  muted: "#4f4a43"
  faint: "#6b665e"
  border: "#dfd9ce"
  border-tertiary: "#eae5dc"
  success: "#2e7d5b"
  warning: "#9a5b13"
  danger: "#b44949"
  dark-canvas: "#0e0d0c"
  dark-sidebar: "#161412"
  dark-surface: "#1a1815"
  dark-raised: "#211e1b"
  dark-overlay: "#292521"
  dark-ink: "#f3f0ea"
  dark-muted: "#bdb6aa"
  dark-primary: "#f3f0ea"
  dark-on-primary: "#111111"
typography:
  display-lg:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 28px
    fontWeight: "600"
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-page:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 20px
    fontWeight: "600"
    lineHeight: 28px
    letterSpacing: -0.02em
  headline-section:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 16px
    fontWeight: "600"
    lineHeight: 24px
    letterSpacing: -0.015em
  body-md:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 14px
    fontWeight: "400"
    lineHeight: 24px
  body-sm:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 13px
    fontWeight: "500"
    lineHeight: 20px
  caption-sm:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 12px
    fontWeight: "400"
    lineHeight: 18px
  badge-xs:
    fontFamily: '"Manrope", "Noto Sans SC", -apple-system, BlinkMacSystemFont, sans-serif'
    fontSize: 11px
    fontWeight: "600"
    lineHeight: 16px
  mono-code:
    fontFamily: '"Cousine", ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: 12px
    fontWeight: "400"
    lineHeight: 19px
rounded:
  control: 6px
  block: 10px
  card: 14px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.control}"
    padding: "{spacing.sm} {spacing.lg}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  button-primary-dark:
    backgroundColor: "{colors.dark-primary}"
    textColor: "{colors.dark-on-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.control}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.control}"
    padding: "{spacing.sm} {spacing.lg}"
  badge-unread:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-brand}"
    typography: "{typography.badge-xs}"
    rounded: "{rounded.pill}"
    padding: "{spacing.xs} {spacing.sm}"
  card-static:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.card}"
    padding: "{spacing.lg}"
  card-raised:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.muted}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.block}"
    padding: "{spacing.md}"
  surface-canvas:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.faint}"
    typography: "{typography.caption-sm}"
  surface-sidebar:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.muted}"
    typography: "{typography.body-sm}"
  surface-overlay:
    backgroundColor: "{colors.overlay}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
  surface-border:
    backgroundColor: "{colors.border}"
    textColor: "{colors.ink}"
  surface-border-subtle:
    backgroundColor: "{colors.border-tertiary}"
    textColor: "{colors.ink}"
  surface-dark-canvas:
    backgroundColor: "{colors.dark-canvas}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body-md}"
  surface-dark-sidebar:
    backgroundColor: "{colors.dark-sidebar}"
    textColor: "{colors.dark-muted}"
    typography: "{typography.body-sm}"
  surface-dark-card:
    backgroundColor: "{colors.dark-surface}"
    textColor: "{colors.dark-ink}"
    rounded: "{rounded.card}"
    padding: "{spacing.lg}"
  surface-dark-raised:
    backgroundColor: "{colors.dark-raised}"
    textColor: "{colors.dark-muted}"
    rounded: "{rounded.block}"
    padding: "{spacing.md}"
  surface-dark-overlay:
    backgroundColor: "{colors.dark-overlay}"
    textColor: "{colors.dark-ink}"
    typography: "{typography.body-sm}"
  status-success:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.success}"
    typography: "{typography.badge-xs}"
  status-warning:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.warning}"
    typography: "{typography.badge-xs}"
  status-danger:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.badge-xs}"
  rule-emphasis:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.headline-section}"
  page-title-block:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.headline-page}"
  hero-title-block:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.display-lg}"
  code-block:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    typography: "{typography.mono-code}"
    rounded: "{rounded.block}"
    padding: "{spacing.md}"
  spacer-section:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    padding: "{spacing.xl} {spacing.2xl}"
---

# Sage Desktop Design System (2.0)

## Overview

Sage is a task-oriented executive workstation: a place to delegate demanding cross-border commerce, research, and operational work, inspect grounded evidence, and approve real outcomes with calm precision.

Its physical material reference (default **`fashion-editorial` / 时尚 · 编辑**) is an architectural monograph printed on warm alabaster stock paired with anodized obsidian desktop hardware: generous margin rhythm, hairline internal rules instead of thick box cages, high-contrast ink, and a single crimson-vermilion editorial marker reserved strictly for unread states, active attention dots, and precision accents.

Figma (`dnmr3E1NLP19pX3X3ZSRxo`, `Sage App 设计`) defines the functional floor and left navigation topology. Craft, proportion, modern Chromium CSS typography, and material depth carry Sage past static mockups into a responsive native desktop instrument.

## Colors

All color tokens live exclusively in [theme-tokens.ts](src/product/theme-tokens.ts) and [theme-paints.ts](src/product/theme-paints.ts); stylesheets NEVER declare raw hex, `rgb()`, `hsl()`, or linear-gradient literals.

### Triadic 5-Theme System (Palette × Typography × 53 Employee Portraits)

Sage ships five complete triadic visual identities plus light/dark resolution (10 coherent surfaces; legacy `dark` stays only as a compatibility alias):

| Style ID | 中文名 | Canvas / Ink Character | Signature Accent | Paired Font Family | Paired 53-Expert Portrait Pack | Corner Identity (`--sage-radius`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `fashion-editorial` (default) | 时尚 · 编辑 | Warm alabaster `#fbfaf7` / Editorial charcoal `#0e0d0c` | Crimson `#c8102e` + Graphite `#111111` | `Manrope` + `Noto Sans SC` | `collage` (`assets/experts/themed-avatars/collage/`) | `3px` (architectural sharp editorial) |
| `sage` | 标准 · 稳重 | Crisp white `#ffffff` / Midnight navy `#0f151c` | Slate blue `#396397` / `#4a76ad` | `Manrope` + `Noto Sans SC` | `photo` (`assets/experts/themed-avatars/photo/`) | `14px` |
| `sharp-electric` | 新锐 · 电光 | Crisp white `#ffffff` / Deep violet-black `#0b0a14` | Electric indigo `#5b3df5` + Acid lime `#c6f432` | `Space Grotesk` + `Noto Sans SC` | `iso` (`assets/experts/themed-avatars/iso/`) | `18px` |
| `comfortable-legible` | 舒适 · 易读 | Paper white `#ffffff` / Pine-slate `#0c1416` | Deep teal `#0f5e6b` / `#2a7f8d` | `Atkinson Hyperlegible` + `Noto Sans SC` | `flat` (`assets/experts/themed-avatars/flat/`) | `12px` |
| `minimal-focus` | 极简 · 专注 | Pure paper `#ffffff` / Matte carbon `#0a0a0a` | Pure black `#111111` + Vermilion signal `#ff5b1f` | `Geist` + `Cousine` + `Noto Sans SC` | `line` (`assets/experts/themed-avatars/line/`) | `7px` |

### Tonal Hierarchy & Hairline Rules

- **Canvas vs. Surface**: In `fashion-editorial` light (`#fbfaf7` canvas vs. `#ffffff` card surface) and in EVERY dark theme, elevated cards (`--sage-surface`) MUST step cleanly away from `--sage-canvas`, and nested wells (`--sage-raised`) step cleanly from `--sage-surface`.
- **No Cold-Navy Bleed in Dark Mode**: Each of the five styles owns a hue-matched dark tonal ladder (`warm espresso` for `fashion-editorial`, `deep indigo` for `sharp-electric`, `pine-slate` for `comfortable-legible`, `carbon black` for `minimal-focus`, `midnight navy` for `sage`).
- **Inverted-Border Ban**: `--sage-border-tertiary` and `--sage-divider-hairline` MUST ALWAYS be visually quieter than `--sage-border` and `--sage-divider`.
- **Safe Color Mixing (`in oklab` / `in srgb`)**: Prefer `color-mix(in oklab, ...)` for dynamic tints and hairline dividers (existing legacy washes also permit `color-mix(in srgb, ...)`). Strictly ban `color-mix(in oklch, ...)` on neutrals or low-chroma greys (Chromium bug `565837690` shifts low-chroma `oklch` powerless hues toward magenta/pink).
- **WCAG AA Guarantee**: Every foreground/background pair (`ink`/`muted` across all surfaces, `primary-text` on `primary`, `action-text` on `action`/`action-hover`/`action-pressed`, `unread-text` on `unread`) MUST meet `>= 4.5:1`.

## Typography

Seven strict desktop font sizes: `11 / 12 / 13 / 14 / 16 / 20 / 28 px` (avatar initials inside circular/squircle frames scale proportionally with avatar size and sit outside text hierarchy). Per-theme Latin packs (`Manrope` for `fashion-editorial`/`sage`, `Space Grotesk` for `sharp-electric`, `Atkinson Hyperlegible` for `comfortable-legible`, and `Geist` + `Cousine` for `minimal-focus`) load via `SAGE_STYLE_FONT_CSS` ([fonts.ts](src/product/fonts.ts)) and yield whenever `data-font-style="serif"` is active.

- **Role Mapping**:
  - `28px`: Home greeting (`home-hero-title`), first-run display H1, KPI hero numerals.
  - `20px`: Every page H1 (`PageHeader`, settings pane H1).
  - `16px`: Section `<h2>`, card group titles, dialog headers.
  - `14px`: Body copy, chat markdown prose, primary buttons, sidebar top-level items.
  - `13px`: Page subtitles, secondary buttons, controls, compact descriptions, table cells.
  - `12px`: Technical metadata, helper lines, code blocks, segmented tabs, timestamps.
  - `11px`: Badges, keyboard hints, compact counts (`tabular-nums`).
- **CJK + Latin Optical Precision**:
  - Apply `text-box: trim-both cap alphabetic` to badges, tabs, buttons, icon+label rows, and page titles so uppercase Latin letters and CJK glyphs align optically centered against 14–16px SVG icons without vertical ghost leading.
  - Apply `text-wrap: balance` to headings (`h1`, `h2`, `h3`, `th`) and `text-wrap: pretty` to chat prose paragraphs, subtitles, and card descriptions.
  - Apply `font-variant-numeric: tabular-nums` to all currency, token, quota, count, date/time, and table figures.
  - Keep standard chat reading width capped at `72ch` (`780px` column; `96ch` / `1080px` in `wide` mode).

## Layout & Spacing

- **Plain Source-Ordered Cascade**: [styles.ts](src/product/app/desktop/styles.ts) composes sheets in plain deterministic source order (`base -> overhaul -> lifecycle -> sidebar -> ui -> shell [including styles-mcp & styles-static-surface] -> workspace -> session -> session-editorial`) without `@layer` blocks (`@layer` breaks jsdom `getComputedStyle` contract checks while plain source order guarantees static-surface and session overrides win cleanly).
- **Spacing Scale**: Strict 4px baseline grid: `4 / 8 / 12 / 16 / 24 / 32 px`. Inline controls gap `4–8px`; card padding `12–16px` (`var(--sage-density-card-padding)`); section gaps `24–32px`.
- **Shell & Responsive Breakpoints**:
  - Standard left navigation rail: `256px` (locked category topology — never reorder or rename sidebar groups).
  - Narrow drawer threshold: `1100px` (right rail collapses to a floating glass drawer).
  - Compact rail threshold: `860px` (sidebar collapses to `52px` icon rail; `⌘\` expands to `256px`).
  - Scroll stability: `scrollbar-gutter: stable` on primary scrolling regions (`.conversation`, `.welcome-content`) prevents horizontal layout shift.
  - Intrinsic alignment: Use CSS Grid `subgrid` on aligned notification/inbox/table rows instead of flex hacks with arbitrary wrapping.
  - Anti-overflow: Set `min-width: 0; overflow-wrap: anywhere` on primary text columns, `flex-shrink: 0` on trailing status/action groups, and 2-line clamp on summary previews. Never set fixed `height` on text-bearing inputs/textareas; use `min-block-size`.

## Elevation & Depth

Use three distinct luminance/material layers without card-in-card borders or redundant shadows:

1. **Level 0 · Substrate Canvas (`--sage-canvas`, transparent chat turns)**: Reading flow, home empty canvas, open assistant replies, section wrappers separated solely by generous spacing and hairline rules (`color-mix(in oklab, var(--sage-border) 60%, transparent)`).
2. **Level 1 · Tonal Resting Cards (`--sage-surface` & `--sage-raised`, `box-shadow: none`)**: Static list rows, workspace cards, expert cards, settings groups, chat trace disclosures. Separated by tonal contrast + crisp 1px outer border. One elevation cue per block (never border + heavy drop shadow together on Level 1).
3. **Level 2 · Floating Atmospheric Glass (`backdrop-filter: blur(14px) saturate(1.12)`, `--sage-shadow`)**: Applied **strictly** to surfaces that physically float over scrolling content — the sticky `.session-header`, floating `.sage-action-dock`, command palette / global search dialog, popovers (`.small-menu`, slash menu), side-chat drawer, and modal confirmation dialogs.

## Shapes

Four discrete radius tokens: `6px` (inputs, buttons, small badges, menu items) / `10px` (nested code blocks, tool result boxes, composer chips) / `14px` (default panels, dialogs, user message bubbles) / `999px` (pills, status dots, switches).

Theme-identity card corners consume `var(--sage-radius)` (`14 / 18 / 3 / 12 / 7 px`) so switching from `sharp-electric` (`18px`) to `fashion-editorial` (`3px`) visibly shifts architectural geometry across cards, composer, and buttons without breaking inner hierarchy.

## Motion & Micro-interactions

- **Purposeful Deceleration**: Unified `var(--sage-motion)` (`160ms cubic-bezier(0.22, 1, 0.36, 1)`) for drawer slides, switch thumbs, hover highlights, button press (`scale(0.96)`), and focus rings. Never use `100ms linear`, bounce easing, or `transition: all`.
- **Smooth Disclosures (`interpolate-size: allow-keywords`)**: Enabled on `.sage-desktop` so native `<details>` elements (reasoning chains, diagnostics, billing breakdowns, turn process logs) animate smoothly between closed and intrinsic `auto` height.
- **Zero-Idle-Frame Invariant (`sage-idle-render`)**: ZERO infinite CSS animations or autonomous `requestAnimationFrame` loops may run while idle (`productFrames <= 2` over 60s). Streaming cursor blink and status pulse MUST remain gated exclusively on `[data-executing="true"]`.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` collapses transitions and animations immediately.

## Voice & Content Strategy

- **User-First Framing**: Answer what happened, what it means for the user, and what single action follows. Keep UI copy direct, restrained, and concrete — zero exclamation bloat or marketing filler.
- **Zero Internal Jargon**: NEVER expose `Host`, `Matter`, `Session`, `Playbook`, `Trigger`, `Issue`, `Token`, `Qoder`, `回读`, or `投影` in visible user-facing text. Machine reason codes stay inside `data-reason` or collapsed technical details; write refusals route through `explainRefusal`.
- **Honest State Containers**: Every async, empty, or error surface renders via `StatePanel` with explicit retry controls on failures — never render raw `<p>` errors or impersonate failures as empty lists.
- **SVG Iconography Only**: Every UI glyph uses `<Icon>` SVG assets — never bare Unicode punctuation (`×`, `•`, `▾`) in buttons or chat chrome.

## Components

- **Action Hierarchy**: Maximum **one** solid primary button (`--sage-primary` / `--sage-primary-text`) per header/card section; secondary actions use outlined `--sage-surface` or quiet `.text-button` with unambiguous spacing (`gap: 8px`).
- **Action Dock & Structured Cards**: Urgent approvals, clarifications, estimate reviews, delivery acceptance, and quota pauses live inside the floating Action Dock (`.sage-action-dock`) or editorial L2 cards (`.sage-chat-card-l2`) with 3px semantic left rule and soft head wash.
- **Controls & Pickers**: Multi-option filters use underline tabs (`.page-tabs`) or connected segments (`.sg-segmented`), never detached button walls. Model routing and memory model selectors use populated dropdown pickers rather than brittle comma-separated string inputs.
- **Sealed Multi-Theme Assets**: Built-in 53-expert avatars (`5 × 53 = 265` WebPs) and 5-theme OFL WOFF2 font binaries are build-sealed and served strictly by exact allowlist lookup under `dsh-app://app/assets/...` — zero dynamic filesystem path mapping, zero base64 bloat inside `desktop-bundle.js`.

## Do's and Don'ts

- **Do** validate every static view, dialog, and live Chat turn across both light and dark modes of `fashion-editorial` plus all five theme styles at `1440px`, `1024px`, and `800px`.
- **Do** surface backend metrics, tool tables, plans, anchors, preflight checks, and webhook URLs cleanly where users make decisions.
- **Do** keep `styles-static-surface.ts` (`< 260`), `styles-session.ts` (`< 240`), `styles-workspace.ts` (`< 240`), and every file in `desktop/` (`< 800`) under line budgets by splitting cohesive components into registered subdirectories.
- **Don't** mutate, reorder, or rename left sidebar navigation categories or lock-protected frozen admission manifests (`2026-11-26-billing-accounts-asset-admission.json`, `2026-11-26-billing-accounts-desktop-surface-map.json`).
- **Don't** nest bordered cards inside bordered cards or place `<button>` action bars inside `.page-tabs`.
- **Don't** open dropdowns upward off the top of `PageHeader` or clip multiline inputs with fixed `height`.
- **Don't** ship orphan CSS class names in JSX without matching rules, or write `color-mix(in oklch, ...)` on greyscale tones.

## Architecture & Decision Registry

Authoritative specs, historical ADRs, and runtime gates remain linked from their single owners:

- Baseline architecture & gate table: [docs/architecture.md](../../docs/architecture.md), [ADR-0491](../../docs/adr/ADR-0491.md), [ADR-0542](../../docs/adr/ADR-0542.md), [ADR-0587](../../docs/adr/ADR-0587.md), [ADR-0589](../../docs/adr/ADR-0589.md).
- Static & session UI/UX specifications: [static surface spec](../../docs/specs/2026-12-01-static-shell-uiux-mece-upgrade-spec.md), [desktop reuse spec](../../docs/specs/2026-11-26-billing-accounts-desktop-reuse-spec.md), [Figma alignment ADR-0631](../../docs/adr/ADR-0631.md), [compact directory ADR-0610](../../docs/adr/ADR-0610.md).
- Asset & bundle budget lineage: [ADR-0544](../../docs/adr/ADR-0544.md), [ADR-0545](../../docs/adr/ADR-0545.md), [ADR-0592](../../docs/adr/ADR-0592.md), [ADR-0599](../../docs/adr/ADR-0599.md), [ADR-0608](../../docs/adr/ADR-0608.md).
- Guardrail suites: `test/theme-tokens.spec.ts`, `test/style-matrix.spec.ts`, `test/theme-a2.spec.ts`, `test/product-app/desktop-design-scale.spec.ts`, `test/product-app/desktop-static-surface-scale.spec.ts`, `test/product-app/desktop-copy-voice.spec.ts`, `test/product-app/desktop-orphan-classes.spec.ts`.
