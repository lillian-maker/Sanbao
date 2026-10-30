---
title: Note 数字漂移——本会话 13 份 Note 的复核与最小机制建议
doc_type: architecture
module: docs
topic: note-numeric-drift
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# Note 数字漂移

只读分析。唯一写入是本文件。

## 结论（先给推荐）

1. 本会话沉淀 **13 份 Note**，**13 份都含具体数字**；其中至少 10 份含「代码派生的结构计数」（字段数、覆盖率、包数、规则数）。
2. **没有任何机制**校验这些数字与代码一致。现有 gate 只校验链接、ADR 结构与生成物派生面。
3. 本轮连续出现两次数字错误（36→34；20 个字段先标「需运行时」后改「可离线」），证明纯人工复核不可靠。
4. **推荐：做一个窄机制**——只针对「结构计数类 Note」的 `sage-facts` 块，脚本复算固定 key 并校验算术不变量；**不做全量数字校验**，不把命令写进 Note，不回溯改造全部 13 份。
5. 先作为手动脚本，连续两轮无误报后再考虑进 gate。

## 1. 本会话 Note 清单与数字含量

| # | Note | 行数 | 含数字行 | 结构计数示例 |
| --- | --- | --- | --- | --- |
| 1 | `2026-10-18-composed-surface-package-assembly.md` | 58 | 20 | 29 包 / 27 声明 / Packages +602/603 |
| 2 | `2026-10-18-renderer-plugin-surface-options.md` | 155 | 61 | 9 个平台 seed / 文件数 7–12 |
| 3 | `2026-10-18-first-run-loop-probe.md` | 84 | 36 | 7 步 / 257 spec / 44 tests |
| 4 | `2026-10-18-compatibility-inputs-race.md` | 85 | 22 | 4 条 rule / 8 个分支 |
| 5 | `2026-10-18-matrix-republish-procedure.md` | 112 | 57 | 4 个 publication / 2 个工具 |
| 6 | `2026-10-18-assembly-staleness-gate-design.md` | 111 | 46 | 602/603 包 / 5–10 秒 |
| 7 | `2026-10-18-assembly-staleness-gate-implementation.md` | 123 | 57 | 2 个 digest / 3 个文件 |
| 8 | `2026-10-18-matrix-republish-preflight.md` | 191 | 65 | 4 个文件 / 尺寸 2398/1525/455/4681 |
| 9 | `2026-10-18-matrix-republish-risk.md` | 175 | 84 | 6 类文件 / 4 个 spec |
| 10 | `2026-10-18-gate-overlay-and-capability-increment.md` | 165 | 62 | 8 个分支 / 3 个输入 |
| 11 | `2026-10-18-gate-coverage-completeness.md` | 140 | 89 | 37 字段 / 6 当前 / 34 订正后 |
| 12 | `2026-10-18-gate-coverage-phasing.md` | 130 | 63 | 6/11/17/2/34 |
| 13 | `2026-10-18-compute-descriptor-body-extraction.md` | 135 | 60 | 8 个输入 / 34/3 |

统计口径：`grep -cE '[0-9]'`（含行号、digest、commit 与结构计数）。

## 2. 现有机制

1. `docs-link-integrity`（`scripts/gate.mjs:1742`）：只校验相对链接可达。
2. `adr-agent-records`（`scripts/gate.mjs:1272`）：只校验 ADR 决策块与派生账本一致；明确不校验 Note 数字（`scripts/gates/adr-agent-records.mjs:41` 把 Note 四段完整性列为射程外）。
3. `catalog-fresh`（`scripts/gate.mjs:542`）：只校验生成式目录墙与 manifest 一致。
4. 结论：Note 正文里的数字没有任何自动复核。它们是散文。

## 3. 本轮两次数字错误

1. **36 → 34**：P1-T37/P1-T38 把 `defaultPresetId` 当静态值，漏掉两个依赖它的 `behaviorConfigurationDigest`；P1-T40 发现并订正（提交 `90b18d28`）。
2. **20 个字段「需运行时」→「可离线」**：P1-T36 把 PMAP 组标错；P1-T37 更正（`runtime-inventory-pmap.ts:16` 的 `materialized-static`）。

两次都不是计算器错误，而是**对来源的判定错误**；但它们都以「数字」的形式进入 Note。机制应优先拦住「来源判定变化后数字未跟着变」。

## 4. 最小方案：`sage-facts` 块 + 固定 key 复算

### 形式

在 Note 末尾加一个 HTML 注释块（渲染不可见，脚本可读）：

