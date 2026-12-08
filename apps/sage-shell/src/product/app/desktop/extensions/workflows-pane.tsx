/** 扩展管理 › 工作流: the official Sage Store workflows (PRD 6.2, App 设计规范 v1.3 §8). Cards and
 *  the edge drawer read the live catalog through `/.sage/store`; the descriptive copy comes from
 *  the website mirror in store-workflow-catalog.ts. Failure placement follows PRD 6.2: an act on
 *  a card fails into a bottom-right toast naming the workflow, an act inside the drawer fails
 *  inline under its button, and a failed read is a StatePanel with 重试, never an empty grid. */
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { Button, IconButton } from '../ui/button.js'
import type { DesktopCopyCatalog } from '../ui/copy-catalog-en.js'
import { Modal } from '../ui/dialog.js'
import { useDesktopCopy, useDesktopLocale } from '../ui/i18n.js'
import { Icon } from '../ui/icons.js'
import { StatePanel } from '../ui/state-panel.js'
import {
  isStoreSignInCode, refreshStoreCatalog, signupStoreWorkflow, useStoreCatalog,
  type StoreSignupOutcome, type StoreWorkflowView,
} from './store-catalog-client.js'
import { STORE_CONNECT_PROMPT, STORE_WORKFLOW_COPY, type StoreWorkflowCopy } from './store-workflow-catalog.js'

export { refreshStoreCatalog } from './store-catalog-client.js'

type Copy = DesktopCopyCatalog['storeWorkflows']
type Lang = 'zh' | 'en'

export const WORKFLOWS_TAB_ID = 'extensions-management-tab-工作流'

/** What 免费试用 / 使用 hands to the caller that starts the task. `draft` leads with a
 *  `[/workflow:<slug>]` marker so the session can tell a Store run from free text. */
export interface StoreWorkflowUse {
  readonly slug: string
  readonly name: string
  readonly trial: boolean
  readonly draft: string
  readonly notice: string
}

interface Toast {
  readonly tone: 'info' | 'danger'
  readonly text: string
  readonly retry?: () => void
}

const TOAST_MS = 3000
const COPIED_MS = 2000

const fill = (template: string, name: string): string => template.replace('{name}', name)

function workflowText(row: StoreWorkflowView, lang: Lang): StoreWorkflowCopy | undefined {
  return STORE_WORKFLOW_COPY[row.slug]?.[lang]
}

function workflowName(row: StoreWorkflowView, lang: Lang): string {
  const fromApi = lang === 'en' ? row.nameEn : row.nameZh
  return fromApi !== '' ? fromApi : workflowText(row, lang)?.name ?? row.slug
}

const isListed = (row: StoreWorkflowView): boolean => row.status === 'listed'
const canRun = (row: StoreWorkflowView): boolean => isListed(row) && row.runnable
const trialOpen = (row: StoreWorkflowView): boolean => row.trialAvailable !== false

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = value
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    let copied = false
    try { copied = document.execCommand('copy') } catch { copied = false }
    area.remove()
    return copied
  }
}

function signupError(outcome: Extract<StoreSignupOutcome, { ok: false }>, copy: Copy): string {
  if (outcome.code === 'RATE_LIMITED') return copy.signupRateLimited
  if (outcome.code === 'WORKFLOW_NOT_PREPARING') return copy.signupNotPreparing
  if (isStoreSignInCode(outcome.code)) return copy.signedOutTitle
  return copy.signupFailed
}

function StatusTag({ row, copy }: { readonly row: StoreWorkflowView, readonly copy: Copy }): ReactNode {
  if (row.status !== 'listed' && row.status !== 'preparing') return null
  const listed = row.status === 'listed'
  return <span className="store-tag" data-tone={listed ? 'success' : 'neutral'}>{listed ? copy.statusListed : copy.statusPreparing}</span>
}

