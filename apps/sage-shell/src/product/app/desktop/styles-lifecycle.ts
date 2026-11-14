/** ADR-0438 D8 / B1: styles for the three lifecycle pages (收件 / 进行中 / 成果) and the sidebar
 *  badge they share. Kept in its own module because `styles.ts` sits against the 800-line cap
 *  (ADR-0429 D68/D69), the same reason `styles-overhaul.ts` exists — adding here rather than there
 *  keeps this batch's rules identifiable as one unit. */
export const SAGE_DESKTOP_LIFECYCLE_CSS: string = `
.sage-desktop .sidebar-badge { margin-left: auto; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--sage-bubble); color: var(--sage-brand); font-size: 11px; font-weight: 600; text-align: center; line-height: 18px; }
.sage-desktop .partition-page { width: min(1360px, calc(100% - 56px)); margin: 0 auto 28px; padding: 28px 0; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; }
.sage-desktop .partition-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding-bottom: 12px; border-bottom: 1px solid var(--sage-divider-hairline); }
.sage-desktop .partition-header h1 { margin: 0; font-size: 28px; line-height: 36px; font-weight: 600; display: flex; align-items: baseline; gap: 10px; }
.sage-desktop .partition-count { font-size: 15px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .partition-filter-count { margin-left: 4px; font-size: 11px; color: var(--sage-faint); }
.sage-desktop .partition-list .partition-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 14px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); }
.sage-desktop .partition-row-main { display: grid; gap: 3px; min-width: 0; }
.sage-desktop .partition-row-main strong { font-size: 14px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .partition-row-main small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .partition-row-note { color: var(--sage-faint); font-size: 12px; }
.sage-desktop .partition-groups { display: grid; gap: 16px; }
.sage-desktop .partition-group-title { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .partition-group-count { font-size: 12px; font-weight: 500; color: var(--sage-muted); }
.sage-desktop .matter-partition-links { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sage-desktop .matter-row { display: flex; align-items: center; gap: 8px; }
.sage-desktop .shell-topline { display: flex; justify-content: flex-end; padding: 10px 0 0; }
.sage-desktop .usage-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.sage-desktop .usage-card { display: flex; flex-direction: column; gap: 8px; padding: var(--sage-density-card-padding); border: 1px solid var(--sage-border); border-radius: var(--sage-radius); background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .usage-card h2 { margin: 0; font-size: 16px; font-weight: 600; }
.sage-desktop .usage-figure { margin: 0; font-size: 14px; color: var(--sage-muted); }
.sage-desktop .usage-figure strong { font-size: 26px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .usage-bar { height: 6px; border-radius: 999px; background: var(--sage-overlay); overflow: hidden; }
.sage-desktop .usage-bar span { display: block; height: 100%; background: var(--sage-brand); }
.sage-desktop .team-row { flex-wrap: wrap; }
.sage-desktop .team-members { flex-basis: 100%; margin: 6px 0 0; }
.sage-desktop .team-members .matter-row { gap: 10px; }
.sage-desktop .team-create-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.sage-desktop .team-create-head h2 { margin: 0; }
.sage-desktop .team-create-form { display: grid; gap: 12px; margin-top: 12px; }
.sage-desktop .team-create-field { display: grid; gap: 6px; font-size: 13px; color: var(--sage-muted); }
.sage-desktop .team-create-field input { min-height: 38px; padding: 8px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .team-member-picker { display: grid; gap: 4px; max-height: 220px; overflow-y: auto; margin: 0; padding: 10px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; }
.sage-desktop .team-member-picker legend { padding: 0 6px; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .team-member-option { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--sage-ink); padding: 3px 0; }
.sage-desktop .team-create-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sage-desktop .wizard-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sage-desktop .partition-row[data-step-state="current"] { border-color: var(--sage-brand-border); }
/* Figma S047/S051/S052: 收件 › 消息渠道 — channel cards, add form, wake-policy line. */
.sage-desktop .inbox-channels { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); }
.sage-desktop .inbox-channels-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.sage-desktop .inbox-channels-header h2 { margin: 0; font-size: 15px; font-weight: 600; }
.sage-desktop .inbox-channels-header .page-note { margin: 4px 0 0; }
.sage-desktop .inbox-channel-list { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; }
.sage-desktop .inbox-channel-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border: 1px solid var(--sage-border-tertiary); border-radius: 8px; }
.sage-desktop .inbox-channel-main { display: grid; gap: 3px; min-width: 0; }
.sage-desktop .inbox-channel-main strong { font-size: 14px; color: var(--sage-ink); }
.sage-desktop .inbox-channel-main small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .inbox-channel-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.sage-desktop .inbox-channel-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; padding: 12px; border: 1px dashed var(--sage-border-tertiary); border-radius: 8px; }
.sage-desktop .inbox-field { display: grid; gap: 4px; font-size: 12px; color: var(--sage-muted); }
.sage-desktop .inbox-field input, .sage-desktop .inbox-field select { min-height: 34px; padding: 6px 10px; border: 1px solid var(--sage-border-tertiary); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; }
.sage-desktop .inbox-channel-form-actions { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; }
.sage-desktop .inbox-channel-form .page-note { grid-column: 1 / -1; margin: 0; }
/* Figma S064/S066: 用量与账单 › 本地用量估算 — records table, price book, period picker. */
.sage-desktop .billing-estimate { gap: 12px; }
.sage-desktop .billing-estimate-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sage-desktop .billing-estimate-header h2 { margin: 0; }
.sage-desktop .billing-estimate-header .page-note { margin: 4px 0 0; }
.sage-desktop .billing-estimate-actions { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; }
.sage-desktop .billing-period-field { min-width: 140px; }
.sage-desktop .billing-records-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.sage-desktop .billing-records-table th { text-align: left; font-size: 12px; font-weight: 500; color: var(--sage-faint); padding: 6px 8px; border-bottom: 1px solid var(--sage-border-tertiary); }
.sage-desktop .billing-records-table td { padding: 8px; border-bottom: 1px solid var(--sage-border-tertiary); color: var(--sage-ink); vertical-align: top; }
.sage-desktop .billing-record-details summary { cursor: pointer; color: var(--sage-brand); font-size: 12px; }
.sage-desktop .billing-record-details table { margin-top: 8px; width: 100%; border-collapse: collapse; font-size: 12px; }
.sage-desktop .billing-record-details th { text-align: left; font-weight: 500; color: var(--sage-faint); padding: 4px 8px; }
.sage-desktop .billing-record-details td { padding: 4px 8px; color: var(--sage-muted); }
.sage-desktop .billing-price-book { display: grid; gap: 8px; padding-top: 10px; border-top: 1px solid var(--sage-border-tertiary); }
.sage-desktop .billing-price-book h3 { margin: 0; font-size: 13px; font-weight: 600; }
.sage-desktop .billing-price-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
.sage-desktop .billing-price-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sage-desktop .billing-price-actions .page-note { margin: 0; }
.sage-desktop .delivery-card { display: flex; flex-direction: column; gap: 6px; }
.sage-desktop .delivery-card h3 { margin: 0; font-size: 13px; font-weight: 600; }
.sage-desktop .style-matrix { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
.sage-desktop .style-matrix h3 { margin: 0; font-size: 13px; font-weight: 600; }
.sage-desktop .style-matrix-list { margin: 0; padding-left: 18px; font-size: 12px; color: var(--sage-muted); display: grid; gap: 4px; }
/* ADR-0438 D9 / frames 99-104: the prototype pins two breakpoints, and they are not the values this
   sheet already had (1279/950/700). 1100 collapses the right rail into a drawer; 860 collapses the
   sidebar into an icon rail. Both are additive: the older widths keep their own rules. */
@media (max-width: 1100px) {
  .sage-desktop .session-layout.preview-open { padding-right: 0; }
  .sage-desktop .partition-page, .sage-desktop .welcome-content.partition-page { width: calc(100% - 32px); }
  /* Frame 99-101: the rail leaves the layout and becomes a floating drawer over the surface. */
  .sage-desktop .artifact-rail { position: fixed; top: 9px; right: 8px; bottom: 8px; z-index: 30; width: min(320px, calc(100vw - 16px)); border: 1px solid var(--sage-border); border-radius: 13px; background: var(--sage-canvas); box-shadow: var(--sage-shadow); }
}
@media (max-width: 860px) {
  .sage-desktop .product-sidebar { width: 52px; }
  .sage-desktop .product-sidebar .sidebar-content { padding: 0 4px 12px; }
  .sage-desktop .product-sidebar .sidebar-row { justify-content: center; font-size: 0; gap: 0; }
  .sage-desktop .product-sidebar .sidebar-row svg { margin: 0 auto; }
  .sage-desktop .product-sidebar .sidebar-badge { display: none; }
  .sage-desktop .product-sidebar .sg-brand-row { display: none; }
  /* Frame 102: ⌘\ widens the icon rail back to the full 256px without leaving the page. The
     workspace tree is bulk content — the rail keeps navigation icons only. */
  .sage-desktop .product-sidebar .sidebar-tree-group, .sage-desktop .product-sidebar .sidebar-tree-section { display: none; }
  .sage-desktop .product-sidebar.mobile-expanded { width: 256px; box-shadow: var(--sage-shadow); }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-row { justify-content: flex-start; font-size: 14px; gap: 12px; }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-row svg { margin: 0; }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-badge { display: inline; }
  .sage-desktop .product-sidebar.mobile-expanded .sg-brand-row { display: flex; }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-tree-group { display: block; }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-tree-section { display: flex; }
}

/* Frame 13: the rail tab bar selects one section; the author display rule would otherwise win
   over the UA [hidden] rule and keep every section painted. */
.sage-desktop .artifact-rail-tabs { flex-wrap: wrap; }
.sage-desktop .artifact-rail-tabs [role="tab"] { min-height: 28px; padding: 3px 10px; }
.sage-desktop .rail-section[hidden] { display: none; }

/* Frames 47-49: Inbox view switch plus sub-filters; 看板 renders the same rows as a card grid. */
.sage-desktop .partition-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sage-desktop .partition-board { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
.sage-desktop .partition-board .partition-row { flex-direction: column; align-items: stretch; }

/* Frame 20: 全部任务 sits in the 工作区 group header next to 新建工作区. */
.sage-desktop .sidebar-label-actions { display: inline-flex; align-items: center; gap: 2px; }
.sage-desktop .sidebar-label-link { padding: 2px 6px; border-radius: 6px; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .sidebar-label-link:hover { color: var(--sage-ink); background: var(--sage-bubble); }

/* Frame 03: the home view is a reading column, not a full-bleed dashboard. The 760px cap is
   scoped to the home root (.sg-home) so 搜索 and the partition pages that share
   .welcome-content keep their own widths. */
#sage-trial-banner { display: none; height: 0; padding: 0; border: 0; overflow: hidden; }
body:has(#sage-trial-banner) .sage-desktop.product-window { padding-top: 0; }
.sage-desktop .home-page > .desktop-read { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; pointer-events: none; }
.sage-desktop .home-page:has(.welcome-content.sg-home) { height: 100dvh; max-height: 100dvh; overflow: hidden; justify-content: center; gap: 12px; padding: 36px 0 18px; box-sizing: border-box; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .shell-topline { position: absolute; top: 8px; right: 16px; z-index: 5; padding: 0; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .home-top { position: absolute; top: 4px; right: 56px; z-index: 4; height: 40px; padding: 0; border-bottom: 0; }
.sage-desktop .welcome-content.sg-home { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .welcome-content.sg-home .welcome-heading { margin-bottom: 2px; gap: 3px; }
.sage-desktop .welcome-content.sg-home .tree-stamp { width: 32px; }
.sage-desktop .welcome-content.sg-home .workspace-chips { margin: 0; gap: 6px; align-items: center; }
.sage-desktop .welcome-content.sg-home .workspace-chip { padding: 3px 10px; font-size: 11px; }
.sage-desktop .home-page .home-composer { max-width: 760px; margin: 0 auto; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .composer { padding: 10px 14px 8px; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .composer-toolbar { margin-top: 4px; min-height: 37px; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .composer-local-note { margin-top: 2px; padding-top: 4px; font-size: 11px; line-height: 1.3; }
.sage-desktop .home-page:has(.welcome-content.sg-home) .home-composer > p { margin: 4px 0 0; font-size: 11px; }
.sage-desktop .sg-kickoff-card { margin: 12px 0; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: 12px; background: var(--sage-surface); display: grid; gap: 8px; }
.sage-desktop .sg-kickoff-card h2 { margin: 0; font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-kickoff-goal { margin: 0; font-size: 14px; line-height: 22px; color: var(--sage-ink); white-space: pre-wrap; }
.sage-desktop .sg-kickoff-actions { display: flex; justify-content: flex-end; gap: 8px; }
.sage-desktop .sg-kickoff-plan { display: grid; gap: 6px; max-height: 260px; overflow-y: auto; }
.sage-desktop .sg-kickoff-plan-row { display: grid; grid-template-columns: 64px 1fr; gap: 8px; font-size: 13px; line-height: 20px; }
.sage-desktop .sg-kickoff-plan-label { color: var(--sage-muted); }
.sage-desktop .sg-kickoff-plan-value { color: var(--sage-ink); white-space: pre-wrap; }
.sage-desktop .sg-credential-guide { margin: 12px 0; padding: 14px 16px; border: 1px solid var(--sage-border); border-radius: 12px; background: var(--sage-surface); display: grid; gap: 8px; }
.sage-desktop .sg-credential-guide h2 { margin: 0; font-size: 14px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .sg-credential-guide-actions { display: flex; justify-content: flex-end; gap: 8px; }
.sage-desktop .home-hero-title { margin: 0; font-size: 22px; line-height: 28px; font-weight: 600; letter-spacing: -0.01em; color: var(--sage-ink); }
.sage-desktop .welcome-suggestions { margin-top: 2px; }
.sage-desktop .welcome-suggestions-title { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--sage-muted); }
.sage-desktop .suggestion-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.sage-desktop .suggestion-card { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); color: var(--sage-ink); text-align: left; transition: border-color var(--sage-motion), background var(--sage-motion), transform var(--sage-motion); }
.sage-desktop .suggestion-card:hover:not(:disabled) { border-color: var(--sage-border-tertiary); background: var(--sage-bubble); }
.sage-desktop .suggestion-card:active:not(:disabled) { transform: scale(0.99); background: var(--sage-overlay); }
.sage-desktop .suggestion-card:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .suggestion-icon { display: grid; place-items: center; width: 24px; height: 24px; flex-shrink: 0; border-radius: 7px; background: var(--sage-overlay); color: var(--sage-brand); }
.sage-desktop .suggestion-copy { display: grid; gap: 1px; min-width: 0; }
.sage-desktop .suggestion-copy strong { font-size: 12px; font-weight: 600; }
.sage-desktop .suggestion-copy small { font-size: 11px; line-height: 14px; color: var(--sage-muted); }
.sage-desktop .welcome-content.sg-home .sg-avatar--48 { width: 32px; height: 32px; }
.sage-desktop .home-in-progress { margin-top: 14px; }
.sage-desktop .home-in-progress-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
.sage-desktop .home-in-progress-head h2 { margin: 0; font-size: 12px; font-weight: 600; color: var(--sage-muted); }
.sage-desktop .home-in-progress-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.sage-desktop .home-in-progress-row { display: grid; gap: 2px; width: 100%; padding: 8px 12px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); color: var(--sage-ink); text-align: left; }
.sage-desktop .home-in-progress-row:hover:not(:disabled) { border-color: var(--sage-border-tertiary); background: var(--sage-bubble); }
.sage-desktop .home-in-progress-row:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .home-in-progress-row strong { font-size: 12px; font-weight: 600; }
.sage-desktop .home-in-progress-row .page-note { font-size: 11px; }

/* Sidebar: Figma final (S003/S027) — 256px rail, 34px nav rows r6, 36px 新任务 card r10. */
.sage-desktop .product-sidebar .sidebar-top { height: 42px; padding: 14px 12px 0; }
.sage-desktop .product-sidebar .sg-brand-row { padding: 18px 8px 16px; position: sticky; top: 0; z-index: 2; background: var(--sage-sidebar); }
.sage-desktop .product-sidebar .sidebar-row { min-height: 34px; padding: 0 10px; gap: 10px; font-size: 14px; font-weight: 400; color: var(--sage-muted); margin-bottom: 2px; border-radius: 6px; }
.sage-desktop .product-sidebar .sidebar-row.new-task { background: var(--sage-surface); border: 1px solid var(--sage-border); min-height: 36px; border-radius: 10px; font-weight: 500; color: var(--sage-ink); margin-bottom: 10px; }
.sage-desktop .product-sidebar .workspace-row { min-height: 30px; padding: 0 10px; gap: 8px; font-size: 13px; font-weight: 500; color: var(--sage-ink); }
.sage-desktop .product-sidebar .sidebar-divider { margin: 6px 2px; }
.sage-desktop .product-sidebar .sidebar-label { margin: 10px 4px 2px 12px; font-weight: 500; letter-spacing: 0.02em; color: var(--sage-muted); }
.sage-desktop .product-sidebar .sidebar-bottom { padding-top: 10px; position: sticky; bottom: 0; z-index: 2; background: var(--sage-sidebar); }
.sage-desktop .product-sidebar .account-row { min-height: 44px; padding: 0 8px; }
.sage-desktop .sidebar-kbd { margin-left: auto; padding: 0; border: 0; background: none; color: var(--sage-faint); font-family: inherit; font-size: 11px; font-weight: 400; letter-spacing: 0.02em; line-height: 16px; }
/* 新任务 is a primary action card, not a permanently highlighted row: it keeps the surface card
   in every state. Hover stays explicit because the shared .sidebar-row:hover is lighter. */
.sage-desktop .sidebar-row.new-task:hover { background: var(--sage-bubble); }

/* Frame 13: two equal tabs. The artifacts count rides a pseudo-element so the tab's text
   stays exactly 产出 for the pinned rail contract. */
.sage-desktop .artifact-rail-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; width: 100%; }
.sage-desktop .artifact-rail-tabs [role="tab"] { display: flex; align-items: center; justify-content: center; }
.sage-desktop .artifact-rail-tabs [role="tab"][data-count]::after { content: attr(data-count); margin-left: 6px; padding: 0 6px; border-radius: 999px; background: var(--sage-overlay); color: var(--sage-muted); font-size: 11px; font-weight: 600; }
.sage-desktop .rail-empty { padding: 12px; border: 1px dashed var(--sage-border-tertiary); border-radius: 8px; text-align: center; }

/* Settings nav: sticky + independently scrollable so clicking a lower nav item never scrolls
   the right-hand pane out of the viewport. */
.sage-desktop .settings-nav { position: sticky; top: 16px; max-height: calc(100dvh - 48px); overflow-y: auto; }

@media (max-width: 860px) {
  /* The 52px icon rail has no room for a shortcut hint; the row title carries the tooltip. */
  .sage-desktop .product-sidebar .sidebar-kbd { display: none; }
  .sage-desktop .product-sidebar.mobile-expanded .sidebar-kbd { display: inline-block; }
}
@media (max-width: 700px) {
  .sage-desktop .suggestion-grid { grid-template-columns: minmax(0, 1fr); }
  .sage-desktop .home-hero-title { font-size: 22px; line-height: 30px; }
}

/* R4: 全部任务 is the table view over the same matterList projection. The page shell, header,
   filters and empty card reuse the partition-page vocabulary; only the table and its count chips
   are new, so the flat list and the three partition views cannot drift apart visually. */
.sage-desktop .all-tasks-filters [role="tab"] { display: inline-flex; align-items: center; gap: 6px; }
.sage-desktop .all-tasks-filter-count { min-width: 18px; padding: 0 6px; border-radius: 999px; background: var(--sage-overlay); color: var(--sage-muted); font-size: 11px; font-weight: 600; text-align: center; }
.sage-desktop .all-tasks-table { width: 100%; border: 1px solid var(--sage-border); border-radius: 10px; border-collapse: separate; border-spacing: 0; overflow: hidden; background: var(--sage-surface); }
.sage-desktop .all-tasks-table th, .sage-desktop .all-tasks-table td { padding: 10px 14px; text-align: start; font-size: 13px; border-bottom: 1px solid var(--sage-divider-hairline); }
.sage-desktop .all-tasks-table th { background: var(--sage-raised); color: var(--sage-muted); font-size: 12px; font-weight: 600; }
.sage-desktop .all-tasks-table tbody tr:last-child td { border-bottom: 0; }
.sage-desktop .all-tasks-table tr[data-openable="true"] { cursor: pointer; }
.sage-desktop .all-tasks-table tr[data-openable="true"]:hover { background: var(--sage-bubble); }
.sage-desktop .all-tasks-table tr[data-openable="true"]:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: -2px; }
.sage-desktop .all-tasks-cell-task { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sage-desktop .all-tasks-cell-task strong { font-weight: 600; overflow-wrap: anywhere; }
.sage-desktop .all-tasks-cell-note, .sage-desktop .all-tasks-workspace-unlinked { color: var(--sage-faint); font-size: 12px; }
.sage-desktop .all-tasks-footer { display: flex; align-items: center; gap: 8px; }

/* R5 / frame 08: each candidate row carries two verdict actions; the return form spans the row. */
.sage-desktop .delivery-candidate { flex-wrap: wrap; }
.sage-desktop .delivery-candidate-name { min-width: 0; overflow-wrap: anywhere; }
.sage-desktop .delivery-card-actions { display: flex; align-items: center; gap: 4px; margin-left: auto; }
.sage-desktop .delivery-card-actions .text-button { min-height: 28px; padding: 3px 8px; font-size: 12px; }
.sage-desktop .delivery-card-reason { flex-basis: 100%; display: grid; gap: 4px; margin-top: 4px; }
.sage-desktop .delivery-card-reason textarea { width: 100%; min-height: 48px; padding: 6px 8px; border: 1px solid var(--sage-border); border-radius: 6px; background: var(--sage-surface); color: var(--sage-ink); font: inherit; font-size: 12px; resize: vertical; box-sizing: border-box; }
.sage-desktop .delivery-card-reason .text-button { justify-self: start; min-height: 28px; padding: 3px 10px; font-size: 12px; }

/* R8: the knowledge row is the open control. Its own action buttons sit outside the open button
   so neither click opens the detail; the open button carries the keyboard path. */
.sage-desktop .knowledge-base-row { cursor: pointer; }
.sage-desktop .knowledge-base-row:hover, .sage-desktop .knowledge-base-row:focus-within { border-color: var(--sage-border-tertiary); }
.sage-desktop .knowledge-base-open { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
.sage-desktop .knowledge-base-open:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 2px; }
.sage-desktop .knowledge-bases[data-layout="列表"] .knowledge-base-open { flex-direction: row; align-items: center; gap: 12px; width: auto; }
.sage-desktop .knowledge-detail { display: flex; flex-direction: column; gap: 12px; }
.sage-desktop .knowledge-detail-head { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.sage-desktop .knowledge-detail-head h2 { margin: 0; font-size: 16px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .knowledge-entries { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .knowledge-entry { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border: 1px solid var(--sage-border); border-radius: 10px; background: var(--sage-surface); }
.sage-desktop .knowledge-entry-title { font-size: 14px; font-weight: 600; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .knowledge-entry-summary { margin: 0; font-size: 13px; color: var(--sage-muted); overflow-wrap: anywhere; }

/* R11: the automation run ledger. Rows reuse .matter-row and .usage-card; only the badge that
   carries the timer fact and the outcome word need their own rule. */
.sage-desktop .automation-runs-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.sage-desktop .automation-runs-head h2 { margin: 0; font-size: 16px; font-weight: 600; }
.sage-desktop .automation-runs-head .control-item-badge[data-scheduler-state="stopped"] { color: var(--sage-warning); }
.sage-desktop .automation-definition-row { flex-wrap: wrap; align-items: flex-start; }
.sage-desktop .automation-definition-main { display: grid; gap: 2px; min-width: 0; }
.sage-desktop .automation-definition-main small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .automation-definition-actions { display: flex; align-items: center; gap: 4px; margin-left: auto; flex-wrap: wrap; }
.sage-desktop .automation-definition-reason { flex-basis: 100%; margin: 0; font-size: 12px; color: var(--sage-warning); }
.sage-desktop .automation-run-row { flex-wrap: wrap; align-items: baseline; }
.sage-desktop .automation-run-row time { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .automation-run-definition { font-size: 12px; color: var(--sage-ink); overflow-wrap: anywhere; }
.sage-desktop .automation-run-outcome { font-size: 13px; font-weight: 600; }
.sage-desktop .automation-run-outcome[data-outcome="succeeded"] { color: var(--sage-success); }
.sage-desktop .automation-run-outcome[data-outcome="failed"] { color: var(--sage-danger); }
.sage-desktop .automation-run-outcome[data-outcome="skipped"] { color: var(--sage-warning); }
.sage-desktop .automation-run-reason { font-size: 12px; color: var(--sage-muted); }

/* R10: 未读行只用一条边色区分；行内结构与其余分区页共用 partition-row 词汇。 */
.sage-desktop .partition-row[data-notification-read="false"] { border-color: var(--sage-brand-border); }

/* R12: 诊断包导出是一个按钮加一份结果清单，清单行复用 partition-row；只有容器是新规则。 */
.sage-desktop .diagnostics-export { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.sage-desktop .diagnostics-export h2 { margin: 0; font-size: 16px; font-weight: 600; }

/* ADR-0444: the parameter field (Blender's number-field semantics). Kept here rather than in
   styles.ts, which is against the 800-line cap. cursor: none during a drag is what makes the
   scrub feel unbounded — the value keeps moving while the pointer stops at the screen edge. */
.sage-desktop .parameter-field { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border: 1px solid var(--sage-border); border-radius: 8px; background: var(--sage-surface); cursor: ew-resize; user-select: none; touch-action: none; }
.sage-desktop .parameter-field:focus-visible { outline: 2px solid var(--sage-focus); outline-offset: 1px; }
.sage-desktop .parameter-field[aria-disabled="true"] { cursor: default; opacity: .6; }
.sage-desktop .parameter-field[data-dragging="true"] { cursor: none; border-color: var(--sage-brand); }
.sage-desktop .parameter-field-label { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .parameter-field-value { font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--sage-ink); }
.sage-desktop .parameter-field-value[data-empty="true"] { color: var(--sage-faint); font-weight: 500; }
.sage-desktop .parameter-field-input { font: inherit; font-size: 15px; font-variant-numeric: tabular-nums; padding: 2px 4px; border: 1px solid var(--sage-brand); border-radius: 4px; background: var(--sage-canvas); color: var(--sage-ink); }
.sage-desktop .parameter-field-error { font-size: 11px; color: var(--sage-danger); }
.sage-desktop .parameter-field-note { font-size: 11px; color: var(--sage-faint); }

/* ADR-0445: the search page's navigation channel. It sits above the data results when the query
   can name a page, so ⌘K + typing reaches a destination without waiting for a main-process read. */
.sage-desktop .search-pages { display: flex; flex-direction: column; gap: 4px; margin: 8px 0; }
.sage-desktop .search-pages ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.sage-desktop .search-page-hit { display: flex; align-items: baseline; gap: 8px; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
.sage-desktop .search-page-hit:hover { background: var(--sage-raised); }
.sage-desktop .search-page-hit[aria-selected="true"] { background: var(--sage-bubble); outline: 1px solid var(--sage-brand-border); }
.sage-desktop .search-pages-empty { margin: 0; font-size: 12px; color: var(--sage-faint); }

/* ADR-0447: the usage alert. It sits inside the threshold card and must read as a statement about
   the reading, not as a decoration on the field, so it gets a left rule and no shadow. */
.sage-desktop .usage-alert { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 0; padding: 6px 10px; border-left: 3px solid var(--sage-danger); border-radius: 4px; background: var(--sage-raised); }
.sage-desktop .usage-alert-line { margin: 0; font-size: 12px; color: var(--sage-ink); }

/* S001 登录 (663:2): a centered card on the canvas — no sidebar, matching the locked frame. */
.sage-desktop.login-page, .login-page { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--sage-canvas); z-index: 40; }
.sage-desktop .login-card, .login-card { display: flex; flex-direction: column; align-items: center; gap: 14px; width: min(420px, calc(100vw - 48px)); padding: 40px 36px; border: 1px solid var(--sage-border-tertiary); border-radius: 16px; background: var(--sage-surface); box-shadow: var(--sage-shadow); text-align: center; }
.sage-desktop .login-mark { opacity: 0.9; }
.sage-desktop .login-title { margin: 0; font-size: 24px; font-weight: 700; color: var(--sage-ink); }
.sage-desktop .login-tagline { margin: 0; font-size: 14px; color: var(--sage-muted); }
.sage-desktop .login-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 40px; border: 0; border-radius: 8px; background: var(--sage-action); color: var(--sage-action-text); font-size: 14px; font-weight: 600; cursor: pointer; }
.sage-desktop .login-primary:hover:not(:disabled) { background: var(--sage-action-hover); }
.sage-desktop .login-primary:disabled { background: var(--sage-disabled); color: var(--sage-disabled-text); cursor: default; }
.sage-desktop .login-hint { margin: 0; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .login-note { margin: 0; font-size: 12px; color: var(--sage-warning); }
.sage-desktop .login-terms { margin: 0; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .login-trial { border: 0; background: none; padding: 4px; font-size: 13px; color: var(--sage-brand); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.sage-desktop .login-trial:hover { color: var(--sage-brand-action); }

/* S002 首次引导 (664:2): same centered-card shell; step 2 is the designed pick screen. */
.onboarding-page { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: var(--sage-canvas); z-index: 40; }
.sage-desktop .onboarding-card, .onboarding-card { display: flex; flex-direction: column; gap: 18px; width: min(640px, calc(100vw - 48px)); max-height: calc(100vh - 48px); overflow-y: auto; padding: 36px 40px; border: 1px solid var(--sage-border-tertiary); border-radius: 16px; background: var(--sage-surface); box-shadow: var(--sage-shadow); }
.sage-desktop .onboarding-progress { margin: 0; font-size: 12px; color: var(--sage-faint); }
.sage-desktop .onboarding-title { margin: 0; font-size: 22px; font-weight: 700; color: var(--sage-ink); }
.sage-desktop .onboarding-lede { margin: 0; font-size: 13px; line-height: 1.6; color: var(--sage-muted); }
.sage-desktop .onboarding-groups { display: flex; flex-direction: column; gap: 14px; }
.sage-desktop .onboarding-group { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 8px; }
.sage-desktop .onboarding-group legend { padding: 0; margin-bottom: 2px; font-size: 13px; font-weight: 600; color: var(--sage-ink); }
.sage-desktop .onboarding-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.sage-desktop .onboarding-chip { min-height: 32px; padding: 5px 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 999px; background: var(--sage-surface); color: var(--sage-ink); font-size: 13px; cursor: pointer; }
.sage-desktop .onboarding-chip:hover { border-color: var(--sage-brand-border); }
.sage-desktop .onboarding-chip.is-selected { border-color: var(--sage-brand); background: var(--sage-bubble); color: var(--sage-brand-action); font-weight: 600; }
.sage-desktop .onboarding-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sage-desktop .onboarding-actions-right { display: flex; align-items: center; gap: 10px; margin-left: auto; }
.sage-desktop .onboarding-themes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.sage-desktop .onboarding-theme { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: 14px; border: 1px solid var(--sage-border-tertiary); border-radius: 10px; background: var(--sage-surface); cursor: pointer; text-align: left; }
.sage-desktop .onboarding-theme:hover { border-color: var(--sage-brand-border); }
.sage-desktop .onboarding-theme.is-selected { border-color: var(--sage-brand); background: var(--sage-bubble); }
.sage-desktop .onboarding-theme strong { font-size: 14px; color: var(--sage-ink); }
.sage-desktop .onboarding-theme small { font-size: 12px; color: var(--sage-muted); }
.sage-desktop .onboarding-theme-swatch { width: 100%; height: 56px; border-radius: 6px; border: 1px solid var(--sage-border-tertiary); }
.sage-desktop .onboarding-theme-swatch[data-theme="light"] { background: var(--sage-surface); }
.sage-desktop .onboarding-theme-swatch[data-theme="dark"] { background: var(--sage-ink); }
.sage-desktop .onboarding-theme-swatch[data-theme="system"] { background: linear-gradient(90deg, var(--sage-surface) 0%, var(--sage-surface) 49%, var(--sage-ink) 51%, var(--sage-ink) 100%); }
.sage-desktop .onboarding-status { margin: 0; font-size: 12px; color: var(--sage-warning); }

`
