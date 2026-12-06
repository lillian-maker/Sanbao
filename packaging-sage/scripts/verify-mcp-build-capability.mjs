import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const INJECT_EXPANSION_RE = /expandTemplates\s*===\s*true\s*\?\s*\{\s*inject\s*:\s*\[\s*['"]credentials['"]\s*\]\s*\}/u
const PRE_EXECUTE_HOOK_RE = /['"]tools\/pre-execute['"]/u
const INSTALL_APPROVAL_EXPORT_RE = /\binstallMcpToolApproval\b/u
const HOST_APPROVAL_IMPORT_RE = /from\s+['"]\.\/mcp-tool-approval\.js['"]/u
const HOST_APPROVAL_CALL_RE = /\binstallMcpToolApproval\s*\(/u
const RELAY_MCP_PREFIX_RE = /['"]mcp__['"]/u
const RELAY_PARENT_SESSION_RE = /\bparentSession\b/u
const LAYOUT_CLASSIFIER_RE = /['"]base\/mcp-tool-classifier\.js['"]/u
const LAYOUT_APPROVAL_RE = /['"]host\/mcp-tool-approval\.js['"]/u

function readUtf8IfFile(filePath) {
  if (!existsSync(filePath)) return null
  try {
    if (!statSync(filePath).isFile()) return null
    return readFileSync(filePath, 'utf8')
  } catch {
    return null
  }
}

function readSourceCommit(resourcesDir) {
  const raw = readUtf8IfFile(join(resourcesDir, 'sage-build.json'))
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw)
    return typeof parsed?.source?.commit === 'string' ? parsed.source.commit : null
  } catch {
    return null
  }
}

/**
 * MCP-PROD-02: verify deployed bytes inside an assembled `<Sage.app>` contain
 * the MCP credential `inject` store write, host write-approval hook, parent-session
 * approval relay, and migrated classifier + layout registration. Never reads `src/`.
 */
export function verifyMcpBuildCapability(appPath) {
  const root = resolve(appPath)
  const violations = []
  const checks = {}

  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return {
      passed: false,
      appPath: root,
      sourceCommit: null,
      checks,
      violations: [`bundle directory missing: ${root}`],
    }
  }

  const resources = join(root, 'Contents', 'Resources')
  const sourceCommit = readSourceCommit(resources)

  // 1. mcp-store-inject
  const mcpJsRel = 'app/lib/main/extensions/mcp.js'
  const mcpJs = readUtf8IfFile(join(resources, mcpJsRel))
  const injectIssues = []
  if (mcpJs === null) {
    injectIssues.push(`missing deployed file: ${mcpJsRel}`)
  } else if (!INJECT_EXPANSION_RE.test(mcpJs)) {
    injectIssues.push(`${mcpJsRel} does not write inject: ['credentials'] when expandTemplates === true`)
  }
  checks['mcp-store-inject'] = { passed: injectIssues.length === 0, issues: injectIssues }
  violations.push(...injectIssues)

  // 2. host-mcp-tool-approval
  const approvalRel = 'sage-profile-template/profile/sage-host/host/mcp-tool-approval.js'
  const hostIndexRel = 'sage-profile-template/profile/sage-host/host/index.js'
  const approvalJs = readUtf8IfFile(join(resources, approvalRel))
  const hostIndexJs = readUtf8IfFile(join(resources, hostIndexRel))
  const approvalIssues = []
  if (approvalJs === null) {
    approvalIssues.push(`missing deployed file: ${approvalRel}`)
  } else {
    if (!INSTALL_APPROVAL_EXPORT_RE.test(approvalJs)) approvalIssues.push(`${approvalRel} missing installMcpToolApproval`)
    if (!PRE_EXECUTE_HOOK_RE.test(approvalJs)) approvalIssues.push(`${approvalRel} missing tools/pre-execute hook`)
  }
  if (hostIndexJs === null) {
    approvalIssues.push(`missing deployed file: ${hostIndexRel}`)
  } else {
    if (!HOST_APPROVAL_IMPORT_RE.test(hostIndexJs)) approvalIssues.push(`${hostIndexRel} does not import ./mcp-tool-approval.js`)
    if (!HOST_APPROVAL_CALL_RE.test(hostIndexJs)) approvalIssues.push(`${hostIndexRel} does not call installMcpToolApproval(...)`)
  }
  checks['host-mcp-tool-approval'] = { passed: approvalIssues.length === 0, issues: approvalIssues }
  violations.push(...approvalIssues)

  // 3. host-approval-relay-parent-session
  const relayRel = 'sage-profile-template/profile/sage-host/host/approval-relay.js'
  const relayJs = readUtf8IfFile(join(resources, relayRel))
  const relayIssues = []
  if (relayJs === null) {
    relayIssues.push(`missing deployed file: ${relayRel}`)
  } else {
    if (!RELAY_MCP_PREFIX_RE.test(relayJs)) relayIssues.push(`${relayRel} missing mcp__ parent-session prefix check`)
    if (!RELAY_PARENT_SESSION_RE.test(relayJs)) relayIssues.push(`${relayRel} missing parentSession routing`)
  }
  checks['host-approval-relay-parent-session'] = { passed: relayIssues.length === 0, issues: relayIssues }
  violations.push(...relayIssues)

  // 4. mcp-tool-classifier-and-layout
  const classifierRel = 'sage-profile-template/profile/sage-host/base/mcp-tool-classifier.js'
  const legacyClassifierRel = join('app', 'lib/product', ...['experts', 'mcp-tool-classifier.js'])
  const layoutRel = 'app/lib/profile/layout.js'
  const classifierJs = readUtf8IfFile(join(resources, classifierRel))
  const layoutJs = readUtf8IfFile(join(resources, layoutRel))
  const classifierIssues = []
  if (classifierJs === null) {
    const hasLegacy = readUtf8IfFile(join(resources, legacyClassifierRel)) !== null
    classifierIssues.push(
      hasLegacy
        ? `missing deployed file: ${classifierRel} (legacy classifier remains at ${legacyClassifierRel})`
        : `missing deployed file: ${classifierRel}`,
    )
  }
  if (layoutJs === null) {
    classifierIssues.push(`missing deployed file: ${layoutRel}`)
  } else {
    if (!LAYOUT_CLASSIFIER_RE.test(layoutJs)) classifierIssues.push(`${layoutRel} HOST_LIB_FILES missing base/mcp-tool-classifier.js`)
    if (!LAYOUT_APPROVAL_RE.test(layoutJs)) classifierIssues.push(`${layoutRel} HOST_LIB_FILES missing host/mcp-tool-approval.js`)
  }
  checks['mcp-tool-classifier-and-layout'] = { passed: classifierIssues.length === 0, issues: classifierIssues }
  violations.push(...classifierIssues)

  return {
    passed: violations.length === 0,
    appPath: root,
    sourceCommit,
    checks,
    violations,
  }
}

function main() {
  const args = process.argv.slice(2)
  let json = false
  let appPath
  for (const arg of args) {
    if (arg === '--json') json = true
    else if (arg.startsWith('-') || appPath !== undefined) {
      process.stderr.write('usage: node verify-mcp-build-capability.mjs <Sage.app> [--json]\n')
      process.exit(2)
    } else {
      appPath = arg
    }
  }
  if (appPath === undefined) {
    process.stderr.write('usage: node verify-mcp-build-capability.mjs <Sage.app> [--json]\n')
    process.exit(2)
  }

  const report = verifyMcpBuildCapability(appPath)
  if (json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  } else if (report.passed) {
    process.stdout.write('[sage-packaging] mcp build capability verified\n')
  } else {
    for (const violation of report.violations) {
      process.stderr.write(`[sage-packaging] mcp-build-capability: ${violation}\n`)
    }
  }
  process.exit(report.passed ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
