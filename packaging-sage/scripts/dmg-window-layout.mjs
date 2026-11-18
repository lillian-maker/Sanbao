/**
 * The Finder window layout of the Sage DMG: where the two icons sit, how big the window is, and
 * which picture is behind them. Finder reads all of it from the volume's `.DS_Store`.
 *
 * `.DS_Store` here is a pure function of (volume name, layout constants). Nothing is read from a
 * mounted volume and nothing is fetched, so the DMG is still made by one read-only
 * `hdiutil create`, the signing chain stays offline, and the verifier can recompute the exact
 * expected bytes. The encoders below are a narrow port of what `ds-store 1.3.1` +
 * `mac-alias 2.2.2` (the libraries behind dmgbuild) write for this record set; the output was
 * byte-compared against them for three volume names on 2026-11-15 and is pinned by a golden
 * digest in tests/dmg-window-layout-test.mjs.
 *
 * Facts measured on macOS 26.5.2 Finder (ADR-0492) — each is load-bearing:
 *  1. No `pBBk` bookmark record. Since macOS 26.2 Finder prefers it over the alias and does not
 *     fall back when it is stale, which blanks the background (dmgbuild#273).
 *  2. The alias must name the volume exactly. A store built for another volume name keeps the
 *     icon positions but blanks the background.
 *  3. File ids and dates inside the alias are not consulted, so fixed values are safe.
 *  4. An icon position is the icon's centre in content coordinates, origin top-left.
 *  5. A 144-dpi PNG is drawn at half its pixel size, so one file serves 1x and 2x displays.
 *  6. The tab bar, path bar and status bar follow the user's own Finder settings, not this file.
 */
