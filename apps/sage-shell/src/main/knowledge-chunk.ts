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

export function chunkKnowledgeText(
  text: string,
  options: { readonly target?: number; readonly max?: number; readonly overlap?: number } = {},
): string[] {
  const target = options.target ?? DEFAULT_TARGET_CHARS
  const max = options.max ?? DEFAULT_MAX_CHARS
  const overlap = options.overlap ?? DEFAULT_OVERLAP_CHARS
  const normalized = text.replace(/\r\n?/gu, '\n').trim()
  if (normalized === '') return []
  const blocks = normalized
    .split(/\n{2,}/u)
    .map((block) => block.trim())
    .filter((block) => block !== '')
    .flatMap((block) => hardSplit(block, max))

  const chunks: string[] = []
  let current = ''
  for (const block of blocks) {
    const candidate = current === '' ? block : `${current}\n\n${block}`
    if (current === '' || candidate.length <= target) {
      current = candidate
      continue
    }
    chunks.push(current)
    const carry = current.slice(-overlap).trim()
    const carried = carry === '' ? block : `${carry}\n\n${block}`
    current = carried.length <= max ? carried : block
  }
  if (current.trim() !== '') chunks.push(current)
  return chunks
}
