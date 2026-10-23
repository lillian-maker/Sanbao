/**
 * 「执行合同里的命令，脚本真的存在吗」校验项。
 *
 * ## 为什么需要它
 *
 * `docs/design-loop/tickets/LOOP.md` 是那套 loop 的执行合同，它的 §3 写着判者（judge）怎么跑：
 *
 * ```text
 * cd /Users/lute/project/Sage-ui-wiring-design
 * node tools/verify_ticket.mjs --ticket <NNN> ...
 * ```
 *
 * 2026-10-23 实测：那个目录不存在，`tools/verify_ticket.mjs` 也不存在（脚本实际住在
 * `scripts/design-loop/verify_ticket.mjs`）。也就是说这份合同唯一的「独立且确定性」验收环节
 * **跑不起来**，而它看上去完整——没有一个字是错的，除了它指向的地方。
 *
 * 这正是总账 P-01 的形状，而且是它最贵的一种：`docs/design-loop/README.md` 收纳时明确写过
 * 「链接已机械重写（211 条），**正文未改**」。链接有 `gate:docs-link-integrity` 管，
 * **命令行不是链接**，所以没有任何东西会说话。合同里三条 `/Users/lute` 绝对路径同时也违反
 * `AGENTS.md`「禁止新增用户机器绝对仓路径」——那条规则只对代码和测试生效，对文档没生效（P-03）。
 *
 * ## 本项检查什么
 *
 * 扫描指定 Markdown 的**代码块与行内代码**里的命令行，抽出两类目标，验证它们在仓内存在：
 *
 * 1. `node <path>.mjs|.js|.cjs|.ts>` —— 脚本路径
 * 2. `pnpm run <script>` / `npm run <script>` —— 需要仓库根 `package.json` 的 `scripts` 有该键
 *
 * 另加一条独立判据：这些文档里**不得出现用户机器绝对路径**（`/Users/<name>/`、`/home/<name>/`、
 * `C:\Users\<name>\`）。原因同上——规则只拦代码，文档不受拦。
 *
 * ## 本项**不**检查什么（诚实写清楚，免得被当成全覆盖）
 *
 * 1. **不做 shell 语义解析**。命令是逐行正则抽取的，`&&` / `||` / 管道只取每个可直接识别的
 *    `node ...` 与 `pnpm run ...` 段。写在 `$(...)` 或变量里的路径不解析——那需要真 shell，
 *    而本项的价值在于**对已写下的字面量**说话，不在于模拟执行。
 * 2. **不验证脚本能跑**。只验证路径存在。脚本存在但崩了是另一项的事。
 * 3. **不覆盖 `cd` 之后的工作目录语义**。合同里 `cd /A && node tools/x.mjs` 的 `tools/x.mjs`
 *    是**相对 /A** 的，本项按文档所在仓的根解析。合同搬迁后这种写法必然判红——这是设计意图：
 *    搬迁就该改合同，而不是让读者自己脑补新路径。
 * 4. 扫描范围由调用方给出，本项不自行决定射程。
 *
 * @module
 */

/**
 * 射程：**只查活合同，不查历史证据**。
 *
 * 这是本项最重要的一条设计约束，来自一次实测：
 * 把射程放开到全仓 1060 篇 Markdown 时，报出 794 条违规、覆盖 21.6% 的文档——
 * 而抽样后绝大部分是**误报**：`docs/superpowers/plans/` 下的文件是历史实施计划，
 * 里面写的 `cd /Users/lute/project/Magpie-Horch && pnpm run gate` 记的是
 * 「当时在另一个仓库里怎么跑」，不是任何人现在该执行的命令。
 *
 * 一项会误报的校验很快会被当成噪声关掉，那比没有校验更坏（P-02 同族）。
 * 所以射程必须由调用方**显式给出**，且本模块不提供「扫全仓」的默认值。
 */