import { createHash } from 'node:crypto'
import { chmodSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

export const DMG_WINDOW_BACKGROUND_DIRECTORY = '.background'
export const DMG_WINDOW_STORE_FILE = '.DS_Store'
export const DMG_WINDOW_GUIDE_FILE = '打开 Sage 前请阅读.txt'

/** The one home of the layout numbers. `render-dmg-window-background.mjs` draws the picture from
 *  these, so the arrow always sits between the two icons.
 *
 *  v3 (B5 Gatekeeper 指引): the window grew to 580 pt so the first-open guide file gets its own
 *  icon row under the drag pair. The v2 constants stay frozen — images already built carry them,
 *  and the verifier must still recompute their bytes. */
export const DMG_WINDOW_LAYOUT_V2 = Object.freeze({
  background: 'background.png',
  picture: 'background-v2.png',
  window: Object.freeze({ x: 240, y: 160, width: 640, height: 440 }),
  iconSize: 128,
  textSize: 13,
  icons: Object.freeze({ 'Sage.app': Object.freeze([176, 196]), Applications: Object.freeze([464, 196]) }),
})
export const DMG_WINDOW_LAYOUT = Object.freeze({
  background: 'background.png',
  picture: 'background.png',
  window: Object.freeze({ x: 240, y: 160, width: 640, height: 580 }),
  iconSize: 128,
  textSize: 13,
  icons: Object.freeze({
    'Sage.app': Object.freeze([176, 196]),
    Applications: Object.freeze([464, 196]),
    [DMG_WINDOW_GUIDE_FILE]: Object.freeze([320, 360]),
  }),
})

/** The volume root, sorted. `v2` is the ADR-0492 shape; `legacy` is the two-entry root every DMG
 *  had before the window layout. Verifiers accept all three so an already-built image can still
 *  be re-checked; new images are always `window-layout` (v3). */
export const DMG_VOLUME_ROOT_ENTRIES = Object.freeze(['.DS_Store', '.background', 'Applications', 'Sage.app', DMG_WINDOW_GUIDE_FILE])
export const DMG_VOLUME_ROOT_ENTRIES_V2 = Object.freeze(['.DS_Store', '.background', 'Applications', 'Sage.app'])
export const LEGACY_DMG_VOLUME_ROOT_ENTRIES = Object.freeze(['Applications', 'Sage.app'])

export function classifyDmgVolumeRoot(entries) {
  const listing = JSON.stringify([...entries].sort())
  if (listing === JSON.stringify(DMG_VOLUME_ROOT_ENTRIES)) return 'window-layout'
  if (listing === JSON.stringify(DMG_VOLUME_ROOT_ENTRIES_V2)) return 'window-layout-v2'
  if (listing === JSON.stringify(LEGACY_DMG_VOLUME_ROOT_ENTRIES)) return 'legacy'
  throw new Error(`DMG volume root must contain exactly ${DMG_VOLUME_ROOT_ENTRIES.join(', ')}; observed ${[...entries].sort().join(', ')}`)
}

export const DMG_WINDOW_BACKGROUND_FILE = DMG_WINDOW_LAYOUT.background
export const DMG_WINDOW_BACKGROUND_SOURCE = resolve(here, '..', 'dmg-window', DMG_WINDOW_LAYOUT.picture)
/** v2 images embed the 440 pt picture; it stays committed so their .background still verifies. */
export const DMG_WINDOW_BACKGROUND_SOURCE_V2 = resolve(here, '..', 'dmg-window', DMG_WINDOW_LAYOUT_V2.picture)
export const DMG_WINDOW_GUIDE_SOURCE = resolve(here, '..', 'dmg-window', DMG_WINDOW_GUIDE_FILE)

// ---- binary property list (the subset Python's plistlib writes for a flat dict) ---------------

const int = (value) => ({ kind: 'int', value })
const real = (value) => ({ kind: 'real', value })
const bool = (value) => ({ kind: 'bool', value })
const text = (value) => ({ kind: 'string', value })
const data = (value) => ({ kind: 'data', value })

function sizeMarker(token, size) {
  if (size < 15) return Buffer.from([token | size])
  if (size < 0x100) return Buffer.from([token | 0x0f, 0x10, size])
  const out = Buffer.alloc(4)
  out[0] = token | 0x0f
  out[1] = 0x11
  out.writeUInt16BE(size, 2)
  return out
}

function encodeScalar(object) {
  if (object.kind === 'bool') return Buffer.from([object.value ? 0x09 : 0x08])
  if (object.kind === 'int') {
    if (!Number.isInteger(object.value) || object.value < 0 || object.value > 0xff) throw new Error('plist integer out of the supported range')
    return Buffer.from([0x10, object.value])
  }
  if (object.kind === 'real') {
    const out = Buffer.alloc(9)
    out[0] = 0x23
    out.writeDoubleBE(object.value, 1)
    return out
  }
  if (object.kind === 'string') {
    if (!/^[\x20-\x7e]*$/u.test(object.value)) throw new Error('plist strings must be printable ASCII')
    return Buffer.concat([sizeMarker(0x50, object.value.length), Buffer.from(object.value, 'ascii')])
  }
  return Buffer.concat([sizeMarker(0x40, object.value.length), object.value])
}

/** One dictionary of scalars. Object order follows plistlib: the dictionary, its keys in sorted
 *  order, then its values in key order, with equal scalars of the same type written once. */
export function encodeBinaryPlist(dictionary) {
  const keys = Object.keys(dictionary).sort()
  const objects = []
  const refs = new Map()
  const intern = (object) => {
    const identity = `${object.kind}:${object.kind === 'data' ? object.value.toString('hex') : String(object.value)}`
    if (!refs.has(identity)) { refs.set(identity, objects.length + 1); objects.push(object) }
    return refs.get(identity)
  }
  const keyRefs = keys.map((key) => intern(text(key)))
  const valueRefs = keys.map((key) => intern(dictionary[key]))
  if (objects.length + 1 > 0xff) throw new Error('plist has too many objects for one-byte references')
  const chunks = [Buffer.from('bplist00', 'ascii'), Buffer.concat([sizeMarker(0xd0, keys.length), Buffer.from(keyRefs), Buffer.from(valueRefs)])]
  for (const object of objects) chunks.push(encodeScalar(object))
  const offsets = []
  let cursor = 0
  for (const chunk of chunks) { offsets.push(cursor); cursor += chunk.length }
  offsets.shift()
  const offsetSize = cursor < 0x100 ? 1 : 2
  const table = Buffer.alloc(offsets.length * offsetSize)
  offsets.forEach((offset, index) => (offsetSize === 1 ? table.writeUInt8(offset, index) : table.writeUInt16BE(offset, index * 2)))
  const trailer = Buffer.alloc(32)
  trailer[6] = offsetSize
  trailer[7] = 1
  trailer.writeBigUInt64BE(BigInt(offsets.length), 8)
  trailer.writeBigUInt64BE(0n, 16)
  trailer.writeBigUInt64BE(BigInt(cursor), 24)
  return Buffer.concat([...chunks, table, trailer])
}

// ---- alias record (version 2) ---------------------------------------------------------------

/** 2026-01-01T00:00:00Z in seconds since the classic Mac epoch (1904-01-01). Finder does not
 *  consult it (fact 3); it is fixed so the record is reproducible. */
const ALIAS_DATE_SECONDS = Date.UTC(2026, 0, 1) / 1000 + 2082844800

function pascal(value, width) {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > width - 1) throw new Error(`"${value}" does not fit the alias record's ${String(width - 1)}-byte name field`)
  const out = Buffer.alloc(width)
  out[0] = bytes.length
  bytes.copy(out, 1)
  return out
}

