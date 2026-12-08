/** Renderer side of `/.sage/store` for the 扩展管理 › 工作流 tab: the catalog read and the
 *  demand signup. Main holds the token and forwards to the website; this module only keeps
 *  the last answer so the tab count and the pane read the same catalog. */
import { useSyncExternalStore } from 'react'

import { recordRefusal } from '../ui/reason-copy.js'

export interface StoreAccountView {
  readonly id: string
  readonly name: string
  readonly kind: string
  readonly role: string
}

export interface StoreWorkflowView {
  readonly slug: string
  readonly status: string
  readonly nameZh: string
  readonly nameEn: string
  readonly runnable: boolean
  /** null when the Store did not say (no billing account to judge the trial against). */
  readonly trialAvailable: boolean | null
  readonly signup: { readonly notify: boolean } | null
}

export type StoreCatalogState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'read', readonly accounts: readonly StoreAccountView[], readonly account: string | null, readonly workflows: readonly StoreWorkflowView[], readonly productUpdates: boolean | null }
  | { readonly kind: 'signed-out', readonly code: string }
  | { readonly kind: 'unavailable', readonly code: string }

export type StoreSignupOutcome =
  | { readonly ok: true, readonly notify: boolean }
  | { readonly ok: false, readonly code: string, readonly message?: string }

/** Codes that mean "the App has no usable sign-in for the Store", as opposed to a Store fault. */
const SIGN_IN_CODE = /^(?:store-sign-in-required|identity-|desktop-bearer-required|desktop-token-expired)/u

export const isStoreSignInCode = (code: string): boolean => SIGN_IN_CODE.test(code)

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const str = (value: unknown): string => typeof value === 'string' ? value : ''

function workflowOf(value: unknown): StoreWorkflowView | undefined {
  if (!isObject(value) || typeof value.slug !== 'string' || value.slug === '') return undefined
  const signup = isObject(value.signup) ? { notify: value.signup.notify === true } : null
  return {
    slug: value.slug,
    status: str(value.status),
    nameZh: str(value.name_zh),
    nameEn: str(value.name_en),
    runnable: value.runnable === true,
    trialAvailable: typeof value.trial_available === 'boolean' ? value.trial_available : null,
    signup,
  }
}

function accountOf(value: unknown): StoreAccountView | undefined {
  if (!isObject(value) || typeof value.id !== 'string') return undefined
  return { id: value.id, name: str(value.name), kind: str(value.kind), role: str(value.role) }
}

/** Any answer that is not a read is a refusal; a body without a code is the route itself failing. */
function refusalCode(body: unknown): string {
  return isObject(body) && typeof body.code === 'string' && body.code !== '' ? body.code : 'store-unavailable'
}

let state: StoreCatalogState = { kind: 'loading' }
let generation = 0
const listeners = new Set<() => void>()

function publish(next: StoreCatalogState): void {
  state = next
  listeners.forEach((listener) => listener())
}

export function storeCatalogSnapshot(): StoreCatalogState {
  return state
}

export function subscribeStoreCatalog(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useStoreCatalog(): StoreCatalogState {
  return useSyncExternalStore(subscribeStoreCatalog, storeCatalogSnapshot, storeCatalogSnapshot)
}

/** Re-read the catalog. A read keeps the account the user was on when it is still theirs. The
 *  previous answer stays visible while the new one is in flight; only the newest answer lands. */
export async function refreshStoreCatalog(): Promise<void> {
  const mine = ++generation
  const account = state.kind === 'read' && state.account !== null ? state.account : undefined
  const query = new URLSearchParams({ view: 'catalog', ...(account === undefined ? {} : { account }) })
  let next: StoreCatalogState
  try {
    const response = await fetch(`/.sage/store?${query.toString()}`)
    const body = await response.json() as unknown
    if (isObject(body) && body.state === 'read' && isObject(body.value)) {
      const value = body.value
      next = {
        kind: 'read',
        accounts: (Array.isArray(value.accounts) ? value.accounts : []).map(accountOf).filter((row): row is StoreAccountView => row !== undefined),
        account: typeof value.account === 'string' ? value.account : null,
        workflows: (Array.isArray(value.workflows) ? value.workflows : []).map(workflowOf).filter((row): row is StoreWorkflowView => row !== undefined),
        productUpdates: typeof value.productUpdates === 'boolean' ? value.productUpdates : null,
      }
    } else {
      const code = recordRefusal('工作流列表未读取', refusalCode(body))
      next = isStoreSignInCode(code) ? { kind: 'signed-out', code } : { kind: 'unavailable', code }
    }
  } catch {
    next = { kind: 'unavailable', code: recordRefusal('工作流列表未读取', 'store-unavailable') }
  }
  if (mine === generation) publish(next)
}

/** Register interest in a preparing workflow. On success the catalog row is updated in place,
 *  so the card and the drawer both show the registered state without another read. */
export async function signupStoreWorkflow(account: string, workflow: string, notify: boolean): Promise<StoreSignupOutcome> {
  let outcome: StoreSignupOutcome
  try {
    const response = await fetch('/.sage/store', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'signup', account, workflow, notify }),
    })
    const body = await response.json() as unknown
    if (isObject(body) && body.state === 'saved' && isObject(body.value)) {
      outcome = { ok: true, notify: body.value.notify === true }
    } else {
      const code = recordRefusal('登记需求未完成', refusalCode(body))
      const message = isObject(body) && typeof body.message === 'string' ? body.message : undefined
      outcome = message === undefined ? { ok: false, code } : { ok: false, code, message }
    }
  } catch {
    outcome = { ok: false, code: recordRefusal('登记需求未完成', 'store-unavailable') }
  }
  if (outcome.ok && state.kind === 'read') {
    const registered = outcome.notify
    publish({ ...state, workflows: state.workflows.map((row) => row.slug === workflow ? { ...row, signup: { notify: registered } } : row) })
  }
  return outcome
}

export function resetStoreCatalogForTests(): void {
  generation += 1
  state = { kind: 'loading' }
  listeners.clear()
}
