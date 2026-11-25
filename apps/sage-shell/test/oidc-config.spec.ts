import { describe, expect, it } from 'vitest'
import { resolveOidcConfig } from '../src/main/oidc-config.js'

const ENV = {
  SAGE_OIDC_ISSUER: 'https://auth.example.test/oidc',
  SAGE_OIDC_CLIENT_ID: 'desktop-client',
  SAGE_OIDC_REDIRECT_URI: 'http://127.0.0.1:3000/callback',
  SAGE_OIDC_RESOURCE: 'https://api.example.test',
  SAGE_OIDC_SCOPES: 'openid profile offline_access',
}

describe('OIDC deployment config', () => {
  it('derives one complete config from environment values', () => {
    const result = resolveOidcConfig(ENV)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.config).toMatchObject({
      issuer: 'https://auth.example.test/oidc',
      clientId: 'desktop-client',
      redirectUri: 'http://127.0.0.1:3000/callback',
      resource: 'https://api.example.test',
      loopbackPort: 3000,
      discoveryUrl: 'https://auth.example.test/oidc/.well-known/openid-configuration',
      revocationEndpoint: 'https://auth.example.test/oidc/token/revocation',
    })
  })

  it('fails closed when any required value is missing or malformed', () => {
    for (const [key, value] of [
      ['SAGE_OIDC_ISSUER', undefined],
      ['SAGE_OIDC_ISSUER', 'http://auth.example.test/oidc'],
      ['SAGE_OIDC_ISSUER', 'https://auth.example.test/oidc/'],
      ['SAGE_OIDC_CLIENT_ID', ''],
      ['SAGE_OIDC_REDIRECT_URI', 'https://auth.example.test/callback'],
      ['SAGE_OIDC_REDIRECT_URI', 'http://localhost:3000/callback'],
      ['SAGE_OIDC_RESOURCE', 'https://api.example.test/'],
      ['SAGE_OIDC_SCOPES', 'profile offline_access'],
    ] as const) {
      const result = resolveOidcConfig({ ...ENV, [key]: value })
      expect(result.ok, `${key}=${String(value)}`).toBe(false)
      if (!result.ok) expect(result.missing).toContain(key)
    }
  })
})
