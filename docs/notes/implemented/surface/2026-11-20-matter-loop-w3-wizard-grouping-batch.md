---
title: 事项闭环 W3——创建向导四步化、全部任务注意力分组与批量动作确认流
doc_type: architecture
module: sage-shell
topic: matter-creation-wizard-all-tasks-grouping-batch-actions
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 事项闭环 W3（ADR-0508）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0508](../../../adr/ADR-0508.md)
- 关联：[优化迭代计划](../../../plans/2026-11-20-sage-desktop-uiux-deep-optimization.md) W3、[页面×状态总账](../../../specs/2026-11-20-sage-page-state-ledger.md)、[W2 壳层与首页](2026-11-20-shell-home-w2-command-recents.md)

## Problem

W3 覆盖事项闭环三页，旧实现有四处缺口：

1. **创建面板一屏到底**：目标/交付物/责任人三个必填项与确认卡同屏，证据与背景没有安放位置；必填校验只在提交时统一拦截，用户不知道哪一步没填。
2. **clarification 是死字段**：draft update 契约已收 `clarification`（≤16384），但 `prepareConversion` 不把它写进转换 payload，`matter-custody` 的 `CreationInput`/`creationScope` 也没有它的位置——用户写的补充说明到不了事项的第一条 revision 声明。
3. **全部任务页平铺**：同一 `matterList` 投影只按 partition 筛选，长名册无法按「先处理什么」阅读；触发器原因（attempt-unknown/failed/pending-inputs）不在行内显示。
4. **无批量生命周期动作**：归档/恢复只能逐条进行，name册级整理没有入口；`/.sage/matter-admin` batch 路由与 `admin.batch` 读回早已存在但前端从未消费。

## Decision

1. **创建向导四步化（D1）**：`new-matter.tsx` 表单相改为 目标→证据→判据→责任角色 四步。`FormStep` 是组件内 `useState` 局部状态；线上链路不变（create→update→prepare-confirm→convert）。证据步对应 draft 的 `clarification` 字段，经 `draft/update` 提交；可选、不阻断。每步主按钮禁用时 `title`+`role="note"` 具名原因（Q3-28 约定延续）。预填草稿由 `initialFormStep` 落在第一个未答必填步。步骤指示器为 `<ol>` + `aria-current="step"`。
2. **clarification 契约延伸（D2）**：`draft-store.ts` 在 conversion intent payload 追加 `clarification`（trim 非空才加键）；`matter-custody.ts` `CreationInput` 新增同名字段，`readCreationInput` 独立再界 16384（与 draft-custody-dispatch 的 `MAX_CLARIFICATION` 同值，custodian 不信任上游），畸形值返回 undefined → `custody-unavailable` 拒绝且不写任何事件；`creationScope` 输出 `交付物：…\n补充说明：…\n附带上文：…\n来源：会话…分叉`。
3. **注意力分组（D3）**：`all-tasks-page.tsx` 新增 `groupOf(item)`：archived→已归档；triggers 含 attempt-unknown→结果未知、attempt-failed→失败可重试、pending-inputs 或 partition=action→待决定；partition=acceptance→待验收；其余→进行中。六组按 attention 序渲染，每组一张表（复用 `.partition-group`/`.partition-group-title` 结构）。行首新增选择列与触发器文案（`matterTriggerText`）+ 候选成果数。chips 与计数仍读 `matterList.counts`——分组是投影的视图层细化。
4. **批量动作确认流（D4）**：选择以 matterRef 为键、`Set` 存 state；每组表头全选（indeterminate 态）、行复选框、批量栏（已选 N 项/归档所选/恢复所选/清除）。上限 `MAX_BATCH_TARGETS=32`（route-skeleton 界）。eligibility：归档需所选含 active、恢复需含 archived，否则禁用+title 具名。确认条内嵌归档依据 select；确认调 `batchDesktopMatters`；成功后清空选择、`onChanged()`（=refreshNow）并提示「以读回为准」；失败走 `describeControlRefusal ?? explainRefusal`。`admin.batch` 非空时渲染「最近批量归档/恢复：受理 X · 拒绝 Y」回执行。选择对 `rosterRefs` 剪枝——名册中不存在的 ref 不参与计数与提交；切换筛选清空选择。
5. **census 抽取（D5）**：`AllTasksPage` 接线（list/admin read-gating、onOpenMatter 三重门、onRestoreMatter）抽至 `all-tasks-entry.tsx`（27 行），`page.tsx` 回落 793 行——Wave 137/140/144 要求 desktop 目录每个文件 <800 行，W2 时已预警「W3+ 壳层改动须先抽取模块」。
6. **详情面不变式（D6）**：核实打开事项 = `selectDesktopMatter` → activeContext → `SessionView`（同一 ViewState），`DeliveryAcceptanceCard` 挂在 session-view.tsx:593；未新建第二详情面。

## Alternatives considered

- **向导步存 draft/history**：把 step 持久化到 draft 会让「返回修改」语义复杂化且污染 draft 契约；步是纯 UI 状态，刷新即回到第一个未答步（`initialFormStep` 已保证不错位）。
- **clarification 复用 attachedFragments**：把证据文本伪装成 fragment 会混淆「用户勾选的会话片段」与「用户手写的补充说明」两种来源；独立字段让 scope 声明能区分 `补充说明` 与 `附带上文`。
- **分组改在 main 端投影**：`matterList` 是 partition 级事实，注意力桶是视图关注点；在 renderer 推导避免给投影加第二计数维度，也让 chips 与分组天然同源。
- **批量含 pin/mark-read**：`admin.batch` 读回只覆盖 archive/restore；无读回的操作无法给出诚实回执，本期只做有完整回执链的两个操作。

## Consequences

- 新增/修改文件：`new-matter.tsx`（向导化，334 行）、`all-tasks-page.tsx`（分组+批量，326 行）、`all-tasks-entry.tsx`（接线抽取，27 行）、`draft-store.ts`（payload +1 键）、`matter-custody.ts`（CreationInput+parse+scope）、`page.tsx`（接线收敛，793 行 <800）、`styles.ts`/`styles-lifecycle.ts`（向导步骤与批量栏样式）。
- 测试：`desktop-new-matter.spec.tsx` 重写首测为逐步门禁 + 新增证据步 clarification 上 wire 与返回保值两例；`desktop-all-tasks.spec.tsx` 首测改分组断言 + 新增触发器分桶、批量归档确认流、恢复资格/取消、admin.batch 回执四例；`matter-custody.spec.ts` 新增 clarification scope 与畸形拒绝例；`desktop-page.spec.tsx` `createThroughUi` 走向导；两个真机探针同步四步走查。
- 验证：`node scripts/test.mjs run`（Electron 内 vitest）六 spec 167 用例全绿；`tsc --noEmit` 通过。系统 Node 直跑 vitest 会因 `node:sqlite` pinned API 缺 `enableDefensive/limits` 报 `matter-store-capability-unavailable`——测试必须走 `scripts/test.mjs`（ELECTRON_RUN_AS_NODE）。
- `page.tsx` 余量回到 ~7 行；W4 壳层改动仍须按 -entry.tsx 模式继续抽取。
- 遗留：「待新机构建验收」——真机探针的四步向导走查已写好，真实 DMG 创建→澄清→运行→产物→回执链路需新包验证；批量 pin/mark-read 未做（无批量读回）。
- 后续：W4 能力市场与专家、W5 知识/协作/运营面、W7 前后端对账收口。
