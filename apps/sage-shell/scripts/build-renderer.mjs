#!/usr/bin/env node
/** Build the retained renderer and default desktop as independently guarded, self-contained scripts. */
import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { assertExpertProjectionCurrent } from '../../../scripts/experts/renderer-assets.mjs'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))

async function bundleRenderer(entry, output, exportName, assets) {
  const outFile = join(shellRoot, output)
  const result = await build({
    entryPoints: [join(shellRoot, entry)],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
    jsx: 'automatic',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
  })

  if (result.outputFiles.length !== 1) {
    throw new Error(`build-renderer expected exactly one output file, got ${result.outputFiles.length}`)
  }
  const js = result.outputFiles[0].text
  if (/<\/script/iu.test(js)) throw new Error('build-renderer output contains a </script terminator')
  if (js.includes('<!--')) throw new Error('build-renderer output contains an HTML comment opener')

  const payload = `export const ${exportName} = ${JSON.stringify(js)}\n`
    + (assets === undefined ? '' : `export const SAGE_EXPERT_AVATARS = Object.freeze(${JSON.stringify(assets)})\n`)
  mkdirSync(dirname(outFile), { recursive: true })
  // Parallel window probes build the same output; each needs its own atomic write.
  const tmpFile = `${outFile}.${process.pid}.${Date.now().toString(36)}.tmp`
  writeFileSync(tmpFile, payload)
  renameSync(tmpFile, outFile)
  process.stdout.write(`build-renderer: wrote ${outFile} (bundle ${Buffer.byteLength(js)} bytes)\n`)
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
  writeFileSync(tmpFile, "export const SAGE_DESKTOP_BUNDLE = ''\nexport const SAGE_EXPERT_AVATARS = Object.freeze({})\n")
  renameSync(tmpFile, outFile)
  process.stdout.write(`build-renderer: seeded placeholder ${outFile}\n`)
}

seedDesktopBundlePlaceholder()
const { avatarAssets } = assertExpertProjectionCurrent()
const legacyOut = join(shellRoot, 'lib/product/app-bundle.js')
const legacyEntry = join(shellRoot, 'src/product/app/main.tsx')
if (process.env.SAGE_FORCE_LEGACY_APP_BUNDLE === '1' || !existsSync(legacyOut) || statSync(legacyOut).size < 1024 || statSync(legacyEntry).mtimeMs > statSync(legacyOut).mtimeMs) {
  await bundleRenderer('src/product/app/main.tsx', 'lib/product/app-bundle.js', 'SAGE_APP_BUNDLE')
}
await bundleRenderer('src/product/app/desktop/main.tsx', 'lib/main/desktop-bundle.js', 'SAGE_DESKTOP_BUNDLE', avatarAssets)