/** The 工作流 tab button. It mounts with the page, so the count reads before the tab is opened. */
export function WorkflowsTab({ selected, onSelect }: { readonly selected: boolean, readonly onSelect: () => void }): ReactNode {
  const copy = useDesktopCopy().storeWorkflows
  const catalog = useStoreCatalog()
  useEffect(() => { void refreshStoreCatalog() }, [])
  return <button type="button" role="tab" aria-label={copy.tab} id={WORKFLOWS_TAB_ID} aria-controls="extensions-management-panel"
    aria-selected={selected} tabIndex={selected ? 0 : -1} className={selected ? 'active' : ''} onClick={onSelect}>
    {copy.tab}<span className="extensions-count">{catalog.kind === 'read' ? String(catalog.workflows.length) : '—'}</span>
  </button>
}

function StoreToastView({ toast, copy, onDismiss }: { readonly toast: Toast, readonly copy: Copy, readonly onDismiss: () => void }): ReactNode {
  useEffect(() => {
    if (toast.tone === 'danger') return
    const timer = setTimeout(onDismiss, TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast, onDismiss])
  return <div className="store-toast" data-tone={toast.tone} role={toast.tone === 'danger' ? 'alert' : 'status'}>
    <span>{toast.text}</span>
    {toast.retry === undefined ? null : <button type="button" className="text-button" onClick={() => { onDismiss(); toast.retry?.() }}>{copy.retry}</button>}
    <IconButton icon="close" label={copy.dismiss} onClick={onDismiss} />
  </div>
}

function WorkflowCard({ row, lang, copy, selected, busy, onOpen, onUse, onSignup }: {
  readonly row: StoreWorkflowView
  readonly lang: Lang
  readonly copy: Copy
  readonly selected: boolean
  readonly busy: boolean
  readonly onOpen: () => void
  readonly onUse?: () => void
  readonly onSignup: () => void
}): ReactNode {
  const name = workflowName(row, lang)
  const intro = workflowText(row, lang)?.intro ?? ''
  const action = canRun(row)
    ? (onUse === undefined ? null : <Button variant="secondary" onClick={onUse}>{trialOpen(row) ? copy.trial : copy.use}</Button>)
    : row.status !== 'preparing' ? null
      : row.signup !== null
        ? <Button variant="secondary" icon="check" disabled>{copy.signedUp}</Button>
        : <Button variant="secondary" busy={busy} onClick={onSignup}>{copy.signup}</Button>
  return <article className="market-snapshot-card extension-card store-workflow-card" data-workflow={row.slug}
    {...(selected ? { 'data-selected': 'true' } : {})}>
    <header className="store-card-head">
      <span className="store-icon-tile" aria-hidden="true"><Icon name="bolt" size={18} /></span>
      <div className="store-card-title">
        <strong title={name}>{name}</strong>
        <StatusTag row={row} copy={copy} />
      </div>
    </header>
    {intro === '' ? null : <p className="extension-card-desc" title={intro}>{intro}</p>}
    <div className="market-card-actions">
      <button type="button" className="text-button" aria-label={fill(copy.viewDetailFor, name)} onClick={onOpen}>{copy.viewDetail}</button>
      {action}
    </div>
  </article>
}

function DetailSections({ text }: { readonly text: StoreWorkflowCopy }): ReactNode {
  return <div className="store-drawer-sections">
    {text.sections.map((section) => <section key={section.title} className="store-drawer-section">
      <h3>{section.title}</h3>
      {section.rows.length === 0 ? null
        : <dl className="store-drawer-kv">{section.rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {section.items.length === 0 ? null : <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>}
      {section.paras.map((para) => <p key={para}>{para}</p>)}
    </section>)}
  </div>
}

function WorkflowDrawer({ row, lang, copy, account, productUpdates, onClose, onUse, onToast }: {
  readonly row: StoreWorkflowView
  readonly lang: Lang
  readonly copy: Copy
  readonly account: string | null
  readonly productUpdates: boolean | null
  readonly onClose: () => void
  readonly onUse?: () => void
  readonly onToast: (toast: Toast) => void
}): ReactNode {
  const name = workflowName(row, lang)
  const text = workflowText(row, lang)
  const [expanded, setExpanded] = useState(false)
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])
  const signup = async () => {
    if (account === null) { setError(copy.signupNoAccount); return }
    setBusy(true)
    setError('')
    const outcome = await signupStoreWorkflow(account, row.slug, notify)
    setBusy(false)
    if (!outcome.ok) setError(signupError(outcome, copy))
  }
  const connect = async () => {
    setError('')
    if (await copyText(STORE_CONNECT_PROMPT[lang])) {
      setCopied(true)
      onToast({ tone: 'info', text: copy.copiedToast })
    } else {
      setError(copy.copyFailed)
    }
  }
  return <Modal label={name} className="store-drawer" backdropClassName="store-drawer-backdrop" onClose={onClose} initialFocus=".store-drawer-close">
    <header className="store-drawer-head">
      <span className="store-icon-tile" aria-hidden="true"><Icon name="bolt" size={18} /></span>
      <div className="store-drawer-title">
        <h2>{name}</h2>
        <StatusTag row={row} copy={copy} />
      </div>
      <IconButton icon="close" label={copy.close} className="store-drawer-close" onClick={onClose} />
    </header>
    {text === undefined ? null : <p className="store-drawer-lead">{text.lead}</p>}
    {text === undefined ? null : <div className="store-price-box">
      <b>{text.price}</b><span>{` · ${copy.placeholderPrice}`}</span>
      {canRun(row) && trialOpen(row) && text.trial !== null
        ? <div className="store-price-trial"><span>{text.trial[0]}</span><b>{text.trial[1]}</b></div>
        : null}
    </div>}
    {canRun(row)
      ? <div className="store-drawer-actions">
        <p className="store-drawer-note">{copy.listedNote}</p>
        {onUse === undefined ? null : <Button variant="primary" onClick={onUse}>{trialOpen(row) ? copy.trial : copy.use}</Button>}
        <Button variant="secondary" icon={copied ? 'check' : 'copy'} onClick={() => { void connect() }}>{copied ? copy.copied : copy.connect}</Button>
        <p className="store-drawer-hint">{copy.connectHint}</p>
        {error === '' ? null : <p className="store-inline-error" role="alert">{error}</p>}
      </div>
      : row.status === 'preparing'
        ? <div className="store-drawer-actions">
          <p className="store-drawer-note">{copy.preparingNote}</p>
          {row.signup !== null
            ? <>
              <Button variant="secondary" icon="check" disabled>{copy.signedUp}</Button>
              <p className="store-drawer-hint" role="status">{row.signup.notify && productUpdates !== false ? copy.signupDoneNotify : copy.signupDone}</p>
            </>
            : <>
              <label className="store-notify">
                <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.currentTarget.checked)} />
                <span>{copy.notifyLabel}<small>{copy.notifyHint}</small></span>
              </label>
              {productUpdates === false ? <p className="store-drawer-hint">{copy.updatesOff}</p> : null}
              <Button variant="primary" busy={busy} onClick={() => { void signup() }}>{copy.signup}</Button>
              {error === '' ? null : <p className="store-inline-error" role="alert">{error}</p>}
            </>}
        </div>
        : null}
    {text === undefined || text.sections.length === 0 ? null : <>
      <button type="button" className="text-button store-drawer-more" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        {expanded ? copy.lessDetail : copy.moreDetail}
      </button>
      {expanded ? <DetailSections text={text} /> : null}
    </>}
  </Modal>
}

