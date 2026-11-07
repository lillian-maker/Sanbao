/** @vitest-environment jsdom */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DeliveryAcceptanceCard } from '../../src/product/app/desktop/delivery-acceptance-card.js'
import type { DesktopArtifacts } from '../../src/product/app/desktop/client.js'

/** B4 (ADR-0438): the delivery-acceptance card.
 *
 *  Acceptance semantics are not defined yet (`acceptanceCandidateCount` is documented as
 *  "count only"), so the card must show the observed candidates and say the verdict is unwired —
 *  never render 通过/退回 buttons that would fabricate a completed acceptance. */

const cleanups: Array<() => void> = []
afterEach(() => { cleanups.splice(0).reverse().forEach(dispose => dispose()) })
beforeEach(() => { vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true) })

function mount(node: ReturnType<typeof createElement>) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  act(() => { root.render(node) })
  cleanups.push(() => { act(() => root.unmount()); container.remove() })
  return container
}

const cards = (count: number): DesktopArtifacts => ({
  state: 'read',
  cards: Array.from({ length: count }, (_, index) => ({
    artifactId: `artifact:${String(index)}`,
    name: `产物-${String(index)}.md`,
    kind: 'file',
    bytes: 1024,
    state: 'ready' as const,
  })),
  preview: { state: 'closed' },
})

describe('delivery acceptance card (frame 08)', () => {
  it('renders nothing when there is no observed candidate', () => {
    const container = mount(createElement(DeliveryAcceptanceCard, { artifacts: cards(0) }))
    expect(container.querySelector('[aria-label="交付验收"]')).toBeNull()
  })

  it('renders nothing when the artifact read is unavailable', () => {
    const container = mount(createElement(DeliveryAcceptanceCard, { artifacts: { state: 'unavailable', cards: [], preview: { state: 'closed' } } }))
    expect(container.querySelector('[aria-label="交付验收"]')).toBeNull()
  })

  it('lists the real candidates when the read succeeded', () => {
    const container = mount(createElement(DeliveryAcceptanceCard, { artifacts: cards(2) }))
    const section = container.querySelector('[aria-label="交付验收"]')!
    expect(section.textContent).toContain('2 个候选产物')
    expect(section.querySelectorAll('[aria-label="候选产物"] li')).toHaveLength(2)
  })

  it('never offers a verdict action that would fabricate acceptance', () => {
    const container = mount(createElement(DeliveryAcceptanceCard, { artifacts: cards(1) }))
    const section = container.querySelector('[aria-label="交付验收"]')!
    expect(section.querySelectorAll('button')).toHaveLength(0)
    expect(section.textContent).toContain('验收动作尚未接通')
    expect(section.textContent).toContain('回复结束不等于验收通过')
  })
})