function tagged(tag, payload) {
  const head = Buffer.alloc(4)
  head.writeInt16BE(tag, 0)
  head.writeInt16BE(payload.length, 2)
  return Buffer.concat([head, payload, payload.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0)])
}

function taggedUnicode(tag, value) {
  const utf16 = Buffer.from(value, 'utf16le').swap16()
  const head = Buffer.alloc(6)
  head.writeInt16BE(tag, 0)
  head.writeInt16BE(utf16.length + 2, 2)
  head.writeInt16BE(utf16.length / 2, 4)
  return Buffer.concat([head, utf16])
}

function highResDate(tag) {
  const out = Buffer.alloc(12)
  out.writeInt16BE(tag, 0)
  out.writeInt16BE(8, 2)
  out.writeBigUInt64BE(BigInt(ALIAS_DATE_SECONDS) * 65536n, 4)
  return out
}

/** An alias to `/<folder>/<file>` on the volume called `volumeName`. */
export function encodeBackgroundAlias(volumeName, folder = DMG_WINDOW_BACKGROUND_DIRECTORY, file = DMG_WINDOW_BACKGROUND_FILE) {
  for (const part of [volumeName, folder, file]) {
    if (part === '' || /[:/\0]/u.test(part)) throw new Error('alias names must be non-empty and free of ":" "/" and NUL')
  }
  const fixed = Buffer.alloc(142)
  let at = 0
  fixed.writeInt16BE(0, at); at += 2 // kind: file
  pascal(volumeName, 28).copy(fixed, at); at += 28
  fixed.writeUInt32BE(ALIAS_DATE_SECONDS, at); at += 4
  fixed.write('H+', at, 'ascii'); at += 2
  at += 2 // disk type: fixed disk
  at += 4 // parent folder id
  pascal(file, 64).copy(fixed, at); at += 64
  at += 4 // file id
  fixed.writeUInt32BE(ALIAS_DATE_SECONDS, at); at += 4
  at += 8 // creator and type codes
  fixed.writeInt16BE(-1, at); at += 2
  fixed.writeInt16BE(-1, at)
  const end = Buffer.alloc(4)
  end.writeInt16BE(-1, 0)
  const body = Buffer.concat([
    fixed,
    tagged(0, Buffer.from(folder, 'utf8')),
    highResDate(16),
    highResDate(17),
    tagged(2, Buffer.from(`${volumeName}:${folder}:${file}`, 'utf8')),
    taggedUnicode(14, file),
    taggedUnicode(15, volumeName),
    tagged(18, Buffer.from(`/${folder}/${file}`, 'utf8')),
    tagged(19, Buffer.from(`/Volumes/${volumeName}`, 'utf8')),
    end,
  ])
  const head = Buffer.alloc(8)
  head.writeInt16BE(body.length + 8, 4)
  head.writeInt16BE(2, 6)
  return Buffer.concat([head, body])
}

