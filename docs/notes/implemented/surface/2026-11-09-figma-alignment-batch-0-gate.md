---
title: Figma 对齐批 0：先建对齐门禁、拆掉钉噪音的断言，让门禁先红
doc_type: note
module: sage-shell
topic: figma-alignment-batch-0
status: implemented
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# Figma 对齐批 0：先建对齐门禁、拆掉钉噪音的断言，让门禁先红

- 日期：2026-11-09
- 决策依据：[ADR-0448](../../../adr/ADR-0448.md) D1 / D2 / D10
- 方案：[MECE 排查对比方案](../../../plans/2026-11-09-figma-final-mece-audit-plan.md) 第 5 节「批 0」
- 契约：[Figma 壳层界面契约](../../../specs/2026-11-09-figma-final-surface-contract.json)
- 复发故障：[P-80](../../../pitfalls-playbook.md#p-80--测试把缺陷钉成契约--仪器从实现抄期望值决策写进-adr-三轮后代码原样)
- 基线：`main` @ `c51c1aa0`

## Problem

1. ADR-0438 D3/D4 批准移除的 mode-tabs 与「运行模式」入口，三批收敛后仍在 `desktop-sidebar-shell.tsx:291-309` 渲染；「工作区待接入 / 运行模式未知 / 模型凭据未配置」三枚 chip 与首页就绪条件条同样在屏。这些文字在 Figma 最终版 104 帧中 0 命中。
2. 它们受两层保护：`desktop-page.spec.tsx` 把它们写成正向断言（删即 `sage-shell-quality` 红）；`all-pages-sweep` 的页面清单从侧栏实现抄（注释原文 mirroring `PAGES`），只能证「能渲染」。
3. 全仓 `scripts/` 对 figma 0 命中。没有任何机制拿设计稿当期望值。

直接删噪音会重复 ADR-0442 三批的路径：没有对照设计稿的机制，下一次补丁会复辟。

## Decision

1. **新增契约** `docs/specs/2026-11-09-figma-final-surface-contract.json`：侧栏 brandRow / navigation（7 项定序）/ belowDivider、10 条禁止词（每条带 Figma 命中数，全部 0）、1 条首页必备词（「试试这些」，8 帧命中）、4 个壳层文件、Page 联合文件、12 页 sweep 清单。
2. **新增门禁** `figma-surface-alignment`（`scripts/gates/figma-surface-alignment.mjs`）+ 自测 `figma-surface-alignment-selftest`（14 条反向用例）。判据：导航定序逐项相同；禁止词不得出现在壳层非注释源码（剥注释保留行号）；Page 联合不得含禁止值；首页必备词在位；契约自洽（forbidden 命中数必须 0，required 必须 >0）；契约或壳层文件读不到判红。两项加入 `SAGE_CHECK_NAMES`。
3. **sweep 改从契约读**：`all-pages-sweep-probe.mjs` 的 `PAGES` = 契约 `sweepPages` 映射到本文件的 `ANCHORS`（契约页缺锚点 → 启动即抛，不静默跳过）；`all-pages-sweep.spec.ts` 的 `EXPECTED_PAGES` 读同一契约。删除 `mode` / `settings-section` 两种到达方式（它们只服务已退役的 通用 / 运行模式）。新增 收件 / 成果 / 进行中 / 全部任务 四页的锚点。
4. **5 条正向断言改反向**（`desktop-page.spec.tsx`）：
   - `:175` 侧栏标签表删去 编程 / 通用 / 站点 / 运行模式，并断言这四词与 `.mode-tabs` 不得出现。
   - `:900-924` 两条「keeps the honest default copy」改为「renders no fallback copy」：不得含 工作区待接入 / 绑定状态未知。
   - `:938` P7-O3 侧栏 fallback 改为不得含 工作区待接入。
   - `:1402-1480` cold-start §4.1 四变体凭据 chip 测试替换为一条：`[aria-label="对话就绪条件"]`、`[aria-label="配置模型凭据"]` 必须为 null，正文不得含 模型凭据 / 运行模式未知 / 工作区待接入。
5. **不删任何渲染代码。** 批 0 的产出是一次必须红的门禁运行。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 批 0 顺手把噪音也删了 | 否决 | 看不出门禁是否真能红；Red/Green 顺序是本批唯一的证据形态 |
| 门禁直接读 Figma 导出的 `frame-texts.json` | 否决 | 214KB、不入库、无组件实例；门禁需要的是经核过命中数的短表 |
| 只改测试不建门禁 | 否决 | 测试期望仍可被下一次「补丁」改回；门禁的期望值家在契约，改契约要带命中数 |
| 把 `all-pages-sweep` 锚点也搬进契约 | 否决 | 锚点是实现事实（某页在全新数据根上渲染的文字），契约只管「哪些页存在」 |

## Consequences

- `pnpm run gate` 在批 0 提交后为红。红项见下节。批 1 删除对应渲染分支后应转绿。
- 批 0 到批 1 之间不得发版（ADR-0448 D10）。
- `desktop-page.spec.tsx:1091` 的 `.workspace-summary` 引用与 `:1086-1090` 的「先接入工作区并创建事项」判据未动：前者随批 1 删卡一起改，后者属批 2（Q6-A）。
- `desktop-page.spec.tsx:1167-1170` 的「编程 / 通用」pressed pair 属 `新建自动化` 表单的任务模式，不是侧栏 mode-tabs，本批不动；是否保留由批 4 对照帧 58 裁决。

## 验证

- `node --test scripts/gates/figma-surface-alignment.test.mjs`：14 pass / 0 fail。
- `node scripts/gate.mjs --scope sage --list`：`figma-surface-alignment` 与 `figma-surface-alignment-selftest` 在列。
- `node scripts/test.mjs run test/product-app/desktop-page.spec.tsx`：5 failed / 70 passed。5 条失败即第 4 条改成反向的断言，无其他失败。
- `pnpm run gate`：见下。

`pnpm run gate`（quick，2026-11-09 23:0x，基线 `c51c1aa0` + 本批工作树）：**首跑 56/59 通过，3 项红；修 allowlist 快照后复跑 57/59，2 项红**。

| 红项 | 读数 | 判定 |
| --- | --- | --- |
| `figma-surface-alignment` | 25 条违规：禁止词在 4 个壳层文件共 22 处（编程 ×3 文件、'通用' ×3、'站点' ×3、'运行模式' ×4、工作区待接入 ×3、绑定状态未知、运行模式未知、模型凭据 ×2、对话就绪条件、从熟悉的同事开始）+ Page 联合含 通用 / 站点 / 运行模式 3 值 | **预期红**。25 条全部是批 1 删除项（方案第 5 节删除 1–8） |
| `sage-shell-quality` | typecheck、build 通过；`test` 5 failed / 70 passed（`desktop-page.spec.tsx`），失败的 5 条即本批改成反向断言的 5 条（`[5/5]`）；`test:electron` 通过 | **预期红**。无其他失败 |
| `sage-gate-scope-selftest` | `scripts/gate-scope.test.mjs` 的 allowlist 快照缺两个新门禁名 | **非预期红**，已修：快照补 `figma-surface-alignment` / `figma-surface-alignment-selftest`，`node --test scripts/gate-scope.test.mjs scripts/gates/ci-workflow.test.mjs` 38 pass / 0 fail |

- `all-pages-sweep`（electron，单独重跑）：1 passed。契约 12 页（新任务 / 搜索 / 专家 / 知识中心 / 扩展 / 收件 / 成果 / 自动化 / 进行中 / 工作区 / 全部任务 / 账号与设置）全部 `ok`、锚点命中；不再走 通用 / 站点 / 运行模式。
- 其余 54 项绿，含 `adr-index` / `adr-note-links` / `adr-agent-records`（448 篇 ADR，账本已重生成）/ `docs-link-integrity` / `pitfalls-playbook`（P-80 入账）。
- 结论：批 0 达到 ADR-0448 D10 的验收形态——门禁红，红项全部是批 1 删除项。
