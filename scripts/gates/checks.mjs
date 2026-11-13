/**
 * 门禁校验实现。每个 check 接收「仓库根 + 待校验条目」并返回 { passed, violations }，
 * 不自行读取全局状态、不抛异常——调用方（scripts/gate.mjs）负责收集与报告。
 *
 * 契约：violations 为人类可读的中文字符串数组，顺序与输入条目顺序一致；
 * 空数组表示通过。调用方依赖 `passed === (violations.length === 0)`。
 *
 * 本文件只保留 Sage 活跃门禁消费的判据；legacy 包级判据已随 Tier E 退役删除。
 */
const WHITELIST_PATTERNS_TO_SKIP = new Set(['*/', '*', '.gitignore'])

/**
 * 校验 .gitignore 白名单条目都指向磁盘上真实存在的路径（ADR-0013）。
 * @param {{gitignoreText: string, exists: (path: string) => boolean}} input 文件内容与路径存在性判定
 * @returns {{passed: boolean, violations: string[]}}
 */
export function checkGitignoreWhitelist({ gitignoreText, exists }) {
  const violations = []
  for (const line of gitignoreText.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('!')) continue

    const raw = trimmed.slice(1)
    if (WHITELIST_PATTERNS_TO_SKIP.has(raw)) continue

    const target = raw.replace(/^\//, '').replace(/\/\*\*$/, '').replace(/\/$/, '')
    if (target === '' || target.includes('*')) continue
    if (!exists(target)) {
      violations.push(`${target}: .gitignore 白名单条目指向不存在的路径（ADR-0013 禁止幽灵条目）`)
    }
  }
  return { passed: violations.length === 0, violations }
}

/**
 * 校验 vendor/dsh-desktop.pin 的 harness-submodule 字段与子模块实际 HEAD 一致（ADR-0008）。
 * @param {{pinText: string, submoduleSha: string}} input pin 文件内容与子模块实际 HEAD
 * @returns {{passed: boolean, violations: string[]}}
 */
export function checkPinConsistency({ pinText, submoduleSha }) {
  const violations = []
  const match = /^harness-submodule:\s*(.+)$/m.exec(pinText)
  const recorded = match ? match[1].trim() : undefined

  if (recorded === undefined) {
    violations.push('vendor/dsh-desktop.pin 缺少 harness-submodule 字段')
  } else if (recorded.startsWith('NOT-INITIALIZED')) {
    violations.push('vendor/dsh-desktop.pin 的 harness-submodule 仍为 NOT-INITIALIZED（ADR-0008 要求初始化）')
  } else if (recorded !== submoduleSha) {
    violations.push(
      `vendor/dsh-desktop.pin 记录的 harness-submodule（${recorded}）与 vendor/dsh-desktop/deepseek-harness 实际 HEAD（${submoduleSha}）不一致`,
    )
  }
  return { passed: violations.length === 0, violations }
}

/**
 * 校验 ADR 索引与文件一致、编号连续（ADR-0015）。
 * @param {{adrFiles: string[], indexText: string}} input ADR 文件路径列表与索引表内容
 * @returns {{passed: boolean, violations: string[]}}
 */
export function checkAdrIndex({ adrFiles, indexText }) {
  const violations = []
  const fileNumbers = adrFiles
    .map((path) => /ADR-(\d{4})\.md$/.exec(path)?.[1])
    .filter(Boolean)
    .map(Number)
    .sort((a, b) => a - b)

  const indexedNumbers = []
  for (const line of indexText.split('\n')) {
    if (!line.startsWith('|')) continue
    const match = /^\|\s*ADR-(\d{4})\s*\|/.exec(line)
    if (!match) continue
    const number = Number(match[1])
    indexedNumbers.push(number)
    const expected = `docs/adr/ADR-${match[1]}.md`
    if (!adrFiles.includes(expected)) violations.push(`${expected}：索引已登记但文件不存在`)
  }

  const sorted = [...indexedNumbers].sort((a, b) => a - b)
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] !== sorted[i - 1] + 1) {
      violations.push(
        `ADR 编号不连续：缺 ADR-${String(sorted[i - 1] + 1).padStart(4, '0')}（索引含 ${sorted[0]}, ${sorted[sorted.length - 1]}）`,
      )
      break
    }
  }
  if (fileNumbers.length !== indexedNumbers.length) {
    violations.push(`ADR 文件数（${fileNumbers.length}）与索引条目数（${indexedNumbers.length}）不一致`)
  }
  return { passed: violations.length === 0, violations }
}