export function WorkflowsPane({ query, onUseWorkflow }: { readonly query: string, readonly onUseWorkflow?: (use: StoreWorkflowUse) => void }): ReactNode {
  const copy = useDesktopCopy().storeWorkflows
  const lang = useDesktopLocale()
  const catalog = useStoreCatalog()
  const [openSlug, setOpenSlug] = useState<string | null>(null)
  const [busySlug, setBusySlug] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const dismissToast = useCallback(() => setToast(null), [])
  const toastView = toast === null ? null : <StoreToastView toast={toast} copy={copy} onDismiss={dismissToast} />
  const copyPrompt = async () => {
    setToast(await copyText(STORE_CONNECT_PROMPT[lang])
      ? { tone: 'info', text: copy.copiedToast }
      : { tone: 'danger', text: copy.copyFailed, retry: () => { void copyPrompt() } })
  }
  if (catalog.kind === 'loading') return <p className="page-note" role="status">{copy.loading}</p>
  if (catalog.kind === 'signed-out') {
    return <>
      <StatePanel tone="empty" icon="user" title={copy.signedOutTitle} detail={copy.signedOutDetail} reason={catalog.code}
        secondary={{ label: copy.connectPromptAction, onClick: () => { void copyPrompt() } }} />
      {toastView}
    </>
  }
  if (catalog.kind === 'unavailable') {
    return <StatePanel tone="unavailable" icon="info" title={copy.unavailableTitle} detail={copy.unavailableDetail} reason={catalog.code}
      secondary={{ label: copy.retry, onClick: () => { void refreshStoreCatalog() } }} />
  }
  const { account, productUpdates } = catalog
  const use = (row: StoreWorkflowView) => onUseWorkflow === undefined ? undefined
    : () => {
      const name = workflowName(row, lang)
      setOpenSlug(null)
      onUseWorkflow({ slug: row.slug, name, trial: trialOpen(row), draft: `[/workflow:${row.slug}] ${fill(copy.useDraft, name)}`, notice: fill(copy.useNotice, name) })
    }
  const signupFromCard = async (row: StoreWorkflowView) => {
    const name = workflowName(row, lang)
    const retry = () => { void signupFromCard(row) }
    if (account === null) { setToast({ tone: 'danger', text: copy.signupNoAccount }); return }
    setBusySlug(row.slug)
    const outcome = await signupStoreWorkflow(account, row.slug, true)
    setBusySlug(null)
    setToast(outcome.ok
      ? { tone: 'info', text: outcome.notify && productUpdates !== false ? copy.signupDoneNotify : copy.signupDone }
      : { tone: 'danger', text: fill(copy.signupFailedFor, name), retry })
  }
  const needle = query.trim().toLowerCase()
  const visible = catalog.workflows.filter((row) => needle === ''
    || workflowName(row, lang).toLowerCase().includes(needle)
    || (workflowText(row, lang)?.intro ?? '').toLowerCase().includes(needle))
  const open = openSlug === null ? undefined : catalog.workflows.find((row) => row.slug === openSlug)
  const openUse = open === undefined ? undefined : use(open)
  return <>
    {catalog.workflows.length === 0
      ? <StatePanel tone="empty" icon="bolt" title={copy.emptyTitle} detail={copy.emptyDetail} />
      : visible.length === 0
        ? <p className="page-note" role="status">{copy.noMatch}</p>
        : <div className="market-snapshot-grid" role="region" aria-label={copy.tab}>
          {visible.map((row) => {
            const onUse = use(row)
            return <WorkflowCard key={row.slug} row={row} lang={lang} copy={copy} selected={row.slug === openSlug}
              busy={busySlug === row.slug} onOpen={() => setOpenSlug(row.slug)}
              {...(onUse === undefined ? {} : { onUse })} onSignup={() => { void signupFromCard(row) }} />
          })}
        </div>}
    {open === undefined ? null
      : <WorkflowDrawer key={open.slug} row={open} lang={lang} copy={copy} account={account} productUpdates={productUpdates}
        onClose={() => setOpenSlug(null)} onToast={setToast} {...(openUse === undefined ? {} : { onUse: openUse })} />}
    {toastView}
  </>
}
