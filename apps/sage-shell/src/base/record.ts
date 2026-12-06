/**
 * The one record guard of the shell (ADR-0550): a non-null object that is not an array.
 *
 * `base/` holds zero-import, platform-neutral primitives, so the renderer bundle, the main
 * process and the host child process all share this definition. Stricter questions — own
 * enumerable keys only, plain prototype, no proxy — are not this guard's job; the security
 * kernels answer them with their own inspectors.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}

export function isSafeCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function isValidDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

/** Strict all-or-nothing array parser: returns `null` if `value` is not an array or any element fails `parse`. */
export function parseArrayStrict<T>(value: unknown, parse: (entry: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null
  const out: T[] = []
  for (const entry of value) {
    const parsed = parse(entry)
    if (parsed === null) return null
    out.push(parsed)
  }
  return out
}
