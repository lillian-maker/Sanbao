/**
 * Sage P0-2 product boundary gate.
 *
 * It protects the ownership split rather than trying to prove runtime health:
 * the renderer is self-owned, no shell source reads a Cordis service after the
 * WT-02D.1 P0-2 adapter retirement, and the retired upstream page/stream
 * surfaces cannot re-enter through source drift.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

const SOURCE_ROOT = 'apps/sage-shell/src'
const PRODUCT_ROOT = SOURCE_ROOT + '/product/'
/**
 * The Cordis host process (ADR-0198). It boots the profile and carries the container, so it is the
 * one Sage source tree allowed to read a Cordis service — and only through the consumption
 * registry (`scripts/gates/sage-service-consumption.json`), which reds any unregistered or stale
 * consumer. Everything else under `src/` stays lexically clean, so the retirement of the P0-2
 * product adapter cannot re-enter through source drift.
 */
const HOST_CONSUMER_ROOT = SOURCE_ROOT + '/host/'

const REQUIRED_FILES = [
  PRODUCT_ROOT + 'contracts.ts',
  PRODUCT_ROOT + 'app/desktop/main.tsx',
  SOURCE_ROOT + '/host/index.ts',
  SOURCE_ROOT + '/profile/layout.ts',
]

const RETIRED_FILES = [
  SOURCE_ROOT + '/host/composer-adapter.ts',
  SOURCE_ROOT + '/host/composer-view.ts',
  SOURCE_ROOT + '/host/streams.ts',
  // WT-02D.1: the P0-2 Host-side product adapter retired with the /.sage/* route ownership move.
  PRODUCT_ROOT + 'state.ts',
  SOURCE_ROOT + '/adapter/contracts.ts',
  SOURCE_ROOT + '/adapter/capability-adapter.ts',
  SOURCE_ROOT + '/adapter/handler.ts',
]

const UPSTREAM_TOKENS = [
  '@deepseek-ai/dsh-web-frontend',
  '@deepseek-ai/dsh-client-modules',
  '@deepseek-ai/dsh-api-gateway',
  '@deepseek-ai/dsh-host-webserver',
  'clientModules',
  'createSharedFetchHandler',
  'typertGateway',
  '__DSH_TRANSPORT__',
  'data-sanbao-composer',
  'composer-adapter',
  'composer-view',
]

const PRODUCT_TOKENS = [
  '/api',
  '/plugins',
  '/.dsh/remote-stream',
  '/.sanbao/',
  '__DSH_TRANSPORT__',
  'localStorage',
  'ctx.get(',
  '@deepseek-ai/',
  '../host/',
]

const FORBIDDEN_PLACEHOLDER_TOKENS = [
  '即将推出',
]

export function stripCommentsPreservingStrings(src) {
  const len = src.length
  const chunks = []
  let chunkStart = 0
  let i = 0
  let state = 0 // 0=code, 1=single, 2=double, 3=template
  while (i < len) {
    const code = src.charCodeAt(i)
    if (state === 0) {
      if (code === 47) { // '/'
        const next = src.charCodeAt(i + 1)
        if (next === 47) { // '//'
          if (i > chunkStart) chunks.push(src.slice(chunkStart, i))
          const nl = src.indexOf('\n', i + 2)
          if (nl === -1) return chunks.join('')
          chunkStart = nl
          i = nl + 1
          continue
        }
        if (next === 42) { // '/*'
          if (i > chunkStart) chunks.push(src.slice(chunkStart, i))
          const close = src.indexOf('*/', i + 2)
          const end = close === -1 ? len : close
          let nl = src.indexOf('\n', i + 2)
          while (nl !== -1 && nl < end) {
            chunks.push('\n')
            nl = src.indexOf('\n', nl + 1)
          }
          if (close === -1) return chunks.join('')
          chunks.push(' ')
          i = close + 2
          chunkStart = i
          continue
        }
      } else if (code === 39) state = 1 // "'"
      else if (code === 34) state = 2 // '"'
      else if (code === 96) state = 3 // '`'
      i += 1
    } else {
      if (code === 92) { i += 2; continue } // '\\'
      if ((state === 1 && code === 39) || (state === 2 && code === 34) || (state === 3 && code === 96)) {
        state = 0
      }
      i += 1
    }
  }
  if (chunkStart === 0) return src
  if (chunkStart < len) chunks.push(src.slice(chunkStart))
  return chunks.join('')
}

const IMPORT_SPECIFIER_PATTERNS = [
  /\bfrom\s*['"]([^'"]+)['"]/gu,
  /(?:^|[;\s])import\s*['"]([^'"]+)['"]/gu,
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/gu,
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/gu,
]

