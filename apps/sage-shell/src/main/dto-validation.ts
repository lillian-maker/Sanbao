/** The two closed-shape helpers shared by main's local-system runners and their assembly.
 *  Extracted so a runner module can validate an exact DTO without importing the assembler. */
export function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value).sort()
  return keys.length === expected.length && keys.every((key, index) => key === expected[index])
}

export function isCanonicalIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') return false
  try {
    return new Date(value).toISOString() === value
  } catch {
    return false
  }
}
