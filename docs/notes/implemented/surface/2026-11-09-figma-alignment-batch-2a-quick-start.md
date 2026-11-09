---
title: Figma 对齐批 2a：首页首条消息即开事项（开工确认卡 + 未关联工作区）
doc_type: note
module: sage-shell
topic: figma-alignment-batch-2a
status: implemented
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# Figma 对齐批 2a：首页首条消息即开事项

- 日期：2026-11-09
- 决策依据：[ADR-0449](../../../adr/ADR-0449.md) D1–D6；[ADR-0448](../../../adr/ADR-0448.md) D8
- 前序：[批 1 Note](2026-11-09-figma-alignment-batch-1-shell-noise.md)
- 方案：[MECE 排查对比方案](../../../plans/2026-11-09-figma-final-mece-audit-plan.md) 第 5 节「批 2」
- 基线：`c6755c96`（批 1）

## Problem

首条消息要过 7 道前置，Figma 帧 03 没有任何一道。原计划新增编排路由；取证发现路由审计门禁把 76 条路由与 `sourceCommit` 基线钉死，新增路由是另一轮审计，不是 +1。

## Decision

见 ADR-0449。落地文件：

| 文件 | 改动 |
| --- | --- |
| `src/product/app/desktop/quick-start.ts`（新） | 两阶段链：`prepareQuickStart(text)`（create → update 三字段 → prepare-confirm）与 `startQuickMatter(prepared, gen)`（convert → adopt{unassigned} → link → set-default → select）。每步拒绝即返回 `{ step, code }` |
| `desktop-home-content.tsx` | 新增 `QuickStartView`，渲染帧 04「开工确认卡」（目标全文、主责 / 工作区说明、取消 / 开始执行；preparing / starting 两个忙态） |
| `page.tsx` | `quickStart` 状态机；`canQuickStart` = 已登录 + `activeContext.inactive`；`onAction('send')` 无会话时转 `beginQuickStart`；select 成功后 `refreshNow`，会话出现即 `actOnSession('send')` |
| `desktop-composer.tsx` | 无会话且草稿非空时发送可用；删 `先接入工作区并创建事项`；状态行改为「发送后会先生成开工确认卡…」 |
| `appservice/route-skeleton.ts` | adopt 路由解析可选 body：无 body → 交互选择；`{}` → 交互选择；`{ mode: 'unassigned' }` → 隐式；其余 400 `invalid-adopt-request` |
| `appservice/contracts.ts` / `composition.ts` | `adoptWorkspace(request?)` 透传 mode |
| `main/workspace-adoption.ts` | `pickDirectory(mode)`；新增 `pickUnassignedWorkspace(documentsDir, mkdir)` |
| `main/index.ts` | `mode === 'unassigned'` 时调用上述 helper（1 行；`main/index.ts` 行数 1678 < 1680 红线） |
| `appservice/route-authority-matrix.json` | adopt 行 `operations` 加 `adopt-unassigned`，`activeContext` 说明更新；分母 76 不变 |
| `desktop-sidebar-shell.tsx` | `projection-read-stale` 文案改指「全部任务」 |

## Alternatives considered

见 ADR-0449 备选方案表。

## Consequences

- 首页输入 → 开工确认卡 → 开始执行 → 会话，三步。
- 渲染层编排与「Application Service 唯一编排入口」有张力，登记为 2b（纯重构，不改行为）。
- 挂起：`projection-read-stale` 一键重绑按钮；问候语显示名；帧 04 复杂度判定。
- 真机（preview 实例）已验证首页 → 开工确认卡 → 开始执行 → 会话 → 具名失败；见下节。未用真实 `DEEPSEEK_API_KEY` 走到正式回复；安装包级验收留批 4。

## 验证

- 新增 2 条用例（`desktop-page.spec.tsx`）：
  - 正向：无会话输入 → 发送 → 卡出现，`draft/create → update(三字段) → prepare-confirm` 三请求且无 convert / send；点「开始执行」→ `convert(c1) → adopt{mode:unassigned} → link → set-default → select(gen=3)` 顺序逐一断言；草稿保留。
  - 负向：`draft/create` 不可用 → 无卡、具名提示「未能生成开工确认卡（draft/create：draft-custody-unavailable）」、草稿保留。
- `desktop-matter-admin.spec.tsx` 的 P0-1/P0-2 负控全部保持：未登录 / blocked / 格式不合法 零请求（D5 的作用）。
- `pnpm run typecheck`：0 error。
- 单测：`desktop-page.spec.tsx` 76 passed（含新增 2 条）；`desktop-matter-admin.spec.tsx` / `paper-tiger-census.spec.ts` 全绿；全量 suite 由下项 `sage-shell-quality` 跑过（typecheck → build → test → test:electron 全部通过）。
- `pnpm run gate`（quick）：**59/59 通过**（objects 1133/1133）。`sage-route-authority` 在 adopt 行加 operation 后仍绿，分母 76 不变；`figma-surface-alignment` 绿。

## 真机验证（2026-11-09 23:5x，preview 实例，CDP 9660，全新数据根 + 试用身份）

驱动脚本 `tmp/probes/tmp-quick-start-cdp-20261109.mjs`（Node 原生 WebSocket 走 CDP，不入库）。读数：

| 项 | 读数 |
| --- | --- |
| 首页 / 侧栏 / 输入舱正文含禁止词 | 0 个（编程 / 通用 / 站点 / 运行模式 / 工作区待接入 / 绑定状态未知 / 模型凭据 / 对话就绪条件 / 从熟悉的同事开始） |
| 侧栏行序 | 新任务 / 搜索 / 专家 / 知识中心 / 扩展 / 收件 / 成果 / 自动化 / 进行中 / 工作区 / 全部任务 |
| 首页文字 | 「晚上好」「今天先推进最重要的一件事。Sage 助手已准备好，随时可以开始。」「试试这些」+ 帧 03 四卡 |
| 空草稿发送按钮 | disabled，无 readiness 原因 |
| 输入后发送 | 可用；点击后出现「开工确认卡」，含目标全文、「主责：Sage 助手（自动） · 工作区：未关联工作区」、取消 / 开始执行 |
| 开始执行 | 事项创建、`未关联工作区` 出现在侧栏工作区树、「进行中 1」角标、会话页出现并带用户消息、提示「已进入收件箱，执行进度以会话记录为准」 |
| 回合 | 「回合失败 · 1 步」；会话内「缺少凭证」卡 + 「前往模型设置」按钮（无 `DEEPSEEK_API_KEY`，预期） |

- 第一次运行 `draft/convert` 被拒 `matter-store-invalid-config`。根因：`scripts/preview.mjs` 把 HOME 指向一个不存在的目录，`business-matter-event-store` 要求 HOME 是真实目录。已修：preview 启动前 `mkdir -p` 该 HOME（本批一并提交）。这是预览脚手架缺陷，不是产品缺陷；DMG 验收探针不受影响。
- 第二次运行另踩 `/tmp` 符号链接：`SAGE_ROOT` 须用 `/private/tmp/...` 且先建根目录（`paths.js` 拒绝符号链接祖先）。
- 新发现（记入批 4）：「缺少凭证」卡把原始错误码 `MISSING_CREDENTIAL · llm-deepseek: …` 直接渲染在正文，违反帧 83「错误码只在帮助与诊断」。
- 截图：`tmp/screenshots/quick-start-20261109-run2/01-home.png … 04-turn-result.png`（不入库）。
