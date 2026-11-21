import {
  MAX_SKILL_INSTALL_FILES,
  MAX_SKILL_INSTALL_FILE_CHARS,
  MAX_SKILL_INSTALL_TOTAL_CHARS,
  SKILL_INSTALL_PATH,
} from '../../../appservice/contracts.js'

/** W9-B-3 follow-up: 「添加本机技能」 file selection. Same boundary as the A06 knowledge
 *  import — the renderer picks and reads the folder; the governed `install-extension`
 *  write still validates and materializes in main. A bundle is installable only with a
 *  root `SKILL.md`, the same file skill-filesystem discovers and the roster filter
 *  requires; anything else stays an honest named refusal, never a declaration ghost. */

export interface SkillSourceFile {
  readonly path: string
  readonly content: string
}

export interface SkillSourceBundle {
  readonly dirName: string
  readonly displayName: string
  readonly id: string | null
  readonly version: string
  readonly files: readonly SkillSourceFile[]
  readonly skipped: readonly string[]
}

export type SkillSourceRead =
  | ({ readonly ok: true } & SkillSourceBundle)
  | {
    readonly ok: false
    readonly code:
      | 'skill-source-empty'
      | 'skill-manifest-missing'
      | 'skill-manifest-too-large'
      | 'skill-source-too-large'
    readonly message: string
  }

/** Minimal File shape — jsdom tests supply plain objects, Chromium File satisfies it. */
export interface PickedFileLike {
  readonly name: string
  readonly size: number
  readonly webkitRelativePath?: string
  text(): Promise<string>
}

const SKILL_MANIFEST = 'SKILL.md'
const SKILL_ID = /^[a-z0-9][a-z0-9-]{0,62}$/u
/** Sanity screen only — the wire bounds in contracts.ts stay the authority. */
const MAX_PICKED_FILE_BYTES = 4 * 1024 * 1024

function bundlePath(relativePath: string): string | null {
  const parts = relativePath.split('/')
  if (parts.length < 2) return null
  const inner = parts.slice(1)
  if (inner.some((segment) => segment === '' || segment === '..')) return null
  const path = inner.join('/')
  return SKILL_INSTALL_PATH.test(path) ? path : null
}

function skillIdCandidate(raw: string): string | null {
  const slug = raw.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 63)
  return SKILL_ID.test(slug) ? slug : null
}

function manifestHints(markdown: string): { readonly name?: string, readonly version?: string } {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(markdown)?.[1]
  if (block === undefined) return {}
  const field = (key: string): string | undefined => {
    const match = new RegExp(`^${key}:\\s*"?([^"\\n]+)"?\\s*$`, 'mu').exec(block)
    const value = match?.[1]?.trim()
    return value === undefined || value === '' ? undefined : value
  }
  const name = field('name')
  const version = field('version')
  return { ...(name === undefined ? {} : { name }), ...(version === undefined ? {} : { version }) }
}

/**
 * Read a picked skill folder into an install payload candidate.
 * `webkitRelativePath` keeps bundle structure (`<dir>/<inner path>`); the picked root's
 * own name is stripped so paths land relative to the skill root — `SKILL.md` must sit
 * at that root or the runtime cannot discover the bundle.
 */
export async function readPickedSkillBundle(files: Iterable<PickedFileLike>): Promise<SkillSourceRead> {
  const kept: SkillSourceFile[] = []
  const skipped: string[] = []
  let dirName = ''
  let totalChars = 0
  let manifest: SkillSourceFile | null = null
  for (const file of files) {
    const relative = file.webkitRelativePath ?? ''
    const root = relative.split('/')[0] ?? ''
    if (dirName === '') dirName = root
    const path = bundlePath(relative)
    if (path === null || (path !== SKILL_MANIFEST && (file.size === 0 || file.size > MAX_PICKED_FILE_BYTES))) {
      skipped.push(relative === '' ? file.name : relative)
      continue
    }
    const content = await file.text()
    if (path === SKILL_MANIFEST) {
      if (content.length === 0) {
        return { ok: false, code: 'skill-manifest-missing', message: `「${dirName}」的 SKILL.md 是空文件——请写入技能说明后重试。` }
      }
      if (content.length > MAX_SKILL_INSTALL_FILE_CHARS) {
        return { ok: false, code: 'skill-manifest-too-large', message: 'SKILL.md 超出单文件大小上限（64K 字符）——请精简后重试。' }
      }
      totalChars += content.length
      manifest = { path, content }
      continue
    }
    if (content.length === 0 || content.length > MAX_SKILL_INSTALL_FILE_CHARS) {
      skipped.push(relative)
      continue
    }
    totalChars += content.length
    if (totalChars > MAX_SKILL_INSTALL_TOTAL_CHARS) {
      return { ok: false, code: 'skill-source-too-large', message: '技能文件夹总大小超出安装上限（256K 字符）——请精简后重试。' }
    }
    kept.push({ path, content })
  }
  if (dirName === '') return { ok: false, code: 'skill-source-empty', message: '没有读到任何文件——请重新选择技能文件夹。' }
  if (manifest === null) {
    return { ok: false, code: 'skill-manifest-missing', message: `「${dirName}」根目录没有 SKILL.md——技能包必须以 SKILL.md 为入口。` }
  }
  if (totalChars > MAX_SKILL_INSTALL_TOTAL_CHARS) {
    return { ok: false, code: 'skill-source-too-large', message: '技能文件夹总大小超出安装上限（256K 字符）——请精简后重试。' }
  }
  const bundle = [manifest, ...kept]
  if (bundle.length > MAX_SKILL_INSTALL_FILES) {
    return { ok: false, code: 'skill-source-too-large', message: `技能包共 ${String(bundle.length)} 个文件，超过安装上限 ${String(MAX_SKILL_INSTALL_FILES)} 个——请精简后重试。` }
  }
  const hints = manifestHints(manifest.content)
  const id = (hints.name === undefined ? null : skillIdCandidate(hints.name)) ?? skillIdCandidate(dirName)
  return {
    ok: true,
    dirName,
    displayName: dirName,
    id,
    version: hints.version ?? '1.0.0',
    files: bundle,
    skipped,
  }
}
