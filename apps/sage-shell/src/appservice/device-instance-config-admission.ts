/**
 * ADR-0381 (proposed, batch 1): the shared device-instance-config admission contract.
 *
 * Both `POST /.sage/model-config` and `POST /.sage/credentials` terminate in main-owned ports
 * that used to duplicate the same identity gate. This module is now the single identity
 * admission decision for both: a refused session returns before either port touches the bridge.
 * The route-level caller-binding invariant stays once at `route-skeleton.ts:190` (it applies to
 * every product route); this contract owns the bespoke device-instance-config rule.
 *
 * Operation-specific grammar and action allowlists remain where they already have one home:
 * the route parsers (`parseCredentialRequest` / `parseModelConfigRequest`) and the host's name
 * allowlist. This contract does not re-implement them.
 */
export type DeviceInstanceConfigOperation = 'credentials' | 'model-config'

export type DeviceInstanceConfigAdmission =
  | { readonly state: 'admitted' }
  | {
    readonly state: 'refused'
    readonly code: 'credential-identity-unavailable' | 'model-config-identity-unavailable'
    readonly retryable: true
  }

/**
 * Decide whether the device-instance-config operation may proceed to its bridge call.
 * A refusal is terminal and carries the port's existing refusal code; callers must return it
 * without calling the bridge.
 */
export function admitDeviceInstanceConfig(input: {
  readonly operation: DeviceInstanceConfigOperation
  readonly identitySession: () => unknown | null
}): DeviceInstanceConfigAdmission {
  if (input.identitySession() === null) {
    return {
      state: 'refused',
      code: input.operation === 'credentials' ? 'credential-identity-unavailable' : 'model-config-identity-unavailable',
      retryable: true,
    }
  }
  return { state: 'admitted' }
}