export const LIVE_CONTRACT_SCOPE = [
  // loop 执行合同与判者（本项存在的理由）
  'docs/design-loop/tickets/LOOP.md',
  'docs/design-loop/README.md',
  // 当前任务入口：票据写着依赖与验收，读者会照着跑
  'docs/plans/2026-10-05-sanbao-in-sage-integration-tickets.md',
  // 常驻规则：它的命令每个会话都会读
  'AGENTS.md',
  'README.md',
]

/**
 * 明确排除的历史证据目录——**不是**因为它们该被原谅，而是因为它们记的是当时的事实。
 * 判据：这篇文档描述的是「现在该怎么做」还是「当时怎么做」？
 * 前者进射程，后者留在射程外（若其中确有仍在用的命令，应把命令搬到活合同里）。
 */
export const HISTORICAL_EVIDENCE_DIRS = [
  'docs/superpowers/plans/',
  'docs/superpowers/specs/',
  'docs/research/',
  'docs/notes/',
  'docs/adr/',
]

/** 需要用户机器绝对路径判红的前缀。 */
const MACHINE_ABSOLUTE = [
  /\/Users\/[A-Za-z0-9._-]+\//,
  /\/home\/[A-Za-z0-9._-]+\//,
  /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/,
]

/**
 * 从文本里抽出所有代码片段（围栏代码块 + 行内代码）。
 *
 * 与 `gate:docs-link-integrity` 同一个理由：正文里的示例不该被当成命令。
 * 只取代码片段是有意的保守选择——**会误报的校验很快会被当成噪声关掉**。
 * @param {string} text 文档正文
 * @returns {string[]} 代码片段（每个元素是一段或一行）
 */
