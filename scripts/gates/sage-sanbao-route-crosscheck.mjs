/**
 * T4 (2026-10-20): the matrix cannot claim `applicationService: verified` over a route the
 * route-authority matrix calls a violation.
 *
 * Two gates were green at once and contradicted each other: `sage-route-authority` registers
 * `POST /.sage/model-config` and `POST /.sage/credentials` as `direct-provider-bypass`
 * violations, while the delivery matrix cited those same routes as verified Application
 * Service evidence. Neither gate looked at the other, so the contradiction was invisible.
 *
 * This module is the cross-check. It is a pure function over the two parsed documents so the
 * selftest can drive it without touching the tree.
 */

/**
 * @param {object} matrix delivery matrix (docs/specs/...-ui-state-map.json)
 * @param {object} authority route authority matrix (route-authority-matrix.json)
 * @returns {Array<{code: string, stateId: string, detail: string}>}
 */
export function verifiedServiceOverViolationRoutes(matrix, authority) {
  const issues = []
  if (!matrix || !Array.isArray(matrix.states)) return issues
  const status = new Map()
  for (const route of authority?.routes ?? []) {
    status.set(`${route.method} ${route.path}`, route?.currentAuthority?.status ?? '<missing>')
  }
  for (const state of matrix.states) {
    const service = state?.delivery?.applicationService
    if (service?.status !== 'verified') continue
    const refs = Array.isArray(service.routeRefs) ? service.routeRefs : []
    for (const ref of refs) {
      const routeStatus = status.get(ref)
      // An unknown route is already `unknown-route-ref` in the existing validator; that case
      // stays there so one defect is not reported twice under two names.
      if (routeStatus === undefined) continue
      if (routeStatus !== 'compliant') {
        issues.push({
          code: 'verified-service-over-violation-route',
          stateId: state.sourceStateId,
          detail: `${ref} is ${routeStatus} in the route authority matrix; a verified Application Service cannot rest on it`,
        })
      }
    }
  }
  return issues
}
