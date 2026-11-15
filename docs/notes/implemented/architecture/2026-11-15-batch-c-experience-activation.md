---
title: 批次 C 体验激活——preset 级能力宿主面挂载、标题/引用/链接卡接线、斜杠命令与 GoalBar
doc_type: architecture
module: sage-shell
topic: batch-c-experience-activation
status: implemented
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 批次 C 体验激活（T10 / T11 / T12）

对应 ADR：[ADR-0483](../../../adr/ADR-0483.md)。

## Problem

能力盘点（`drafts/analysis/analysis-deepseek-ai-capability-map-draft-20261114.md` §15）记录五个
已装未挂的 preset 级能力（str-replace editor、workspace-dependencies、skill-office、
claude/codex hook 桥）与三个产品断点（引用不对齐段落、自动标题不可见、web_fetch 无阅读卡、
`/` 无命令面板、GoalBar/deliverables/workflow/agent-preset 编辑面未接通）。
问题是怎么挂载才诚实：preset 声明嵌在 `dsh-agent-preset` 的 `config.plugins` 子表里，
OV 只能整行覆盖 preset 行——复制 vendored 子表即制造 P-07 双事实家。

## Decision

1. **preset 级能力走宿主面 insert 行**（`config/shell.cordis.patch.yml`）。
   `ctx.tools`/`ctx.skills`/`ctx.commands` 注册表分层，全局层被每个 agent scope 继承；
   上游 `sdk-app`/`desktop-host` 同样宿主面挂载这几个包。任何 preset（`standard`、
   `agt-*`、selectedDefault）会话解析到的 scope 都能见到，不复制 preset 声明。
2. **有前置条件的行如实惰性**：`workspace-dependencies` 的 `source` 必须指向真实
   runtime payload（runtime.json + dependencies/），故 `disabled`/`source` 用 `!!js`
   门控 `DSH_PRIMARY_RUNTIME` 环境——payload 不存在时行声明在但不激活；
   hooks 桥的 `configPath` 指向用户机 `~/.claude/settings.json`、
   `~/.codex/hooks.json`，文件不存在则 disabled，绝不发明配置。
   `skill-office` 以 `cli: false` 挂载：技能知识面照常注册，与 host 侧既有
   `officeToPdf` 是模型能力与确定性导出两步，不冗余。
3. **标题接线走 session 日志折叠**：`session-title`/`session-title-first-prompt-llm`
   早已挂载在 base bundle，缺口在 Sage 不读投影。折叠 `session/title` 事件进
   readout `sessionTitle`，渲染层以「会话自身事实 > matter goal」的优先级展示。
4. **web_fetch 阅读卡 = 声明重定型**：工具自身 `meta`（`{url,statusCode}`）即上游
   fetch 卡的数据面；折叠时把 `web_fetch` 结果重声明为 typed `link` 并带 url/label
   与正文，工具结果视图渲染链接卡+截断正文。
5. **引用对齐走 markdown 渲染层**：`rehypeCitations` 在每个顶层块后插入 `cite-strip`，
   携带该块真实链接的文档序编号——引用待在引用它的段落下方，而不是尾部平铺。
6. **命令目录与 goal 走 channel readout**：`commands/catalog`、`goals/get` 两个桥端点
   随 session 读取刷新一并投影到 `channel.commands`/`channel.goal`；`/` 前缀文本在
   `send` 入口改道 `commands/execute`，`command/done` 事件折叠成 `lastCommand` 展示。
   `/` 面板合并 live 会话命令（可执行，优先生效）与本地模板注册表（本地展开）。

## Alternatives considered

- **整行覆盖 `preset-standard` 的 `config.plugins`**：否决。等于复制 vendored YAML
  子表（~100 行/ preset ×4），与 bundle 漂移无任何门禁发现——P-07 复发。
- **OV 插入到 preset 行的 plugins 子表**：不可行。patch 语义里非 group 行的嵌套数组
  只能整行替换，没有 append-into-config 的机制。
- **自定义 Sage preset 声明**：否决。当前 `standard` 已覆盖 Sage 会话默认；
  为五个宿主面能力造第二 preset 声明会让「preset 身份」与「能力开关」混为一谈。
- **web_fetch 正文全文进引用面板**：否决。正文 8192 截断仍在；展示卡只做链接事实，
  正文保留在 typed view 的 text field，不重复渲染两处。
- **deliverables 面板**：后端包 `dsh-deliverables` 不在 seed 依赖图（仅有 client-ui
  半）；无端点可接，具名跳过。
- **workflow-run 面板**：`dsh-workflow-ptc`/`tool-workflow` 在 `delegation` 组
  `isolate:{workflowEngine:true}` 隔离 scope 内运行，宿主面无 `ctx.workflow` 远端读；
  具名跳过。
- **agent-preset 编辑器**：`agentPresets` 远端有 list/read/select；preset 文档编辑写面
  在 config-editor 文档层，本批不接新写权——具名跳过（读面可由 runtime-effective
  读出，编辑器待专项）。

## Consequences

- 五项能力全部声明在 OV insert 层；`tool-str-replace-editor` 与 `skill-office` 无条件
  激活，其余三行带具名前置门控——门控成立即激活，不成立即声明-惰性，都是可验证状态。
- 自动标题（provider/fallback/用户改名）经 durable 事件进 readout；LLM provider 不可用
  时 `dsh-session-title` 内置 fallback 仍写事件，标题不再依赖 matter goal 文案。
- 引用现在对齐段落（`cite-strip`），尾部工具来源行保留覆盖未引用来源。
- `/compact`、`/goal` 等 preset 注册命令出现在 `/` 面板并可经 send 路径执行；
  `command/done` 结果在会话区展示。
- `tool-results` 的 `link` 视图可带正文字段；web_fetch 阅读卡 = 链接 + 截断正文。
- 三个面（deliverables/workflow/agent-preset 编辑器）为具名跳过，原因与证据见上。
- 遗留：hooks 桥要真实钩子配置才激活（用户机装了 Claude/Codex 配置才生效）；
  workspace-dependencies 等 runtime payload 随打包落地后自动点亮。
