#!/usr/bin/env node
/**
 * Draw `packaging-sage/dmg-window/background.png`, the picture behind the two icons in the DMG
 * window. Run it on macOS when the layout numbers or the copy change:
 *
 *   node packaging-sage/scripts/render-dmg-window-background.mjs
 *
 * The committed PNG is the artifact the DMG ships; this tool only regenerates it. Its digest is
 * pinned beside the layout digest in tests/dmg-window-layout-test.mjs, so a changed layout and a
 * stale picture cannot pass together.
 *
 * Colour: Finder draws the icon labels itself — black in light mode, white in dark mode — and
 * the picture cannot follow the mode. The fill is therefore the mid-tone of the brand blue on
 * which both read at 4.6:1 (pinned by the layout test); the copy on it is white.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DMG_WINDOW_BACKGROUND_SOURCE, DMG_WINDOW_LAYOUT } from './dmg-window-layout.mjs'

/** Taller than the window: a Finder with fewer bars shows more of the picture, never a bare strip.
 *  v3 grew the window to 580 pt for the guide icon row, so the picture grew with it. */
const PICTURE_HEIGHT = 620
export const DMG_WINDOW_BACKGROUND_FILL = '#607796'
const FILL = DMG_WINDOW_BACKGROUND_FILL
const INK = '#ffffff'
const FONT = 'PingFang SC, Helvetica Neue, sans-serif'

export function backgroundSvg(layout = DMG_WINDOW_LAYOUT) {
  const { width } = layout.window
  const [fromX, iconY] = layout.icons['Sage.app']
  const [toX] = layout.icons.Applications
  const middle = (fromX + toX) / 2
  const chevron = (offset, opacity) => `<path d="M${String(middle + offset - 5)} ${String(iconY - 10)}l10 10-10 10" stroke-opacity="${opacity}"/>`
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(PICTURE_HEIGHT)}" width="${String(width)}" height="${String(PICTURE_HEIGHT)}">`,
    `  <rect width="${String(width)}" height="${String(PICTURE_HEIGHT)}" fill="${FILL}"/>`,
    `  <text x="${String(width / 2)}" y="${String(iconY - 126)}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="600" fill="${INK}">安装 Sage</text>`,
    `  <text x="${String(width / 2)}" y="${String(iconY - 101)}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="500" fill="${INK}">把 Sage 拖进 Applications 文件夹</text>`,
    `  <g fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">`,
    `    ${chevron(-20, '.4')}`,
    `    ${chevron(0, '.7')}`,
    `    ${chevron(20, '1')}`,
    '  </g>',
    '</svg>',
    '',
  ].join('\n')
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.platform !== 'darwin') {
    process.stderr.write('[sage-packaging] the DMG background is rendered with macOS sips\n')
    process.exit(1)
  }
  const work = mkdtempSync(join(tmpdir(), 'sage-dmg-window-'))
  try {
    const svg = join(work, 'background.svg')
    const png = join(work, 'background.png')
    writeFileSync(svg, backgroundSvg())
    // 2x pixels at 144 dpi: Finder draws the picture at half its pixel size on every display.
    execFileSync('/usr/bin/sips', [
      '-z', String(PICTURE_HEIGHT * 2), String(DMG_WINDOW_LAYOUT.window.width * 2),
      '-s', 'format', 'png', '-s', 'dpiWidth', '144', '-s', 'dpiHeight', '144', svg, '--out', png,
    ], { stdio: 'pipe' })
    mkdirSync(dirname(DMG_WINDOW_BACKGROUND_SOURCE), { recursive: true })
    renameSync(png, DMG_WINDOW_BACKGROUND_SOURCE)
    process.stdout.write(`[sage-packaging] wrote ${DMG_WINDOW_BACKGROUND_SOURCE}\n`)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}
