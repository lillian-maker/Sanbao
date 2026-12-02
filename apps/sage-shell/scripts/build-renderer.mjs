#!/usr/bin/env node
/** Build the retained renderer and default desktop as independently guarded, self-contained scripts. */
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { assertExpertProjectionCurrent } from '../../../scripts/experts/renderer-assets.mjs'
import { assertFontContractCurrent, loadFontRendererAssets } from '../../../scripts/fonts/font-assets.mjs'

import { cssCommentStripPlugin } from './css-comment-strip.mjs'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))
/** ADR-0544 established the shipped renderer budget; ADR-0545 raised it for BR-40; ADR-0547 for X-C04/X-C05; ADR-0591 for CUX-01..04; ADR-0592 for MKB-09.
 *  ADR-0599 (2026-12-02) temporarily lifts the 5,495,000-byte hard cap pending later optimization of SAGE_EXPERT_AVATARS and SAGE_FONT_FILES. */

async function bundleRenderer(entry, output, exportName, assets, fontAssets) {
  const outFile = join(shellRoot, output)
  const result = await build({
    entryPoints: [join(shellRoot, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    charset: 'utf8',
    minify: true,
    jsx: 'automatic',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
    plugins: [cssCommentStripPlugin()],
  })

  if (result.outputFiles.length !== 1) {
    throw new Error(`build-renderer expected exactly one output file, got ${result.outputFiles.length}`)
  }
  // The bundle is inlined into a <script> element, where a literal `<!--` opens the HTML
  // script-data-escaped state and a later `</script>` could then terminate the bundle early.
  // Legitimate dependency strings (highlight.js xml/csharp grammars) ship `<!--` inside string
  // and regex literals, so escape the leading `<` as \x3c — byte-identical at runtime in every
  // position `<!--` can legally occupy — then assert the shipped bytes stay clean.
  const js = result.outputFiles[0].text.replaceAll('<!--', '\\x3c!--')
  if (/<\/script/iu.test(js)) throw new Error('build-renderer output contains a </script terminator')
  if (js.includes('<!--')) throw new Error('build-renderer output contains an HTML comment opener')

  const jsBytes = Buffer.byteLength(js)
  const avatarBytes = assets === undefined ? 0 : Buffer.byteLength(JSON.stringify(assets))
  const fontBytes = fontAssets === undefined ? 0 : Buffer.byteLength(JSON.stringify(fontAssets))
  const payload = `export const ${exportName} = ${JSON.stringify(js)}\n`
    + (assets === undefined ? '' : `export const SAGE_EXPERT_AVATARS = Object.freeze(${JSON.stringify(assets)})\n`)
    + (fontAssets === undefined ? '' : `export const SAGE_FONT_FILES = Object.freeze(${JSON.stringify(fontAssets)})\n`)
  const payloadBytes = Buffer.byteLength(payload)
  mkdirSync(dirname(outFile), { recursive: true })
  // Parallel window probes build the same output; each needs its own atomic write.
  const tmpFile = `${outFile}.${process.pid}.${Date.now().toString(36)}.tmp`
  writeFileSync(tmpFile, payload)
  renameSync(tmpFile, outFile)
  process.stdout.write(`build-renderer: wrote ${outFile} (bundle ${jsBytes} bytes, avatars ${avatarBytes} bytes, fonts ${fontBytes} bytes, file ${payloadBytes} bytes)\n`)
}

/** `lib/main/desktop-bundle.js` is statically imported by the main process. A tree whose
 *  renderer build fails (stale expert projection, esbuild error) must keep the named
 *  "build is missing" failure surface, not crash with a module-not-found at launch — so
 *  seed the empty placeholder here, before any step that can throw. This script stays the
 *  only writer of that path: the bundle emit below is an atomic rename over it. */
function seedDesktopBundlePlaceholder() {
  const outFile = join(shellRoot, 'lib/main/desktop-bundle.js')
  if (existsSync(outFile)) return
  mkdirSync(dirname(outFile), { recursive: true })
  const tmpFile = `${outFile}.${process.pid}.${Date.now().toString(36)}.tmp`
  writeFileSync(tmpFile, "export const SAGE_DESKTOP_BUNDLE = ''\nexport const SAGE_EXPERT_AVATARS = Object.freeze({})\nexport const SAGE_FONT_FILES = Object.freeze({})\n")
  renameSync(tmpFile, outFile)
  process.stdout.write(`build-renderer: seeded placeholder ${outFile}\n`)
}

seedDesktopBundlePlaceholder()
const { avatarAssets } = assertExpertProjectionCurrent()
assertFontContractCurrent()
const { fontAssets } = loadFontRendererAssets()
await bundleRenderer('src/product/app/desktop/main.tsx', 'lib/main/desktop-bundle.js', 'SAGE_DESKTOP_BUNDLE', avatarAssets, fontAssets)
