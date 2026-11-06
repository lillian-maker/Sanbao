---
title: Sage 安装后 AI 对话冷启动就绪引导、添加模型默认可写入口与回合失败结果可见性收口记录
doc_type: architecture
module: sage-shell
topic: ai-cold-start-readiness-and-turn-failure-repair
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# Sage 安装后 AI 对话冷启动就绪引导、添加模型默认可写入口与回合失败结果可见性收口

对应决策：[ADR-0433](../../../adr/ADR-0433.md)

## Problem

1. `settings-models-pane.tsx` 在注入真实 `modelRoutes` 控制器时，点击「添加模型」仍默认进入只读且禁用提交的「阿里云百炼 - 中国」观察壳。
2. 首屏 `HomeContent` 与 `DesktopComposer` 未展示模型凭据就绪状态（「已配置 / 环境变量只读 / 未配置 / 状态未知」）及直达模型设置的入口。
3. `WorkspacePage` 未消费 `state.session.lastTurnEnd === 'error'`，导致在工作区页发送失败后只显示收件箱回执；`SessionView` 的 `.turn-failure-note` 在 `MISSING_CREDENTIAL` 时缺少直达模型设置按钮。
4. `session-channel.ts` 在 `session/page` 历史分页对账合并 `pageFold` 时漏写 `lastTurnError`，导致流中断重读后 `MISSING_CREDENTIAL` 退化为 `unknown`。

## Decision

按 [ADR-0433](../../../adr/ADR-0433.md) D1–D3 修改 7 个源码文件：

1. `apps/sage-shell/src/product/app/desktop/settings-models-pane.tsx`：按 `modelRoutes === undefined ? 'aliyun' : 'deepseek'` 设置 `defaultProvider`，对齐 `dirty` 判定并为供应商选项添加 `aria-label`。
2. `apps/sage-shell/src/product/app/desktop/page.tsx`：在 `signed-in && state.kind === 'read'` 单次预读中按默认路由读取 `credentialController.read()`，将 `credentialStatus` 与 `onConfigureModels` 传给 `HomeContent`、`DesktopComposer`、`DesktopSessionView`。
3. `apps/sage-shell/src/product/app/desktop/desktop-home-content.tsx`：新增 `[aria-label="对话就绪条件"]` 状态条与「配置模型凭据」「接入工作区」按钮。
4. `apps/sage-shell/src/product/app/desktop/desktop-composer.tsx`：当 `credentialUnconfigured` 时在上下文栏显示「模型凭据未配置 · 去设置」按钮。
5. `apps/sage-shell/src/product/app/desktop/session-view.tsx`：在 `.turn-failure-note` 中当 `MISSING_CREDENTIAL` 时提供「前往模型设置」按钮。
6. `apps/sage-shell/src/product/app/desktop/workspace-and-matter-pages.tsx`：当 `state.session?.lastTurnEnd === 'error'` 时在 `WorkspacePage` 顶部渲染 `[data-workspace-turn-failure="named"]` 失败原因与恢复按钮。
7. `apps/sage-shell/src/main/session-channel.ts`：在 `:716` 合并 `pageFold` 时保留 `lastTurnError: pageFold.lastTurnError ?? fold.lastTurnError`。

## Alternatives considered

1. **删除 `desktop-settings-r17b.spec.tsx` 的 Aliyun 默认只读断言**：拒绝。观察壳无控制器时应保留 R17-B 契约，仅在注入 `modelRoutes` 时切换默认入口为 `deepseek`。
2. **在 mount 时无条件请求 `/.sage/credentials`**：拒绝。违反 `signed-out` 零请求契约（`desktop-page.spec.tsx:1432`）。

## Consequences

- 先 Red（4 个 spec 精确失败）后 Green（6 个 spec 共 213 项测试全部通过）。
- 已修源码，现有 `packaging-sage/release/Sage-0.1.0-internal-arm64.dmg` 未覆盖更新；真实 API Key 的在线回合待单独授权后执行。
