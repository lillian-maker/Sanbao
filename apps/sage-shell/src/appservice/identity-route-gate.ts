/** A3: which `/.sage/*` routes must pass the main-owned identity freshness gate before dispatch.
 *
 * Every product command and read is gated. Seven routes are exempt by contract:
 * - login/logout exist so the user can recover identity, and login only opens from signed-out;
 * - bootstrap, device preferences, the device preference write, the local settings families and
 *   the local extensions store are local projections: they must never trigger a network refresh
 *   (the renderer polls them, so a refresh there would turn polling into a network loop).
 *
 * `/.sage/preferences` joined on 2026-10-21 (ADR-0384). Its write lands only in
 * `<Sage root>/preferences/display.prefs` and touches no Host, policy, store or matter port —
 * the same object class the settings family already writes. Before the change the first real
 * DMG-06 acceptance could never pass `first-save`, because the acceptance chain has no login
 * step and a fresh root is signed out by definition.
 */
const SERVICE_PREFIX = '/.sage/'

export const IDENTITY_EXEMPT_PATHS: ReadonlySet<string> = new Set([
  '/.sage/login',
  '/.sage/logout',
  '/.sage/bootstrap',
  '/.sage/device-preferences',
  '/.sage/preferences',
  '/.sage/settings',
  '/.sage/extensions',
  // T12: a knowledge-base create is device-local; like its siblings it must not trigger a
  // network identity refresh.
  '/.sage/knowledge/bases',
  // QDR.P07: a project/issue write is device-local collaboration data; same exemption class as the
  // knowledge write — no matter, session or external project system is claimed by the request.
  '/.sage/collaboration',
  // Figma expert directory: custom experts and user teams are device-local catalogue data in the
  // same class — no matter, session, workspace or external expert system is claimed.
  '/.sage/experts',
  '/.sage/teams',
  // Figma memory domain: personal memory items are device-local personal data — no matter,
  // session or external memory system is claimed.
  '/.sage/memory',
  // Figma review domain: review reports/findings are a device-local ledger keyed by matter
  // reference — the route binds no live session, attempt or external review system.
  '/.sage/reviews',
  // Figma knowledge-graph domain: device-local graph data — no matter, session or external
  // graph service is claimed by the request.
  '/.sage/knowledge/graph',
  // Figma inbox domain: device-local channel configuration and the inbound message
  // ledger — no matter, session or external channel service is claimed by the request.
  '/.sage/inbox/channels',
  '/.sage/inbox/messages',
  // Figma billing domain: device-local estimate records — no matter, session or
  // payment provider is claimed by the request.
  '/.sage/billing',
])

export function shouldGateIdentity(pathname: string): boolean {
  return pathname.startsWith(SERVICE_PREFIX) && pathname.length > SERVICE_PREFIX.length
    && !IDENTITY_EXEMPT_PATHS.has(pathname)
}
