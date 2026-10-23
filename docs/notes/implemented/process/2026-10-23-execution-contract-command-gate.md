---
title: 执行合同里的命令现在有门禁——判者路径失效三周无人发现
doc_type: process
module: sage-shell
topic: execution-contract-command-gate
status: stable
created: 2026-10-23
updated: 2026-10-23
owner: self
source: human+ai
---

# 执行合同里的命令现在有门禁

对应决策：[ADR-0394](../../../adr/ADR-0394.md)。

## Problem

外部方案对 Sage 仓做了只读实测，报出五个问题。我逐条复核，其中三条是**可实测的失效**：

| 声称 | 我的实测 |
|---|---|
| `LOOP.md` §3 判者命令指向 `/Users/lute/project/Sage-ui-wiring-design` | 目录不存在；`/Users/` 绝对路径 3 处 |
| 指向 `tools/verify_ticket.mjs` | 文件不存在；实际在 `scripts/design-loop/verify_ticket.mjs` |
| §1 判据 3 写 `node scripts/test.mjs run` | 仓根无此脚本、根 `package.json` 无 `test` script，实跑 `MODULE_NOT_FOUND` |

第三条最重。`LOOP.md` 是设计 loop 的执行合同，§1 列了五条机器判据，
**第 3 条此前从未真正执行过**。

判者是这套 loop 唯一的独立验收环节。它跑不起来，意味着所有票据的「绿到可审」
都没有机器证据——而人不会发现，因为合同看上去完整。

根因不是「写错路径」。收纳时 `docs/design-loop/README.md` 明确写过
「链接已机械重写（211 条），**正文未改**」。链接有 `gate:docs-link-integrity` 管，
**命令行不是链接**，所以没有任何东西会说话。

`AGENTS.md` 早有「禁止新增用户机器绝对仓路径」，但 `sage-base-path-hygiene`
扫的是 `.mjs`/`.ts` 入口，对文档没生效。规则存在，执行面窄于规则的断言范围。

## Decision

五条，详见 ADR-0394。这里只记实施时最容易被下一个人改回去的三处。

### 射程必须显式，且不含历史证据

模块不提供「扫全仓」的默认值。实测放开到全仓 1060 篇 Markdown：报出 794 条违规、
覆盖 21.6%，抽样后绝大部分是 `docs/superpowers/plans/` 里「当时在另一个仓库怎么跑」的记录。

在历史证据上报红，会让整项被当成噪声关掉——那比没有校验更坏。

### `cd` 感知不是优化，是避免误报的前提

`cd apps/sage-shell && node scripts/test.mjs run` 里的脚本是相对**子包**的。
不认这件事就会把合法路径判红。补丁作者在开发时踩过这个坑，第一版误报了 `scripts/test.mjs`。

判据：`extractCommandTargets` 返回 `cwd`，调用方按 `join(cwd, scriptPath)` 解析。

### 无守卫的票要有出口，但不能有假出口

`§1.5` 要求「至少一条变异红」，纯文档/纯样式/纯文案票没有守卫可反转。
原来只有两个出口：跳过（无人记录）或伪造「跑了」。

新出口：改为**反向断言**（证明改动前该断言必然失败）。连反向断言都写不出，
`§6` 记 `no-machine-evidence` 且不计入「绿到可审」。

这一条允许票据不合格，而不是让它伪装成合格。

## Alternatives considered

**A. 只修路径，不加门禁。**
拒绝。修完当天有效，下一个写文档的人会再犯。这次失效活了超过三周没人发现，
说明「靠人记得」已经失效过一次。

**B. 射程放到全仓。**
拒绝，见上：794 条里绝大部分是误报。

**C. 在 `docs-link-integrity` 里顺手加命令校验。**
拒绝。两者射程不同（链接查 `docs/` 全部 + 根两份；命令只查 5 篇活合同）。
合在一起会让一方射程被迫缩水或扩张，两份不同的事实共用一个家。

**D. 把 `AGENTS.md` 的长句直接删掉。**
拒绝。那是删事实，不是搬事实。

## Consequences

### 正面

- 执行合同里的命令有门禁守着；判者任何人可跑。
- `AGENTS.md` 每会话常驻体积 21560 → 11524 字节（−46%）。
- 账本能区分「机器判的」与「人签的」。

### 代价

- 门禁 44 → 46 项。
- `AGENTS.md` 的信息密度变了：判断「是否涉及某主题」要读表再点进链接，多一步。
  换来的是不再有两份会漂移的复述。

### 我在应用时自己犯的两个错

记下来是因为它们都属于同一类「仪器说它做了，其实没做」：

1. **门禁注册的 guard 写错**：我用 `if "'loop-command-paths'" in s` 判断是否已注册，
   结果匹配到了 `CHECKS` 里的检查定义本身，于是跳过了真正该改的 `SAGE_CHECK_NAMES`。
   门禁进了 `CHECKS` 但没进 Sage 名单，`--list --scope sage` 里找不到它。

2. **结果形状写错**：我把 `skipped: 0` 塞进返回值，而 legacy 契约要求 `skipped` 是布尔值，
   聚合层报 `legacy skipped must be boolean`。docs-link-integrity 只返回 `{passed, violations}`——
   其余由聚合层补。照抄现成形状就好，我多写了一个字段。

另有一处不是我的错但值得一提：`sage-base-path-hygiene` 抓到了我在 remediation 文案里
写的 `/Users/lute/...`。那条规则本来只扫源码入口，但它扫到了 `gate.mjs` 的字符串。
门禁比它的说明更严——这次是好事。

### 未覆盖（登记，不是完成）

1. **并行边界的文件层化没做成脚本。** 「哪些文件属于 route authority」需要领域判断，
   脚本猜不了。`LOOP.md §2` 已有两条文件级约束可作模板。
2. **`verify_ticket.mjs` 自己没有 selftest。** 这正是它的路径死掉却没人发现的原因。
   本批只保证「合同里的路径是对的」，不保证「判者本身是对的」。
3. `LIVE_CONTRACT_SCOPE` 只有 5 篇。若某篇历史证据里确有仍在用的命令，
   **正确做法是把命令搬到活合同里**，而不是加进射程。
