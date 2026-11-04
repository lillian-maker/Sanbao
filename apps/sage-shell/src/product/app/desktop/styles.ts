import { SAGE_PREVIEW_PANEL_WIDTH } from '../../contracts.js'

// Sage 2.0 UI Kit (2026-10-22 DESIGN_SPEC.md / components.css / screens.css) merged with
// the desktop geometry contract. All colors, shadows, radii and motion consume semantic CSS
// variables from product/theme-tokens.ts (zero literal hex/rgb/rgba/var-fallback).
export const SAGE_DESKTOP_CSS: string = `
html, body, #sage-desktop-root { margin: 0; width: 100%; min-height: 100%; }
body { background: var(--sage-canvas); color: var(--sage-ink); font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
.sage-desktop, .sage-desktop * { box-sizing: border-box; }
.sage-desktop { font-size: 14px; line-height: 1.5; }
.sage-desktop [hidden] { display: none !important; }
.sage-desktop button, .sage-desktop input, .sage-desktop textarea, .sage-desktop select { font: inherit; color: inherit; }
.sage-desktop button { border: 0; background: none; cursor: pointer; transition: background-color var(--sage-motion), border-color var(--sage-motion); }
.sage-desktop button:hover:not(:disabled) { background: var(--sage-bubble); }
.sage-desktop button:disabled { cursor: not-allowed; color: var(--sage-disabled-text); }
.sage-desktop button:focus-visible, .sage-desktop input:focus-visible, .sage-desktop textarea:focus-visible, .sage-desktop select:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 3px; }
.sage-desktop svg { flex-shrink: 0; }
.sage-desktop p, .sage-desktop h1, .sage-desktop h2, .sage-desktop h3 { margin: 0; }
.sage-sr-only, .sg-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

/* Brand SVG semantic fills */
.sage-desktop .sage-ribbon-body { color: var(--sage-brand-action); }
.sage-desktop .sage-ribbon-upper { color: var(--sage-brand); }
.sage-desktop .sage-ribbon-fold { color: var(--sage-brand-border); }
.sage-desktop .sage-ribbon-lower { color: var(--sage-brand); }
.sage-desktop .sage-ribbon-star { color: var(--sage-brand-border); }
.sage-desktop .sage-wordmark-path { color: var(--sage-highlight); }

.sage-desktop.product-window { min-width: 0; display: flex; height: 100dvh; padding: 0; background: var(--sage-canvas); position: relative; }
/* The trial banner is a fixed body-level bar; offset the window so the top bar, ReadStatus
   and page headers are never clipped underneath it. */
body:has(#sage-trial-banner) .sage-desktop.product-window { padding-top: 34px; }
.sage-desktop .product-sidebar { width: 227px; flex-shrink: 0; display: flex; flex-direction: column; background: var(--sage-sidebar); border-right: 1px solid var(--sage-border); transition: width var(--sage-motion); }
.sage-desktop .sidebar-top { height: 47px; flex-shrink: 0; padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .window-dots { width: 49px; height: 11px; }
.sage-desktop .sg-brand-row { padding: 4px 10px 18px; display: flex; align-items: center; }
.sage-desktop .sidebar-content { padding: 0 14px 16px; display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; overflow-x: visible; }
.sage-desktop .mode-tabs { display: flex; padding: 0 0 12px; margin-bottom: 10px; gap: 6px; border-bottom: 1px solid var(--sage-divider); }
.sage-desktop .mode-tabs button { flex: 1; min-height: 36px; padding: 6px 8px; border: 1px solid transparent; border-radius: 10px; display: flex; align-items: center; gap: 7px; justify-content: center; font-size: 14px; color: var(--sage-muted); }
.sage-desktop .mode-tabs .active { background: var(--sage-surface); border-color: var(--sage-border-tertiary); color: var(--sage-ink); font-weight: 500; }
.sage-desktop .sidebar-row { min-height: 44px; width: 100%; padding: var(--sage-density-nav-item-padding); display: flex; align-items: center; gap: 12px; border-radius: 11px; text-align: left; font-size: 14px; color: var(--sage-ink); margin-bottom: 4px; }
.sage-desktop .sidebar-row svg { color: var(--sage-muted); }
.sage-desktop .sidebar-row:hover:not(:disabled) { background: var(--sage-bubble); }
.sage-desktop .sidebar-row.new-task { background: var(--sage-bubble); font-weight: 500; }
.sage-desktop .sidebar-row.active { background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .sidebar-row.active svg { color: var(--sage-ink); }
.sage-desktop .sidebar-label { margin: 14px 4px 4px 12px; font-size: 12px; display: flex; align-items: center; justify-content: space-between; color: var(--sage-faint); }
.sage-desktop .icon-button { height: 36px; width: 36px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-radius: 9px; padding: 4px; color: var(--sage-muted); }
.sage-desktop .sidebar-label .icon-button { width: 28px; height: 28px; }
.sage-desktop .workspace-mark { background: var(--sage-overlay); width: 24px; height: 24px; flex-shrink: 0; border-radius: 6px; display: grid; place-items: center; color: var(--sage-brand); }
.sage-desktop .workspace-row > span:nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
.sage-desktop .workspace-row > svg { margin-left: auto; }
.sage-desktop .sidebar-bottom { margin-top: auto; padding-top: 16px; }
.sage-desktop .sidebar-divider { height: 1px; background: var(--sage-divider); margin: 12px 2px; }
.sage-desktop .account-row { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 6px 8px; border-radius: 10px; text-align: left; }
.sage-desktop .account-row:hover:not(:disabled), .sage-desktop .account-row[aria-expanded="true"] { background: var(--sage-overlay); }
.sage-desktop .account-row strong { font-size: 14px; font-weight: 500; display: block; color: var(--sage-ink); }
.sage-desktop .account-row small { font-size: 12px; color: var(--sage-faint); display: block; margin-top: 2px; }
.sage-desktop .account-row > svg { margin-left: auto; color: var(--sage-muted); }
.sage-desktop .avatar { height: 32px; width: 32px; flex-shrink: 0; display: grid; place-items: center; background: var(--sage-brand-action); color: var(--sage-action-text); font-size: 13px; font-weight: 600; border-radius: 50%; }
.sage-desktop .product-sidebar.collapsed { width: 52px; }
.sage-desktop .product-sidebar.collapsed .window-dots { display: none; }
.sage-desktop .product-sidebar.collapsed .sidebar-top { padding: 12px 8px; justify-content: center; }
.sage-desktop .product-surface { background: var(--sage-canvas); flex: 1; min-width: 0; position: relative; overflow: auto; }
.sage-desktop .home-page { height: 100%; min-height: 100%; display: flex; flex-direction: column; }
.sage-desktop .home-top { height: 52px; display: flex; align-items: center; justify-content: space-between; padding: 0 32px; flex-shrink: 0; border-bottom: 1px solid var(--sage-divider-hairline); }
.sage-desktop .text-button { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 6px 12px; border-radius: 8px; font-size: 13px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .primary-button, .sage-desktop .sg-button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 40px; padding: 8px 20px; border-radius: 999px; background: var(--sage-action); color: var(--sage-action-text); font-size: 14px; line-height: 20px; font-weight: 500; text-decoration: none; }
.sage-desktop .primary-button:hover:not(:disabled), .sage-desktop .sg-button:hover:not(:disabled) { background: var(--sage-action-hover); }
.sage-desktop .primary-button:active:not(:disabled), .sage-desktop .sg-button:active:not(:disabled) { background: var(--sage-action-pressed); }
.sage-desktop .primary-button:disabled, .sage-desktop .sg-button:disabled { background: var(--sage-disabled); color: var(--sage-disabled-text); }
.sage-desktop .sg-button-secondary { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: transparent; color: var(--sage-muted); padding: 8px 16px; min-height: 40px; }
.sage-desktop .danger-button { color: var(--sage-danger); border: 1px solid var(--sage-border-tertiary); border-radius: 999px; padding: 6px 14px; }
.sage-desktop .switch-pill { position: relative; display: inline-flex; align-items: center; padding: 2px; width: 36px; height: 22px; border-radius: 999px; background: var(--sage-disabled); border: 1px solid var(--sage-border-tertiary); flex-shrink: 0; transition: background var(--sage-motion), border-color var(--sage-motion); }
.sage-desktop .switch-pill::after { content: ""; width: 14px; height: 14px; border-radius: 50%; background: var(--sage-faint); transition: transform var(--sage-motion), background var(--sage-motion); }
.sage-desktop .switch-pill.active, .sage-desktop .switch-pill[aria-checked="true"] { background: var(--sage-action); border-color: var(--sage-action-hover); }
.sage-desktop .switch-pill.active::after, .sage-desktop .switch-pill[aria-checked="true"]::after { transform: translateX(14px); background: var(--sage-action-text); }
.sage-desktop .welcome-content { width: min(1360px, calc(100% - 56px)); margin: 6px auto 16px; flex-shrink: 0; }
.sage-desktop .welcome-heading { display: flex; flex-direction: column; align-items: center; justify-content: center; margin-bottom: 12px; gap: 6px; text-align: center; }
.sage-desktop .welcome-heading h1 { font-size: 28px; line-height: 36px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .welcome-heading p { font-size: 13px; color: var(--sage-muted); margin: 0; }
.sage-desktop .sg-task-kicker { font-size: 13px; color: var(--sage-faint); text-align: center; }
.sage-desktop .tree-stamp { width: 44px; flex-shrink: 0; display: flex; justify-content: center; color: var(--sage-brand); }
.sage-desktop .tree-stamp svg { display: block; width: 100%; height: auto; }
.sage-desktop .sg-recent-colleagues { margin-top: 14px; }
.sage-desktop .sg-recent-colleagues-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.sage-desktop .sg-recent-colleagues h2 { margin: 0; font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-recent-colleagues-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.sage-desktop .sg-colleague-card { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 12px; border: 1px solid var(--sage-border); border-radius: 11px; background: var(--sage-surface); color: var(--sage-ink); text-align: left; min-width: 0; }
.sage-desktop .sg-colleague-card:hover:not(:disabled) { border-color: var(--sage-action-hover); background: var(--sage-bubble); }
.sage-desktop .sg-colleague-card > span { min-width: 0; flex: 1; }
.sage-desktop .sg-colleague-card strong { display: block; font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-colleague-card small { display: block; font-size: 11px; line-height: 16px; color: var(--sage-muted); margin-top: 2px; overflow-wrap: anywhere; }
.sage-desktop .sg-colleague-card > svg { color: var(--sage-faint); flex-shrink: 0; }
.sage-desktop .sg-avatar--48 { width: 42px; height: 42px; border-radius: 8px; flex-shrink: 0; object-fit: contain; }
.sage-desktop .workspace-summary { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); color: var(--sage-muted); }
.sage-desktop .workspace-summary .workspace-mark { width: 32px; height: 32px; }
.sage-desktop .workspace-summary div { display: grid; gap: 2px; min-width: 0; }
.sage-desktop .workspace-summary strong { font-size: 14px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .workspace-summary span, .sage-desktop .workspace-summary small { font-size: 12px; }
.sage-desktop .workspace-summary small { margin-left: auto; color: var(--sage-faint); }
.sage-desktop .workspace-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 16px; }
.sage-desktop .workspace-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--sage-border); border-radius: 999px; background: var(--sage-surface); color: var(--sage-muted); font-size: 12px; }
.sage-desktop .workspace-chip[aria-current="true"] { border-color: var(--sage-brand-border); background: var(--sage-bubble); color: var(--sage-ink); font-weight: 500; }
.sage-desktop .activity-card { padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .activity-heading { display: flex; justify-content: space-between; align-items: center; color: var(--sage-muted); font-size: 13px; margin-bottom: 14px; gap: 12px; }
.sage-desktop .activity-heading > span { display: flex; align-items: center; gap: 4px; }
.sage-desktop .activity-tabs { display: flex; gap: 8px; }
.sage-desktop .activity-tabs button { padding: 6px 12px; font-size: 13px; border-radius: 8px; color: var(--sage-muted); }
.sage-desktop .activity-tabs .active { color: var(--sage-ink); background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .activity-unavailable { width: 100%; min-height: 84px; aspect-ratio: 53 / 7; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 14px; border: 1px dashed var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-raised); color: var(--sage-muted); text-align: center; }
.sage-desktop .activity-unavailable small { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .activity-caption { display: flex; justify-content: space-between; font-size: 12px; color: var(--sage-faint); margin-top: 12px; gap: 12px; }
.sage-desktop .welcome-prompts { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
.sage-desktop .welcome-prompts button { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 12px; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-surface); padding: 9px 14px; color: var(--sage-muted); }
.sage-desktop .welcome-prompts button:hover:not(:disabled) { background: var(--sage-bubble); color: var(--sage-ink); }
.sage-desktop .home-composer { width: min(1360px, calc(100% - 56px)); margin: 0 auto 24px; flex-shrink: 0; }
.sage-desktop .home-composer > p { text-align: center; font-size: 12px; color: var(--sage-faint); margin-top: 10px; }
.sage-desktop .composer { border: 1px solid var(--sage-border-tertiary); border-radius: 16px; background: var(--sage-surface); box-shadow: var(--sage-shadow); padding: 14px 16px 10px; transition: border-color var(--sage-motion); }
.sage-desktop .composer:focus-within { border-color: var(--sage-focus); }
.sage-desktop .composer-with-context { position: relative; }
.sage-desktop .composer textarea { display: block; resize: vertical; border: 0; outline: none; background: var(--sage-surface); width: 100%; height: 64px; min-height: 64px; max-height: 240px; font-size: 14px; line-height: 24px; padding: 2px; color: var(--sage-ink); }
.sage-desktop .composer textarea::placeholder { color: var(--sage-faint); }
.sage-desktop .composer-toolbar { display: flex; justify-content: space-between; align-items: center; min-height: 37px; gap: 8px; margin-top: 6px; }
.sage-desktop .composer-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.sage-desktop .composer-stop-button { display: inline-flex; align-items: center; min-height: 36px; padding: 0 14px; border-radius: 999px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 13px; font-weight: 500; }
.sage-desktop .send-button { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; min-width: 38px; height: 38px; padding: 0 10px; border-radius: 999px; background: var(--sage-action); color: var(--sage-action-text); font-weight: 500; white-space: nowrap; }
.sage-desktop .mcp-form-footer .send-button { padding: 0 18px; min-height: 40px; }
.sage-desktop .send-button:not(:disabled):hover { background: var(--sage-action-hover); outline: 1px solid var(--sage-focus); }
.sage-desktop .send-button:disabled { background: var(--sage-disabled); color: var(--sage-disabled-text); }
.sage-desktop .composer-context { display: flex; flex-wrap: wrap; gap: 12px; border: 0; margin: 10px 0 0; padding: 0; background: none; }
.sage-desktop .composer-context button { font-size: 12px; color: var(--sage-muted); display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 6px; }
.sage-desktop .composer-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 0 6px; }
.sage-desktop .composer-mode-chip, .sage-desktop .composer-context-chip.site { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--sage-ink); background: var(--sage-raised); border: 1px solid var(--sage-divider); border-radius: 999px; padding: 4px 6px 4px 10px; }
.sage-desktop .composer-mode-chip button, .sage-desktop .composer-context-chip button { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; min-height: 18px; font-size: 11px; color: var(--sage-muted); border-radius: 999px; }
.sage-desktop .composer-mode-chip button:hover, .sage-desktop .composer-context-chip button:hover { color: var(--sage-ink); background: var(--sage-overlay); }
.sage-desktop .composer-site-templates { position: absolute; bottom: calc(100% + 8px); left: 0; right: 0; z-index: 40; border: 1px solid var(--sage-divider); border-radius: var(--sage-radius); background: var(--sage-raised); box-shadow: var(--sage-shadow); padding: 12px 14px; max-height: min(340px, 46dvh); overflow-y: auto; }
.sage-desktop .composer-site-templates header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.sage-desktop .composer-site-templates header strong { font-size: 13px; color: var(--sage-ink); }
.sage-desktop .composer-site-templates header button { font-size: 12px; color: var(--sage-muted); display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: var(--sage-radius); }
.sage-desktop .composer-site-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
.sage-desktop .composer-site-tabs button { font-size: 12px; color: var(--sage-muted); padding: 4px 10px; border-radius: 999px; }
.sage-desktop .composer-site-tabs button[aria-selected="true"] { color: var(--sage-ink); background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .composer-site-category-row { margin-top: 8px; }
.sage-desktop .composer-site-entries { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 14px; }
.sage-desktop .composer-site-entry { display: flex; align-items: baseline; gap: 5px; font-size: 12px; color: var(--sage-ink); min-width: 0; }
.sage-desktop .composer-site-entry small { color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .composer-site-tag { color: var(--sage-faint); flex-shrink: 0; }
.sage-desktop .composer-site-catalog { margin-top: 8px; border-top: 1px solid var(--sage-divider-hairline); padding-top: 6px; display: grid; gap: 4px; }
.sage-desktop .composer-site-note { font-size: 12px; color: var(--sage-muted); margin: 8px 0 0; }
.sage-desktop .relative { position: relative; }
.sage-desktop .small-menu { position: absolute; bottom: 100%; left: 0; min-width: 196px; max-height: min(320px, 60dvh); overflow-y: auto; z-index: 40; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 12px; padding: 7px; box-shadow: var(--sage-shadow); }
.sage-desktop .small-menu button { text-align: left; width: 100%; padding: 8px 10px; font-size: 13px; border-radius: 8px; }
.sage-desktop .small-menu.context-menu { width: 224px; max-width: calc(100vw - 60px); max-height: min(390px, 60dvh); overflow: auto; bottom: calc(100% + 8px); }
.sage-desktop .small-menu.context-menu > button { display: flex; align-items: center; justify-content: space-between; gap: 16px; font-size: 13px; min-height: 36px; }
.sage-desktop .composer-context-item { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sage-desktop .context-menu small { font-size: 11px; color: var(--sage-faint); }
.sage-desktop .composer-local-note { font-size: 12px; line-height: 1.6; color: var(--sage-muted); border-top: 1px solid var(--sage-divider); padding: 8px 0 2px; margin: 6px 0 0; overflow-wrap: anywhere; }
.sage-desktop .composer-byte-note { font-size: 12px; line-height: 1.6; color: var(--sage-muted); margin: 6px 0 0; overflow-wrap: anywhere; }
.sage-desktop .desktop-read { width: min(1360px, calc(100% - 56px)); margin: 8px auto 10px; padding: 6px 14px; border: 1px solid var(--sage-border); border-radius: 10px; display: flex; align-items: center; gap: 12px; background: var(--sage-raised); }
.sage-desktop .desktop-read[data-desktop-read="read"] { padding: 8px 12px; border-color: var(--sage-divider-hairline); background: var(--sage-surface); }
.sage-desktop .home-page > .desktop-read:first-child { margin-top: 20px; }
.sage-desktop .desktop-read[data-desktop-read="read"] #desktop-read-status strong { color: var(--sage-muted); font-size: 12px; }
.sage-desktop #desktop-read-status { min-width: 0; display: grid; gap: 3px; color: var(--sage-muted); font-size: 12px; overflow-wrap: anywhere; }
.sage-desktop #desktop-read-status strong { color: var(--sage-ink); font-weight: 500; font-size: 13px; }
.sage-desktop [data-desktop-read="blocked"] #desktop-read-status strong { color: var(--sage-warning); }
.sage-desktop #desktop-read-retry { margin-left: auto; flex-shrink: 0; border: 1px solid var(--sage-border); }
.sage-desktop .outstanding-feature { padding: 32px 0; }
.sage-desktop .outstanding-feature h1 { font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .outstanding-feature p { margin: 12px 0; color: var(--sage-muted); font-size: 14px; }
.sage-desktop .workspace-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; padding: var(--sage-density-main-padding) 0; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.sage-desktop .workspace-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .workspace-page h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .workspace-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sage-density-row-gap); }
.sage-desktop .workspace-entry { min-width: 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px 14px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .workspace-entry[role="button"] { cursor: pointer; }
.sage-desktop .workspace-entry[role="button"]:hover { background: var(--sage-bubble); }
.sage-desktop .workspace-entry strong { min-width: 0; font-size: 14px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .workspace-entry span { min-width: 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .workspace-entry small { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .workspace-entry > .text-button { justify-self: start; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 4px 12px; margin-top: 4px; }
.sage-desktop .workspace-note { margin: 6px 0 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .workspace-create { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .workspace-create h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .workspace-create-field { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .workspace-create-field > span { flex-shrink: 0; }
.sage-desktop .workspace-create-field input { flex: 1; min-width: 140px; max-width: 240px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .workspace-create-field [aria-pressed] { padding: 4px 12px; border: 1px solid var(--sage-border); border-radius: 999px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .workspace-create-field [aria-pressed].active { color: var(--sage-ink); background: var(--sage-overlay); border-color: var(--sage-brand); font-weight: 600; }
.sage-desktop .workspace-create-dir-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; margin: 0; font-size: 13px; }
.sage-desktop .workspace-create-dir-row strong { min-width: 0; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .workspace-create-primary { padding: 2px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; color: var(--sage-muted); flex-shrink: 0; }
.sage-desktop .workspace-create-dir-row small { min-width: 0; font-size: 12px; color: var(--sage-faint); overflow-wrap: anywhere; }
.sage-desktop .workspace-create > .text-button[aria-label="创建工作区"] { align-self: flex-start; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-border); }
.sage-desktop .workspace-create-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .new-matter { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; padding: 16px 18px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); min-width: 0; }
.sage-desktop .new-matter h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .new-matter-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .new-matter-field textarea, .sage-desktop .new-matter-field input { width: 100%; min-width: 0; padding: 8px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; resize: vertical; }
.sage-desktop .new-matter-field textarea:focus-visible, .sage-desktop .new-matter-field input:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .new-matter-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sage-desktop .new-matter-card { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 10px; font-size: 13px; color: var(--sage-muted); min-width: 0; }
.sage-desktop .new-matter-card p { margin: 0; overflow-wrap: anywhere; }
.sage-desktop .new-matter-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .welcome-content.search-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 27px; padding: 28px 0; display: flex; flex-direction: column; gap: 16px; }
.sage-desktop .search-page > .text-button { align-self: flex-start; border: 1px solid var(--sage-border-tertiary); padding: 6px 14px; border-radius: 999px; }
.sage-desktop .search-page { padding: var(--sage-density-main-padding); min-width: 0; }
.sage-desktop .search-page h1 { font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .search-form { display: flex; align-items: center; gap: 10px; min-width: 0; margin: 14px 0 0; }
.sage-desktop .search-form textarea { flex: 1; min-width: 0; resize: vertical; border: 1px solid var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); color: var(--sage-ink); font-size: 14px; line-height: 22px; padding: 10px 12px; height: 38px; min-height: 38px; max-height: 120px; overflow-wrap: anywhere; }
.sage-desktop .search-form textarea::placeholder { color: var(--sage-faint); }
.sage-desktop .search-form button { flex-shrink: 0; min-height: 40px; border: 0; border-radius: 999px; background: var(--sage-action); color: var(--sage-action-text); font-weight: 500; padding: 8px 18px; }
.sage-desktop .search-section { min-width: 0; margin-top: 22px; }
.sage-desktop .search-section h2 { margin: 0 0 10px; font-size: 14px; font-weight: 600; color: var(--sage-muted); }
.sage-desktop .search-hits, .sage-desktop .search-sessions { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sage-density-row-gap); min-width: 0; }
.sage-desktop .search-hit, .sage-desktop .search-session { min-width: 0; display: grid; gap: 4px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .search-hit strong { min-width: 0; font-size: 14px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .search-hit small { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .search-hit code, .sage-desktop .search-session code { min-width: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .search-session span { min-width: 0; font-size: 14px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .search-result-active { background: var(--sage-overlay); border-color: var(--sage-brand); }
.sage-desktop .search-hit:focus-visible, .sage-desktop .search-session:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .search-note { margin: 14px 0 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .search-note code { color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .settings-appearance { min-width: 0; display: grid; gap: 24px; padding: 0; }
.sage-desktop .settings-appearance header { margin-bottom: 0; }
.sage-desktop .settings-appearance h2 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .settings-appearance header p, .sage-desktop .settings-appearance [role="status"] { margin-top: 10px; color: var(--sage-muted); font-size: 14px; overflow-wrap: anywhere; }
.sage-desktop .settings-appearance fieldset { min-width: 0; display: grid; gap: 0; margin: 0; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-appearance legend { padding: 0; margin-bottom: 8px; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .settings-appearance label { min-width: 0; display: grid; grid-template-columns: minmax(110px, 1fr) minmax(140px, 1fr); align-items: center; gap: var(--sage-density-row-gap); padding: 12px 0; font-size: 14px; }
.sage-desktop .settings-appearance label + label { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-appearance select { min-width: 0; min-height: 38px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 6px 10px; background: var(--sage-surface); font-size: 13px; }
.sage-desktop .settings-appearance button[type="submit"] { justify-self: end; min-height: 40px; margin-top: 14px; padding: 8px 20px; border: 0; border-radius: 999px; background: var(--sage-action); color: var(--sage-action-text); font-weight: 500; }
.sage-desktop .settings-shell { min-width: 0; display: grid; grid-template-columns: minmax(160px, 210px) minmax(0, 1fr); gap: 24px; width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; padding: var(--sage-density-main-padding) 0; }
.sage-desktop .settings-nav { min-width: 0; display: flex; flex-direction: column; gap: 10px; align-self: start; padding: 14px; border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-sidebar); box-shadow: none; }
.sage-desktop .settings-nav > .text-button { justify-content: flex-start; font-weight: 600; color: var(--sage-brand); background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 9px; padding: 8px 12px; }
.sage-desktop .settings-nav-group { display: grid; gap: 2px; }
.sage-desktop .settings-nav-group-label { margin: 10px 8px 4px; font-size: 12px; font-weight: 600; color: var(--sage-faint); }
.sage-desktop .settings-nav ul { display: grid; gap: 3px; margin: 2px 0 0; padding: 0; list-style: none; }
.sage-desktop .settings-nav ul button { display: block; width: 100%; text-align: left; padding: 8px 12px; border-radius: 9px; font-size: 14px; color: var(--sage-ink); }
.sage-desktop .settings-nav ul button:hover:not(:disabled) { background: var(--sage-bubble); }
.sage-desktop .settings-nav button[aria-current="page"] { font-weight: 600; color: var(--sage-ink); background: var(--sage-overlay); border-radius: 9px; }
.sage-desktop .settings-search { display: grid; gap: 6px; font-size: 12px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .settings-search input { min-width: 0; min-height: 38px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 6px 10px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .settings-nav-empty { margin: 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-pane { min-width: 0; width: 100%; max-width: 100%; margin: 0; }
.sage-desktop .settings-observed { min-width: 0; display: grid; gap: 24px; }
.sage-desktop .settings-observed h2 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .settings-observed header p, .sage-desktop .settings-observed-note { margin: 10px 0 0; color: var(--sage-muted); font-size: 14px; overflow-wrap: anywhere; }
.sage-desktop .settings-observed-group { min-width: 0; display: grid; gap: 8px; padding: 0; border: 0; background: none; box-shadow: none; }
.sage-desktop .settings-observed-group.settings-observed-card { padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-observed-group h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--sage-faint); }
.sage-desktop .settings-observed-group ul { display: grid; margin: 0; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); list-style: none; }
.sage-desktop .settings-observed-group li + li { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-observed-row { min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 12px 0; }
.sage-desktop .settings-row-tile { width: 32px; height: 32px; flex-shrink: 0; display: inline-grid; place-items: center; border-radius: 9px; background: var(--sage-bubble); color: var(--sage-brand); }
.sage-desktop .settings-row-text { min-width: 0; flex: 1 1 200px; display: grid; gap: 3px; }
.sage-desktop .settings-row-text strong { font-weight: 500; font-size: 14px; color: var(--sage-ink); }
.sage-desktop .settings-observed-row small { color: var(--sage-muted); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.sage-desktop .settings-observed-state { padding: 3px 9px; border-radius: 6px; background: var(--sage-bubble); font-size: 11px; color: var(--sage-tag-text); white-space: nowrap; flex-shrink: 0; }
.sage-desktop .settings-profile-identity { display: flex; align-items: center; gap: 10px; }
.sage-desktop .settings-profile-identity span { display: grid; }
.sage-desktop .settings-profile-avatar { width: 36px; height: 36px; display: inline-grid; place-items: center; border-radius: 50%; border: 1px solid var(--sage-border); background: var(--sage-brand-action); color: var(--sage-action-text); font-weight: 600; }
.sage-desktop .settings-observed-row > .text-button { border: 1px solid var(--sage-border-tertiary); background: var(--sage-surface); color: var(--sage-ink); border-radius: 8px; padding: 5px 12px; font-size: 12px; }
.sage-desktop .settings-observed-row > .text-button:hover:not(:disabled) { background: var(--sage-action); color: var(--sage-action-text); border-color: var(--sage-action-hover); }
.sage-desktop .settings-inline-input { display: flex; align-items: center; gap: 6px; }
.sage-desktop .settings-inline-input .text-button { border: 1px solid var(--sage-border-tertiary); background: var(--sage-action); color: var(--sage-action-text); border-radius: 8px; padding: 6px 12px; font-size: 12px; }
.sage-desktop .settings-models-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .settings-models-credential, .sage-desktop .settings-models-list { display: grid; gap: 12px; margin: 0; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); list-style: none; }
.sage-desktop .settings-models-credential h3 { margin: 0; font-size: 15px; font-weight: 600; }
.sage-desktop .settings-models-credential p { margin: 0; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .settings-models-row { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: var(--sage-density-row-gap); padding: 12px 0; }
.sage-desktop .settings-models-row + .settings-models-row { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-models-row-main { min-width: 0; display: grid; gap: 2px; }
.sage-desktop .settings-models-row-main strong { font-weight: 500; font-size: 14px; overflow-wrap: anywhere; }
.sage-desktop .settings-models-row-sub, .sage-desktop .settings-models-row-meta { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-models-status { font-size: 12px; white-space: nowrap; }
.sage-desktop .settings-models-status-ok { color: var(--sage-success); }
.sage-desktop .settings-models-status-warn { color: var(--sage-warning); }
.sage-desktop .settings-models-status-bad { color: var(--sage-danger); }
.sage-desktop .settings-models-row-actions { position: relative; }
.sage-desktop .settings-models-row-menu { position: absolute; right: 0; top: calc(100% + 4px); min-width: 140px; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 6px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 10px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-models-row-menu button { text-align: left; width: 100%; padding: 7px 10px; border-radius: 6px; font-size: 13px; }
.sage-desktop .settings-models-field { display: grid; gap: 6px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .settings-models-field input, .sage-desktop .settings-models-text { width: 100%; min-width: 0; min-height: 40px; padding: 8px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .settings-models-select { position: relative; }
.sage-desktop .settings-models-select > button { width: 100%; min-height: 40px; padding: 8px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); display: flex; align-items: center; justify-content: space-between; text-align: left; font-size: 13px; }
.sage-desktop .settings-models-options { position: absolute; left: 0; right: 0; top: calc(100% + 4px); max-height: 240px; overflow-y: auto; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 6px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 10px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-models-options h3 { margin: 6px 6px 2px; font-size: 11px; color: var(--sage-faint); }
.sage-desktop .settings-models-options button { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 7px 10px; border-radius: 6px; text-align: left; font-size: 13px; }
.sage-desktop .settings-models-modelid { display: flex; gap: 6px; align-items: center; }
.sage-desktop .settings-models-modelids { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.sage-desktop .settings-models-modelids li { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; font-size: 12px; }
.sage-desktop .settings-models-empty { padding: 36px 20px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); text-align: center; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .model-selector-backdrop { position: fixed; inset: 0; z-index: 25; }
.sage-desktop .matter-admin-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 9px 0; }
.sage-desktop .matter-admin-actions input { min-width: 0; width: 180px; min-height: 38px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 6px 10px; background: var(--sage-surface); font-size: 13px; }
.sage-desktop .matter-admin-actions select { min-height: 38px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .matter-admin-actions .text-button { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 6px 12px; }
.sage-desktop .settings-inline-input input { min-width: 0; width: 160px; min-height: 38px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 6px 10px; background: var(--sage-surface); font-size: 13px; }
.sage-desktop .settings-word-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 0 0; }
.sage-desktop .settings-word-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; font-size: 12px; background: var(--sage-raised); color: var(--sage-ink); }
.sage-desktop .settings-word-chip .text-button { padding: 0 3px; font-size: 11px; line-height: 1; }
.sage-desktop .settings-voice-select, .sage-desktop .settings-shortcuts-send { position: relative; min-width: 0; }
.sage-desktop .settings-basic-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 110px; min-height: 38px; padding: 6px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .settings-voice-options, .sage-desktop .settings-shortcuts-send-menu { position: absolute; right: 0; top: calc(100% + 4px); min-width: 180px; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 6px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 10px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-voice-options-up { top: auto; bottom: calc(100% + 4px); }
.sage-desktop .settings-voice-device-options { min-width: 240px; }
.sage-desktop .settings-voice-options button, .sage-desktop .settings-shortcuts-send-menu button { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 7px 10px; border-radius: 6px; text-align: left; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .settings-voice-options button[aria-selected="true"], .sage-desktop .settings-shortcuts-send-menu button[aria-selected="true"] { background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .settings-modal-backdrop { position: fixed; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--sage-surface) 72%, transparent); backdrop-filter: blur(18px); }
.sage-desktop .settings-modal { min-width: 280px; max-width: 440px; display: grid; gap: 12px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: 22px; background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-modal h3 { margin: 0; font-size: 18px; font-weight: 600; }
.sage-desktop .settings-modal p { margin: 0; color: var(--sage-muted); font-size: 14px; overflow-wrap: anywhere; }
.sage-desktop .settings-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

/* Sage 2.0 UI Kit Account Menu & About Dialog */
.sage-desktop .account-root { position: relative; }
.sage-desktop .small-menu.account-menu, .sage-desktop .sg-account-menu { width: 100%; min-width: 196px; max-width: calc(100vw - 24px); max-height: min(520px, 75dvh); overflow-y: auto; bottom: calc(100% + 8px); left: 0; padding: 10px; border-radius: 16px; border: 1px solid var(--sage-border-tertiary); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .sg-account-profile { display: flex; align-items: center; gap: 10px; padding: 6px; margin-bottom: 6px; }
.sage-desktop .sg-account-profile .sg-account-avatar { width: 34px; height: 34px; }
.sage-desktop .sg-account-profile strong { display: block; font-size: 14px; font-weight: 600; color: var(--sage-ink); margin-bottom: 2px; }
.sage-desktop .account-menu-status { margin: 0; font-size: 11px; color: var(--sage-faint); overflow-wrap: anywhere; display: block; }
.sage-desktop .sg-plan { margin: 4px 2px 8px; padding: 10px 12px; border-radius: 10px; background: var(--sage-raised); }
.sage-desktop .sg-plan strong { font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-plan p { font-size: 11px; color: var(--sage-faint); margin: 4px 0 0; }
.sage-desktop .sg-menu-item { width: 100%; min-height: 40px; display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 0; border-radius: 9px; background: transparent; color: var(--sage-ink); text-align: left; font-size: 14px; line-height: 22px; font-weight: 500; }
.sage-desktop .sg-menu-item:hover:not(:disabled) { background: var(--sage-bubble); }
.sage-desktop .sg-menu-item[data-danger="true"] { color: var(--sage-danger); }
.sage-desktop .sg-menu-item > svg:last-child:not(:first-child) { margin-left: auto; color: var(--sage-faint); }
.sage-desktop .sg-dialog-backdrop { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: color-mix(in srgb, var(--sage-canvas) 65%, transparent); backdrop-filter: blur(8px); }
.sage-desktop .sg-dialog { position: relative; width: 560px; max-width: calc(100vw - 32px); max-height: calc(100dvh - 48px); overflow: auto; border: 1px solid var(--sage-border-tertiary); border-radius: 22px; background: var(--sage-surface); color: var(--sage-ink); box-shadow: var(--sage-shadow); }
.sage-desktop .sg-about { min-height: 480px; padding: 42px 40px 28px; display: flex; flex-direction: column; justify-content: center; }
.sage-desktop .sg-dialog-close { position: absolute; right: 14px; top: 14px; }
.sage-desktop .sg-about-content { text-align: center; }
.sage-desktop .sg-about-mark { display: inline-flex; justify-content: center; margin: 0 auto; }
.sage-desktop .sg-about-content h2 { font-size: 26px; font-weight: 600; margin: 14px 0 30px; color: var(--sage-ink); }
.sage-desktop .sg-about-content dl { display: grid; grid-template-columns: 80px 1fr; gap: 16px; text-align: left; margin: 0 0 24px; font-size: 14px; }
.sage-desktop .sg-about-content dt { color: var(--sage-faint); }
.sage-desktop .sg-about-content dd { margin: 0; color: var(--sage-ink); }
.sage-desktop .sg-divider { height: 1px; background: var(--sage-border); border: 0; margin: 28px 0 20px; }
.sage-desktop .sg-about-content > p { color: var(--sage-faint); font-size: 12px; margin: 0; }

/* Sage 2.0 UI Kit Experts Page & Employee Profile (4-column grid, 88px avatar, role-first hierarchy) */
.sage-desktop .experts-page { min-width: 0; display: flex; flex-direction: column; gap: 16px; padding: 28px 32px; overflow-y: auto; }
.sage-desktop .experts-header, .sage-desktop .sg-heading-row { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 20px; }
.sage-desktop .experts-header h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; letter-spacing: -.5px; color: var(--sage-ink); }
.sage-desktop .experts-header p { margin: 7px 0 8px; font-size: 14px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .experts-header-actions { position: relative; display: flex; align-items: center; gap: 12px; }
.sage-desktop .experts-count, .sage-desktop .experts-result-count { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .sg-create { position: relative; display: inline-flex; align-items: center; gap: 8px; background: var(--sage-disabled); border: 0; border-radius: 8px; min-height: 36px; padding: 0 16px; font-size: 13px; font-weight: 500; color: var(--sage-disabled-text); }
.sage-desktop .sg-create:hover:not(:disabled) { background: var(--sage-overlay); color: var(--sage-ink); }
.sage-desktop .sg-popover { position: absolute; right: 0; top: calc(100% + 8px); width: 246px; max-width: calc(100vw - 24px); padding: 16px; border: 1px solid var(--sage-border-tertiary); border-radius: 10px; background: var(--sage-surface); box-shadow: var(--sage-shadow); z-index: 41; text-align: left; }
.sage-desktop .sg-popover strong { display: block; font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-popover p { font-size: 12px; line-height: 19px; margin: 6px 0 0; color: var(--sage-muted); }
.sage-desktop .experts-tools, .sage-desktop .sg-toolbar { min-width: 0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; padding-bottom: 16px; border-bottom: 1px solid var(--sage-border); }
.sage-desktop .experts-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sage-desktop .experts-filters button { min-height: 40px; padding: 8px 16px; border-radius: 8px; font-size: 13px; line-height: 20px; color: var(--sage-muted); background: transparent; }
.sage-desktop .experts-filters button:hover:not(:disabled) { background: var(--sage-raised); }
.sage-desktop .experts-filters button[aria-pressed="true"] { color: var(--sage-ink); background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .experts-search, .sage-desktop .sg-input-wrap { position: relative; display: flex; align-items: center; width: min(320px, 100%); min-width: 0; color: var(--sage-faint); }
.sage-desktop .sg-input-wrap > svg:first-of-type { position: absolute; left: 12px; pointer-events: none; color: var(--sage-faint); }
.sage-desktop .experts-search input { box-sizing: border-box; width: 100%; min-width: 0; height: 38px; min-height: 38px; padding: 8px 36px 8px 38px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; line-height: 20px; }
.sage-desktop .experts-search input::placeholder { color: var(--sage-faint); }
.sage-desktop .sg-search-clear { position: absolute; right: 2px; width: 34px; height: 34px; }
.sage-desktop .expert-catalogue-note, .sage-desktop .sg-directory-note { display: flex; align-items: center; gap: 8px; color: var(--sage-faint); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.sage-desktop .experts-grid, .sage-desktop .sg-employee-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 16px; margin: 0; padding: 1px; list-style: none; }
.sage-desktop .expert-card, .sage-desktop .sg-employee-card { min-width: 0; min-height: 316px; display: flex; flex-direction: column; align-items: stretch; gap: 0; padding: 20px; border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-surface); box-shadow: none; text-align: left; transition: border-color var(--sage-motion), box-shadow var(--sage-motion); }
.sage-desktop .expert-card:hover { border-color: var(--sage-action-hover); box-shadow: var(--sage-shadow); }
.sage-desktop .sg-identity { display: flex; align-items: center; gap: 12px; min-height: 88px; }
.sage-desktop .sg-identity-text { min-width: 0; flex: 1; }
.sage-desktop .sg-avatar { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 12px; background: var(--sage-raised); overflow: hidden; flex-shrink: 0; }
.sage-desktop .sg-avatar--88 { width: 88px; height: 88px; border-radius: 12px; }
.sage-desktop .sg-avatar--128 { width: 128px; height: 128px; border-radius: 14px; flex-shrink: 0; }
.sage-desktop .expert-avatar { width: 100%; height: 100%; display: block; object-fit: contain; border-radius: 12px; }
.sage-desktop .expert-avatar.sg-avatar--128 { width: 128px; height: 128px; border-radius: 14px; flex-shrink: 0; }
.sage-desktop .expert-role-heading { margin: 0 0 6px; font-size: 18px; line-height: 27px; font-weight: 600; letter-spacing: -.3px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .expert-alias, .sage-desktop .sg-employee-name { margin: 0; font-size: 15px; line-height: 23px; font-weight: 400; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .expert-mission, .sage-desktop .sg-mission { margin: 16px 0 12px; font-size: 14px; line-height: 24px; font-weight: 400; color: var(--sage-muted); flex: 1; min-height: 72px; overflow-wrap: anywhere; }
.sage-desktop .sg-traits { display: flex; align-items: flex-start; gap: 6px; flex-wrap: wrap; margin: 0 0 14px; min-height: 26px; }
.sage-desktop .sg-tag { display: inline-flex; align-items: center; padding: 5px 9px; border-radius: 6px; font-size: 11px; line-height: 16px; font-weight: 400; color: var(--sage-tag-text); background: var(--sage-bubble); white-space: nowrap; }
.sage-desktop .expert-actions { display: flex; justify-content: center; width: 100%; margin-top: auto; padding-top: 4px; }
.sage-desktop .expert-actions .sg-button { width: 100%; }
.sage-desktop .experts-empty, .sage-desktop .sg-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 36px 20px; border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); color: var(--sage-faint); text-align: center; }
.sage-desktop .sg-empty h3 { font-size: 16px; line-height: 24px; color: var(--sage-ink); font-weight: 500; margin: 4px 0; }
.sage-desktop .sg-empty p { font-size: 13px; line-height: 22px; margin: 0 0 12px; }

/* Employee Profile Page */
.sage-desktop .sg-breadcrumbs { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; color: var(--sage-faint); font-size: 13px; }
.sage-desktop .sg-breadcrumb-back { padding: 4px 8px; min-height: 32px; color: var(--sage-muted); }
.sage-desktop .sg-profile-scroll { display: flex; flex-direction: column; gap: 24px; }
.sage-desktop .sg-profile-hero { display: flex; align-items: center; gap: 24px; padding: 16px 0 28px; border-bottom: 1px solid var(--sage-border); flex-wrap: wrap; }
.sage-desktop .sg-profile-identity { flex: 1; min-width: 220px; }
.sage-desktop .sg-profile-kicker { font-size: 12px; line-height: 18px; color: var(--sage-faint); margin: 0 0 6px; }
.sage-desktop .sg-profile-hero h1 { font-size: 28px; line-height: 36px; font-weight: 600; margin: 0 0 6px; color: var(--sage-ink); }
.sage-desktop .sg-profile-name { font-size: 18px; color: var(--sage-muted); margin: 0 0 12px; }
.sage-desktop .sg-profile-hero > .sg-button { min-width: 124px; }
.sage-desktop .sg-profile-layout { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); gap: 24px; align-items: start; }
.sage-desktop .sg-card { border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-surface); padding: 28px; min-width: 0; }
.sage-desktop .sg-profile-layout h2 { margin: 0 0 14px; font-size: 20px; line-height: 28px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-profile-layout p { margin: 0; font-size: 14px; line-height: 24px; color: var(--sage-muted); }
.sage-desktop .sg-profile-list { list-style: none; padding: 0; margin: 20px 0; display: grid; gap: 20px; }
.sage-desktop .sg-profile-list li { display: flex; gap: 14px; }
.sage-desktop .sg-profile-list li > span { font-size: 11px; color: var(--sage-brand); background: var(--sage-bubble); border-radius: 8px; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-weight: 600; }
.sage-desktop .sg-profile-list strong { display: block; font-size: 14px; font-weight: 500; color: var(--sage-ink); margin: 2px 0 6px; }
.sage-desktop .sg-profile-list p { font-size: 13px; line-height: 22px; }
.sage-desktop .sg-assignment-card { background: var(--sage-sidebar); }
.sage-desktop .sg-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 5px; font-size: 11px; line-height: 18px; color: var(--sage-muted); background: var(--sage-raised); margin-bottom: 16px; }
.sage-desktop .sg-assignment-prompt { padding: 16px; border: 1px solid var(--sage-border-tertiary); background: var(--sage-surface); border-radius: 10px; margin: 20px 0; font-size: 14px; line-height: 24px; color: var(--sage-muted); }
.sage-desktop .sg-assignment-card > .sg-button { width: 100%; margin-bottom: 14px; }
.sage-desktop .sg-help { display: block; font-size: 12px; line-height: 20px; color: var(--sage-faint); margin-top: 8px; }

@media (max-width: 1279px) {
  .sage-desktop .experts-grid, .sage-desktop .sg-employee-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sage-desktop .sg-profile-layout { grid-template-columns: 1fr; }
  .sage-desktop .sg-recent-colleagues-grid { grid-template-columns: 1fr; }
}
@media (max-width: 700px) { .sage-desktop .settings-shell { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 950px) {
  .sage-desktop .product-sidebar { width: 185px; }
  .sage-desktop .welcome-content { margin-bottom: 25px; }
}
@media (max-width: 700px) {
  .sage-desktop .product-sidebar { width: 157px; }
  .sage-desktop .sidebar-content { padding: 0 8px 12px; }
  .sage-desktop .sidebar-top { padding: 12px; }
  .sage-desktop .welcome-content, .sage-desktop .home-composer, .sage-desktop .desktop-read { width: calc(100% - 30px); }
  .sage-desktop .welcome-heading h1 { font-size: 23px; }
  .sage-desktop .tree-stamp { width: 48px; margin-right: 0; }
  .sage-desktop .welcome-prompts { gap: 6px; margin-top: 17px; }
  .sage-desktop .welcome-prompts button { padding: 6px 10px; }
  .sage-desktop .home-top { padding: 0 12px; }
  .sage-desktop .home-composer { margin-bottom: 13px; }
  .sage-desktop .desktop-read, .sage-desktop .activity-caption { flex-wrap: wrap; }
  .sage-desktop .account-row { padding: 4px; gap: 5px; }
  .sage-desktop .experts-page { padding: 20px 16px; }
  .sage-desktop .experts-grid, .sage-desktop .sg-employee-grid { grid-template-columns: minmax(0, 1fr); }
  .sage-desktop .side-chats-section, .sage-desktop .session-archive-section, .sage-desktop .terminal-section, .sage-desktop .tool-results-section, .sage-desktop .control-list, .sage-desktop .conversation > .control-note { margin: 0 13px 12px; }
}
@media (max-width: 520px) {
  .sage-desktop.product-window { height: auto; min-height: 100dvh; flex-direction: column; padding: 0 4px 4px; }
  .sage-desktop .product-sidebar, .sage-desktop .product-sidebar.collapsed { width: 100%; border-right: 0; border-bottom: 1px solid var(--sage-border); }
  .sage-desktop .sidebar-top { height: 40px; }
  .sage-desktop .sg-brand-row { display: none; }
  .sage-desktop .sidebar-content { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; overflow: visible; }
  .sage-desktop .sidebar-primary, .sage-desktop .sidebar-bottom { display: contents; }
  .sage-desktop .mode-tabs, .sage-desktop .sidebar-label, .sage-desktop .workspace-row, .sage-desktop .usage-root, .sage-desktop .account-row, .sage-desktop .sidebar-divider { grid-column: 1 / -1; }
  .sage-desktop .sidebar-label { margin-top: 4px; }
  .sage-desktop .sidebar-divider { margin: 4px 3px; }
  .sage-desktop .account-row { padding: 4px 9px; }
  .sage-desktop .product-surface { overflow: visible; }
  .sage-desktop .home-page { min-height: 620px; }
  .sage-desktop .workspace-summary { flex-wrap: wrap; }
  .sage-desktop .welcome-heading { gap: 8px; }
  .sage-desktop .tree-stamp { width: 44px; }
  .sage-desktop .small-menu.context-menu { max-width: calc(100vw - 70px); }
}
@media (prefers-reduced-motion: reduce) {
  .sage-desktop, .sage-desktop *, .sage-desktop *::before, .sage-desktop *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}
.sage-desktop .session-page { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.sage-desktop .session-header { min-height: 56px; border-bottom: 1px solid var(--sage-border); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 14px 32px; gap: 12px; flex-shrink: 0; }
.sage-desktop .session-header strong { flex: 1; min-width: 0; font-size: 16px; font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }
.sage-desktop .session-state { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .session-state[data-session-state="paused"] { color: var(--sage-warning); }
.sage-desktop .session-state[data-session-state="interrupted"] { color: var(--sage-danger); }
.sage-desktop .session-layout { display: flex; flex: 1; min-width: 0; min-height: 0; }
.sage-desktop .session-layout.preview-open { padding-right: ${SAGE_PREVIEW_PANEL_WIDTH}px; }
.sage-desktop .process-live { margin: 0 0 12px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .turn-process { display: flex; flex-direction: column; gap: 8px; margin: 0 0 20px; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 13px; color: var(--sage-muted); }
.sage-desktop .turn-process-label { display: flex; align-items: center; gap: 8px; color: var(--sage-muted); }
.sage-desktop .turn-process-label::before { content: counter(turn-step, decimal); counter-increment: turn-step; width: 22px; height: 22px; display: inline-grid; place-items: center; border-radius: 50%; background: var(--sage-overlay); color: var(--sage-ink); font-size: 11px; font-weight: 600; }
.sage-desktop .message-scroll { counter-reset: turn-step; }
.sage-desktop .turn-failure-note { margin: 0 0 20px; padding: 12px 16px; border: 1px solid var(--sage-danger); border-radius: var(--sage-radius); background: var(--sage-surface); display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.sage-desktop .turn-failure-label { font-size: 13px; font-weight: 600; color: var(--sage-danger); }
.sage-desktop .turn-failure-summary { font-size: 13px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .turn-failure-raw { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--sage-faint); overflow-wrap: anywhere; word-break: break-word; }
.sage-desktop .approvals-section { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 14px; padding: 14px 16px; border: 1px solid var(--sage-border); border-left: 3px solid var(--sage-warning); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .approval-card { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .approval-tool { font-size: 13px; color: var(--sage-ink); font-weight: 500; }
.sage-desktop .approval-reason { margin: 0; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .approval-actions { display: flex; gap: 10px; }
.sage-desktop .approval-note { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .model-queue-card { display: flex; flex-direction: column; gap: 6px; margin: 0 30px 14px; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 13px; color: var(--sage-ink); }
.sage-desktop .queue-retry, .sage-desktop .queue-reason { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .side-chats-section, .sage-desktop .session-archive-section, .sage-desktop .terminal-section, .sage-desktop .tool-results-section, .sage-desktop .control-list { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 12px; padding: 12px 16px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 13px; color: var(--sage-muted); }
.sage-desktop .side-chats-section > strong, .sage-desktop .terminal-section > strong, .sage-desktop .tool-results-section > strong, .sage-desktop .session-archive-section > strong, .sage-desktop .control-list > strong { font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .session-drawer { display: flex; flex-direction: column; margin: 0; }
.sage-desktop .session-drawer > summary { cursor: pointer; display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; color: var(--sage-ink); list-style: none; user-select: none; }
.sage-desktop .session-drawer > summary::-webkit-details-marker { display: none; }
.sage-desktop .session-drawer > summary::after { content: "展开"; font-size: 12px; font-weight: 400; color: var(--sage-muted); }
.sage-desktop .session-drawer[open] > summary::after { content: "收起"; }
.sage-desktop .session-drawer-body { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
.sage-desktop .side-chats-section > .text-button, .sage-desktop .session-drawer-body > .text-button { align-self: flex-start; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 4px 10px; }
.sage-desktop .archive-group { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .archive-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .archive-head .text-button { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 3px 9px; }
.sage-desktop .archive-runs, .sage-desktop .archive-anchors, .sage-desktop .archive-selected, .sage-desktop .side-chats-section ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .archive-runs li, .sage-desktop .archive-anchors li, .sage-desktop .archive-selected li, .sage-desktop .side-chats-section li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; background: var(--sage-raised); }
.sage-desktop .conversation > .control-note { margin: 0 30px 12px; padding: 10px 14px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-raised); }
.sage-desktop .control-list ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .control-list li { display: flex; align-items: center; gap: 8px; }
.sage-desktop .control-item-text { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--sage-ink); }
.sage-desktop .control-item-badge { padding: 2px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; }
.sage-desktop .control-item-lock { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .control-note { margin: 2px 0 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .tool-results-section ul, .sage-desktop .terminal-section ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .tool-results-section li, .sage-desktop .terminal-section li { display: flex; align-items: center; gap: 8px; }
.sage-desktop .tool-result-head { color: var(--sage-ink); font-weight: 600; }
.sage-desktop .tool-result-row { display: flex; flex-direction: column; align-items: stretch; }
.sage-desktop .tool-result-text { margin: 0; padding: 8px 10px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; word-break: break-word; font-size: 12px; }
.sage-desktop .tool-result-kvs { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.sage-desktop .tool-result-table { border-collapse: collapse; font-size: 12px; }
.sage-desktop .tool-result-table th, .sage-desktop .tool-result-table td { border: 1px solid var(--sage-border); padding: 4px 8px; text-align: left; }
.sage-desktop .tool-result-link { color: var(--sage-muted); }
.sage-desktop .tool-result-note { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .terminal-output { margin: 0; padding: 8px 10px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; word-break: break-word; font-size: 12px; max-height: 260px; overflow: auto; }
.sage-desktop .artifact-kind-note { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .matter-section { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
.sage-desktop .matter-section, .sage-desktop .draft-section, .sage-desktop .edit-drafts-section { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .matter-section h2, .sage-desktop .draft-section h2, .sage-desktop .edit-drafts-section h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .matter-row { display: flex; align-items: center; gap: 8px; }
.sage-desktop .matter-drawer { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); padding: 8px 12px; }
.sage-desktop .matter-drawer > summary { cursor: pointer; font-size: 13px; font-weight: 500; color: var(--sage-muted); padding: 2px 0; }
.sage-desktop .matter-admin-card, .sage-desktop .matter-groups-card { display: flex; flex-direction: column; gap: 6px; border: 1px solid var(--sage-border); border-radius: 8px; padding: 10px 12px; margin-top: 6px; }
.sage-desktop .clarifications-section { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 14px; }
.sage-desktop .clarification-card { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .clarification-heading { display: flex; align-items: center; gap: 8px; color: var(--sage-ink); font-size: 13px; font-weight: 500; }
.sage-desktop .clarification-question { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .clarification-header { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .clarification-prompt { margin: 0; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .clarification-detail { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .clarification-options { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .clarification-option { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; text-align: left; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .clarification-option.selected { background: var(--sage-bubble); border-color: var(--sage-brand-border); }
.sage-desktop .clarification-badge { width: 22px; height: 22px; display: inline-grid; place-items: center; border-radius: 6px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 11px; flex-shrink: 0; }
.sage-desktop .clarification-custom { width: 100%; resize: vertical; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; padding: 8px 10px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .clarification-footer { display: flex; justify-content: flex-end; }
.sage-desktop .turn-process-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px; color: var(--sage-muted); }
.sage-desktop .plans-roster { display: flex; flex-direction: column; gap: 10px; }
.sage-desktop .plan-roster { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .plan-roster-title { margin: 0; font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .plans-roster ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.sage-desktop .plans-roster li { display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .plan-step-readiness { color: var(--sage-ink); }
.sage-desktop .settings-leaves { margin-top: 18px; }
.sage-desktop .settings-leaves h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
.sage-desktop .settings-leaves ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .settings-leaf { display: flex; flex-direction: column; gap: 3px; padding: 10px 14px; border: 1px solid var(--sage-border); border-radius: 10px; }
.sage-desktop .settings-leaf strong { font-size: 13px; }
.sage-desktop .settings-leaf-state { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .settings-leaf[data-leaf-state="unavailable"] .settings-leaf-state { color: var(--sage-warning); }
.sage-desktop .settings-leaf small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .small-menu.context-menu.files-open, .sage-desktop .small-menu.context-menu.submenu-open { overflow: visible; }
.sage-desktop .context-files { position: relative; }
.sage-desktop .context-files-menu, .sage-desktop .context-submenu { position: absolute; left: calc(100% + 6px); bottom: 0; top: auto; min-width: 228px; max-height: min(390px, 60dvh); overflow-y: auto; display: flex; flex-direction: column; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 12px; padding: 7px; box-shadow: var(--sage-shadow); z-index: 42; }
.sage-desktop .context-files-search { margin: 6px 8px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; font-size: 13px; }
.sage-desktop .context-files-note { margin: 4px 10px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .extensions-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto; display: flex; flex-direction: column; gap: 16px; padding: 28px 0; overflow-y: auto; }
.sage-desktop .extensions-page h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .extensions-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .extensions-install-row { justify-content: space-between; }
.sage-desktop .extensions-install-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .extensions-section-label { font-weight: 500; color: var(--sage-faint); }
.sage-desktop .market-topbar { justify-content: space-between; }
.sage-desktop .market-topbar-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .market-tabs [role="tab"].active { box-shadow: inset 0 -2px 0 var(--sage-ink); }
.sage-desktop .market-back { padding: 6px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .market-add { padding: 6px 14px; border: 0; border-radius: 999px; background: var(--sage-action); color: var(--sage-action-text); font-size: 13px; font-weight: 500; }
.sage-desktop .market-kind { color: var(--sage-brand); }
.sage-desktop .market-filter-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sage-desktop .market-sort { margin-left: auto; }
.sage-desktop .market-snapshot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 12px; }
.sage-desktop .market-snapshot-card { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 14px 16px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .extension-detail { display: flex; flex-direction: column; gap: 14px; }
.sage-desktop .extension-detail-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 16px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); }
.sage-desktop .extension-detail-section, .sage-desktop .market-detail-failure { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); }
.sage-desktop .market-plugin-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sage-desktop .extension-detail-skill-row { display: flex; flex-direction: column; gap: 2px; padding: 6px 0; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .connector-section { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 12px; }
.sage-desktop .connector-header { display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .extensions-note { margin: 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .extensions-count { margin-left: 6px; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .extensions-empty, .sage-desktop .empty-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 48px 24px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 13px; color: var(--sage-muted); text-align: center; }
.sage-desktop .extensions-empty strong { font-size: 14px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .extensions-add-menu { position: static; margin-top: 4px; display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .extensions-add-menu button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; }
.sage-desktop .extensions-add-menu strong { font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .extensions-add-menu small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .mcp-form { position: relative; display: flex; flex-direction: column; gap: 12px; padding: 18px 20px; border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .mcp-form-header { display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .mcp-tabs { display: flex; gap: 6px; }
.sage-desktop .mcp-tabs [role="tab"] { padding: 6px 12px; border: 1px solid var(--sage-border); border-radius: 999px; background: transparent; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .mcp-tabs [role="tab"].active { color: var(--sage-ink); background: var(--sage-overlay); border-color: var(--sage-brand); font-weight: 600; }
.sage-desktop .mcp-form-body { display: flex; flex-direction: column; gap: 10px; max-height: 46dvh; overflow-y: auto; }
.sage-desktop .mcp-field { display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .mcp-field input, .sage-desktop .mcp-field select, .sage-desktop .mcp-row input, .sage-desktop .mcp-form-body textarea { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; min-height: 38px; padding: 6px 10px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .mcp-name-preview, .sage-desktop .mcp-hint { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .mcp-rows-section { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.sage-desktop .mcp-row { display: flex; gap: 6px; align-items: center; width: 100%; }
.sage-desktop .mcp-row input { flex: 1; min-width: 0; }
.sage-desktop .mcp-notice { margin: 0; font-size: 13px; color: var(--sage-warning); }
.sage-desktop .mcp-form-footer { display: flex; justify-content: flex-end; gap: 10px; }
.sage-desktop .mcp-discard { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8px; padding: 18px; background: color-mix(in srgb, var(--sage-surface) 72%, transparent); backdrop-filter: blur(18px); border: 0; border-radius: var(--sage-radius); }
.sage-desktop .mcp-discard p { margin: 0; font-size: 14px; color: var(--sage-ink); }
.sage-desktop .mcp-discard-actions { display: flex; gap: 10px; }
.sage-desktop .mcp-discard-confirm { color: var(--sage-danger); }
.sage-desktop .knowledge-page, .sage-desktop .sites-page, .sage-desktop .automation-page, .sage-desktop .mobile-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; display: flex; flex-direction: column; gap: 16px; padding: 28px 0; overflow-y: auto; }
.sage-desktop .knowledge-page h1, .sage-desktop .sites-page h1, .sage-desktop .automation-page h1, .sage-desktop .mobile-page h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .knowledge-bases { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .knowledge-bases[data-layout="列表"] .knowledge-base-row { flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }
.sage-desktop .knowledge-base-row { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); }
.sage-desktop .knowledge-base-name { font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .knowledge-base-path { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .knowledge-topbar, .sage-desktop .sites-topbar, .sage-desktop .automation-header, .sage-desktop .mobile-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .knowledge-topbar, .sage-desktop .collaboration-topbar, .sage-desktop .sites-topbar { padding-bottom: 12px; border-bottom: 1px solid var(--sage-divider-hairline); }
.sage-desktop .knowledge-topbar-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .knowledge-topbar-tools input, .sage-desktop .sites-topbar input { min-width: 140px; max-width: 240px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .sites-tabs [role="tab"] { padding: 6px 14px; border-radius: 8px; }
.sage-desktop .sites-tabs [role="tab"].active { background: var(--sage-overlay); color: var(--sage-ink); font-weight: 600; }
.sage-desktop .automation-banner, .sage-desktop .mobile-card { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .automation-banner { flex-direction: row; align-items: center; justify-content: space-between; }
.sage-desktop .automation-banner div, .sage-desktop .mobile-switch-row div { display: grid; gap: 2px; min-width: 0; }
.sage-desktop .automation-banner span, .sage-desktop .mobile-switch-row small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .mobile-card h2 { margin: 0; font-size: 16px; font-weight: 600; }
.sage-desktop .mobile-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .usage-root { position: relative; }
.sage-desktop .usage-menu { width: 100%; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; }
.sage-desktop .usage-heading { font-size: 12px; color: var(--sage-faint); margin: 2px 0 0; }
.sage-desktop .usage-row { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .usage-actions { display: flex; justify-content: flex-end; gap: 6px; border-top: 1px solid var(--sage-divider-hairline); padding-top: 6px; }
.sage-desktop .page-tabs { display: flex; gap: 16px; }
.sage-desktop .page-tabs [role="tab"] { padding: 6px 12px; border: 0; border-radius: 8px; background: none; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .page-tabs [role="tab"].active { color: var(--sage-ink); background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .page-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border: 0; margin: 0; padding: 0; min-width: 0; }
.sage-desktop .page-tools [aria-pressed] { padding: 6px 12px; border: 0; border-radius: 8px; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .page-tools [aria-pressed].active { background: var(--sage-overlay); color: var(--sage-ink); font-weight: 600; }
.sage-desktop .page-tools input { flex: 1; min-width: 140px; max-width: 240px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .page-tools input::placeholder { color: var(--sage-faint); }
.sage-desktop .page-note { margin: 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .knowledge-dialog { min-width: 300px; max-width: 440px; display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 22px; box-shadow: var(--sage-shadow); }
.sage-desktop .knowledge-dialog-header { display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .automation-dialog { min-width: 340px; max-width: 520px; display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 22px; box-shadow: var(--sage-shadow); }
.sage-desktop .automation-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.sage-desktop .automation-form-grid .mcp-field:first-child, .sage-desktop .automation-form-grid .mcp-field:has(textarea) { grid-column: 1 / -1; }
.sage-desktop .automation-form-grid textarea { min-height: 64px; resize: vertical; }
.sage-desktop .automation-check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .knowledge-scope { display: flex; gap: 16px; border: 0; margin: 0; padding: 0; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .knowledge-scope label { display: flex; align-items: center; gap: 6px; }
.sage-desktop .knowledge-workspace-scope { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.sage-desktop .knowledge-workspace-menu { position: static; margin-top: 4px; }
.sage-desktop .knowledge-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.sage-desktop .knowledge-chip { padding: 3px 10px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .collaboration-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; display: flex; flex-direction: column; gap: 16px; padding: 28px 0; overflow-y: auto; }
.sage-desktop .collaboration-page h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .collaboration-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .collaboration-topbar-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .collaboration-topbar-tools input { min-width: 140px; max-width: 220px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .collaboration-topbar-tools input::placeholder { color: var(--sage-faint); }
.sage-desktop .collaboration-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .collaboration-row { min-width: 0; display: flex; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); }
.sage-desktop .collaboration-row-main { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title status" "summary summary" "meta meta"; gap: 4px 10px; padding: 12px 14px; border: 0; background: none; text-align: start; color: var(--sage-ink); font: inherit; cursor: pointer; }
.sage-desktop .collaboration-row-main:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; border-radius: 8px; }
.sage-desktop .collaboration-row-main strong { grid-area: title; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.sage-desktop .collaboration-row-main > span:nth-of-type(1) { grid-area: summary; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .collaboration-row-main .collaboration-status { grid-area: status; align-self: start; white-space: nowrap; padding: 2px 8px; border-radius: 999px; font-size: 11px; color: var(--sage-muted); background: var(--sage-overlay); }
.sage-desktop .collaboration-row-main .collaboration-status.active { color: var(--sage-success); }
.sage-desktop .collaboration-row-main .collaboration-status.waiting { color: var(--sage-warning); }
.sage-desktop .collaboration-row-main .collaboration-status.done { color: var(--sage-faint); }
.sage-desktop .collaboration-row-main .collaboration-meta { grid-area: meta; font-size: 12px; color: var(--sage-faint); overflow-wrap: anywhere; }
.sage-desktop .collaboration-run-output { margin: 0; padding: 10px 12px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; font-size: 12px; max-height: 320px; overflow-y: auto; }
.sage-desktop .collaboration-pending { padding: var(--sage-density-card-padding); border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); color: var(--sage-muted); }
.sage-desktop .collaboration-unavailable { padding: var(--sage-density-card-padding); border: 1px solid var(--sage-danger); border-radius: var(--sage-radius); background: var(--sage-surface); color: var(--sage-danger); }
.sage-desktop .collaboration-unavailable .page-note { color: inherit; }
.sage-desktop .collaboration-detail { display: flex; flex-direction: column; gap: 8px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .collaboration-detail strong { font-size: 16px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .collaboration-detail ul { margin: 0; padding-inline-start: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .collaboration-draft { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .collaboration-draft input, .sage-desktop .collaboration-draft textarea { box-sizing: border-box; width: 100%; min-height: 38px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .collaboration-draft label { display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .collaboration-draft select { box-sizing: border-box; width: 100%; min-height: 38px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .collaboration-draft select:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .collaboration-draft textarea { min-height: 64px; resize: vertical; }
.sage-desktop .collaboration-draft input:focus-visible, .sage-desktop .collaboration-draft textarea:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .collaboration-draft .primary-button { align-self: flex-start; }
@media (max-width: 480px) {
  .sage-desktop .collaboration-page { width: calc(100% - 32px); }
  .sage-desktop .collaboration-row-main { grid-template-columns: minmax(0, 1fr); grid-template-areas: "title" "status" "summary" "meta"; }
  .sage-desktop .collaboration-row-main .collaboration-status { justify-self: start; }
  .sage-desktop .collaboration-topbar-tools input { max-width: none; width: 100%; }
}
.sage-desktop .repo-wiki-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 300px); gap: var(--sage-density-row-gap); align-items: start; }
.sage-desktop .repo-wiki-layout[data-wide="true"] { grid-template-columns: minmax(0, 1fr); }
.sage-desktop .repo-wiki-directory { min-width: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .repo-wiki-directory input { box-sizing: border-box; width: 100%; min-height: 38px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .repo-wiki-directory input::placeholder { color: var(--sage-faint); }
.sage-desktop .repo-wiki-entries { display: flex; gap: 8px; }
.sage-desktop .repo-wiki-entries [aria-pressed] { padding: 4px 12px; border: 0; border-radius: 8px; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .repo-wiki-entries [aria-pressed].active { background: var(--sage-overlay); color: var(--sage-ink); font-weight: 600; }
.sage-desktop .repo-wiki-projects { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); }
.sage-desktop .repo-wiki-project { min-width: 0; display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-raised); }
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project { flex-direction: row; align-items: center; gap: 12px; }
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project-title { flex: 1; }
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project-state { flex: none; }
.sage-desktop .repo-wiki-project-title { border: 0; background: none; padding: 0; text-align: left; font: inherit; cursor: pointer; font-size: 14px; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .repo-wiki-project-title:hover { text-decoration: underline; }
.sage-desktop .repo-wiki-project-title:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; border-radius: 4px; }
.sage-desktop .repo-wiki-project-state { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .repo-wiki-config { min-width: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .repo-wiki-config h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .appearance-menu { position: static; width: 100%; margin: 4px 0 6px; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; background: var(--sage-raised); border-radius: 10px; border: 1px solid var(--sage-border); box-shadow: none; }
.sage-desktop .appearance-field { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--sage-ink); min-width: 0; }
.sage-desktop .appearance-field select { max-width: 108px; min-width: 0; padding: 4px 6px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); font-size: 12px; }
.sage-desktop .appearance-note { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .monitor-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; display: flex; flex-direction: column; gap: 16px; padding: 28px 0; overflow-y: auto; }
.sage-desktop .monitor-page h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; }
.sage-desktop .monitor-page h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .monitor-axes { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .monitor-axis { margin: 0; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .monitor-empty { font-size: 13px; color: var(--sage-faint); }
.sage-desktop .review-card { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .review-card-header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.sage-desktop .review-updated { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .review-outputs, .sage-desktop .review-sources { display: flex; gap: 10px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .review-outputs ul { margin: 0; padding-left: 16px; }
.sage-desktop .review-more summary { cursor: pointer; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .review-more-body { display: flex; gap: 10px; padding-top: 6px; }
.sage-desktop .context-usage { display: inline-block; margin-right: 10px; padding: 2px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .turn-process-summary { color: var(--sage-muted); }
.sage-desktop .turn-process-files summary { cursor: pointer; color: var(--sage-muted); }
.sage-desktop .turn-item-diff summary { cursor: pointer; color: var(--sage-muted); }
.sage-desktop .turn-item-diff { margin-top: 4px; }
.sage-desktop .diff-hunk { margin-top: 6px; border: 1px solid var(--sage-border); border-radius: 8px; overflow: hidden; }
.sage-desktop .diff-hunk pre { margin: 0; padding: 6px 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; line-height: 1.55; overflow-x: auto; }
.sage-desktop .diff-old { background: color-mix(in srgb, var(--sage-danger) 12%, transparent); color: var(--sage-danger); }
.sage-desktop .diff-new { background: color-mix(in srgb, var(--sage-success) 12%, transparent); color: var(--sage-success); }
.sage-desktop .turn-process-files ul { margin: 8px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .artifact-rail { width: 300px; flex: 0 0 300px; display: flex; flex-direction: column; gap: 12px; padding: 18px 14px; border-left: 1px solid var(--sage-border); overflow-y: auto; }
.sage-desktop .rail-section { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .rail-section h2 { margin: 0; font-size: 12px; font-weight: 600; color: var(--sage-faint); }
.sage-desktop .rail-thread { padding: 0; background: none; border: 0; box-shadow: none; }
.sage-desktop .rail-thread-title { margin: 0; font-size: 13px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .rail-thread-updated, .sage-desktop .rail-env-row { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .rail-env-row { border: 0; padding: 2px 0; background: none; word-break: break-all; }
.sage-desktop .rail-environment .rail-env-row + .rail-env-row { border-top: 1px solid var(--sage-divider-hairline); padding-top: 5px; margin-top: 3px; }
.sage-desktop .rail-env-unwired { color: var(--sage-faint); }
.sage-desktop .artifact-rail-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .artifact-empty { margin: 0; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .artifact-card { display: flex; flex-direction: column; gap: 6px; padding: 8px 0; background: none; border: 0; box-shadow: none; }
.sage-desktop .artifact-card + .artifact-card { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .artifact-card-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; }
.sage-desktop .artifact-name { font-size: 13px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .artifact-kind { font-size: 11px; color: var(--sage-muted); border: 1px solid var(--sage-border); border-radius: 999px; padding: 1px 7px; white-space: nowrap; }
.sage-desktop .artifact-card-meta { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .artifact-card-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.sage-desktop .artifact-menu { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .artifact-menu summary { cursor: pointer; list-style: none; }
.sage-desktop .artifact-menu summary::-webkit-details-marker { display: none; }
.sage-desktop .artifact-menu-body { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding-top: 6px; }
.sage-desktop .artifact-preview-status { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px dashed var(--sage-border); border-radius: 10px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .artifact-preview-status p { margin: 0; }
.sage-desktop .conversation { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; overflow-y: auto; }
.sage-desktop .message-scroll { overflow: auto; flex: 1; min-width: 0; min-height: 200px; max-height: none; padding: 28px 32px; }
.sage-desktop .message-scroll:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: -2px; }
.sage-desktop .user-message { display: flex; justify-content: flex-end; margin-bottom: 24px; font-size: 14px; line-height: 24px; }
.sage-desktop .user-message > span { min-width: 0; max-width: 85%; padding: 14px 18px; background: var(--sage-action); color: var(--sage-action-text); border: 0; border-radius: 13px; white-space: pre-wrap; overflow-wrap: anywhere; }
.sage-desktop .assistant-message { min-width: 0; max-width: 100%; margin-bottom: 24px; padding: 16px 20px; border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-surface); }
.sage-desktop .assistant-heading { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .assistant-heading strong { font-weight: 600; }
.sage-desktop .reply-body { font-size: 14px; line-height: 24px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .reply-body p { margin: 0 0 10px; }
.sage-desktop .reply-body > :last-child { margin-bottom: 0; }
.sage-desktop .reply-body h1, .sage-desktop .reply-body h2, .sage-desktop .reply-body h3,
.sage-desktop .reply-body h4 { margin: 16px 0 10px; line-height: 1.5; }
.sage-desktop .reply-body h1 { font-size: 20px; }
.sage-desktop .reply-body h2 { font-size: 18px; }
.sage-desktop .reply-body h3, .sage-desktop .reply-body h4 { font-size: 16px; }
.sage-desktop .reply-body ul, .sage-desktop .reply-body ol { margin: 0 0 10px; padding-left: 20px; }
.sage-desktop .reply-body li { margin: 3px 0; }
.sage-desktop .reply-body pre { margin: 0 0 10px; padding: 12px 14px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 8px; overflow-x: auto; }
.sage-desktop .reply-body pre code { background: none; border: 0; padding: 0; }
.sage-desktop .reply-body code { padding: 1px 4px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.sage-desktop .reply-body blockquote { margin: 0 0 10px; padding-left: 12px; border-left: 2px solid var(--sage-border); color: var(--sage-muted); }
.sage-desktop .reply-body table { border-collapse: collapse; margin: 0 0 10px; }
.sage-desktop .reply-body th, .sage-desktop .reply-body td { border: 1px solid var(--sage-border); padding: 6px 10px; }
.sage-desktop .md-link { text-decoration: underline; text-underline-offset: 2px; }
.sage-desktop .home-top-actions { display: inline-flex; align-items: center; gap: 10px; }
.sage-desktop .reply-actions { display: inline-flex; align-items: center; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .reply-more-wrap { position: relative; display: inline-flex; }
.sage-desktop .small-menu.reply-more-menu { position: absolute; left: 0; bottom: calc(100% + 8px); min-width: 148px; z-index: 26; }
.sage-desktop .suggestion-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.sage-desktop .suggestion-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--sage-border); border-radius: 999px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .message-anchor-wrap { position: relative; display: inline-flex; align-items: center; }
.sage-desktop .message-anchor { padding: 2px 8px; border-radius: 6px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .anchor-popover { position: absolute; right: 0; top: calc(100% + 6px); min-width: 240px; max-width: 320px; z-index: 28; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 10px; box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-ink); }
.sage-desktop .anchor-popover p { margin: 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .session-empty { color: var(--sage-muted); overflow-wrap: anywhere; }
/* Complete component class coverage (model-selector, extensions-list, plan-write, draft-list, edit-drafts, workspace-rename, breadcrumbs) */
.sage-desktop .model-selector { position: relative; display: inline-flex; align-items: center; }
.sage-desktop .model-selector-menu { position: absolute; bottom: calc(100% + 8px); left: 0; min-width: 248px; max-width: calc(100vw - 48px); max-height: min(360px, 55dvh); overflow-y: auto; z-index: 35; display: flex; flex-direction: column; gap: 6px; padding: 10px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 12px; box-shadow: var(--sage-shadow); }
.sage-desktop .model-selector-group { display: flex; flex-direction: column; gap: 2px; }
.sage-desktop .model-selector-group h3 { margin: 4px 8px 2px; font-size: 11px; font-weight: 500; color: var(--sage-faint); }
.sage-desktop .model-selector-group button { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 7px 10px; border-radius: 8px; font-size: 13px; text-align: left; color: var(--sage-ink); }
.sage-desktop .model-selector-group button[aria-checked="true"] { background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .model-selector-failures { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 8px; background: var(--sage-raised); font-size: 12px; color: var(--sage-warning); }
.sage-desktop .model-selector-failures p { margin: 0; }
.sage-desktop .extensions-list, .sage-desktop .draft-list, .sage-desktop .edit-drafts-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .extensions-row, .sage-desktop .draft-row, .sage-desktop .edit-draft-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 14px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .extensions-row-name, .sage-desktop .draft-row strong { font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .extensions-row-version, .sage-desktop .draft-status, .sage-desktop .edit-draft-path { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .extensions-row-origin, .sage-desktop .draft-attempt, .sage-desktop .edit-draft-state, .sage-desktop .edit-draft-writeback { margin-left: auto; padding: 2px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; color: var(--sage-muted); background: var(--sage-raised); }
.sage-desktop .edit-draft-detail, .sage-desktop .edit-draft-diff, .sage-desktop .edit-draft-writeback-card { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 10px; background: var(--sage-raised); }
.sage-desktop .edit-draft-field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .edit-draft-field textarea { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; resize: vertical; }
.sage-desktop .edit-draft-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.sage-desktop .edit-draft-diff-body { margin: 0; padding: 8px 10px; border-radius: 8px; background: var(--sage-surface); border: 1px solid var(--sage-border); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; white-space: pre-wrap; overflow-x: auto; max-height: 240px; }
.sage-desktop .plan-write { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .plan-write label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .plan-write input, .sage-desktop .plan-write textarea { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; resize: vertical; }
.sage-desktop .plan-write-actions { display: flex; justify-content: flex-start; gap: 8px; }
.sage-desktop .plan-write-actions .text-button { border: 1px solid var(--sage-border-tertiary); background: var(--sage-action); color: var(--sage-action-text); border-radius: 999px; padding: 6px 16px; }
.sage-desktop .plan-step-card { display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 10px; background: var(--sage-raised); }
.sage-desktop .workspace-rename { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
.sage-desktop .workspace-rename input { flex: 1; min-width: 140px; max-width: 240px; min-height: 36px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .workspace-rename .text-button { border: 1px solid var(--sage-border-tertiary); }
.sage-desktop .mcp-rows { display: flex; flex-direction: column; gap: 6px; width: 100%; }
.sage-desktop .extension-detail-breadcrumb { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .market-search-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 36px 20px; border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); text-align: center; }
.sage-desktop .market-search-empty h2 { margin: 0; font-size: 16px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .market-plugin-command { display: flex; flex-direction: column; gap: 2px; padding: 6px 0; }
.sage-desktop .context-files-use { display: flex; flex-direction: column; gap: 4px; padding: 6px 8px; border-top: 1px solid var(--sage-divider-hairline); margin-top: 4px; }
.sage-desktop .matter-roster { display: flex; flex-direction: column; gap: 10px; }


.sage-desktop .tool-result-table-wrap { max-width: 100%; overflow-x: auto; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.sage-desktop .tool-result-table { width: max-content; min-width: 100%; border-collapse: collapse; }
.sage-desktop .tool-result-kv { min-width: 0; overflow-wrap: anywhere; }
.sage-desktop .run-log-panel { display: flex; flex-direction: column; gap: 8px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .run-log-output pre, .sage-desktop .archive-output { max-width: 100%; overflow-x: auto; white-space: pre-wrap; overflow-wrap: anywhere; padding: 10px 12px; border-radius: 8px; background: var(--sage-raised); border: 1px solid var(--sage-border-tertiary); font-size: 12px; }
.sage-desktop .archive-user-texts, .sage-desktop .archive-clarifications { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 4px; }
.sage-desktop .matter-row { flex-wrap: wrap; min-width: 0; }
.sage-desktop .matter-row > strong, .sage-desktop .matter-row > small { min-width: 0; overflow-wrap: anywhere; }
.sage-desktop .plan-lifecycle { display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .plan-lifecycle-item { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); }
.sage-desktop .settings-models-select-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sage-desktop .streaming-message { border-color: var(--sage-brand-border); }
.sage-desktop .session-state[data-session-state="executing"] { color: var(--sage-brand); }
.sage-desktop .side-panel-toggle { position: relative; z-index: 31; }
.sage-desktop .side-panel-toggle[aria-pressed="true"] { background: var(--sage-overlay); color: var(--sage-ink); }
.sage-desktop .settings-modal-backdrop { z-index: 60; place-items: safe center; padding: 16px; overflow-y: auto; }
.sage-desktop .knowledge-dialog, .sage-desktop .automation-dialog, .sage-desktop .settings-modal { max-height: calc(100dvh - 48px); overflow-y: auto; }
.sage-desktop .home-page:has(.session-layout.preview-open) .home-composer { width: min(820px, calc(100% - 544px)); margin-left: 32px; margin-right: auto; }
:root[data-sage-density="compact"] .sage-desktop .composer { padding: 10px 14px 8px; }
:root[data-sage-density="compact"] .sage-desktop .text-button, :root[data-sage-density="compact"] .sage-desktop .sg-button, :root[data-sage-density="compact"] .sage-desktop .primary-button { min-height: var(--sage-density-control-min-height); }
:root[data-sage-density="compact"] .sage-desktop .message-row { padding: 8px 12px; gap: 6px; }
:root[data-sage-density="compact"] .sage-desktop .matter-row, :root[data-sage-density="compact"] .sage-desktop .extensions-row { padding: 6px 10px; }
.sage-desktop[data-content-width="wide"] .welcome-content, .sage-desktop[data-content-width="wide"] .home-composer, .sage-desktop[data-content-width="wide"] .workspace-page, .sage-desktop[data-content-width="wide"] .search-page { width: min(1080px, calc(100% - 64px)); }
.sage-desktop[data-font-style="serif"] { font-family: Georgia, "Songti SC", "SimSun", "Noto Serif CJK SC", serif; }

@media (min-width: 951px) {
  .sage-desktop .home-page .session-page[data-rail="open"] ~ .home-composer { width: calc(100% - 364px); max-width: calc(100% - 364px); margin-left: 32px; margin-right: 332px; }
}
@media (max-width: 950px) {
  .sage-desktop .message-scroll { padding: 20px; }
  .sage-desktop .artifact-rail { position: fixed; right: 8px; top: 9px; bottom: 8px; z-index: 30; border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-canvas); box-shadow: var(--sage-shadow); }
}
@media (max-width: 700px) {
  .sage-desktop .session-header { padding: 12px 10px; }
  .sage-desktop .message-scroll { padding: 20px 13px; }
  .sage-desktop .settings-appearance label { grid-template-columns: 1fr; }
  .sage-desktop .settings-observed-row { grid-template-columns: 28px minmax(0, 1fr); }
  .sage-desktop .settings-observed-row > .settings-inline-input,
  .sage-desktop .settings-observed-row > .settings-observed-state { grid-column: 1 / -1; justify-self: start; }
  .sage-desktop .settings-inline-input input { width: 100%; }
}

/* Wave 96-98 (ADR-0429 D59): Unified 36px Control Baseline, Segmented Filter Bars, Tabular Numerals & Fluid Card Grids */
.sage-desktop table, .sage-desktop .tool-result-table, .sage-desktop code, .sage-desktop .settings-models-row-meta {
  font-variant-numeric: tabular-nums;
}
.sage-desktop .page-tabs, .sage-desktop .sites-tabs, .sage-desktop .mcp-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  background: var(--sage-raised);
  border: 1px solid var(--sage-border);
  border-radius: 9px;
}
.sage-desktop .page-tabs [role="tab"], .sage-desktop .sites-tabs [role="tab"], .sage-desktop .mcp-tabs [role="tab"] {
  min-height: 30px;
  padding: 4px 12px;
  border: 0;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
}
.sage-desktop .knowledge-topbar-tools input,
.sage-desktop .sites-topbar input,
.sage-desktop .page-tools input,
.sage-desktop .collaboration-topbar-tools input {
  height: 36px;
  min-height: 36px;
  width: clamp(180px, 22vw, 260px);
  max-width: 280px;
  padding: 0 12px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 8px;
  background: var(--sage-surface);
  font-size: 13px;
}
.sage-desktop .knowledge-bases:not([data-layout="列表"]) {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
.sage-desktop .monitor-axes {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
.sage-desktop .monitor-axis {
  padding: 10px 12px;
  background: var(--sage-raised);
  border: 1px solid var(--sage-border);
  border-radius: 8px;
}
.sage-desktop .composer-chips[aria-label="跨境电商确定性核算工具箱"] {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
  padding: 10px 12px;
  background: var(--sage-raised);
  border: 1px solid var(--sage-border);
  border-radius: 10px;
  margin-bottom: 10px;
}
.sage-desktop .composer-chips[aria-label="跨境电商确定性核算工具箱"] > label.composer-mode-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 34px;
  padding: 4px 10px;
  background: var(--sage-surface);
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 8px;
  font-size: 12px;
}
.sage-desktop .composer-chips[aria-label="跨境电商确定性核算工具箱"] > label.composer-mode-chip input {
  width: 72px;
  height: 24px;
  padding: 2px 6px;
  border: 1px solid var(--sage-border);
  border-radius: 5px;
  background: var(--sage-raised);
  font-size: 12px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.sage-desktop .composer-chips[aria-label="跨境电商确定性核算工具箱"] > button.text-button {
  min-height: 34px;
  padding: 6px 10px;
  background: var(--sage-surface);
  border: 1px solid var(--sage-border);
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 500;
  text-align: center;
  justify-content: center;
}

/* Wave 101-102 (ADR-0429 D60): Tool Results Card Grid (BUG-LIVE-12), Session Bubble Alignment, Knowledge & Sites Card Polish */
.sage-desktop .tool-results-section {
  margin: 0 32px 16px;
  padding: 16px 20px;
  border: 1px solid var(--sage-border);
  border-radius: 12px;
  background: var(--sage-surface);
  box-shadow: var(--sage-shadow);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sage-desktop .tool-results-section > strong {
  font-size: 14px;
  font-weight: 600;
  color: var(--sage-ink);
}
.sage-desktop .tool-results-section > ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 14px;
}
.sage-desktop .tool-results-section li.tool-result-row {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 10px;
  background: var(--sage-raised);
  min-width: 0;
}
.sage-desktop .tool-result-head {
  font-size: 13px;
  font-weight: 600;
  color: var(--sage-ink);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--sage-divider-hairline);
}
.sage-desktop .tool-result-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  background: var(--sage-surface);
  border-radius: 6px;
  overflow: hidden;
}
.sage-desktop .tool-result-table th {
  background: var(--sage-bubble);
  color: var(--sage-ink);
  font-weight: 600;
  padding: 6px 10px;
}
.sage-desktop .tool-result-table td {
  padding: 6px 10px;
  color: var(--sage-ink);
}
.sage-desktop .user-message {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  margin-bottom: 16px;
}
.sage-desktop .assistant-message {
  width: 100%;
  border: 1px solid var(--sage-border);
  border-radius: 12px;
  background: var(--sage-surface);
  padding: 18px 22px;
  box-shadow: var(--sage-shadow);
}
.sage-desktop .assistant-message table {
  width: 100%;
  border-collapse: collapse;
  margin: 10px 0;
  font-size: 13px;
}
.sage-desktop .assistant-message th, .sage-desktop .assistant-message td {
  border: 1px solid var(--sage-border);
  padding: 6px 10px;
  text-align: left;
}
.sage-desktop .assistant-message th {
  background: var(--sage-raised);
  font-weight: 600;
}
.sage-desktop .knowledge-base-row {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 18px;
  border: 1px solid var(--sage-border);
  border-radius: 12px;
  background: var(--sage-surface);
  box-shadow: var(--sage-shadow);
}
.sage-desktop .knowledge-base-row button.text-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 7px;
  background: var(--sage-raised);
  font-size: 12.5px;
  font-weight: 500;
  align-self: flex-start;
}
.sage-desktop .sites-page ul {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.sage-desktop .sites-page li {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 16px 18px;
  border: 1px solid var(--sage-border);
  border-radius: 12px;
  background: var(--sage-surface);
  box-shadow: var(--sage-shadow);
}
.sage-desktop .sites-page li button.text-button {
  align-self: flex-start;
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 7px;
  background: var(--sage-action);
  color: var(--sage-action-text);
  font-weight: 500;
}
.sage-desktop .side-chats-section, .sage-desktop .control-list, .sage-desktop .terminal-section, .sage-desktop .session-archive {
  margin: 0 32px 12px;
  padding: 12px 16px;
  border: 1px solid var(--sage-border);
  border-radius: 10px;
  background: var(--sage-surface);
}
/* Wave 107-109 (ADR-0429 D61): Slash Popover, Tool Results Scroll Cap, Modal Sticky Footer & EffectiveContext Chip */
.sage-desktop .composer-slash-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  width: 100%;
  max-height: min(320px, 55dvh);
  overflow-y: auto;
  z-index: 40;
  padding: 8px 10px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 12px;
  background: var(--sage-surface);
  box-shadow: var(--sage-shadow);
}
.sage-desktop .composer-chips [role="option"][aria-selected="true"] {
  color: var(--sage-ink);
  background: var(--sage-overlay);
  border-color: var(--sage-brand-border);
  font-weight: 600;
}
.sage-desktop .tool-results-section,
.sage-desktop .side-chats-section,
.sage-desktop .terminal-section,
.sage-desktop .session-archive-section,
.sage-desktop .control-list {
  flex-shrink: 0;
}
.sage-desktop .tool-results-section {
  max-height: none;
  overflow-y: visible;
}
.sage-desktop .anchor-popover {
  max-width: 340px;
  max-height: 220px;
  overflow-y: auto;
}
.sage-desktop .automation-page .workspace-list {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
.sage-desktop .automation-page .matter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 14px 16px;
  border: 1px solid var(--sage-border);
  border-radius: 10px;
  background: var(--sage-surface);
  box-shadow: var(--sage-shadow);
}
.sage-desktop .automation-page .matter-row small {
  flex: 1 1 240px;
  color: var(--sage-muted);
}
.sage-desktop .automation-page .matter-row button.text-button {
  min-height: 32px;
  padding: 4px 12px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 8px;
  background: var(--sage-raised);
  color: var(--sage-ink);
  font-size: 12.5px;
}
.sage-desktop .settings-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sage-desktop .settings-modal form > .settings-modal-actions {
  position: sticky;
  bottom: 0;
  padding-top: 10px;
  border-top: 1px solid var(--sage-divider-hairline);
  background: var(--sage-surface);
}
.sage-desktop .settings-models-modelid > .text-button {
  flex: none;
  white-space: nowrap;
}
.sage-desktop .settings-models .composer-chips > .text-button {
  min-height: 30px;
  padding: 4px 10px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 999px;
  background: var(--sage-raised);
  color: var(--sage-ink);
  font-size: 12px;
}
.sage-desktop .extensions-add-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  left: auto;
  bottom: auto;
}
.sage-desktop .workspace-note.compliance-warning {
  padding: 10px 14px;
  border: 1px solid var(--sage-brand-border);
  border-radius: 8px;
  background: var(--sage-raised);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-weight: 600;
}
.sage-desktop .workspace-note.compliance-warning[data-risk="high"] {
  border-color: var(--sage-focus);
}
.sage-desktop .effective-context-chip {
  margin-top: 6px;
  padding: 4px 10px;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 999px;
  background: var(--sage-raised);
  color: var(--sage-muted);
  font-size: 11.5px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sage-desktop .md-table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  margin: 8px 0;
}
.sage-desktop .md-code-block {
  position: relative;
  margin: 8px 0;
  border: 1px solid var(--sage-border-tertiary);
  border-radius: 8px;
  background: var(--sage-raised);
  overflow: hidden;
}
.sage-desktop .md-code-header {
  display: flex;
  justify-content: flex-end;
  padding: 4px 8px;
  border-bottom: 1px solid var(--sage-divider-hairline);
}
.sage-desktop .md-code-block pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
}
.sage-desktop .tool-result-table th {
  white-space: nowrap;
}
`