/**
 * 校验 ADR 头部的「决策记录」链接可达，且**该 ADR 自己指向的那篇 Note** 正文回引其编号（ADR-0015）。
 *
 * 逐篇解析、逐篇回引：一篇 Note 只需回引指向它的那些 ADR（通常恰好一篇）。
 * 早期实现把 Note 路径写死成单值，于是「中心 Note 必须提到每一个带链接的 ADR」
 * 成了隐含要求——每新增一篇独立主题的 ADR，就得往无关的 Note 里补一行例外说明，
 * 而那行说明既不承载决策也无人维护。见
 * docs/notes/implemented/contract/2026-09-11-adr-note-links-per-note.md。
 *
 * @param {{adrDocs: Array<{path: string, text: string}>, readNote: (path: string) => string, exists: (path: string) => boolean}} input
 *   `readNote` 读取仓库根相对路径的 Note 正文；读不到时返回空串（自然判为未回引）。
 * @returns {{passed: boolean, violations: string[]}}
 */
export function checkAdrNoteLinks({ adrDocs, readNote, exists }) {
  const violations = []
  for (const { path, text } of adrDocs) {
    const number = /ADR-(\d{4})/.exec(path)?.[1]
    const match = /决策记录：\[Note\]\(([^)]+)\)/.exec(text)
    if (!match) continue

    const target = resolveDocLink(path, match[1])
    if (!exists(target)) {
      violations.push(`${path}：决策记录链接指向不存在的 Note（${target}）`)
      continue
    }
    if (number === undefined) continue

    if (!readNote(target).includes(`ADR-${number}`)) {
      violations.push(`${target}：正文未引用 ADR-${number}（由 ${path} 指向）`)
    }
  }
  return { passed: violations.length === 0, violations }
}

/**
 * 把文档内的相对链接归一化为仓库根相对路径（链接以所在文档目录为基准）。
 *
 * 导出是为了让 `pitfalls-playbook.mjs` 复用同一份实现：链接解析规则若有第二份
 * 拷贝，两边迟早对「锚点算不算路径」「`..` 越界怎么办」给出不同答案，而分歧只会
 * 在某个链接恰好踩到边界时暴露（ADR-0009：一份事实只有一个家）。
 * @param {string} fromPath 链接所在文档的仓库根相对路径
 * @param {string} link 链接字面量
 * @returns {string} 归一化后的仓库根相对路径
 */
export function resolveDocLink(fromPath, link) {
  const segments = fromPath.split('/').slice(0, -1)
  for (const part of link.split('/')) {
    if (part === '.' || part === '') continue
    if (part === '..') segments.pop()
    else segments.push(part)
  }
  return segments.join('/')
}

/** 行内 Markdown 链接。 */
const MD_LINK_RE = /\]\(([^)\s]+)\)/g