// ---- .DS_Store container --------------------------------------------------------------------

const NODE_BLOCK = Object.freeze({ offset: 0x2000, width: 13 })
const ROOT_BLOCK = Object.freeze({ offset: 0x800, width: 11 })
const SUPER_BLOCK = Object.freeze({ offset: 0x20, width: 5 })
const PAGE_SIZE = 4096
const STORE_SIZE = 4 + NODE_BLOCK.offset + (1 << NODE_BLOCK.width)

function record(name, code, type, value) {
  const utf16 = Buffer.from(name, 'utf16le').swap16()
  const head = Buffer.alloc(4)
  head.writeUInt32BE(utf16.length / 2, 0)
  return Buffer.concat([head, utf16, Buffer.from(code, 'ascii'), Buffer.from(type, 'ascii'), value])
}

const blob = (bytes) => {
  const head = Buffer.alloc(4)
  head.writeUInt32BE(bytes.length, 0)
  return Buffer.concat([head, bytes])
}

function iconLocation([x, y]) {
  const out = Buffer.alloc(16, 0xff)
  out.writeUInt32BE(x, 0)
  out.writeUInt32BE(y, 4)
  out.writeUInt16BE(0, 14)
  return out
}

/** A one-leaf store. The block table and free lists are the ones the reference library leaves
 *  after writing a single page, so Finder sees a file it could have been handed by dmgbuild. */
function encodeStore(records) {
  const node = Buffer.concat([Buffer.from([0, 0, 0, 0]), (() => { const count = Buffer.alloc(4); count.writeUInt32BE(records.length, 0); return count })(), ...records])
  if (node.length > PAGE_SIZE) throw new Error('DMG window layout no longer fits one .DS_Store page')
  const out = Buffer.alloc(STORE_SIZE)
  out.writeUInt32BE(1, 0)
  out.write('Bud1', 4, 'ascii')
  out.writeUInt32BE(ROOT_BLOCK.offset, 8)
  out.writeUInt32BE(1 << ROOT_BLOCK.width, 12)
  out.writeUInt32BE(ROOT_BLOCK.offset, 16)
  Buffer.from('0000100c000000870000200b00000000', 'hex').copy(out, 20)

  let at = 4 + ROOT_BLOCK.offset
  out.writeUInt32BE(3, at) // block count; the next word is reserved
  ;[ROOT_BLOCK, SUPER_BLOCK, NODE_BLOCK].forEach((block, index) => out.writeUInt32BE(block.offset | block.width, at + 8 + index * 4))
  at += 8 + 256 * 4
  out.writeUInt32BE(1, at); at += 4 // one directory entry: DSDB -> block 1
  out[at] = 4; out.write('DSDB', at + 1, 'ascii'); out.writeUInt32BE(1, at + 5); at += 9
  for (let width = 0; width < 32; width += 1) {
    const free = width >= 6 && width <= 30 && width !== ROOT_BLOCK.width && width !== NODE_BLOCK.width
    out.writeUInt32BE(free ? 1 : 0, at); at += 4
    if (free) { out.writeUInt32BE(2 ** width, at); at += 4 }
  }

  at = 4 + SUPER_BLOCK.offset
  ;[2, 0, records.length, 1, PAGE_SIZE].forEach((word, index) => out.writeUInt32BE(word, at + index * 4))
  node.copy(out, 4 + NODE_BLOCK.offset)
  return out
}

