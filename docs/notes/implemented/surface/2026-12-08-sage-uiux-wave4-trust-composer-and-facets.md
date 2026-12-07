---
title: Sage 桌面端 UI/UX Wave 4：AI 信任证据分层、可调节自主性与跨境工作流精修
doc_type: note
module: sage-shell
topic: sage-uiux-wave4-trust-composer-and-facets
status: implemented
created: 2026-12-08
updated: 2026-12-08
owner: self
source: human+ai
---

# Sage 桌面端 UI/UX Wave 4（ADR-0639）实施记录

- 对应 ADR：[ADR-0639](../../../adr/ADR-0639.md)
- 波次总计划：[2026-12-07-sage-uiux-craft-waves-plan.md](../../../plans/2026-12-07-sage-uiux-craft-waves-plan.md)

## Problem

完成 Wave 1–3 后，多智能体信任校准与跨境卖家日常高频操作仍存在三类体验摩擦：引用来源未区分工具实测与模型外链、高风险审批缺少防误触缓冲；Composer 缺少显式规划开关、专家权限档位、带摘要派生、多行消息编辑、计划步骤微调与 MCP 卖家化渐进披露；任务/知识/资产列表缺少二级分面与一键清空，侧栏工作区展开与跳转耦合。

## Decision

1. **信任证据与高风险保护（`UX-W4-1`）**：`markdown.tsx` 导出 `normalizeCiteUrl` 并由 `SessionMainColumn` 汇总 `toolResults` 实测链接透传 `verifiedUrls`，`CiteStrip` 区分「已核验」与「模型外链」；`SessionActionDock` 对 `riskLevel === 'high'` 启用 `.control-actions--high-risk` 间距隔离与两段式点击确认。
2. **Composer 与自主性增强（`UX-W4-2`）**：`desktop-composer.tsx` 新增显式「规划」模式按钮；`ComposerBindingsRow` 复用 `resolveExpertToolPolicy` 展示权限档位徽章；锁定专家芯片增加「带摘要新建」派生入口；`UserMessageItem` 支持长/换行自动多行 `<textarea>` 与 `Shift+Enter`/按钮切换；`SessionPlanCard` 增加步骤行内微调；`McpFormV2` 折叠高级连接参数并将 `STDIO`/`PKCE S256`/`RFC 8707` 收敛为卖家文案与 `[data-tech-detail="true"]`。
3. **分面筛选与侧栏解耦（`UX-W4-3`）**：`AllTasksPage`、`KnowledgePage`、`DeliverablesAssetLibrarySection` 补齐二级分面芯片与一键「清空筛选」；`desktop-sidebar-shell.tsx` 工作区行左侧增加独立折叠箭头按钮，点击仅展开/收起列表不离开当前会话。

## Alternatives considered

- 在 `.composer-bindings` 直接重复挂载 `ModelSelector`：违反 ADR-0546 D5 与 `desktop-composer-v2.spec.tsx`，拒绝。
- 无条件替换单行消息编辑 `<input>` 或取消工作区名称点击导航：会破坏既有单测与 Figma 24 契约，改用渐进增强与独立折叠按钮实现零破坏兼容。

## Consequences

- Wave 1–4 全部体验维度闭环，新增 `desktop-wave4-trust-composer-and-facets.spec.tsx` 覆盖全部新增行为。
- 全部文件严守行宽预算（`desktop-composer.tsx` 794 行、`observed-pages.tsx` 783 行、`page.tsx` 777 行、`desktop-sidebar-shell.tsx` 721 行），`EXPECTED_ROUTES = 99` 与零 `localStorage` 约束保持不变。
