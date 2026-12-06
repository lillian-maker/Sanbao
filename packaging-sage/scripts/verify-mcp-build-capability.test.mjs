import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'

import { verifyMcpBuildCapability } from './verify-mcp-build-capability.mjs'

function writeBundleFile(root, relPath, content) {
  const full = join(root, 'Contents', 'Resources', relPath)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, content, 'utf8')
}

function createCompliantBundle(tmpRoot) {
  const app = join(tmpRoot, 'Sage.app')
  writeBundleFile(app, 'sage-build.json', JSON.stringify({ source: { commit: 'fc660056048b800c8d33765eb2eb427d66b00943' } }))
  writeBundleFile(
    app,
    'app/lib/main/extensions/mcp.js',
    "next.push({ insert: [{ id, name: MCP_CLIENT_PACKAGE, config: prepared.wrappedConfig, ...(prepared.wrappedConfig.expandTemplates === true ? { inject: ['credentials'] } : {}) }] });\n",
  )
  writeBundleFile(
    app,
    'app/lib/profile/layout.js',
    "export const HOST_LIB_FILES = [\n  'base/mcp-tool-classifier.js',\n  'host/mcp-tool-approval.js',\n];\n",
  )
  writeBundleFile(
    app,
    'sage-profile-template/profile/sage-host/host/mcp-tool-approval.js',
    "export function installMcpToolApproval(ctx) { ctx.on('tools/pre-execute', async (_exec, next) => next()); }\n",
  )
  writeBundleFile(
    app,
    'sage-profile-template/profile/sage-host/host/index.js',
    "import { installMcpToolApproval } from './mcp-tool-approval.js';\nexport async function apply(ctx) { installMcpToolApproval(ctx); }\n",
  )
  writeBundleFile(
    app,
    'sage-profile-template/profile/sage-host/host/approval-relay.js',
    "const sessionId = toolName.startsWith('mcp__') ? (agent?.session?.header?.parentSession ?? agentId) : agentId;\n",
  )
  writeBundleFile(
    app,
    'sage-profile-template/profile/sage-host/base/mcp-tool-classifier.js',
    'export function classifyMcpToolClass() { return "write"; }\n',
  )
  return app
}

function withBundleFixture(run) {
  const root = mkdtempSync(join(tmpdir(), 'sage-mcp-cap-'))
  try {
    const app = createCompliantBundle(root)
    run(app)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('passes when all deployed MCP capability files and wiring are present', () => {
  withBundleFixture((app) => {
    const report = verifyMcpBuildCapability(app)
    assert.equal(report.passed, true)
    assert.deepEqual(report.violations, [])
    assert.equal(report.sourceCommit, 'fc660056048b800c8d33765eb2eb427d66b00943')
  })
})

test('fails when deployed mcp.js strips inject for expandTemplates rows', () => {
  withBundleFixture((app) => {
    writeBundleFile(app, 'app/lib/main/extensions/mcp.js', 'next.push({ insert: [{ id, name: MCP_CLIENT_PACKAGE, config: prepared.wrappedConfig }] });\n')
    const report = verifyMcpBuildCapability(app)
    assert.equal(report.passed, false)
    assert.equal(report.checks['mcp-store-inject'].passed, false)
    assert.match(report.violations.join('\n'), /inject: \['credentials'\]/u)
  })
})

test('fails when deployed host/mcp-tool-approval.js or host/index.js wiring is missing', () => {
  withBundleFixture((app) => {
    rmSync(join(app, 'Contents', 'Resources', 'sage-profile-template/profile/sage-host/host/mcp-tool-approval.js'))
    const missingFile = verifyMcpBuildCapability(app)
    assert.equal(missingFile.passed, false)
    assert.equal(missingFile.checks['host-mcp-tool-approval'].passed, false)
  })

  withBundleFixture((app) => {
    writeBundleFile(app, 'sage-profile-template/profile/sage-host/host/index.js', 'export async function apply() {}\n')
    const unwired = verifyMcpBuildCapability(app)
    assert.equal(unwired.passed, false)
    assert.match(unwired.violations.join('\n'), /installMcpToolApproval/u)
  })
})

test('fails when deployed host/approval-relay.js lacks MCP parentSession routing', () => {
  withBundleFixture((app) => {
    writeBundleFile(app, 'sage-profile-template/profile/sage-host/host/approval-relay.js', 'const sessionId = agentId;\n')
    const report = verifyMcpBuildCapability(app)
    assert.equal(report.passed, false)
    assert.equal(report.checks['host-approval-relay-parent-session'].passed, false)
  })
})

test('fails when base/mcp-tool-classifier.js is missing and diagnoses legacy classifier path', () => {
  withBundleFixture((app) => {
    rmSync(join(app, 'Contents', 'Resources', 'sage-profile-template/profile/sage-host/base/mcp-tool-classifier.js'))
    writeBundleFile(app, join('app', 'lib/product', ...['experts', 'mcp-tool-classifier.js']), 'export function classifyMcpToolClass() {}\n')
    const report = verifyMcpBuildCapability(app)
    assert.equal(report.passed, false)
    assert.equal(report.checks['mcp-tool-classifier-and-layout'].passed, false)
    assert.match(report.violations.join('\n'), /product\/experts\/mcp-tool-classifier\.js/u)
  })
})

test('fails when app/lib/profile/layout.js drops HOST_LIB_FILES entries', () => {
  withBundleFixture((app) => {
    writeBundleFile(app, 'app/lib/profile/layout.js', 'export const HOST_LIB_FILES = [];\n')
    const report = verifyMcpBuildCapability(app)
    assert.equal(report.passed, false)
    assert.equal(report.checks['mcp-tool-classifier-and-layout'].passed, false)
    assert.match(report.violations.join('\n'), /HOST_LIB_FILES missing base\/mcp-tool-classifier\.js/u)
    assert.match(report.violations.join('\n'), /HOST_LIB_FILES missing host\/mcp-tool-approval\.js/u)
  })
})
