/**
 * BC-12: Deterministic local reference cost estimator (`basis: 'local-reference'`).
 *
 * Reads the persisted device-local price book (`billing-store.ts`) and optional matter context
 * pressure to compute an explicit range estimate. Never fabricates zero or guessed numbers when
 * the unit is unmetered (`writeback-source-file`) or price book entries are zero/absent.
 */
import type { ActionConfirmationFacts, ActionCostEstimate } from '../../appservice/action-confirmations.js'
import type { SageActionIntentV2 } from '../../appservice/command-contracts.js'
import { BILLING_UNIT_LABELS, type BillingUnit } from '../../appservice/contracts.js'
import { readBillingStore } from './billing-store.js'

const UNAVAILABLE_ESTIMATE: ActionCostEstimate = { state: 'unavailable', note: 'estimate-unavailable' }

export function resolveEstimatorBillingUnit(actionType: string): BillingUnit | null {
  if (actionType === 'writeback-source-file') return null
  if (actionType === 'playbook-run' || actionType === 'run-playbook') return 'playbook-run'
  if (actionType === 'review-report' || actionType === 'create-review' || actionType === 'review') return 'review-report'
  if (actionType === 'outcome-evaluation' || actionType === 'evaluate-outcome') return 'outcome-evaluation'
  return 'flow-run'
}

export function createLocalCostEstimator(
  root: string,
  options?: { readonly readContextPressure?: (matterRef: string) => number | null },
): (intent: SageActionIntentV2, facts: ActionConfirmationFacts) => ActionCostEstimate {
  return (intent) => {
    const unit = resolveEstimatorBillingUnit(intent.actionType)
    if (unit === null) return UNAVAILABLE_ESTIMATE

    const billing = readBillingStore(root)
    if (billing.state !== 'read') return UNAVAILABLE_ESTIMATE

    const unitEntry = billing.priceBook.units.find((entry) => entry.unit === unit)
    const unitPrice = unitEntry?.unitPrice ?? 0
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return UNAVAILABLE_ESTIMATE

    const rawPressure = options?.readContextPressure?.(intent.matterId)
    const pressure = rawPressure !== null && rawPressure !== undefined && Number.isFinite(rawPressure)
      ? Math.min(1, Math.max(0, rawPressure))
      : 0
    const scopeFactor = intent.actionScope === 'matter' ? 1.5 : 1
    const minAmount = Math.round(unitPrice * scopeFactor * 100) / 100
    const maxAmount = Math.round(unitPrice * scopeFactor * (1.25 + 0.5 * pressure) * 100) / 100
    if (minAmount <= 0 || maxAmount < minAmount) return UNAVAILABLE_ESTIMATE

    return {
      state: 'estimated',
      estimated: true,
      basis: 'local-reference',
      currency: billing.priceBook.currency,
      minAmount,
      maxAmount,
      unit,
      label: `${billing.priceBook.currency} ${minAmount.toFixed(2)}–${maxAmount.toFixed(2)}（本机参考估算 · ${BILLING_UNIT_LABELS[unit]}）`,
      note: 'local-reference-estimate',
    }
  }
}
