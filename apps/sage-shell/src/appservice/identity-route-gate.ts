/** A3: which `/.sage/*` routes must pass the main-owned identity freshness gate before dispatch.
 *
 * Every product command and read is gated. Six routes are exempt by contract:
 * - login/logout exist so the user can recover identity, and login only opens from signed-out;
 * - bootstrap, device preferences, the local settings families and the local extensions store
 *   are local projections: they must never trigger a network refresh (the renderer polls them,
 *   so a refresh there would turn polling into a network loop).
 */
const SERVICE_PREFIX = '/.sage/'

export const IDENTITY_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/.sage/login',
  '/.sage/logout',
  '/.sage/bootstrap',
  '/.sage/device-preferences',
  '/.sage/settings',
  '/.sage/extensions',
])

export function shouldGateIdentity(pathname: string): boolean {
  return pathname.startsWith(SERVICE_PREFIX) && pathname.length > SERVICE_PREFIX.length
    && !IDENTITY_EXEMPT_PATHS.has(pathname)
}
