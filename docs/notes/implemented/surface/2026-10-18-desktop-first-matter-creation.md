# 桌面首个事项创建（P1-T2）

- 日期：2026-10-18
- 状态：implemented locally；真实登录/打包验收未运行
- 对应决策：[ADR-0368](../../../adr/ADR-0368.md)
- 范围：`apps/sage-shell/src/product/app/desktop/new-matter.tsx`（新增）、`page.tsx`、`styles.ts`

## Problem

默认桌面从不调用 draft 链：`rg 'draft/create|prepare-confirm|draft/convert|\.sage/actions'` 在 `src/product/app/desktop/` 下为空。空状态只有一句“当前没有事项。”，用户无法创建首个事项。draft 后端与四步路由已存在（`route-skeleton.ts`、`draft-store.ts`、`composition.ts`），唯一调用点在旧 `renderer.ts:2888`，而 main 不再伺服旧文档。

## Decision

- 新文件 `new-matter.tsx` 承载整个流程，不把表单与状态机塞进 `page.tsx`。
- 空状态增加“＋ 新建事项”入口；面板包含必填 goal / deliverable / responsibility 与可选 projectRef。
- 严格按既有链执行：`create {rawInput: goal}` → `update {draftId, fields}` → `prepare-confirm {draftId}` → `convert {draftId, confirmationId}`。不新造接口。
- 确认卡展示 target/action/prerequisites/费用不可预估/“确认只允许派发”语义；确认后才调 convert。
- 成功响应必须 `state:'converted'` 且 `matterRef` 非空；成功后关闭面板并刷新名册。
- `unknown` 只提供“核对创建结果”（reconcile），严禁重复提交；`locked` 提示先登录；其余拒绝显示 code(+stage) 与下一步。
- 不改后端、不加状态管理库、不引入新依赖。

## Alternatives considered

- 把表单直接写进 `page.tsx`：拒绝，页面已 1600+ 行。
- renderer 自行拼 matter 或跳过确认卡：拒绝，违反 convert 的 confirmation 前置。
- unknown 自动重试：拒绝，结果未知只能核对。

## Consequences

- 桌面首次具备创建事项的完整入口；后端契约未变。
- 表单状态只在面板内；关闭即丢弃（未提交的输入不落盘）。
- 真实创建需要已登录身份与 creation grant；未登录时面板显示具名 `locked` 提示。

## Verification

- `pnpm --dir apps/sage-shell run typecheck`：exit 0。
- 目标 UI spec：`desktop-page` / `desktop-session-view` / `desktop-session`：106 passed。
- 未运行：真实 Electron 空根登录后创建、重启后名册仍存在、convert 真实 converted 读数（需要有效身份/授权与运行中的 app）。