/** 围栏代码块的开闭（``` 或 ~~~）。 */
const MD_FENCE_RE = /^\s*(```|~~~)/

/**
 * 剥掉一行里的行内代码（`` `...` ``），只留下**会被当成链接**的文字。
 *
 * 为什么不写成一条正则：Markdown 的行内代码可以用 N 个反引号作定界符——引文本身含反引号时
 * 必须用两个。2026-09-14 实测四种引法，``/`[^`]*`/`` 只在**一种**上剥漏：
 *
 * | 写法 | 正则版 | 扫描器 |
 * | --- | --- | --- |
 * | `` `](x.md)` `` | 剥净 | 剥净 |
 * | `` `` `](x.md)` `` ``（引文含反引号） | 剥净 | 剥净 |
 * | `` ``](x.md)`` ``（引文不含反引号） | **漏出 `](x.md)`** | 剥净 |
 * | ``` ```](x.md)``` ``` | 剥净 | 剥净 |
 *
 * 漏的原因：正则先把开头那两个反引号当成一个**空代码段**吃掉，之后 `](x.md)` 与结尾的
 * 两个反引号都留了下来，于是它被判成真链接——误报只是换了个外壳，而引用缺陷原文恰恰是
 * 总账的正当写法。定界符长度必须**成对匹配**，所以按字符扫描。
 *
 * 未闭合的反引号**不吞掉行内其余内容**（只跳过那一个字符）：宁可多量，不放行——
 * 反向的失效方向会让整行链接静默不被校验（总账 P-11）。
 * @param {string} line 单行文本
 * @returns {string} 去掉行内代码后的文本
 */
function stripInlineCode(line) {
  let out = ''
  let i = 0
  while (i < line.length) {
    if (line[i] !== '`') {
      out += line[i]
      i += 1
      continue
    }
    let open = 0
    while (line[i + open] === '`') open += 1
    const closer = '`'.repeat(open)
    const end = line.indexOf(closer, i + open)
    if (end === -1) {
      out += line[i]
      i += 1
      continue
    }
    i = end + open
  }
  return out
}

/**
 * 取出 Markdown 文档里**真的会被当成链接**的那些位置：跳过围栏代码块与行内代码。
 *
 * 为什么「哪段文字算链接」必须只写一份（ADR-0009）：这条规则一开始住了两个家——
 * `docs-links.mjs` 有自己的 `linksIn`（跳代码块与行内代码），`pitfalls-playbook.mjs`
 * 另写了一份 `collectRelativeLinks`（不跳）。两份在各自的用例下都正确，分叉只在一种
 * 输入上暴露：**正文里逐字引用一条坏链接**。而总账的用途恰恰是逐字引用缺陷原文——
 * 2026-09-14 写 P-09 条目时，引用的那条随包死链 `](INSTALL-CARD.md)` 把总账自己判红了。
 *
 * 收成一家而不是「两边都改对」：同一份实现出现两次，下次分叉时照旧没有东西会说话
 * （总账 P-07）。因此本函数是这条规则的唯一 home，两个门禁都从这里取。
 *
 * 跳过而不是判红，是为了不让**引用缺陷原文**这种正确写法被冤枉：会误报的校验很快
 * 会被当成噪声关掉，那比没有校验更坏（总账 P-02 的同族）。代价是**行内代码里的真链接
 * 不会被校验**——这是一次显式取舍，钉在 `pitfalls-playbook.test.mjs` 的「真链接仍判红」
 * 用例上：跳过的是代码里的写法，不是一切。
 * @param {string} text Markdown 文档正文
 * @returns {Array<{line: number, link: string}>} 行号从 1 起（便于直接跳到出问题的那一行）
 */
export function collectDocLinks(text) {
  const out = []
  let fence = null
  const lines = String(text ?? '').split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const marker = MD_FENCE_RE.exec(line)
    if (marker) {
      // 只认与开启标记同种的闭合，避免 ``` 里的 ~~~ 被误当作结束。
      if (fence === null) fence = marker[1]
      else if (marker[1] === fence) fence = null
      continue
    }
    if (fence !== null) continue
    for (const match of stripInlineCode(line).matchAll(MD_LINK_RE)) {
      out.push({ line: i + 1, link: match[1] })
    }
  }
  return out
}

/**
 * 校验豁免登记只减不增、期限不延后、到期即失败（ADR-0014）。
 * @param {{exemptions: Array<Record<string, unknown>>, baseline: Array<Record<string, unknown>>, today: string}} input
 *   当前豁免条目、基线条目（上次提交状态）与今日日期（YYYY-MM-DD）
 * @returns {{passed: boolean, violations: string[]}}
 */
