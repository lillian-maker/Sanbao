/** The shell every conversation workflow card shares: head with state badge, workflow name, body. */
import type { ReactNode } from 'react'

import { fillCopy, type StoreInlineError, type StoreRunCopy } from './store-run-format.js'

export type StoreCardTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral'

export function StoreCardFrame({ title, badge, tone, phase, name, copy, reason, children }: {
  readonly title: string
  readonly badge: string
  readonly tone: StoreCardTone
  readonly phase: string
  readonly name: string
  readonly copy: StoreRunCopy
  readonly reason?: string
  readonly children: ReactNode
}): ReactNode {
  return <section className="sage-chat-card-l2 store-run-card" data-tone={tone} data-store-phase={phase}
    aria-label={fillCopy(copy.cardLabel, { name })} {...(reason === undefined || reason === '' ? {} : { 'data-reason': reason })}>
    <div className="sage-chat-card-head">
      <strong>{title}</strong>
      <span className="sage-tone-badge" data-tone={tone}>{badge}</span>
    </div>
    <p className="store-run-workflow">{name}</p>
    {children}
  </section>
}

export function StoreInlineErrorView({ error }: { readonly error: StoreInlineError | null }): ReactNode {
  if (error === null) return null
  return <p className="store-inline-error" role="alert" {...(error.reason === undefined ? {} : { 'data-reason': error.reason })}>{error.text}</p>
}
