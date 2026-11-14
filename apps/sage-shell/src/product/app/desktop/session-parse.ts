/** Shared wire-parse guards for the desktop session model — split out of session.ts so the
 *  per-domain parsers (session-approvals.ts, …) share one home without a circular import. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function reference(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256
}
