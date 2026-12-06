import { afterEach } from 'vitest'

/** Shared LIFO cleanup stack wired to Vitest `afterEach` for temp dirs and handles. */
export function useCleanupStack(): Array<() => void | Promise<void>> {
  const cleanups: Array<() => void | Promise<void>> = []
  afterEach(async () => {
    let cleanup = cleanups.pop()
    while (cleanup !== undefined) {
      await cleanup()
      cleanup = cleanups.pop()
    }
  })
  return cleanups
}
