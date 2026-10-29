import { SAGE_PREVIEW_PANEL_WIDTH } from '../../contracts.js'

// Geometry adapted from clean Sanbao b861d04 src/styles/prototype.css:1,7,
// session.css:1 (950/700px breakpoints), composer-context.css:1–14 and context-menu.css:1–2.
// Palette, focus, shadow and motion remain owned by Sage product/theme-tokens.ts.
export const SAGE_DESKTOP_CSS: string = `
html, body, #sage-desktop-root { margin: 0; width: 100%; min-height: 100%; }
body { background: var(--sage-canvas); color: var(--sage-ink); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
.sage-desktop, .sage-desktop * { box-sizing: border-box; }
.sage-desktop { font-size: 12px; line-height: 1.5; }
.sage-desktop [hidden] { display: none !important; }
.sage-desktop button, .sage-desktop input, .sage-desktop textarea, .sage-desktop select { font: inherit; color: inherit; }
.sage-desktop button { border: 0; background: none; cursor: pointer; }
.sage-desktop button:hover:not(:disabled) { background: var(--sage-overlay); }
.sage-desktop button:disabled { cursor: not-allowed; color: var(--sage-faint); }
.sage-desktop button:focus-visible, .sage-desktop input:focus-visible, .sage-desktop textarea:focus-visible, .sage-desktop select:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop svg { flex-shrink: 0; }
.sage-desktop p, .sage-desktop h1 { margin: 0; }
.sage-desktop.product-window { min-width: 0; display: flex; height: 100dvh; padding: 0 8px 8px 0; background: var(--sage-canvas); position: relative; }
/* The trial banner is a fixed body-level bar; offset the window so the top bar, ReadStatus
   and page headers are never clipped underneath it. */
body:has(#sage-trial-banner) .sage-desktop.product-window { padding-top: 34px; }
.sage-desktop .product-sidebar { width: 227px; flex-shrink: 0; display: flex; flex-direction: column; background: var(--sage-sidebar); transition: width var(--sage-motion); }
.sage-desktop .sidebar-top { height: 47px; flex-shrink: 0; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .window-dots { width: 49px; height: 11px; }
.sage-desktop .sidebar-content { padding: 0 13px 12px; display: flex; flex-direction: column; flex: 1; min-height: 0; overflow-y: auto; }
.sage-desktop .mode-tabs { display: flex; border-bottom: 1px solid var(--sage-divider); padding: 0 0 11px; margin-bottom: 9px; gap: 5px; }
.sage-desktop .mode-tabs button { flex: 1; padding: 7px 5px; border-radius: 5px; display: flex; align-items: center; gap: 6px; justify-content: center; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .mode-tabs .active { background: var(--sage-surface); color: var(--sage-ink); }
.sage-desktop .sidebar-row { min-height: 34px; width: 100%; padding: var(--sage-density-nav-item-padding); display: flex; align-items: center; gap: 9px; border-radius: 6px; text-align: left; font-size: 12px; }
.sage-desktop .sidebar-row svg { color: var(--sage-muted); }
.sage-desktop .sidebar-row.active { background: var(--sage-overlay); }
.sage-desktop .sidebar-label { margin: 16px 4px 3px 10px; font-size: 11px; display: flex; align-items: center; justify-content: space-between; color: var(--sage-muted); }
.sage-desktop .icon-button { height: 27px; width: 27px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; border-radius: 5px; padding: 4px; color: var(--sage-muted); }
.sage-desktop .sidebar-label .icon-button { width: 22px; height: 22px; }
.sage-desktop .workspace-mark { background: var(--sage-overlay); width: 20px; height: 20px; flex-shrink: 0; border-radius: 5px; display: grid; place-items: center; color: var(--sage-brand); }
.sage-desktop .workspace-row > span:nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
.sage-desktop .workspace-row > svg { margin-left: auto; }
.sage-desktop .sidebar-bottom { margin-top: auto; padding-top: 24px; }
.sage-desktop .sidebar-divider { height: 1px; background: var(--sage-divider); margin: 12px 3px; }
.sage-desktop .account-row { display: flex; align-items: center; gap: 9px; width: 100%; padding: var(--sage-density-nav-item-padding); border-radius: 6px; text-align: left; }
.sage-desktop .account-row strong { font-size: 12px; font-weight: 500; display: block; }
.sage-desktop .account-row small { font-size: 11px; color: var(--sage-muted); display: block; margin-top: 3px; }
.sage-desktop .account-row > svg { margin-left: auto; color: var(--sage-muted); }
.sage-desktop .avatar { height: 29px; width: 29px; flex-shrink: 0; display: grid; place-items: center; background: var(--sage-overlay); color: var(--sage-muted); font-size: 13px; border-radius: 50%; }
.sage-desktop .product-sidebar.collapsed { width: 48px; }
.sage-desktop .product-sidebar.collapsed .window-dots { display: none; }
.sage-desktop .product-sidebar.collapsed .sidebar-top { padding: 12px 10px; }
.sage-desktop .product-surface { background: var(--sage-surface); flex: 1; min-width: 0; margin-top: 9px; border-radius: 13px; border: 1px solid var(--sage-border); position: relative; overflow: auto; }
.sage-desktop .home-page { min-height: 100%; display: flex; flex-direction: column; }
.sage-desktop .home-top { height: 47px; display: flex; align-items: center; justify-content: space-between; padding: 0 20px; flex-shrink: 0; }
.sage-desktop .text-button { display: inline-flex; align-items: center; gap: 5px; padding: 5px 7px; border-radius: 4px; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .primary-button { display: inline-flex; align-items: center; gap: 5px; min-height: var(--sage-density-control-min-height); padding: 4px 12px; border-radius: 999px; background: var(--sage-brand); color: var(--sage-surface); font-size: 12px; font-weight: 500; }
.sage-desktop .primary-button:hover:not(:disabled) { background: var(--sage-brand); outline: 1px solid var(--sage-focus); }
.sage-desktop .primary-button:disabled { background: var(--sage-overlay); color: var(--sage-faint); }
.sage-desktop .danger-button { color: var(--sage-danger); border: 1px solid var(--sage-border-tertiary); border-radius: 999px; padding: 4px 12px; }
.sage-desktop .switch-pill { position: relative; display: inline-flex; align-items: center; padding: 2px; width: 30px; height: 17px; border-radius: 999px; background: var(--sage-overlay); border: 1px solid var(--sage-border-tertiary); flex-shrink: 0; transition: background var(--sage-motion), border-color var(--sage-motion); }
.sage-desktop .switch-pill::after { content: ""; width: 11px; height: 11px; border-radius: 50%; background: var(--sage-muted); transition: transform var(--sage-motion), background var(--sage-motion); }
.sage-desktop .switch-pill.active, .sage-desktop .switch-pill[aria-checked="true"] { background: var(--sage-brand); border-color: var(--sage-brand); }
.sage-desktop .switch-pill.active::after, .sage-desktop .switch-pill[aria-checked="true"]::after { transform: translateX(13px); background: var(--sage-surface); }
.sage-desktop .welcome-content { width: min(740px, calc(100% - 80px)); margin: auto auto clamp(27px, 12vh, 120px); flex-shrink: 0; }
.sage-desktop .welcome-heading { display: flex; align-items: center; justify-content: space-between; margin-bottom: 22px; gap: 12px; }
.sage-desktop .welcome-heading h1 { font-size: 31px; line-height: 1.45; letter-spacing: .2px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .welcome-heading p { font-size: 12px; color: var(--sage-muted); margin-top: 12px; }
.sage-desktop .tree-stamp { width: 107px; flex-shrink: 0; transform: rotate(7deg); margin-right: 22px; color: var(--sage-muted); }
.sage-desktop .tree-stamp svg { display: block; width: 100%; }
.sage-desktop .tree-paper { color: var(--sage-raised); }
.sage-desktop .tree-edge { color: var(--sage-divider); }
.sage-desktop .tree-trunk { color: var(--sage-muted); }
.sage-desktop .tree-leaves { color: var(--sage-brand); }
.sage-desktop .tree-fruit { color: var(--sage-surface); }
.sage-desktop .workspace-summary { display: flex; align-items: center; gap: 9px; margin: 0 0 12px; padding: 9px 11px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); color: var(--sage-muted); }
.sage-desktop .workspace-summary .workspace-mark { width: 25px; height: 25px; }
.sage-desktop .workspace-summary div { display: grid; gap: 2px; min-width: 0; }
.sage-desktop .workspace-summary strong { font-size: 12px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .workspace-summary span, .sage-desktop .workspace-summary small { font-size: 11px; }
.sage-desktop .workspace-summary small { margin-left: auto; color: var(--sage-faint); }
.sage-desktop .workspace-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 16px; }
.sage-desktop .workspace-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border: 0; border-radius: 999px; background: none; color: var(--sage-muted); font-size: 11px; }
.sage-desktop .workspace-chip[aria-current="true"] { border: 0; background: var(--sage-bubble); color: var(--sage-ink); }
.sage-desktop .activity-card { border-top: 0; padding: var(--sage-density-card-padding); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .activity-heading { display: flex; justify-content: space-between; align-items: center; color: var(--sage-muted); font-size: 11px; margin-bottom: 14px; gap: 12px; }
.sage-desktop .activity-heading > span { display: flex; align-items: center; gap: 4px; }
.sage-desktop .activity-tabs { display: flex; gap: 12px; }
.sage-desktop .activity-tabs button { padding: 4px 0; font-size: 11px; border-radius: 0; color: var(--sage-muted); }
.sage-desktop .activity-tabs .active { color: var(--sage-ink); border-bottom: 1px solid var(--sage-brand); }
.sage-desktop .activity-unavailable { width: 100%; min-height: 84px; aspect-ratio: 53 / 7; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 12px; border: 1px dashed var(--sage-divider); border-radius: 3px; background: var(--sage-raised); color: var(--sage-muted); text-align: center; }
.sage-desktop .activity-unavailable small { font-size: 11px; }
.sage-desktop .activity-caption { display: flex; justify-content: space-between; font-size: 11px; color: var(--sage-muted); margin-top: 12px; gap: 12px; }
.sage-desktop .welcome-prompts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 26px; }
.sage-desktop .welcome-prompts button { display: flex; align-items: center; gap: 6px; font-size: 11px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); padding: 8px 12px; color: var(--sage-muted); }
.sage-desktop .home-composer { width: min(740px, calc(100% - 80px)); margin: 0 auto 23px; flex-shrink: 0; }
.sage-desktop .home-composer > p { text-align: center; font-size: 11px; color: var(--sage-muted); margin-top: 11px; }
.sage-desktop .composer { border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); padding: 12px 12px 6px; }
.sage-desktop .composer-with-context { position: relative; }
.sage-desktop .composer textarea { display: block; resize: vertical; border: 0; background: var(--sage-surface); width: 100%; height: 64px; min-height: 64px; max-height: 240px; font-size: 12px; line-height: 1.7; padding: 2px; color: var(--sage-ink); }
.sage-desktop .composer textarea::placeholder { color: var(--sage-faint); }
.sage-desktop .composer-toolbar { display: flex; justify-content: space-between; align-items: center; min-height: 37px; gap: 8px; }
.sage-desktop .composer-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; min-width: 0; }
.sage-desktop .composer-stop-button { display: inline-flex; align-items: center; min-height: 29px; padding: 0 12px; border-radius: 8px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 11px; }
.sage-desktop .send-button { display: flex; align-items: center; justify-content: center; flex-shrink: 0; width: 29px; height: 29px; border-radius: 8px; background: var(--sage-brand); color: var(--sage-surface); }
.sage-desktop .send-button:not(:disabled):hover { background: var(--sage-brand); outline: 1px solid var(--sage-focus); }
.sage-desktop .send-button:disabled { background: var(--sage-overlay); color: var(--sage-faint); }
.sage-desktop .composer-context { display: flex; flex-wrap: wrap; gap: 10px; border: 0; margin: 8px 0 0; padding: 0; background: none; }
.sage-desktop .composer-context button { font-size: 11px; color: var(--sage-muted); display: flex; align-items: center; gap: 5px; padding: 2px; border-radius: 3px; }
.sage-desktop .composer-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 4px 0 2px; }
.sage-desktop .composer-mode-chip, .sage-desktop .composer-context-chip.site { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--sage-ink); background: var(--sage-raised); border: 1px solid var(--sage-divider); border-radius: 999px; padding: 3px 4px 3px 9px; }
.sage-desktop .composer-mode-chip button, .sage-desktop .composer-context-chip button { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; min-height: 17px; font-size: 11px; color: var(--sage-muted); border-radius: 999px; }
.sage-desktop .composer-mode-chip button:hover, .sage-desktop .composer-context-chip button:hover { color: var(--sage-ink); background: var(--sage-overlay); }
.sage-desktop .composer-site-templates { border: 1px solid var(--sage-divider); border-radius: var(--sage-radius); background: var(--sage-raised); padding: 10px 12px; margin-bottom: 8px; }
.sage-desktop .composer-site-templates header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.sage-desktop .composer-site-templates header strong { font-size: 12px; color: var(--sage-ink); }
.sage-desktop .composer-site-templates header button { font-size: 11px; color: var(--sage-muted); display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: var(--sage-radius); }
.sage-desktop .composer-site-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
.sage-desktop .composer-site-tabs button { font-size: 11px; color: var(--sage-muted); padding: 3px 9px; border-radius: 999px; }
.sage-desktop .composer-site-tabs button[aria-selected="true"] { color: var(--sage-ink); background: var(--sage-overlay); }
.sage-desktop .composer-site-category-row { margin-top: 8px; }
.sage-desktop .composer-site-entries { list-style: none; margin: 8px 0 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 14px; }
.sage-desktop .composer-site-entry { display: flex; align-items: baseline; gap: 5px; font-size: 11px; color: var(--sage-ink); min-width: 0; }
.sage-desktop .composer-site-entry small { color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .composer-site-tag { color: var(--sage-faint); flex-shrink: 0; }
.sage-desktop .composer-site-catalog { margin-top: 8px; border-top: 1px solid var(--sage-divider-hairline); padding-top: 6px; display: grid; gap: 4px; }
.sage-desktop .composer-site-note { font-size: 11px; color: var(--sage-muted); margin: 8px 0 0; }
.sage-desktop .relative { position: relative; }
.sage-desktop .small-menu { position: absolute; bottom: 100%; left: 0; min-width: 165px; z-index: 25; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 7px; padding: 5px; box-shadow: var(--sage-shadow); }
.sage-desktop .small-menu button { text-align: left; width: 100%; padding: 7px; font-size: 11px; border-radius: 4px; }
.sage-desktop .small-menu.context-menu { width: 218px; max-width: calc(100vw - 60px); max-height: min(390px, 60dvh); overflow: auto; bottom: calc(100% + 8px); }
.sage-desktop .small-menu.context-menu > button { display: flex; align-items: center; justify-content: space-between; gap: 16px; font-size: 12px; min-height: 31px; }
.sage-desktop .composer-context-item { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sage-desktop .context-menu small { font-size: 11px; color: var(--sage-faint); }
.sage-desktop .composer-local-note { font-size: 11px; line-height: 1.6; color: var(--sage-muted); border-top: 1px solid var(--sage-divider); padding: 7px 0; margin: 0; overflow-wrap: anywhere; }
.sage-desktop .composer-byte-note { font-size: 11px; line-height: 1.6; color: var(--sage-muted); margin: 4px 0 0; overflow-wrap: anywhere; }
.sage-desktop .desktop-read { width: min(740px, calc(100% - 80px)); margin: 0 auto 20px; padding: 8px 11px; border: 1px solid var(--sage-border); border-radius: 8px; display: flex; align-items: center; gap: 12px; background: var(--sage-raised); }
.sage-desktop .desktop-read[data-desktop-read="read"] { padding: 5px 10px; border-color: var(--sage-divider-hairline); background: var(--sage-surface); }
/* On pages without .home-top (e.g. 工作区) the read status is the first visible block and
   needs top breathing room of its own. */
.sage-desktop .home-page > .desktop-read:first-child { margin-top: 18px; }
.sage-desktop .desktop-read[data-desktop-read="read"] #desktop-read-status strong { color: var(--sage-muted); font-size: 11px; }
.sage-desktop #desktop-read-status { min-width: 0; display: grid; gap: 3px; color: var(--sage-muted); font-size: 11px; overflow-wrap: anywhere; }
.sage-desktop #desktop-read-status strong { color: var(--sage-ink); font-weight: 500; font-size: 12px; }
.sage-desktop [data-desktop-read="blocked"] #desktop-read-status strong { color: var(--sage-warning); }
.sage-desktop #desktop-read-retry { margin-left: auto; flex-shrink: 0; border: 1px solid var(--sage-border); }
.sage-desktop .outstanding-feature { padding: 32px 0; }
.sage-desktop .outstanding-feature h1 { font-size: 24px; font-weight: 500; }
.sage-desktop .outstanding-feature p { margin: 12px 0; color: var(--sage-muted); }
.sage-desktop .workspace-page { width: min(740px, calc(100% - 80px)); margin: 0 auto 27px; padding: var(--sage-density-main-padding) 0; display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.sage-desktop .workspace-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .workspace-page h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .workspace-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sage-density-row-gap); }
.sage-desktop .workspace-entry { min-width: 0; display: grid; gap: 3px; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .workspace-entry[role="button"] { cursor: pointer; }
.sage-desktop .workspace-entry[role="button"]:hover { background: var(--sage-overlay); }
.sage-desktop .workspace-entry strong { min-width: 0; font-size: 12px; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .workspace-entry span { min-width: 0; font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .workspace-entry small { font-size: 11px; color: var(--sage-faint); }
/* Row actions stay pill-sized at the row's start instead of stretching full-width. */
.sage-desktop .workspace-entry > .text-button { justify-self: start; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; padding: 3px 10px; margin-top: 4px; }
.sage-desktop .workspace-note { margin: 6px 0 0; color: var(--sage-muted); overflow-wrap: anywhere; }
/* Loop-Q R12 line A (QDR.P13.create.*): the create-workspace form shell — geometry only,
   palette stays owned by product/theme-tokens.ts via the existing --sage-* tokens. */
.sage-desktop .workspace-create { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .workspace-create h2 { margin: 0; font-size: 12px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .workspace-create-field { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .workspace-create-field > span { flex-shrink: 0; }
.sage-desktop .workspace-create-field input { flex: 1; min-width: 140px; max-width: 240px; padding: 5px 9px; border: 1px solid var(--sage-border); border-radius: 5px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .workspace-create-field [aria-pressed] { padding: 4px 10px; border: 1px solid var(--sage-border); border-radius: 999px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .workspace-create-field [aria-pressed].active { color: var(--sage-ink); border-color: var(--sage-brand); }
.sage-desktop .workspace-create-dir-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; margin: 0; font-size: 12px; }
.sage-desktop .workspace-create-dir-row strong { min-width: 0; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .workspace-create-primary { padding: 1px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; color: var(--sage-muted); flex-shrink: 0; }
.sage-desktop .workspace-create-dir-row small { min-width: 0; font-size: 11px; color: var(--sage-faint); overflow-wrap: anywhere; }
.sage-desktop .workspace-create > .text-button[aria-label="创建工作区"] { align-self: flex-start; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-border); }
.sage-desktop .workspace-create-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
/* P1-T2: first-matter creation panel. Geometry only; palette/density come from the closed tokens. */
.sage-desktop .new-matter { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; padding: 12px 14px; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); min-width: 0; }
.sage-desktop .new-matter h2 { margin: 0; font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .new-matter-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .new-matter-field textarea, .sage-desktop .new-matter-field input { width: 100%; min-width: 0; padding: 6px 9px; border: 1px solid var(--sage-border); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; resize: vertical; }
.sage-desktop .new-matter-field textarea:focus-visible, .sage-desktop .new-matter-field input:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 1px; }
.sage-desktop .new-matter-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sage-desktop .new-matter-card { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; font-size: 12px; color: var(--sage-muted); min-width: 0; }
.sage-desktop .new-matter-card p { margin: 0; overflow-wrap: anywhere; }
.sage-desktop .new-matter-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
/* T03-D search page: geometry only, palette from product/theme-tokens.ts. Every block is
   min-width:0 with overflow-wrap:anywhere so an opaque ref or snippet reflows at 320px instead of
   widening the page. */
/* SearchPage reuses .welcome-content, whose bottom-anchored auto margin pushed the whole
   search page into the bottom third of the screen; pin it to the top like the other pages. */
.sage-desktop .welcome-content.search-page { width: min(740px, calc(100% - 80px)); margin: 0 auto 27px; padding: 26px 0; display: flex; flex-direction: column; gap: 14px; }
.sage-desktop .search-page > .text-button { align-self: flex-start; border: 1px solid var(--sage-border-tertiary); padding: 5px 12px; border-radius: 999px; }
.sage-desktop .search-page { padding: var(--sage-density-main-padding); min-width: 0; }
.sage-desktop .search-page h1 { font-size: 24px; font-weight: 500; }
.sage-desktop .search-form { display: flex; align-items: flex-end; gap: 8px; min-width: 0; margin: 18px 0 0; }
.sage-desktop .search-form textarea { flex: 1; min-width: 0; resize: vertical; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); color: var(--sage-ink); font-size: 12px; line-height: 1.7; padding: 9px 10px; height: 58px; min-height: 58px; max-height: 180px; overflow-wrap: anywhere; }
.sage-desktop .search-form textarea::placeholder { color: var(--sage-faint); }
.sage-desktop .search-form button { flex-shrink: 0; min-height: var(--sage-density-control-min-height); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); padding: 5px 12px; }
.sage-desktop .search-section { min-width: 0; margin-top: 22px; }
.sage-desktop .search-section h2 { margin: 0 0 10px; font-size: 12px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .search-hits, .sage-desktop .search-sessions { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sage-density-row-gap); min-width: 0; }
.sage-desktop .search-hit, .sage-desktop .search-session { min-width: 0; display: grid; gap: 3px; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .search-hit strong { min-width: 0; font-size: 12px; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .search-hit small { font-size: 11px; color: var(--sage-faint); }
.sage-desktop .search-hit code, .sage-desktop .search-session code { min-width: 0; font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .search-session span { min-width: 0; font-size: 12px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .search-result-active { background: var(--sage-overlay); box-shadow: 0 0 0 1px var(--sage-brand-border), var(--sage-shadow); }
.sage-desktop .search-hit:focus-visible, .sage-desktop .search-session:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .search-note { margin: 14px 0 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .search-note code { color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .settings-appearance { min-width: 0; display: grid; gap: 24px; padding: 0; }
.sage-desktop .settings-appearance header { margin-bottom: 0; }
.sage-desktop .settings-appearance h2 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .settings-appearance header p, .sage-desktop .settings-appearance [role="status"] { margin-top: 10px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-appearance fieldset { min-width: 0; display: grid; gap: 0; margin: 0; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-appearance legend { padding: 0; margin-bottom: 8px; font-size: 12px; color: var(--sage-quaternary); }
.sage-desktop .settings-appearance label { min-width: 0; display: grid; grid-template-columns: minmax(110px, 1fr) minmax(140px, 1fr); align-items: center; gap: var(--sage-density-row-gap); padding: 10px 0; }
.sage-desktop .settings-appearance label + label { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-appearance select { min-width: 0; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-border-tertiary); border-radius: 6px; padding: 2px 7px; background: var(--sage-surface); }
.sage-desktop .settings-appearance button[type="submit"] { justify-self: end; min-height: var(--sage-density-control-min-height); margin-top: 12px; padding: 4px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; background: var(--sage-overlay); color: var(--sage-ink); }
/* R17-A (QDR.P06) · VF-2 geometry re-based onto the Qoder 0.4.4 live readings
 * (assets/qoder-reference/screenshots/base-20261013, pixel-sampled): white cards without
 * borders on the canvas, 12px card radius with the surface ring shadow, group labels outside
 * the card in quaternary gray, hairline row separators (divider-hairline token), 26px tinted icon tiles,
 * 24px page titles, ~690px centered content column. */
.sage-desktop .settings-shell { min-width: 0; display: grid; grid-template-columns: minmax(160px, 200px) minmax(0, 1fr); gap: 18px; width: min(1080px, calc(100% - 80px)); margin: 0 auto 27px; padding: var(--sage-density-main-padding) 0; }
.sage-desktop .settings-nav { min-width: 0; display: flex; flex-direction: column; gap: 8px; align-self: start; padding: var(--sage-density-card-padding) 0; border: 0; background: none; box-shadow: none; }
.sage-desktop .settings-nav-group { display: grid; gap: 2px; }
.sage-desktop .settings-nav-group-label { margin: 10px 8px 2px; font-size: 11px; color: var(--sage-quaternary); }
.sage-desktop .settings-nav ul { display: grid; gap: 2px; margin: 2px 0 0; padding: 0; list-style: none; }
.sage-desktop .settings-nav ul button { display: block; width: 100%; text-align: left; padding: 6px 8px; border-radius: 6px; }
.sage-desktop .settings-nav button[aria-current="page"] { font-weight: 600; color: var(--sage-ink); background: var(--sage-overlay); border-radius: 6px; }
.sage-desktop .settings-search { display: grid; gap: 4px; color: var(--sage-muted); }
.sage-desktop .settings-search input { min-width: 0; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-divider); border-radius: 6px; padding: 2px 7px; background: var(--sage-surface); }
.sage-desktop .settings-nav-empty { margin: 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-pane { min-width: 0; width: 100%; max-width: min(690px, 100%); margin: 0 auto; }
.sage-desktop .settings-observed { min-width: 0; display: grid; gap: 24px; }
.sage-desktop .settings-observed h2 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .settings-observed header p, .sage-desktop .settings-observed-note { margin: 10px 0 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-observed-group { min-width: 0; display: grid; gap: 8px; padding: 0; border: 0; background: none; box-shadow: none; }
.sage-desktop .settings-observed-group.settings-observed-card { padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-observed-group h3 { margin: 0; font-size: 12px; font-weight: 400; color: var(--sage-quaternary); }
.sage-desktop .settings-observed-group ul { display: grid; margin: 0; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); list-style: none; }
.sage-desktop .settings-observed-group li + li { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-observed-row { min-width: 0; display: grid; grid-template-columns: 26px minmax(0, 1fr) auto auto; align-items: center; gap: var(--sage-density-row-gap); padding: 10px 0; }
.sage-desktop .settings-row-tile { width: 26px; height: 26px; display: inline-grid; place-items: center; border-radius: 8px; background: var(--sage-bubble); color: var(--sage-brand); }
.sage-desktop .settings-row-text { min-width: 0; display: grid; gap: 2px; }
.sage-desktop .settings-row-text strong { font-weight: 500; }
.sage-desktop .settings-observed-row small { color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-observed-state { justify-self: end; font-size: 11px; color: var(--sage-quaternary); white-space: nowrap; }
.sage-desktop .settings-profile-identity { display: flex; align-items: center; gap: 10px; }
.sage-desktop .settings-profile-identity span { display: grid; }
.sage-desktop .settings-profile-avatar { width: 34px; height: 34px; display: inline-grid; place-items: center; border-radius: 50%; border: 1px solid var(--sage-border); background: var(--sage-surface); color: var(--sage-muted); }
.sage-desktop .settings-inline-input { display: flex; align-items: center; gap: 6px; }
.sage-desktop .settings-models-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .settings-models-credential, .sage-desktop .settings-models-list { display: grid; gap: 10px; margin: 0; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); list-style: none; }
.sage-desktop .settings-models-credential h3 { margin: 0; font-size: 13px; font-weight: 500; }
.sage-desktop .settings-models-credential p { margin: 0; color: var(--sage-muted); }
.sage-desktop .settings-models-row { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: var(--sage-density-row-gap); padding: 10px 0; }
.sage-desktop .settings-models-row + .settings-models-row { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .settings-models-row-main { min-width: 0; display: grid; gap: 2px; }
.sage-desktop .settings-models-row-main strong { font-weight: 500; overflow-wrap: anywhere; }
.sage-desktop .settings-models-row-sub, .sage-desktop .settings-models-row-meta { font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-models-status { font-size: 11px; white-space: nowrap; }
.sage-desktop .settings-models-status-ok { color: var(--sage-success); }
.sage-desktop .settings-models-status-warn { color: var(--sage-warning); }
.sage-desktop .settings-models-status-bad { color: var(--sage-danger); }
.sage-desktop .settings-models-row-actions { position: relative; }
.sage-desktop .settings-models-row-menu { position: absolute; right: 0; top: calc(100% + 4px); min-width: 140px; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 5px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 8px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-models-row-menu button { text-align: left; width: 100%; padding: 6px 8px; border-radius: 5px; }
.sage-desktop .settings-models-field { display: grid; gap: 5px; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .settings-models-field input, .sage-desktop .settings-models-text { width: 100%; min-width: 0; min-height: var(--sage-density-control-min-height); padding: 6px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .settings-models-select { position: relative; }
.sage-desktop .settings-models-select > button { width: 100%; min-height: var(--sage-density-control-min-height); padding: 6px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); display: flex; align-items: center; justify-content: space-between; text-align: left; }
.sage-desktop .settings-models-options { position: absolute; left: 0; right: 0; top: calc(100% + 4px); max-height: 240px; overflow-y: auto; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 6px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 8px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-models-options h3 { margin: 6px 6px 2px; font-size: 11px; color: var(--sage-quaternary); }
.sage-desktop .settings-models-options button { display: flex; align-items: center; justify-content: space-between; width: 100%; padding: 6px 8px; border-radius: 5px; text-align: left; }
.sage-desktop .settings-models-modelid { display: flex; gap: 6px; align-items: center; }
.sage-desktop .settings-models-modelids { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.sage-desktop .settings-models-modelids li { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; font-size: 11px; }
.sage-desktop .settings-models-empty { padding: 36px 20px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); text-align: center; color: var(--sage-muted); }
.sage-desktop .model-selector-backdrop { position: fixed; inset: 0; z-index: 25; }
/* L1-A.2 (ADR-0320): the matter-admin action row (current matter; rename/archive/restore). */
.sage-desktop .matter-admin-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 9px 0; }
.sage-desktop .matter-admin-actions input { min-width: 0; width: 180px; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-border); border-radius: 5px; padding: 2px 7px; background: var(--sage-surface); }
.sage-desktop .matter-admin-actions select { min-height: var(--sage-density-control-min-height); padding: 3px 8px; border: 1px solid var(--sage-border); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); }
.sage-desktop .matter-admin-actions .text-button { border: 1px solid var(--sage-border-tertiary); border-radius: 6px; padding: 4px 10px; }
.sage-desktop .settings-inline-input input { min-width: 0; width: 160px; min-height: var(--sage-density-control-min-height); border: 1px solid var(--sage-border); border-radius: 5px; padding: 2px 7px; background: var(--sage-surface); }
.sage-desktop .settings-word-chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 0 0; }
.sage-desktop .settings-word-chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; font-size: 11px; background: var(--sage-raised); color: var(--sage-ink); }
.sage-desktop .settings-word-chip .text-button { padding: 0 3px; font-size: 11px; line-height: 1; }
.sage-desktop .settings-voice-select, .sage-desktop .settings-shortcuts-send { position: relative; min-width: 0; }
.sage-desktop .settings-basic-select { display: inline-flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 110px; min-height: var(--sage-density-control-min-height); padding: 4px 10px; border: 1px solid var(--sage-border); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .settings-voice-options, .sage-desktop .settings-shortcuts-send-menu { position: absolute; right: 0; top: calc(100% + 4px); min-width: 180px; z-index: 26; display: flex; flex-direction: column; gap: 2px; padding: 5px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: 8px; box-shadow: var(--sage-shadow); }
.sage-desktop .settings-voice-options-up { top: auto; bottom: calc(100% + 4px); }
.sage-desktop .settings-voice-device-options { min-width: 240px; }
.sage-desktop .settings-voice-options button, .sage-desktop .settings-shortcuts-send-menu button { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 6px 8px; border-radius: 5px; text-align: left; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .settings-voice-options button[aria-selected="true"], .sage-desktop .settings-shortcuts-send-menu button[aria-selected="true"] { background: var(--sage-overlay); font-weight: 500; }
/* R17-C: the shortcut-edit modal shell (observed; recording/saving stay disabled).
 * VF-2: the backdrop/match the Qoder live dialog (base-20261012 add-dialog screenshot):
 * heavy blur + white wash behind a floating white card — the 模糊与玻璃效果 default-on look. */
.sage-desktop .settings-modal-backdrop { position: fixed; inset: 0; display: grid; place-items: center; background: color-mix(in srgb, var(--sage-surface) 72%, transparent); backdrop-filter: blur(18px); }
.sage-desktop .settings-modal { min-width: 280px; max-width: 420px; display: grid; gap: 10px; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .settings-modal h3 { margin: 0; font-size: 15px; }
.sage-desktop .settings-modal p { margin: 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .settings-modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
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
  .sage-desktop .tree-stamp { width: 77px; margin-right: 0; }
  .sage-desktop .welcome-prompts { gap: 6px; margin-top: 17px; }
  .sage-desktop .welcome-prompts button { padding: 6px; }
  .sage-desktop .home-top { padding: 0 8px; }
  .sage-desktop .home-composer { margin-bottom: 13px; }
  .sage-desktop .desktop-read, .sage-desktop .activity-caption { flex-wrap: wrap; }
  .sage-desktop .account-row { padding: 4px; gap: 5px; }
  .sage-desktop.product-window { padding-right: 4px; }
  .sage-desktop .side-chats-section, .sage-desktop .session-archive-section, .sage-desktop .terminal-section, .sage-desktop .tool-results-section, .sage-desktop .control-list, .sage-desktop .conversation > .control-note { margin: 0 13px 12px; }
}
/* Reflow keeps every named destination reachable without shrinking the text into an icon-only rail. */
@media (max-width: 520px) {
  .sage-desktop.product-window { height: auto; min-height: 100dvh; flex-direction: column; padding: 0 4px 4px; }
  .sage-desktop .product-sidebar, .sage-desktop .product-sidebar.collapsed { width: 100%; }
  .sage-desktop .sidebar-top { height: 40px; }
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
  .sage-desktop .tree-stamp { width: 65px; }
  .sage-desktop .small-menu.context-menu { max-width: calc(100vw - 70px); }
}
@media (prefers-reduced-motion: reduce) {
  .sage-desktop, .sage-desktop *, .sage-desktop *::before, .sage-desktop *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
}
/* SessionPage.tsx:78–86 / session.css:1: retain transcript geometry; composer stays parent-owned. */
.sage-desktop .session-page { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; }
.sage-desktop .session-header { min-height: 50px; border-bottom: 1px solid var(--sage-divider); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; padding: 12px 18px; gap: 10px; flex-shrink: 0; }
.sage-desktop .session-header strong { flex: 1; min-width: 0; font-size: 12px; font-weight: 500; white-space: pre-wrap; overflow-wrap: anywhere; }
.sage-desktop .session-state { font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .session-state[data-session-state="paused"] { color: var(--sage-warning); }
.sage-desktop .session-state[data-session-state="interrupted"] { color: var(--sage-danger); }
.sage-desktop .session-layout { display: flex; flex: 1; min-width: 0; min-height: 0; }
/* ADR-0300: while the side-preview WebContentsView occupies the right edge, the page keeps its
   content left of it (one shared width constant, SAGE_PREVIEW_PANEL_WIDTH). */
.sage-desktop .session-layout.preview-open { padding-right: ${SAGE_PREVIEW_PANEL_WIDTH}px; }
/* ADR-0301: the turn process strip — live file activity and the settled footer.
 * VF-2 FV-6: the label carries the observed step-badge form (numbered round chip) and the
 * strip sits on the shared white-card system (Qoder session-toolcall screenshot). */
.sage-desktop .process-live { margin: 0 0 12px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .turn-process { display: flex; flex-direction: column; gap: 8px; margin: 0 0 20px; padding: 12px 14px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-muted); }
.sage-desktop .turn-process-label { display: flex; align-items: center; gap: 8px; color: var(--sage-muted); }
.sage-desktop .turn-process-label::before { content: counter(turn-step, decimal); counter-increment: turn-step; width: 20px; height: 20px; display: inline-grid; place-items: center; border-radius: 50%; background: var(--sage-overlay); color: var(--sage-ink); font-size: 11px; }
.sage-desktop .message-scroll { counter-reset: turn-step; }
/* QDR.S12: a failed turn reads as three separated facts — what kind of failure, what to do, and the
   raw machine line in a quieter voice. Model output was never shown for a failed turn, so this note
   is the only thing in the transcript; it must not look like prose from the assistant. */
.sage-desktop .turn-failure-note { margin: 0 0 20px; padding: 10px 12px; border: 1px solid var(--sage-danger); border-radius: var(--sage-radius); background: var(--sage-surface); display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.sage-desktop .turn-failure-label { font-size: 12px; font-weight: 500; color: var(--sage-danger); }
.sage-desktop .turn-failure-summary { font-size: 12px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .turn-failure-raw { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--sage-faint); overflow-wrap: anywhere; word-break: break-word; }
/* ADR-0306: the extension-management page and the add-custom-MCP form. */
/* ADR-0313: the session-control surfaces (S03/S05/S07) and the plans roster (S06). */
.sage-desktop .approvals-section { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 14px; padding: 12px 14px; border: 0; border-left: 3px solid var(--sage-warning); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .approval-card { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .approval-tool { font-size: 12px; color: var(--sage-ink); }
.sage-desktop .approval-reason { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .approval-actions { display: flex; gap: 10px; }
.sage-desktop .approval-note { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .model-queue-card { display: flex; flex-direction: column; gap: 6px; margin: 0 30px 14px; padding: 12px 14px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-ink); }
.sage-desktop .queue-retry, .sage-desktop .queue-reason { margin: 0; font-size: 12px; color: var(--sage-muted); }
/* The session-view secondary drawers were previously unstyled text dumped against the
   conversation border; they render as structured cards on the shared white-card system. */
.sage-desktop .side-chats-section, .sage-desktop .session-archive-section, .sage-desktop .terminal-section, .sage-desktop .tool-results-section, .sage-desktop .control-list { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 12px; padding: 10px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-muted); }
.sage-desktop .side-chats-section > strong, .sage-desktop .terminal-section > strong, .sage-desktop .tool-results-section > strong, .sage-desktop .session-archive-section > strong, .sage-desktop .control-list > strong { font-size: 12px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .session-drawer { display: flex; flex-direction: column; margin: 0; }
.sage-desktop .session-drawer > summary { cursor: pointer; display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: var(--sage-ink); list-style: none; user-select: none; }
.sage-desktop .session-drawer > summary::-webkit-details-marker { display: none; }
.sage-desktop .session-drawer > summary::after { content: "展开"; font-size: 11px; font-weight: 400; color: var(--sage-muted); }
.sage-desktop .session-drawer[open] > summary::after { content: "收起"; }
.sage-desktop .session-drawer-body { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
.sage-desktop .side-chats-section > .text-button, .sage-desktop .session-drawer-body > .text-button { align-self: flex-start; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; padding: 4px 10px; }
.sage-desktop .archive-group { display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .archive-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .archive-head .text-button { border: 1px solid var(--sage-border-tertiary); border-radius: 6px; padding: 3px 9px; }
.sage-desktop .archive-runs, .sage-desktop .archive-anchors, .sage-desktop .archive-selected, .sage-desktop .side-chats-section ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .archive-runs li, .sage-desktop .archive-anchors li, .sage-desktop .archive-selected li, .sage-desktop .side-chats-section li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; background: var(--sage-raised); }
/* The queue-unavailable note is a bare conversation child, not a card section, so without
   this rule it sits flush against the left edge of .conversation. */
.sage-desktop .conversation > .control-note { margin: 0 30px 12px; padding: 8px 12px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-raised); }
.sage-desktop .control-list ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .control-list li { display: flex; align-items: center; gap: 8px; }
.sage-desktop .control-item-text { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--sage-ink); }
.sage-desktop .control-item-badge { padding: 1px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; }
.sage-desktop .control-item-lock { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .control-note { margin: 2px 0 0; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .tool-results-section ul, .sage-desktop .terminal-section ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .tool-results-section li, .sage-desktop .terminal-section li { display: flex; align-items: center; gap: 8px; }
.sage-desktop .tool-result-head { color: var(--sage-ink); font-weight: 600; }
.sage-desktop .tool-result-row { display: flex; flex-direction: column; align-items: stretch; }
.sage-desktop .tool-result-text { margin: 0; padding: 6px 8px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; word-break: break-word; font-size: 11px; }
.sage-desktop .tool-result-kvs { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.sage-desktop .tool-result-table { border-collapse: collapse; font-size: 11px; }
.sage-desktop .tool-result-table th, .sage-desktop .tool-result-table td { border: 1px solid var(--sage-border); padding: 2px 6px; text-align: left; }
.sage-desktop .tool-result-link { color: var(--sage-muted); }
.sage-desktop .tool-result-note { margin: 0; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .terminal-output { margin: 0; padding: 6px 8px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; word-break: break-word; font-size: 11px; max-height: 260px; overflow: auto; }
.sage-desktop .artifact-kind-note { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .matter-section { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
/* Workspace matter/draft sections read as cards on the shared surface system. */
.sage-desktop .matter-section, .sage-desktop .draft-section, .sage-desktop .edit-drafts-section { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .matter-section h2, .sage-desktop .draft-section h2, .sage-desktop .edit-drafts-section h2 { margin: 0; font-size: 15px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .matter-row { display: flex; align-items: center; gap: 8px; }
.sage-desktop .matter-drawer { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; background: var(--sage-surface); padding: 6px 10px; }
.sage-desktop .matter-drawer > summary { cursor: pointer; font-size: 12px; font-weight: 500; color: var(--sage-muted); padding: 2px 0; }
.sage-desktop .matter-admin-card, .sage-desktop .matter-groups-card { display: flex; flex-direction: column; gap: 6px; border: 1px solid var(--sage-border); border-radius: 6px; padding: 8px 10px; margin-top: 6px; }
.sage-desktop .clarifications-section { display: flex; flex-direction: column; gap: 8px; margin: 0 30px 14px; }
.sage-desktop .clarification-card { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .clarification-heading { display: flex; align-items: center; gap: 8px; color: var(--sage-ink); font-size: 12px; }
.sage-desktop .clarification-question { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .clarification-header { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .clarification-prompt { margin: 0; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .clarification-detail { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .clarification-options { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .clarification-option { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; text-align: left; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .clarification-option.selected { background: var(--sage-bubble); border-color: var(--sage-brand-border); }
.sage-desktop .clarification-badge { width: 20px; height: 20px; display: inline-grid; place-items: center; border-radius: 5px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 11px; flex-shrink: 0; }
.sage-desktop .clarification-custom { width: 100%; resize: vertical; border: 1px solid var(--sage-border); border-radius: 8px; padding: 6px 9px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .clarification-footer { display: flex; justify-content: flex-end; }
.sage-desktop .turn-process-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 2px 4px; color: var(--sage-muted); }
.sage-desktop .plans-roster { display: flex; flex-direction: column; gap: 10px; }
.sage-desktop .plan-roster { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .plan-roster-title { margin: 0; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .plans-roster ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.sage-desktop .plans-roster li { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .plan-step-readiness { color: var(--sage-ink); }
/* ADR-0312: the settings leaf region (Ticket 046 machine rows). */
.sage-desktop .settings-leaves { margin-top: 18px; }
.sage-desktop .settings-leaves h3 { margin: 0 0 8px; font-size: 13px; }
.sage-desktop .settings-leaves ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .settings-leaf { display: flex; flex-direction: column; gap: 3px; padding: 9px 12px; border: 1px solid var(--sage-border); border-radius: 9px; }
.sage-desktop .settings-leaf strong { font-size: 12px; }
.sage-desktop .settings-leaf-state { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .settings-leaf[data-leaf-state="unavailable"] .settings-leaf-state { color: var(--sage-warning); }
.sage-desktop .settings-leaf small { font-size: 11px; color: var(--sage-muted); }
/* ADR-0311: the 工作区文件 submenu (search + real candidates). The root menu stops scrolling
   while the flyout is open (a scroll container would clip the absolute submenu), the flyout
   clears the base bottom:100% (an over-constrained absolute box collapses to zero height),
   and the flyout itself carries the bounded scroll. */
.sage-desktop .small-menu.context-menu.files-open, .sage-desktop .small-menu.context-menu.submenu-open { overflow: visible; }
.sage-desktop .context-files { position: relative; }
.sage-desktop .context-files-menu, .sage-desktop .context-submenu { position: absolute; left: 100%; top: 0; bottom: auto; min-width: 220px; max-height: min(390px, 60dvh); overflow-y: auto; display: flex; flex-direction: column; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 7px; padding: 5px; box-shadow: var(--sage-shadow); z-index: 26; }
.sage-desktop .context-files-search { margin: 6px 8px; padding: 5px 9px; }
.sage-desktop .context-files-note { margin: 4px 10px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .extensions-page { width: min(840px, calc(100% - 80px)); margin: 0 auto; display: flex; flex-direction: column; gap: 16px; padding: 26px 0; overflow-y: auto; }
.sage-desktop .extensions-page h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .extensions-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .extensions-install-row { justify-content: space-between; }
.sage-desktop .extensions-install-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .extensions-section-label { font-weight: 500; color: var(--sage-quaternary); }
.sage-desktop .market-topbar { justify-content: space-between; }
.sage-desktop .market-topbar-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .market-tabs [role="tab"].active { box-shadow: inset 0 -2px 0 var(--sage-ink); }
.sage-desktop .market-back { padding: 4px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 7px; background: var(--sage-overlay); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .market-add { padding: 4px 12px; border: 0; border-radius: 7px; background: var(--sage-brand); color: var(--sage-surface); font-size: 12px; font-weight: 500; }
.sage-desktop .market-kind { color: var(--sage-brand); }
.sage-desktop .market-filter-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sage-desktop .market-sort { margin-left: auto; }
.sage-desktop .market-snapshot-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 10px; }
.sage-desktop .market-snapshot-card { min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 12px 14px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .extension-detail { display: flex; flex-direction: column; gap: 14px; }
.sage-desktop .extension-detail-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 16px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: var(--sage-radius); }
.sage-desktop .extension-detail-section, .sage-desktop .market-detail-failure { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; background: var(--sage-surface); border: 1px solid var(--sage-border-tertiary); border-radius: var(--sage-radius); }
.sage-desktop .market-plugin-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.sage-desktop .extension-detail-skill-row { display: flex; flex-direction: column; gap: 2px; padding: 6px 0; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .connector-section { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 12px; }
.sage-desktop .connector-header { display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .extensions-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
/* Loop-Q R11 line A: installed tabs + market shell. Geometry only; the data area shows the named
   not-wired reason inside a dashed placeholder, never rows or empty-list wording. */
.sage-desktop .extensions-count { margin-left: 6px; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .extensions-empty, .sage-desktop .empty-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 48px 24px; border: 1px dashed var(--sage-border-tertiary); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-muted); text-align: center; }
.sage-desktop .extensions-empty strong { font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .extensions-add-menu { position: static; margin-top: 4px; display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .extensions-add-menu button { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; }
.sage-desktop .extensions-add-menu strong { font-size: 12px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .extensions-add-menu small { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .mcp-form { position: relative; display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .mcp-form-header { display: flex; align-items: center; justify-content: space-between; }
.sage-desktop .mcp-tabs { display: flex; gap: 6px; }
.sage-desktop .mcp-tabs [role="tab"] { padding: 4px 10px; border: 1px solid var(--sage-border); border-radius: 999px; background: transparent; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .mcp-tabs [role="tab"].active { color: var(--sage-ink); border-color: var(--sage-brand); }
.sage-desktop .mcp-form-body { display: flex; flex-direction: column; gap: 10px; max-height: 46dvh; overflow-y: auto; }
.sage-desktop .mcp-field { display: flex; flex-direction: column; gap: 5px; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .mcp-field input, .sage-desktop .mcp-field select, .sage-desktop .mcp-row input, .sage-desktop .mcp-form-body textarea { border: 1px solid var(--sage-border-tertiary); border-radius: 8px; min-height: var(--sage-density-control-min-height); padding: 6px 9px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .mcp-name-preview, .sage-desktop .mcp-hint { margin: 0; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .mcp-rows-section { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
.sage-desktop .mcp-row { display: flex; gap: 6px; align-items: center; width: 100%; }
.sage-desktop .mcp-row input { flex: 1; min-width: 0; }
.sage-desktop .mcp-notice { margin: 0; font-size: 12px; color: var(--sage-warning); }
.sage-desktop .mcp-form-footer { display: flex; justify-content: flex-end; gap: 10px; }
.sage-desktop .mcp-discard { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 8px; padding: 18px; background: color-mix(in srgb, var(--sage-surface) 72%, transparent); backdrop-filter: blur(18px); border: 0; border-radius: var(--sage-radius); }
.sage-desktop .mcp-discard p { margin: 0; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .mcp-discard-actions { display: flex; gap: 10px; }
.sage-desktop .mcp-discard-confirm { color: var(--sage-danger); }
/* Loop-Q R9: the knowledge-centre and sites page shells — geometry only, palette from
   product/theme-tokens.ts. The knowledge list renders real local bases; the Repo Wiki, sites
   and automation data areas keep their named not-wired reasons until their own providers land. */
.sage-desktop .knowledge-page, .sage-desktop .sites-page, .sage-desktop .automation-page, .sage-desktop .mobile-page { width: min(740px, calc(100% - 80px)); margin: 0 auto 27px; display: flex; flex-direction: column; gap: 16px; padding: 26px 0; overflow-y: auto; }
.sage-desktop .knowledge-page h1, .sage-desktop .sites-page h1, .sage-desktop .automation-page h1, .sage-desktop .mobile-page h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .knowledge-bases { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .knowledge-bases[data-layout="列表"] .knowledge-base-row { flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }
.sage-desktop .knowledge-base-row { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-surface); }
.sage-desktop .knowledge-base-name { font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .knowledge-base-path { font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .knowledge-topbar, .sage-desktop .sites-topbar, .sage-desktop .automation-header, .sage-desktop .mobile-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
/* The tab strip and the <h1> below it need a visible seam. */
.sage-desktop .knowledge-topbar, .sage-desktop .collaboration-topbar, .sage-desktop .sites-topbar { padding-bottom: 10px; border-bottom: 1px solid var(--sage-divider-hairline); }
.sage-desktop .knowledge-topbar-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .knowledge-topbar-tools input, .sage-desktop .sites-topbar input { min-width: 140px; max-width: 220px; padding: 5px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .sites-tabs [role="tab"] { padding: 4px 12px; border-radius: 7px; }
.sage-desktop .sites-tabs [role="tab"].active { background: var(--sage-overlay); color: var(--sage-ink); }
.sage-desktop .automation-banner, .sage-desktop .mobile-card { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .automation-banner { flex-direction: row; align-items: center; justify-content: space-between; }
.sage-desktop .automation-banner div, .sage-desktop .mobile-switch-row div { display: grid; gap: 2px; min-width: 0; }
.sage-desktop .automation-banner span, .sage-desktop .mobile-switch-row small { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .mobile-card h2 { margin: 0; font-size: 14px; font-weight: 500; }
.sage-desktop .mobile-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 0; border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .usage-root { position: relative; }
.sage-desktop .usage-menu { width: 100%; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; }
.sage-desktop .usage-heading { font-size: 11px; color: var(--sage-quaternary); margin: 2px 0 0; }
.sage-desktop .usage-row { font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .usage-actions { display: flex; justify-content: flex-end; gap: 6px; border-top: 1px solid var(--sage-divider-hairline); padding-top: 6px; }
/* EP-1: design catalogue, not runtime experts or execution grants. */
.sage-desktop .experts-page { min-width: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); padding: var(--sage-density-main-padding); overflow-y: auto; }
.sage-desktop .experts-header { display: flex; align-items: start; justify-content: space-between; flex-wrap: wrap; gap: var(--sage-density-row-gap); }
.sage-desktop .experts-header h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .experts-header p { margin: 8px 0 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .experts-count, .sage-desktop .experts-result-count { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .experts-tools { min-width: 0; display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: var(--sage-density-row-gap); }
.sage-desktop .experts-filters { display: flex; flex-wrap: wrap; gap: 4px; }
.sage-desktop .experts-filters button { min-height: var(--sage-density-control-min-height); padding: 4px 10px; border-radius: 7px; }
.sage-desktop .experts-filters button[aria-pressed="true"] { color: var(--sage-ink); background: var(--sage-overlay); font-weight: 600; }
.sage-desktop .experts-search { display: grid; gap: 4px; width: min(280px, 100%); min-width: 0; color: var(--sage-muted); }
.sage-desktop .experts-search input { box-sizing: border-box; width: 100%; min-width: 0; min-height: var(--sage-density-control-min-height); padding: 6px 10px; border: 1px solid var(--sage-border); border-radius: 7px; background: var(--sage-surface); color: var(--sage-ink); font: inherit; }
.sage-desktop .experts-search input:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .expert-catalogue-note { color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .experts-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: var(--sage-density-row-gap); margin: 0; padding: 1px; list-style: none; }
.sage-desktop .expert-card { min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: var(--sage-density-card-padding); border: 0; border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); text-align: center; }
.sage-desktop .expert-avatar { width: 64px; height: 64px; border-radius: 14px; }
.sage-desktop .expert-alias { margin: 0; font-size: 16px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .expert-title { font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .expert-mission, .sage-desktop .expert-personality { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .expert-actions { display: flex; justify-content: center; width: 100%; margin-top: auto; padding-top: var(--sage-density-row-gap); }
.sage-desktop .expert-actions button { width: 100%; min-height: var(--sage-density-control-min-height); border-radius: 7px; background: var(--sage-overlay); }
.sage-desktop .expert-create-card { min-width: 0; display: flex; border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); }
.sage-desktop .expert-create-button { width: 100%; min-height: 230px; padding: var(--sage-density-card-padding); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--sage-density-row-gap); }
.sage-desktop .expert-create-icon { width: 44px; height: 44px; display: grid; place-items: center; border-radius: 50%; background: var(--sage-overlay); }
.sage-desktop .experts-empty { display: grid; justify-items: start; gap: var(--sage-density-row-gap); padding: var(--sage-density-card-padding); border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); color: var(--sage-muted); }
/* VF-2 FV-1: the market tabs are plain text with a bold active state (Qoder live market page);
 * the category chips keep the pill shape with the quaternary-gray active fill (overlay token). */
.sage-desktop .page-tabs { display: flex; gap: 18px; }
.sage-desktop .page-tabs [role="tab"] { padding: 2px 0; border: 0; background: none; color: var(--sage-muted); font-size: 13px; }
.sage-desktop .page-tabs [role="tab"].active { color: var(--sage-ink); font-weight: 600; }
.sage-desktop .page-tools { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sage-desktop .page-tools [aria-pressed] { padding: 4px 12px; border: 0; border-radius: 7px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .page-tools [aria-pressed].active { background: var(--sage-overlay); color: var(--sage-ink); }
.sage-desktop .page-tools input { flex: 1; min-width: 140px; max-width: 240px; padding: 5px 9px; border: 1px solid var(--sage-border); border-radius: 5px; background: var(--sage-raised); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .page-tools input::placeholder { color: var(--sage-faint); }
.sage-desktop .page-note { margin: 0; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
/* ADR-0308: the create-knowledge dialog, workspace scope and chips. */
.sage-desktop .knowledge-dialog { min-width: 300px; max-width: 440px; display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); background: var(--sage-surface); border: 0; border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .knowledge-dialog-header { display: flex; align-items: center; justify-content: space-between; }
/* QDR.P03.create.empty: the new-automation form (observed two-column shape, structure only). */
.sage-desktop .automation-dialog { min-width: 340px; max-width: 520px; display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); background: var(--sage-surface); border: 0; border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .automation-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.sage-desktop .automation-form-grid .mcp-field:first-child { grid-column: 1 / -1; }
.sage-desktop .automation-form-grid textarea { min-height: 64px; resize: vertical; }
.sage-desktop .automation-check { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .knowledge-scope { display: flex; gap: 16px; border: 0; margin: 0; padding: 0; font-size: 13px; color: var(--sage-ink); }
.sage-desktop .knowledge-scope label { display: flex; align-items: center; gap: 6px; }
.sage-desktop .knowledge-workspace-scope { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.sage-desktop .knowledge-workspace-menu { position: static; margin-top: 4px; }
.sage-desktop .knowledge-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.sage-desktop .knowledge-chip { padding: 2px 10px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 12px; color: var(--sage-ink); }
/* QDR.P07: the collaboration workbench. Geometry only — palette from product/theme-tokens.ts.
   The three data states (undefined / unavailable / read-with-zero) render the same empty-card
   shell on purpose: the WORDS differ, not the box, so a reader cannot mistake "no store" for
   "no rows" by layout alone. */
.sage-desktop .collaboration-page { width: min(740px, calc(100% - 80px)); margin: 0 auto 27px; display: flex; flex-direction: column; gap: 16px; padding: 26px 0; overflow-y: auto; }
.sage-desktop .collaboration-page h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .collaboration-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .collaboration-topbar-tools { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .collaboration-topbar-tools input { min-width: 140px; max-width: 220px; padding: 5px 9px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .collaboration-topbar-tools input::placeholder { color: var(--sage-faint); }
.sage-desktop .collaboration-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .collaboration-row { min-width: 0; display: flex; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-surface); }
.sage-desktop .collaboration-row-main { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "title status" "summary summary" "meta meta"; gap: 3px 10px; padding: 10px 12px; border: 0; background: none; text-align: start; color: var(--sage-ink); font: inherit; cursor: pointer; }
.sage-desktop .collaboration-row-main:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; border-radius: 8px; }
.sage-desktop .collaboration-row-main strong { grid-area: title; font-size: 13px; font-weight: 500; overflow-wrap: anywhere; }
.sage-desktop .collaboration-row-main > span:nth-of-type(1) { grid-area: summary; font-size: 12px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .collaboration-row-main .collaboration-status { grid-area: status; align-self: start; white-space: nowrap; padding: 1px 8px; border-radius: 999px; font-size: 11px; color: var(--sage-muted); background: var(--sage-overlay); }
.sage-desktop .collaboration-row-main .collaboration-status.active { color: var(--sage-success); }
.sage-desktop .collaboration-row-main .collaboration-status.waiting { color: var(--sage-warning); }
.sage-desktop .collaboration-row-main .collaboration-status.done { color: var(--sage-quaternary); }
.sage-desktop .collaboration-row-main .collaboration-meta { grid-area: meta; font-size: 11px; color: var(--sage-faint); overflow-wrap: anywhere; }
/* A run's output is a <pre>, and a <pre> defaults to white-space:pre — model output is one long
   line, so the detail pane scrolled sideways (measured 1302px of content in a 740px pane on
   2026-10-27). Wrap and break instead: the record is for reading, not for copying a fixed layout. */
.sage-desktop .collaboration-run-output { margin: 0; padding: 8px 10px; border: 0; border-radius: var(--sage-radius); background: var(--sage-raised); white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; font-size: 12px; max-height: 320px; overflow-y: auto; }
/* The three data states must look different, not just read differently: an empty list is a card
   with nothing in it, "not read yet" is a neutral placeholder, and "store unavailable" is an alert.
   Before 2026-10-26 the unavailable state wore the empty-card dashed skin and read as "no data". */
.sage-desktop .collaboration-pending { padding: var(--sage-density-card-padding); border: 1px dashed var(--sage-border); border-radius: var(--sage-radius); color: var(--sage-muted); }
.sage-desktop .collaboration-unavailable { padding: var(--sage-density-card-padding); border: 1px solid var(--sage-danger); border-radius: var(--sage-radius); background: var(--sage-surface); color: var(--sage-danger); }
.sage-desktop .collaboration-unavailable .page-note { color: inherit; }
.sage-desktop .collaboration-detail { display: flex; flex-direction: column; gap: 8px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .collaboration-detail strong { font-size: 16px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .collaboration-detail ul { margin: 0; padding-inline-start: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .collaboration-draft { display: flex; flex-direction: column; gap: 10px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .collaboration-draft input, .sage-desktop .collaboration-draft textarea { box-sizing: border-box; width: 100%; min-height: var(--sage-density-control-min-height); padding: 6px 10px; border: 1px solid var(--sage-border); border-radius: 7px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .collaboration-draft label { display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .collaboration-draft select { box-sizing: border-box; width: 100%; min-height: var(--sage-density-control-min-height); padding: 6px 10px; border: 1px solid var(--sage-border); border-radius: 7px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .collaboration-draft select:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .collaboration-draft textarea { min-height: 64px; resize: vertical; }
.sage-desktop .collaboration-draft input:focus-visible, .sage-desktop .collaboration-draft textarea:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .collaboration-draft .primary-button { align-self: flex-start; }
/* 320px reflow: the row drops to a single column so the status chip never pushes the title off
   the viewport. Measured target is scrollWidth === clientWidth (VA evidence). */
@media (max-width: 480px) {
  .sage-desktop .collaboration-page { width: calc(100% - 32px); }
  .sage-desktop .collaboration-row-main { grid-template-columns: minmax(0, 1fr); grid-template-areas: "title" "status" "summary" "meta"; }
  .sage-desktop .collaboration-row-main .collaboration-status { justify-self: start; }
  .sage-desktop .collaboration-topbar-tools input { max-width: none; width: 100%; }
}

/* QDR.OBS02.repo-wiki.*: the two-column Repo Wiki shape. Until now none of these classes had a
 * rule, so the observed "left directory, right configuration" layout was two stacked divs and the
 * 卡片/列表 toggle had no geometry to switch. Directory column is fluid, configuration is fixed. */
.sage-desktop .repo-wiki-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 300px); gap: var(--sage-density-row-gap); align-items: start; }
.sage-desktop .repo-wiki-layout[data-wide="true"] { grid-template-columns: minmax(0, 1fr); }
.sage-desktop .repo-wiki-directory { min-width: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .repo-wiki-directory input { box-sizing: border-box; width: 100%; min-height: var(--sage-density-control-min-height); padding: 6px 10px; border: 1px solid var(--sage-border); border-radius: 7px; background: var(--sage-raised); color: var(--sage-ink); font: inherit; }
.sage-desktop .repo-wiki-directory input::placeholder { color: var(--sage-faint); }
.sage-desktop .repo-wiki-entries { display: flex; gap: 8px; }
.sage-desktop .repo-wiki-entries [aria-pressed] { padding: 4px 12px; border: 0; border-radius: 7px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .repo-wiki-entries [aria-pressed].active { background: var(--sage-overlay); color: var(--sage-ink); }
.sage-desktop .repo-wiki-projects { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); }
.sage-desktop .repo-wiki-project { min-width: 0; display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-raised); }
/* QDR.OBS02.repo-wiki.list: the observed list view is one row per project — title, the metrics and
 * the 去生成 action side by side in the same rounded frame, with no table header. The list does not
 * become a table: the observation explicitly declines that restoration. */
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project { flex-direction: row; align-items: center; gap: 12px; }
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project-title { flex: 1; }
.sage-desktop .repo-wiki-projects[data-layout="列表"] .repo-wiki-project-state { flex: none; }
.sage-desktop .repo-wiki-project-title { border: 0; background: none; padding: 0; text-align: left; font: inherit; cursor: pointer; }
.sage-desktop .repo-wiki-project-title:hover { text-decoration: underline; }
.sage-desktop .repo-wiki-project-title:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; border-radius: 4px; }
.sage-desktop .repo-wiki-project-title { font-size: 13px; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .repo-wiki-project-state { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .repo-wiki-config { min-width: 0; display: flex; flex-direction: column; gap: var(--sage-density-row-gap); padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); }
.sage-desktop .repo-wiki-config h2 { margin: 0; font-size: 14px; font-weight: 500; color: var(--sage-ink); }
/* ADR-0305: the quick appearance submenu inside the account menu. */
.sage-desktop .appearance-menu { position: absolute; right: 12px; margin-top: 2px; z-index: 3; display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; }
.sage-desktop .appearance-field { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; color: var(--sage-ink); }
.sage-desktop .appearance-field select { max-width: 130px; }
.sage-desktop .appearance-note { margin: 0; font-size: 12px; color: var(--sage-muted); }
/* ADR-0304: the task monitor page — axes, the review card and its honest empty sections. */
.sage-desktop .monitor-page { width: min(740px, calc(100% - 80px)); margin: 0 auto 27px; display: flex; flex-direction: column; gap: 16px; padding: 26px 0; overflow-y: auto; }
.sage-desktop .monitor-page h1 { margin: 0; font-size: 24px; font-weight: 500; }
.sage-desktop .monitor-page h2 { margin: 0; font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .monitor-axes { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .monitor-axis { margin: 0; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .monitor-empty { font-size: 12px; color: var(--sage-faint); }
.sage-desktop .review-card { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; background: var(--sage-surface); border: 0; border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .review-card-header { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
.sage-desktop .review-updated { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .review-outputs, .sage-desktop .review-sources { display: flex; gap: 10px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .review-outputs ul { margin: 0; padding-left: 16px; }
.sage-desktop .review-more summary { cursor: pointer; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .review-more-body { display: flex; gap: 10px; padding-top: 6px; }
/* ADR-0303: the context-occupancy chip — reference only, never a gating number. */
.sage-desktop .context-usage { display: inline-block; margin-right: 10px; padding: 1px 8px; border: 1px solid var(--sage-border); border-radius: 999px; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .turn-process-summary { color: var(--sage-muted); }
.sage-desktop .turn-process-files summary { cursor: pointer; color: var(--sage-muted); }
.sage-desktop .turn-item-diff summary { cursor: pointer; color: var(--sage-muted); }
.sage-desktop .turn-item-diff { margin-top: 4px; }
.sage-desktop .diff-hunk { margin-top: 6px; border: 1px solid var(--sage-border); border-radius: 8px; overflow: hidden; }
.sage-desktop .diff-hunk pre { margin: 0; padding: 6px 10px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.55; overflow-x: auto; }
.sage-desktop .diff-old { background: color-mix(in srgb, var(--sage-danger) 12%, transparent); color: var(--sage-danger); }
.sage-desktop .diff-new { background: color-mix(in srgb, var(--sage-success) 12%, transparent); color: var(--sage-success); }
.sage-desktop .turn-process-files ul { margin: 8px 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.sage-desktop .artifact-rail { width: 224px; flex: 0 0 224px; display: flex; flex-direction: column; gap: 12px; padding: 18px 14px; border-left: 1px solid var(--sage-divider); overflow-y: auto; }
.sage-desktop .rail-section { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; background: var(--sage-surface); border-radius: var(--sage-radius); box-shadow: var(--sage-shadow); }
.sage-desktop .rail-section h2 { margin: 0; font-size: 11px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .rail-thread { padding: 0; background: none; box-shadow: none; }
.sage-desktop .rail-thread-title { margin: 0; font-size: 12px; font-weight: 500; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .rail-thread-updated, .sage-desktop .rail-env-row { margin: 0; font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .rail-env-row { border: 0; padding: 2px 0; background: none; word-break: break-all; }
.sage-desktop .rail-environment .rail-env-row + .rail-env-row { border-top: 1px solid var(--sage-divider-hairline); padding-top: 5px; margin-top: 3px; }
.sage-desktop .rail-env-unwired { color: var(--sage-quaternary); }
.sage-desktop .artifact-rail-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--sage-muted); }
.sage-desktop .artifact-empty { margin: 0; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .artifact-card { display: flex; flex-direction: column; gap: 6px; padding: 8px 0; background: none; border: 0; box-shadow: none; }
.sage-desktop .artifact-card + .artifact-card { border-top: 1px solid var(--sage-divider-hairline); }
.sage-desktop .artifact-card-title { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; min-width: 0; }
.sage-desktop .artifact-name { font-size: 12px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .artifact-kind { font-size: 10px; color: var(--sage-muted); border: 1px solid var(--sage-border); border-radius: 999px; padding: 1px 7px; white-space: nowrap; }
.sage-desktop .artifact-card-meta { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .artifact-card-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.sage-desktop .artifact-menu { font-size: 11px; color: var(--sage-muted); }
.sage-desktop .artifact-menu summary { cursor: pointer; list-style: none; }
.sage-desktop .artifact-menu summary::-webkit-details-marker { display: none; }
.sage-desktop .artifact-menu-body { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding-top: 6px; }
.sage-desktop .artifact-preview-status { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px dashed var(--sage-border); border-radius: 10px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .artifact-preview-status p { margin: 0; }
.sage-desktop .conversation { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0; overflow-y: auto; }
.sage-desktop .message-scroll { overflow: auto; flex: 1; min-width: 0; min-height: 200px; max-height: none; padding: 29px 30px 25px; }
.sage-desktop .message-scroll:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: -2px; }
.sage-desktop .user-message { display: flex; justify-content: flex-end; margin-bottom: 28px; font-size: 12px; line-height: 1.85; }
.sage-desktop .user-message > span { min-width: 0; max-width: 91%; padding: 12px 16px; background: var(--sage-bubble); color: var(--sage-ink); border: 0; border-radius: 12px 12px 3px 12px; }
.sage-desktop .assistant-message { min-width: 0; margin-bottom: 28px; }
.sage-desktop .assistant-heading { display: flex; align-items: center; gap: 9px; margin-bottom: 10px; font-size: 11px; color: var(--sage-brand); }
.sage-desktop .assistant-heading strong { font-weight: 600; }
.sage-desktop .reply-body { font-size: 13px; line-height: 1.95; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .user-message > span { white-space: pre-wrap; overflow-wrap: anywhere; }
/* ADR-0299: rendered markdown blocks replace the old pre-wrap plain text. */
.sage-desktop .reply-body p { margin: 0 0 8px; }
.sage-desktop .reply-body > :last-child { margin-bottom: 0; }
.sage-desktop .reply-body h1, .sage-desktop .reply-body h2, .sage-desktop .reply-body h3,
.sage-desktop .reply-body h4 { margin: 14px 0 8px; line-height: 1.5; }
.sage-desktop .reply-body h1 { font-size: 17px; }
.sage-desktop .reply-body h2 { font-size: 15px; }
.sage-desktop .reply-body h3, .sage-desktop .reply-body h4 { font-size: 14px; }
.sage-desktop .reply-body ul, .sage-desktop .reply-body ol { margin: 0 0 8px; padding-left: 20px; }
.sage-desktop .reply-body li { margin: 2px 0; }
.sage-desktop .reply-body pre { margin: 0 0 8px; padding: 10px 12px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 8px; overflow-x: auto; }
.sage-desktop .reply-body pre code { background: none; border: 0; padding: 0; }
.sage-desktop .reply-body code { padding: 0 3px; background: var(--sage-raised); border: 1px solid var(--sage-border); border-radius: 4px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.sage-desktop .reply-body blockquote { margin: 0 0 8px; padding-left: 10px; border-left: 2px solid var(--sage-border); color: var(--sage-muted); }
.sage-desktop .reply-body table { border-collapse: collapse; margin: 0 0 8px; }
.sage-desktop .reply-body th, .sage-desktop .reply-body td { border: 1px solid var(--sage-border); padding: 4px 8px; }
.sage-desktop .md-link { text-decoration: underline; text-underline-offset: 2px; }
.sage-desktop .home-top-actions { display: inline-flex; align-items: center; gap: 10px; }
.sage-desktop .reply-actions { display: inline-flex; align-items: center; gap: 8px; margin-top: 10px; }
.sage-desktop .reply-more-wrap { position: relative; display: inline-flex; }
.sage-desktop .small-menu.reply-more-menu { position: absolute; left: 0; top: calc(100% + 4px); min-width: 148px; z-index: 26; }
.sage-desktop .suggestion-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.sage-desktop .suggestion-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border: 1px solid var(--sage-border); border-radius: 999px; background: var(--sage-surface); color: var(--sage-ink); font-size: 12px; }
.sage-desktop .message-anchor-wrap { position: relative; display: inline-flex; align-items: center; }
.sage-desktop .message-anchor { padding: 2px 8px; border-radius: 6px; color: var(--sage-muted); font-size: 12px; }
.sage-desktop .anchor-popover { position: absolute; right: 0; top: calc(100% + 6px); min-width: 240px; max-width: 320px; z-index: 28; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; background: var(--sage-surface); border: 1px solid var(--sage-border); border-radius: 10px; box-shadow: var(--sage-shadow); font-size: 12px; color: var(--sage-ink); }
.sage-desktop .anchor-popover p { margin: 0; color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .session-empty { color: var(--sage-muted); overflow-wrap: anywhere; }
.sage-desktop .account-root { position: relative; }
.sage-desktop .small-menu.account-menu { width: 100%; }
.sage-desktop .account-menu-status { margin: 2px 8px 6px; font-size: 11px; color: var(--sage-muted); overflow-wrap: anywhere; }
@media (min-width: 951px) {
  .sage-desktop .home-page .session-page[data-rail="open"] ~ .home-composer { width: min(740px, calc(100% - 304px)); }
}
@media (max-width: 950px) {
  .sage-desktop .message-scroll { padding: 20px; }
  .sage-desktop .artifact-rail { position: fixed; right: 8px; top: 9px; bottom: 8px; z-index: 30; border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-canvas); box-shadow: var(--sage-shadow); }
}
@media (max-width: 700px) {
  .sage-desktop .session-header { padding: 12px 10px; }
  .sage-desktop .message-scroll { padding: 20px 13px; }
  .sage-desktop .settings-appearance label { grid-template-columns: 1fr; }
  /* Voice pane at narrow widths (measured 2026-10-21 on the packaged build: 320px viewport,
     document scrollWidth 354). The 常用词纠正 row is a 4-column grid whose third column is the
     draft input (fixed 160px) and whose fourth is the nowrap state badge — together they exceed
     the pane, and the badge lands at right=354. Stacking the row gives the input the full width
     and lets the badge wrap under it. */
  .sage-desktop .settings-observed-row { grid-template-columns: 26px minmax(0, 1fr); }
  .sage-desktop .settings-observed-row > .settings-inline-input,
  .sage-desktop .settings-observed-row > .settings-observed-state { grid-column: 1 / -1; justify-self: start; }
  .sage-desktop .settings-inline-input input { width: 100%; }
}
`