export function extractCodeFragments(text) {
  const fragments = []
  const fence = /```[^\n]*\n([\s\S]*?)```/g
  let m
  while ((m = fence.exec(text)) !== null) fragments.push(m[1])
  // 行内代码：反引号包裹且不含换行
  const inline = /`([^`\n]+)`/g
  while ((m = inline.exec(text)) !== null) fragments.push(m[1])
  return fragments
}

/**
 * 从一段代码里抽出「在哪个目录跑」与「跑什么」。
 *
 * 关键点：合同里的命令常常是 `cd <子包> && node scripts/x.mjs`。`scripts/x.mjs` 是
 * **相对于那个 cd 目标**的，不是相对仓库根。不认这件事就会把合法的子包相对路径判红——
 * 一项会误报的校验很快会被当成噪声关掉（P-02 的同族）。
 *
 * 因此本函数返回 `cwd`（仓库根相对，默认为 `''`），由调用方按 `join(cwd, scriptPath)` 解析。
 *
 * @param {string} code 代码片段
 * @returns {{cwd: string, scriptPaths: string[], packageScripts: string[]}}
 */
export function extractCommandTargets(code) {
  const scriptPaths = []
  const packageScripts = []

  // 取本行/本段里**最后一个** cd 目标作为工作目录（`cd a && cd b` 视为 b）
  let cwd = ''
  const cdRe = /\bcd\s+([^\s&;|]+)/g
  let cd
  while ((cd = cdRe.exec(code)) !== null) {
    const target = cd[1].replace(/["']/g, '')
    if (target.startsWith('/') || /^[A-Za-z]:\\/.test(target)) {
      // 机器绝对路径：交给 absolute-path 判据报，这里不当作仓内 cwd
      cwd = ''
      continue
    }
    cwd = target.replace(/^\.\//, '').replace(/\/+$/, '')
  }

  // node <path>  —— 允许前置 npx / 环境变量赋值
  const nodeRe = /\bnode\s+(?:--[a-z-]+\s+)*([\w./@-]+\.(?:mjs|cjs|js|ts))/g
  let m
  while ((m = nodeRe.exec(code)) !== null) scriptPaths.push(m[1])
  // pnpm run / npm run / 裸 pnpm <script>
  const pmRe = /\b(?:pnpm|npm)\s+(?:run\s+)?([A-Za-z0-9:_-]+)/g
  while ((m = pmRe.exec(code)) !== null) {
    const name = m[1]
    if (['install', 'add', 'i', 'exec', 'dlx', 'why', 'list', 'ls', 'ci'].includes(name)) continue
    packageScripts.push(name)
  }
  return { cwd, scriptPaths, packageScripts }
}

/**
 * 校验一批执行合同文档里的命令目标都存在。
 *
 * 纯函数：文件存在性与 package 脚本表都由调用方提供，便于用固定数据做正反例。
 *
 * @param {{
 *   docs: Array<{path: string, text: string}>,
 *   scriptExists: (repoRelativePath: string) => boolean,
 *   packageScriptsFor: (scope: string) => string[] | null,
 *   absolutePathAllowed?: (docPath: string) => boolean,
 * }} input
 *   `scriptExists` / `packageScriptsFor` 都以**仓库根相对路径**为基准，`scope` 为 `''`（根）
 *   或子包路径（如 `apps/sage-shell`）。`packageScriptsFor` 返回 `null` 表示取不到——
 *   此时判红，因为「取不到」与「都干净」必须可区分。`absolutePathAllowed` 用于放行
 *   「故意验证绝对路径会判红的 fixture」这类文档。
 * @returns {{passed: boolean, violations: string[]}}
 */
export function checkLoopCommandPaths({
  docs,
  scriptExists,
  packageScriptsFor,
  absolutePathAllowed = () => false,
}) {
  const violations = []

  // 空射程必须判红：收集器一旦失效（目录改名、glob 写错），本项会以「零违规」通过，
  // 而它看上去和「所有命令都可达」一模一样。这与 docs-link-integrity 同一条纪律。
  if (docs.length === 0) {
    return {
      passed: false,
      violations: ['未扫到任何执行合同文档——收集器失效时本项会真空绿，故此处判红'],
    }
  }

  for (const doc of docs) {
    // 机器绝对路径：对整篇判，不只是代码片段——正文里写绝对路径同样把「不可复现」伪装成「有路径」
    if (!absolutePathAllowed(doc.path)) {
      const lines = doc.text.split('\n')
      lines.forEach((line, index) => {
        for (const re of MACHINE_ABSOLUTE) {
          const hit = line.match(re)
          if (hit) {
            violations.push(
              `${doc.path}:${index + 1}: 出现用户机器绝对路径（${hit[0]}…）——`
                + '执行合同必须能被任何人重跑，绝对路径把它变成只有一台机器可执行；'
                + '用 `git rev-parse --show-toplevel` 或脚本自身位置定位仓根',
            )
            break
          }
        }
      })
    }

    for (const code of extractCodeFragments(doc.text)) {
      const { cwd, scriptPaths, packageScripts: names } = extractCommandTargets(code)
      for (const scriptPath of scriptPaths) {
        if (scriptPath.startsWith('/') || /^[A-Za-z]:\\/.test(scriptPath)) {
          continue // 绝对路径已在上面的判据里报过，不重复计
        }
        const normalized = scriptPath.replace(/^\.\//, '')
        const resolved = cwd ? `${cwd}/${normalized}` : normalized
        if (!scriptExists(resolved)) {
          violations.push(
            `${doc.path}: 命令里的脚本不存在（node ${scriptPath} → 解析为 ${resolved}）——`
              + '合同写的路径与仓库实际位置不一致时，判者跑不起来，而合同看上去是完整的；'
              + '读者需要的是解析后的路径，让他自己去算 cwd 就是当初写错的那一步',
          )
        }
      }
      for (const name of names) {
        // 子包内的 pnpm run 查子包 package.json；根目录下的查根
        const scope = cwd || ''
        const scriptsFor = packageScriptsFor(scope)
        if (scriptsFor === null) {
          violations.push(
            `${doc.path}: 取不到 ${scope || '根'}/package.json 的 scripts——`
              + `本项无法核对 \`${name}\`（不是「都干净」）`,
          )
          continue
        }
        if (!scriptsFor.includes(name)) {
          violations.push(
            `${doc.path}: 命令里的 package script 不存在（${name}，在 ${scope || '根'}/ 下解析）——`
              + '该 package.json 的 scripts 里没有这个键，命令会以「missing script」失败',
          )
        }
      }
    }
  }

  return { passed: violations.length === 0, violations }
}