/** The exact `.DS_Store` bytes for a volume with this name. */
export function buildDmgWindowStore({ volumeName, layout = DMG_WINDOW_LAYOUT }) {
  const { window } = layout
  const windowSettings = encodeBinaryPlist({
    ContainerShowSidebar: bool(false), PreviewPaneVisibility: bool(false), ShowPathbar: bool(false),
    ShowSidebar: bool(false), ShowStatusBar: bool(false), ShowTabView: bool(false), ShowToolbar: bool(false),
    SidebarWidth: int(0),
    WindowBounds: text(`{{${String(window.x)}, ${String(window.y)}}, {${String(window.width)}, ${String(window.height)}}}`),
  })
  const iconView = encodeBinaryPlist({
    arrangeBy: text('none'), backgroundColorBlue: real(1), backgroundColorGreen: real(1), backgroundColorRed: real(1),
    backgroundImageAlias: data(encodeBackgroundAlias(volumeName, DMG_WINDOW_BACKGROUND_DIRECTORY, layout.background)), backgroundType: int(2),
    gridOffsetX: real(0), gridOffsetY: real(0), gridSpacing: real(100), iconSize: real(layout.iconSize),
    labelOnBottom: bool(true), scrollPositionX: real(0), scrollPositionY: real(0),
    showIconPreview: bool(false), showItemInfo: bool(false), textSize: real(layout.textSize), viewOptionsVersion: int(1),
  })
  const one = Buffer.alloc(4)
  one.writeUInt32BE(1, 0)
  const icons = Object.keys(layout.icons).sort((left, right) => (left.toLowerCase() < right.toLowerCase() ? -1 : 1))
  return encodeStore([
    record('.', 'bwsp', 'blob', blob(windowSettings)),
    record('.', 'icvl', 'type', Buffer.from('icnv', 'ascii')),
    record('.', 'icvp', 'blob', blob(iconView)),
    record('.', 'vSrn', 'long', one),
    ...icons.map((name) => record(name, 'Iloc', 'blob', blob(iconLocation(layout.icons[name])))),
  ])
}

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Put the layout entries into a DMG payload directory, before the image is created. Modes
 *  are set explicitly so the volume inventory does not depend on the caller's umask. `guide:
 *  false` reproduces the v2 payload for tests; production always ships the guide (v3). */
export function writeDmgWindowLayout({ payload, volumeName, layout = DMG_WINDOW_LAYOUT, guide = true }) {
  const directory = join(payload, DMG_WINDOW_BACKGROUND_DIRECTORY)
  const picture = join(directory, DMG_WINDOW_BACKGROUND_FILE)
  const store = join(payload, DMG_WINDOW_STORE_FILE)
  mkdirSync(directory)
  chmodSync(directory, 0o755)
  writeFileSync(picture, readFileSync(resolve(here, '..', 'dmg-window', layout.picture)), { flag: 'wx' })
  chmodSync(picture, 0o644)
  // A filesystem indexer may have dropped its own .DS_Store here; the computed layout is the
  // only authority for this volume, so clear the stray before writing.
  rmSync(store, { force: true })
  writeFileSync(store, buildDmgWindowStore({ volumeName, layout }), { flag: 'wx' })
  chmodSync(store, 0o644)
  if (guide) {
    const guidePath = join(payload, DMG_WINDOW_GUIDE_FILE)
    writeFileSync(guidePath, readFileSync(DMG_WINDOW_GUIDE_SOURCE), { flag: 'wx' })
    chmodSync(guidePath, 0o644)
  }
}

const octal = (mode) => (mode & 0o777).toString(8)

/** Check the layout entries under `root` (a mounted volume or a payload) and describe them
 *  for the volume inventory. The check is exact: `.DS_Store` is the bytes this module computes
 *  for the volume name and layout, `.background` holds the committed picture for that layout
 *  and nothing else, and — for v3 — the guide file is the committed bytes. A hidden root entry
 *  can carry no byte the packaging definition did not put there. */
export function inspectDmgWindowLayout(root, volumeName, { layout = DMG_WINDOW_LAYOUT, guide = true } = {}) {
  const storePath = join(root, DMG_WINDOW_STORE_FILE)
  const store = lstatSync(storePath)
  if (store.isSymbolicLink() || !store.isFile()) throw new Error('DMG .DS_Store must be a regular file')
  const storeBytes = readFileSync(storePath)
  if (!storeBytes.equals(buildDmgWindowStore({ volumeName, layout }))) {
    throw new Error('DMG .DS_Store is not the window layout computed for this volume name')
  }
  const directoryPath = join(root, DMG_WINDOW_BACKGROUND_DIRECTORY)
  const directory = lstatSync(directoryPath)
  if (directory.isSymbolicLink() || !directory.isDirectory()) throw new Error('DMG .background must be a real directory')
  const names = readdirSync(directoryPath)
  if (names.length !== 1 || names[0] !== DMG_WINDOW_BACKGROUND_FILE) {
    throw new Error(`DMG .background must contain exactly ${DMG_WINDOW_BACKGROUND_FILE}; observed ${names.sort().join(', ')}`)
  }
  const picturePath = join(directoryPath, DMG_WINDOW_BACKGROUND_FILE)
  const picture = lstatSync(picturePath)
  if (picture.isSymbolicLink() || !picture.isFile()) throw new Error('DMG background picture must be a regular file')
  const pictureBytes = readFileSync(picturePath)
  const committedPicture = readFileSync(resolve(here, '..', 'dmg-window', layout.picture))
  if (!pictureBytes.equals(committedPicture)) {
    throw new Error('DMG background picture differs from the committed packaging-sage/dmg-window picture')
  }
  // Same row shape as the tree digests used for Sage.app, so one digest rule covers the volume.
  const tree = [{ path: DMG_WINDOW_BACKGROUND_FILE, type: 'file', mode: octal(picture.mode), bytes: pictureBytes.length, sha256: sha256(pictureBytes) }]
  const entries = [
    { path: DMG_WINDOW_STORE_FILE, type: 'file', mode: octal(store.mode), bytes: storeBytes.length, sha256: sha256(storeBytes) },
    { path: DMG_WINDOW_BACKGROUND_DIRECTORY, type: 'directory', mode: octal(directory.mode), treeSha256: sha256(Buffer.from(JSON.stringify(tree))) },
  ]
  if (guide) {
    const guidePath = join(root, DMG_WINDOW_GUIDE_FILE)
    const guideStat = lstatSync(guidePath)
    if (guideStat.isSymbolicLink() || !guideStat.isFile()) throw new Error('DMG guide file must be a regular file')
    const guideBytes = readFileSync(guidePath)
    if (!guideBytes.equals(readFileSync(DMG_WINDOW_GUIDE_SOURCE))) {
      throw new Error('DMG guide file differs from the committed packaging-sage/dmg-window guide')
    }
    entries.push({ path: DMG_WINDOW_GUIDE_FILE, type: 'file', mode: octal(guideStat.mode), bytes: guideBytes.length, sha256: sha256(guideBytes) })
  }
  return entries
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [payload, volumeName] = process.argv.slice(2)
  if (payload === undefined || volumeName === undefined) {
    process.stderr.write('usage: node dmg-window-layout.mjs <payload-directory> <volume-name>\n')
    process.exit(2)
  }
  try {
    writeDmgWindowLayout({ payload, volumeName })
  } catch (error) {
    process.stderr.write(`[sage-packaging] ${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  }
}
