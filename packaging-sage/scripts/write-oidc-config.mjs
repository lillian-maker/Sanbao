/** Write the packaged (non-secret) OIDC config into Contents/Resources.
 * Production packaging must pass all required SAGE_OIDC_* values; missing values abort
 * the package instead of producing an app that silently cannot sign in. */
import { writeFileSync } from 'node:fs'

const output = process.argv[2]
if (!output) throw new Error('usage: write-oidc-config.mjs <output.json>')
const required = ['SAGE_OIDC_ISSUER', 'SAGE_OIDC_CLIENT_ID', 'SAGE_OIDC_REDIRECT_URI', 'SAGE_OIDC_RESOURCE']
const values = {}
for (const key of [...required, 'SAGE_OIDC_SCOPES', 'SAGE_OIDC_LOGIN_TIMEOUT_MS']) {
  const value = process.env[key]
  if (value === undefined || value === '') {
    if (required.includes(key)) throw new Error('missing packaged OIDC value: ' + key)
    continue
  }
  values[key] = value
}
writeFileSync(output, JSON.stringify(values, null, 2) + '\n', { mode: 0o644 })
process.stdout.write('oidc config written: ' + output + '\n')
