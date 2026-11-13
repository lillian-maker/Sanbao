import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function collectSourceText(dir) {
  const chunks = []
  const visit = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) visit(full)
      else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        chunks.push(readFileSync(full, 'utf8'))
      }
    }
  }
  visit(dir)
  return chunks.join('\n')
}

export function checkManualStorageClaims({ manualText, sourceText }) {
  const violations = []
  let checkedCount = 0
  let sectionActive = false
  const lines = manualText.split(/\r?\n/u)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^#{1,6}\s/u.test(line)) {
      sectionActive = line.includes('[可用]')
    }
    const active = line.includes('[可用]')
      || (sectionActive && !line.includes('[部分]') && !line.includes('[未通]') && !line.includes('[已隐藏]'))
    if (!active) continue
    if (line.includes('红例：') || line.includes('sage-manual-storage-claims')) continue
    const matches = [...line.matchAll(/\$SAGE_ROOT\/([A-Za-z0-9_./<>-]+)/gu)]
    for (const match of matches) {
      const rawRel = match[1] ?? ''
      const cleanRel = rawRel.replace(/<[^>]+>/gu, '').replace(/\/+/gu, '/').replace(/^\/|\/$/gu, '')
      if (cleanRel === '') continue
      checkedCount += 1
      const leaf = basename(cleanRel)
      const segments = cleanRel.split('/').filter(Boolean)
      const hasEvidence = sourceText.includes(cleanRel)
        || (leaf.includes('.') && sourceText.includes(leaf))
        || (segments.length >= 2 && segments.every((seg) => sourceText.includes(seg)))
      if (!hasEvidence) {
        violations.push(`line ${String(i + 1)}: claimed [可用] storage path $SAGE_ROOT/${rawRel} has no evidence in apps/sage-shell/src`)
      }
    }
  }
  return { ok: violations.length === 0, checkedCount, violations }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))
  const manualPath = join(repoRoot, 'docs/product/product-manual-sage-user-guide-and-closure-roadmap-stable.md')
  const srcRoot = join(repoRoot, 'apps/sage-shell/src')
  const result = checkManualStorageClaims({
    manualText: readFileSync(manualPath, 'utf8'),
    sourceText: collectSourceText(srcRoot),
  })
  if (!result.ok) {
    for (const v of result.violations) process.stderr.write(`${v}\n`)
    process.exit(1)
  }
  process.stdout.write(`ok sage-manual-storage-claims (checked=${String(result.checkedCount)})\n`)
}
