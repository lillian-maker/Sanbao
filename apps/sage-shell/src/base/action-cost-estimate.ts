/**
 * Pure value parser & contract for confirmation-card cost estimates (BC-12).
 * Lives in `base/` so both `appservice` and browser-targeted `renderer` share one definition
 * without pulling `node:crypto` into the renderer bundle.
 */

export type ActionCostEstimate =
  | { readonly state: 'unavailable', readonly note: 'estimate-unavailable' }
  | {
      readonly state: 'estimated'
      readonly estimated: true
      readonly basis: 'local-reference'
      readonly currency: string
      readonly minAmount: number
      readonly maxAmount: number
      readonly unit: 'flow-run' | 'review-report' | 'outcome-evaluation' | 'playbook-run'
      readonly label: string
      readonly note: 'local-reference-estimate'
    }

const ESTIMATE_UNITS = new Set(['flow-run', 'review-report', 'outcome-evaluation', 'playbook-run'])

export function parseActionCostEstimate(value: unknown): ActionCostEstimate | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  if (record.state === 'unavailable') {
    return record.note === 'estimate-unavailable' ? { state: 'unavailable', note: 'estimate-unavailable' } : null
  }
  if (record.state !== 'estimated') return null
  if (record.estimated !== true || record.basis !== 'local-reference' || record.note !== 'local-reference-estimate') return null
  if (typeof record.currency !== 'string' || record.currency.trim() === '') return null
  if (typeof record.label !== 'string' || record.label.trim() === '') return null
  if (typeof record.unit !== 'string' || !ESTIMATE_UNITS.has(record.unit)) return null
  if (typeof record.minAmount !== 'number' || !Number.isFinite(record.minAmount) || record.minAmount < 0) return null
  if (typeof record.maxAmount !== 'number' || !Number.isFinite(record.maxAmount) || record.maxAmount < record.minAmount) return null
  return {
    state: 'estimated',
    estimated: true,
    basis: 'local-reference',
    currency: record.currency,
    minAmount: record.minAmount,
    maxAmount: record.maxAmount,
    unit: record.unit as 'flow-run' | 'review-report' | 'outcome-evaluation' | 'playbook-run',
    label: record.label,
    note: 'local-reference-estimate',
  }
}
