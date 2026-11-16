---
title: S5 资源目录与自动化闭环——自建专家改删、向导模板复制、知识带入与 MCP 预填
doc_type: architecture
module: sage-shell
topic: shell-uiux-overhaul-s5
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# S5 资源目录与自动化闭环（ADR-0491 D20）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D20
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md)

## Problem

Dimension 4 与 Dimension 5 深度审计发现了五处目录与自动化页面的断链：

1. **自建专家（`USR-*`）有增无改删**：后端 `expert-directory-store.ts` 已完整实现 `expert-update` 与 `expert-remove`，但前端 `experts.tsx` 资料概览页没有任何「编辑资料」或「删除专家」按钮。
2. **「专家团队」与「专家协作网络」页无返回导航，新建向导「从现有专家复制」为空操作**：`page.tsx` 挂载 `ExpertTeamsPage` 与 `ExpertNetworkPage` 时无返回专家目录入口；`NewExpertWizardPage` 第 1 步选中「从现有专家复制一份草稿」并输入专家名后不拷贝任何字段。
3. **知识库详情页「带入会话」只传条目计数不传真实条目内容**：`KnowledgeBaseDetail` 已持有读取成功的 `detail.entries`，但点击「带入会话」仍传入硬编码 `['已落盘条目数：N']`。
4. **内置连接器点击「配置此连接器」不预填名称，`McpForm` JSON 识别不回填表单**：`BuiltinConnectorDetail` 打开 `McpForm` 时未传递连接器 ID；`McpForm` 的 `previewJson` 只弹提示而不将解析出的 `url` / `command` / `args` 填入表单。
5. **自动化页提示「先到编排视图存为 Playbook」，但全页无跳转编排视图按钮**：用户看到提示后无法从自动化页直接进入编排视图。

## Decision

1. **打通自建专家编辑与删除 UI**（`experts.tsx`）：当查看自建专家（`customIds.has(selectedExpert.id)`）资料概览时，头部提供「编辑资料」与「删除专家」按钮，分别调用 `POST /.sage/experts` `{ action: 'update' }` 与 `{ action: 'remove' }` 并刷新自建专家名册（被团队引用拒绝时如实展示原因）。
2. **补齐专家团队/协作网络返回导航与向导复制模板预填**（`expert-teams-page.tsx`, `new-expert-wizard-page.tsx`, `page.tsx`）：在 `ExpertTeamsPage` 与 `ExpertNetworkPage` 页头增加「返回专家目录」按钮；在 `NewExpertWizardPage` 第 1 步输入匹配的内置专家别名/岗位名时，自动将该专家的岗位、职责描述与工作风格预填进草稿。
3. **修复知识库详情「带入会话」注入真实条目摘要**（`observed-pages.tsx`）：当 `detail?.state === 'read'` 且 `detail.entries.length > 0` 时，将前 5 条真实条目的 `标题：摘要` 作为 `notes` 传入 `onUseKnowledgeBase`。
4. **打通内置连接器名称预填与 `McpForm` JSON 字段回填**（`mcp-form.tsx`, `monitor-and-search-pages.tsx`）：`McpForm` 支持 `initialName`；从 `BuiltinConnectorDetail` 点「配置此连接器」时自动预填去除 `mcp:` 前缀的连接器名；`previewJson` 识别出 `mcpServers` 首个条目后自动将其名称、传输方式与 `url` / `command` / `args` 填入表单状态。
5. **补齐自动化页直达编排视图入口**（`observed-pages.tsx`, `page.tsx`）：在 `AutomationPage` 头部工具栏新增「前往编排视图」按钮，一键跳转 `navigate('编排视图')`。

## Alternatives considered

- **在 `McpForm` JSON 页签直接绕过表单批量提交所有候选**：否决。标准 MCP JSON 常含占位符环境变量或 token，自动回填表单让用户确认后再点保存更安全，也保持单条 `writeDesktopMcp` 的错误定位清晰。

## Consequences

- 自建专家具备完整的创建、复制模板、编辑、删除闭环。
- 知识库详情页「带入会话」真实携带知识条目内容；扩展连接器与自动化编排跳转链路打通。
- 全部 57 个 `product-app` 测试文件（676 项测试）全绿通过。
