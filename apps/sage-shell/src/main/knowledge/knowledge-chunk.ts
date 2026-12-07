/**
 * A06 (ADR-0493 D17): split one imported document into knowledge-sized chunks.
 *
 * The ticket asks for 256–1024 tokens with 10–20% overlap. There is no tokenizer in this process,
 * so the bound is expressed in characters — the conservative Chinese reading of a token. A chunk
 * targets ~600 characters, never exceeds 1200, and carries the previous chunk's tail (~100 chars,
 * ~17%) so a sentence cut at a boundary is still findable from either side.
 *
 * Blocks are markdown paragraphs (`\n\n`). A block longer than the cap is cut at the last sentence
 * or line break, never mid-way when a boundary exists in the second half of the window.
 */

const DEFAULT_TARGET_CHARS = 600
const DEFAULT_MAX_CHARS = 1200
const DEFAULT_OVERLAP_CHARS = 100

const BOUNDARY = ['。', '！', '？', '；', '\n', '. ', '! ', '? ']

function hardSplit(block: string, max: number): string[] {
  if (block.length <= max) return [block]
  const pieces: string[] = []
  let rest = block
  while (rest.length > max) {
    const window = rest.slice(0, max)
    let cut = -1
    for (const mark of BOUNDARY) {
      const at = window.lastIndexOf(mark)
      if (at > cut) cut = at + mark.length
    }
    const at = cut >= max / 2 ? cut : max
    pieces.push(rest.slice(0, at).trim())
    rest = rest.slice(at)
  }
  if (rest.trim() !== '') pieces.push(rest.trim())
  return pieces.filter((piece) => piece !== '')
}