```html
<!-- sage-facts
descriptor.fields = 37
gate.coverage.current = 6
gate.coverage.max = 34
gate.coverage.runtime = 3
composed.packages = 1
matrix.rules = 4
-->
```

### 脚本

`scripts/check-note-facts.mjs`（手动运行，先不进 gate）：

1. 扫描 `docs/notes/**/*.md`，解析 `sage-facts` 块。
2. 对每个 key 用**固定实现**复算，未注册的 key 直接失败（禁止 Note 自带命令）。
3. 校验算术不变量：
   - `gate.coverage.current + (增量) = gate.coverage.max`；
   - `gate.coverage.max + gate.coverage.runtime = descriptor.fields`；
   - 覆盖率不超过字段总数。
4. 输出 `file:key: expected=… actual=…`，任一不符 exit 1。

### 固定 key 的初始集合（5 个）

1. `descriptor.fields`：解析 `runtime-inventory-provider.ts` 的 `descriptorBody` 对象字面量，数叶子字段（AST）。
2. `composed.packages`：`layout.ts` 的 `COMPOSED_PACKAGES` 长度（AST 或 import lib）。
3. `matrix.rules`：`publications/session-prompt.compatibility-matrix-bundle.json` 的 `canonicalMatrix.rules.length`。
4. `gate.coverage.current` / `gate.coverage.max` / `gate.coverage.runtime`：从 Note 自己的分类表推导不变量（脚本只校验算术，不重新判定语义）。
5. `hook.violations`：复用 `scripts/check-hook-order.mjs` 的输出（已有）。

### 为什么不让 Note 自带命令

Note 可以写任意 `check:` 命令，检查脚本执行它 = 任何能改 Note 的人都能在 CI 里执行代码。这是 RCE 面；拒绝。

### 为什么不复算「语义分类」

「哪 34 个字段可离线」依赖对每个字段来源的判定；把判定写成脚本等于把设计文档变成代码，且会在判定变化时制造第二事实源。脚本只校验**算术一致**与**代码可数的总量**（字段总数、包数、规则数），分类本身仍由作者负责。

## 5. 代价

1. **写作**：结构计数类 Note 多 5–7 行 facts 块；非结构类 Note 不需要。
2. **实现**：一个脚本约 150–250 行（TypeScript AST 已可用，无新依赖）。
3. **维护**：新增 key 需要改脚本；这是有意的门槛，避免 Note 自带表达式。
4. **误报**：字段总数量法（叶子字段）必须与作者的分类口径一致；若口径不同，先对齐口径再写 facts。
5. **不覆盖**：测试计数、`Packages: +N`、digest、行号、文件大小——这些是时点读数，不是稳定事实；应写「读数时间 + 命令」，不进入 facts。

## 6. 推荐

**做，但只做窄的。**

1. 适用范围：只对**结构计数类 Note**（覆盖率、字段数、包数、规则数）启用 `sage-facts`。
2. 首批试点：本会话的 P1-T37/P1-T38/P1-T40 三份 coverage Note（它们正是出错的那类）。
3. 不回溯改造其余 10 份；它们的历史数字保留原文，必要时用「订正」节处理。
4. 实施顺序：
   - 第一步：写 `scripts/check-note-facts.mjs`，手动运行（**已完成**）；
   - 第二步：三份试点 Note 加 facts 块（**已完成**）；
   - 第三步：连续两轮无 false alarm 后，再评估是否进 `pnpm run gate`（**已由 [ADR-0423](../../../adr/ADR-0423.md) 接入 `test/app-service-wiring.spec.ts`，随 `sage-shell-quality` 每次门禁执行**）；
   - 第四步：新 Note 默认遵循该约定，旧 Note 不动。
5. 明确不做：全量数字校验、Note 内嵌可执行命令、对时点读数建 facts。

## 7. 引用

1. 现有 gate：`scripts/gate.mjs:542`（catalog-fresh）、`:1272`（adr-agent-records）、`:1742`（docs-link-integrity）。
2. Note 数字不在射程：`scripts/gates/adr-agent-records.mjs:41`。
3. 字段总数来源：`src/main/runtime-inventory-provider.ts:398-470`。
4. 包数来源：`src/profile/layout.ts` 的 `COMPOSED_PACKAGES`。
5. 规则数来源：`publications/session-prompt.compatibility-matrix-bundle.json`。
6. 现有 hook 检查脚本：`apps/sage-shell/scripts/check-hook-order.mjs`。