function extractSpecifiers(cleanText) {
  const specs = []
  for (const re of IMPORT_SPECIFIER_PATTERNS) {
    for (const m of cleanText.matchAll(re)) specs.push(m[1])
  }
  return specs
}

function meaningfulText(text) {
  return stripCommentsPreservingStrings(text).replaceAll('://api.', '://')
}

function hasToken(text, token) {
  return meaningfulText(text).includes(token)
}

/**
 * Read the current source tree, including files not yet staged for a commit.
 * @param {string} repoRoot
 * @returns {Array<{path: string, text: string}>}
 */
export function collectSageProductBoundaryFiles(repoRoot) {
  const root = join(repoRoot, SOURCE_ROOT)
  if (!existsSync(root)) return []
  return readdirSync(root, { recursive: true })
    .filter((entry) => entry.endsWith('.ts') || entry.endsWith('.tsx'))
    .map((entry) => {
      const absolute = join(root, entry)
      return {
        path: relative(repoRoot, absolute),
        text: readFileSync(absolute, 'utf8'),
      }
    })
}

/**
 * @param {{files: Array<{path: string, text: string}>}} input
 * @returns {{passed: boolean, violations: string[], note: string}}
 */
export function checkSageProductBoundary({ files }) {
  const violations = []
  if (files.length === 0) {
    return {
      passed: false,
      violations: [SOURCE_ROOT + ' contains no readable source files — boundary scan has no object to check'],
      note: 'scanned 0 Sage source files',
    }
  }

  const byPath = new Map(files.map((file) => [file.path, file.text]))
  for (const path of REQUIRED_FILES) {
    if (!byPath.has(path)) violations.push(path + ' is required for the P0-2 Sage product boundary')
  }
  for (const path of RETIRED_FILES) {
    if (byPath.has(path)) violations.push(path + ' is retired; its upstream product path must not remain in Sage source')
  }

  for (const [path, text] of byPath) {
    for (const token of UPSTREAM_TOKENS) {
      if (hasToken(text, token)) violations.push(path + ' still contains retired upstream token ' + JSON.stringify(token))
    }
    for (const token of FORBIDDEN_PLACEHOLDER_TOKENS) {
      if (hasToken(text, token)) violations.push(path + ' still contains un-gated placeholder copy ' + JSON.stringify(token))
    }
    if (path.startsWith(HOST_CONSUMER_ROOT)) continue
    if (hasToken(text, 'ctx.get(')) {
      violations.push(path + ' calls ctx.get outside ' + HOST_CONSUMER_ROOT
        + ' — only the Cordis host process may read a service, and only when the consumer is registered (ADR-0198)')
    }
  }

  const exportedTypes = new Map()
  const exportDeclRe = /^\s*export\s+(?:interface|type|class)\s+([A-Za-z0-9_]+)\b/gmu
  for (const [path, text] of byPath) {
    const clean = meaningfulText(text)
    for (const m of clean.matchAll(exportDeclRe)) {
      const typeName = m[1]
      const list = exportedTypes.get(typeName) ?? []
      list.push(path)
      exportedTypes.set(typeName, list)
    }
  }
  for (const [typeName, locs] of exportedTypes.entries()) {
    if (locs.length > 1) {
      violations.push('duplicate exported type ' + JSON.stringify(typeName) + ' in multiple files: ' + locs.join(', '))
    }
  }

  for (const [path, text] of byPath) {
    const specs = extractSpecifiers(meaningfulText(text))
    if (path.startsWith(SOURCE_ROOT + '/appservice/')) {
      for (const s of specs) {
        if (s.includes('../main/') || s.includes('../host/')) {
          violations.push(path + ' crosses appservice import boundary with ' + JSON.stringify(s))
        }
      }
    }
    if (!path.startsWith(PRODUCT_ROOT)) continue
    for (const token of PRODUCT_TOKENS) {
      if (hasToken(text, token)) violations.push(path + ' crosses the product boundary with ' + JSON.stringify(token))
    }
    for (const s of specs) {
      if (s.includes('../main/') || s.includes('../../main/') || s.includes('../../../main/') || s.includes('../host/') || s.includes('../../host/') || s.includes('../../../host/')) {
        violations.push(path + ' crosses the product import boundary with ' + JSON.stringify(s))
      }
    }
  }

  const layout = byPath.get(SOURCE_ROOT + '/profile/layout.ts')
  if (layout !== undefined && (hasToken(layout, 'dsh-onboarding-carousel') || hasToken(layout, 'composer') || hasToken(layout, 'streams'))) {
    violations.push(SOURCE_ROOT + '/profile/layout.ts still composes a retired product package or runtime module')
  }

  return {
    passed: violations.length === 0,
    violations,
    note: 'scanned ' + files.length + ' Sage source files; comments are excluded from token checks',
  }
}