interface StructuralBlock {
  readonly text: string
  readonly headingPath: readonly string[]
}

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*$/u
const FENCE_RE = /^(`{3,}|~{3,})/u

function isTableRowLine(line: string): boolean {
  const trimmed = line.trim()
  return trimmed.startsWith('|') && trimmed.includes('|', 1)
}

function docLabelFromContextHeader(contextHeader?: string): string | null {
  if (contextHeader === undefined) return null
  const trimmed = contextHeader.trim()
  const m = /^【文档：([^】]+)】$/u.exec(trimmed)
  return m !== null ? m[1]!.trim() : trimmed === '' ? null : trimmed
}

function formatBlockPrefix(headingPath: readonly string[], contextHeader?: string): string {
  const cleanHeader = contextHeader?.trim() ?? ''
  if (headingPath.length === 0) {
    return cleanHeader !== '' ? `${cleanHeader}\n` : ''
  }
  const docLabel = docLabelFromContextHeader(contextHeader)
  const parts = docLabel !== null ? [docLabel, ...headingPath] : [...headingPath]
  return `[${parts.join(' › ')}]\n`
}

function parseStructuralBlocks(normalized: string): StructuralBlock[] {
  const lines = normalized.split('\n')
  const blocks: StructuralBlock[] = []
  const headingStack: string[] = []
  let paraLines: string[] = []
  let paraHeading: readonly string[] = []

  const flushParagraph = () => {
    const joined = paraLines.join('\n').trim()
    if (joined !== '') {
      blocks.push({ text: joined, headingPath: paraHeading })
    }
    paraLines = []
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]!
    const trimmed = line.trim()

    // 1. Fenced code block (preserves blank lines inside ```...``` intact).
    const fenceMatch = FENCE_RE.exec(trimmed)
    if (fenceMatch !== null) {
      flushParagraph()
      const fenceChar = fenceMatch[1]![0]!
      const fenceLen = fenceMatch[1]!.length
      const fenceLines = [line]
      i += 1
      while (i < lines.length) {
        const inner = lines[i]!
        fenceLines.push(inner)
        const closeMatch = FENCE_RE.exec(inner.trim())
        if (closeMatch !== null && closeMatch[1]![0] === fenceChar && closeMatch[1]!.length >= fenceLen && inner.trim().slice(closeMatch[1]!.length).trim() === '') {
          i += 1
          break
        }
        i += 1
      }
      blocks.push({ text: fenceLines.join('\n').trim(), headingPath: [...headingStack] })
      continue
    }

    // 2. Markdown table (keeps header + rows together as one atomic block when within max).
    if (isTableRowLine(line)) {
      flushParagraph()
      const tableLines = [line.trimEnd()]
      i += 1
      while (i < lines.length && isTableRowLine(lines[i]!)) {
        tableLines.push(lines[i]!.trimEnd())
        i += 1
      }
      blocks.push({ text: tableLines.join('\n').trim(), headingPath: [...headingStack] })
      continue
    }

    // 3. ATX Heading (#..######) updates section breadcrumb stack cleanly.
    const headingMatch = HEADING_RE.exec(trimmed)
    if (headingMatch !== null) {
      flushParagraph()
      const level = headingMatch[1]!.length
      const title = headingMatch[2]!.trim()
      headingStack.length = Math.min(headingStack.length, level - 1)
      while (headingStack.length < level - 1) headingStack.push('')
      headingStack[level - 1] = title
      const activePath = headingStack.filter((h) => h !== '')
      blocks.push({ text: trimmed, headingPath: activePath })
      i += 1
      continue
    }

    // 4. Blank line closes current paragraph.
    if (trimmed === '') {
      flushParagraph()
      i += 1
      continue
    }

    if (paraLines.length === 0) {
      paraHeading = headingStack.filter((h) => h !== '')
    }
    paraLines.push(line)
    i += 1
  }
  flushParagraph()
  return blocks
}

export function chunkKnowledgeText(
  text: string,
  options: { readonly target?: number; readonly max?: number; readonly overlap?: number; readonly contextHeader?: string } = {},
): string[] {
  const target = options.target ?? DEFAULT_TARGET_CHARS
  const max = options.max ?? DEFAULT_MAX_CHARS
  const overlap = options.overlap ?? DEFAULT_OVERLAP_CHARS
  const normalized = text.replace(/\r\n?/gu, '\n').trim()
  if (normalized === '') return []

  const rawBlocks = parseStructuralBlocks(normalized)
  const expanded: StructuralBlock[] = []
  for (const block of rawBlocks) {
    const prefixLen = formatBlockPrefix(block.headingPath, options.contextHeader).length
    const effectiveMax = Math.max(120, max - prefixLen)
    for (const piece of hardSplit(block.text, effectiveMax)) {
      expanded.push({ text: piece, headingPath: block.headingPath })
    }
  }

  const chunks: string[] = []
  let current = ''
  let currentPrefix = formatBlockPrefix(expanded[0]?.headingPath ?? [], options.contextHeader)
  for (const block of expanded) {
    const nextPrefix = formatBlockPrefix(block.headingPath, options.contextHeader)
    const candidate = current === '' ? block.text : `${current}\n\n${block.text}`
    const prefixChanged = current !== '' && nextPrefix !== currentPrefix
    if (current === '' || (!prefixChanged && candidate.length <= target && candidate.length + currentPrefix.length <= max)) {
      if (current === '') currentPrefix = nextPrefix
      current = candidate
      continue
    }
    chunks.push(`${currentPrefix}${current}`)
    const carry = prefixChanged ? '' : current.slice(-overlap).trim()
    const carried = carry === '' ? block.text : `${carry}\n\n${block.text}`
    const maxBody = Math.max(120, max - nextPrefix.length)
    current = carried.length <= maxBody ? carried : block.text
    currentPrefix = nextPrefix
  }
  if (current.trim() !== '') chunks.push(`${currentPrefix}${current}`)
  return chunks
}

/** A20: CSV-aware chunker — preserves the header row on every bounded row group so tabular values stay paired with column names. */
export function chunkCsvKnowledgeText(csvText: string, fileName: string, maxChars = DEFAULT_MAX_CHARS): string[] {
  const lines = csvText.replace(/\r\n?/gu, '\n').split('\n').map((l) => l.trim()).filter((l) => l !== '')
  if (lines.length === 0) return []
  const header = lines[0]!
  const prefix = `【表格：${fileName}｜表头：${header}】`
  if (lines.length === 1) return [prefix]
  const chunks: string[] = []
  let rows: string[] = []
  let currentLen = prefix.length
  for (const row of lines.slice(1)) {
    const clipped = row.length > maxChars - prefix.length - 4 ? row.slice(0, Math.max(80, maxChars - prefix.length - 4)) : row
    if (rows.length > 0 && currentLen + clipped.length + 1 > maxChars) {
      chunks.push(`${prefix}\n${rows.join('\n')}`)
      rows = []
      currentLen = prefix.length
    }
    rows.push(clipped)
    currentLen += clipped.length + 1
  }
  if (rows.length > 0) chunks.push(`${prefix}\n${rows.join('\n')}`)
  return chunks
}
