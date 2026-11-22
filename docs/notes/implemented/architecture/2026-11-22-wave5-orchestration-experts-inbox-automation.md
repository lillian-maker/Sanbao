---
title: Wave 5 多专家交接信封与独立审校、自建专家与团队激活、收件唤醒漏斗及双模自动化记录
doc_type: architecture
module: sage-shell
topic: wave5-orchestration-experts-inbox-automation
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 5 多专家交接信封与独立审校、自建专家与团队激活、收件唤醒漏斗及双模自动化

- 日期：2026-11-22
- 对应 ADR：[ADR-0523](../../../adr/ADR-0523.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 A26/F04/A23/F08](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

在完成宿主可靠性、知识联邦检索、交付资产库与任务详情全态收口后，多专家编排与主动收件自动化面仍存在四项断点：

1. **Playbook 上下游步骤会话割裂且无独立审校门禁，自建专家 `USR-*` 缺运行时人设注入（A26）**：前序步骤的结论未传递给依赖它的后序步骤；缺少禁止「同一专家自审自放」的独立 Verifier 审校机制；用户通过向导创建的 `USR-*` 自建专家与 `TEAM-*` 自建团队在发送会话消息时未注入职责、风格与分工提示。
2. **输入框无 `@团队` 交办入口，七步向导缺一句话生成与草稿续写，已验收成果不能原位存为 Playbook（F04）**：主稿帧 30–31 要求在输入框一键选择团队；帧 32 要求一句话生成七步向导草稿并自动保存；帧 22（`2039:2`）要求在交付验收通过后直接「存为 Playbook」。
3. **收件消息仅有被动台账而无智能分诊草案（A23）**：入站消息缺少优先级归类、推荐主责专席与一键生成处置任务草稿按钮。
4. **收件缺帧 52 四级唤醒漏斗与 7 日实测计数，自动化弹窗缺帧 58–59 双模保态与未保存退出确认（F08）**：`AutomationForm` 只支持绑定既有 Playbook，不支持直接填写单段指令并跨模式切换保留输入，且关闭脏表单时无 `296×200` 放弃修改确认弹层。

## Decision

1. **A26 跨步 `HandoffEnvelope`、独立 Verifier 门禁与 `USR-*/TEAM-*` 运行时激活**：`playbook-store.ts` 与 `main-playbook-wiring.ts` 在步骤完成后提取有界 `handoffSummary` 并以 `<playbook_handoff_envelope>` 注入下游依赖步；新增 `role: 'verifier'`，机械拦截与上游执行步同专家的自审配置（`verifier-same-as-executor`）并识别 `[VERIFIER_REJECT]` 阻断；`commerce-session-bridge.ts` 读取 `expert-directory-store` 动态注入 `USR-*` 人设与 `TEAM-*` 多人分工。
2. **F04 `@团队` 选择器、七步向导一句话草稿与帧 22 原位存为流程模板**：`composer-expert-picker.tsx` 并行加载用户自建团队供一键点选；`new-expert-wizard-page.tsx` 增加 `generateExpertDraftFromSentence` 与 `localStorage` 草稿自动续写；`delivery-acceptance-card.tsx` 在已验收锁定态提供原位保存 Playbook 表单。
3. **A23 + F08 收件分诊草案、帧 52 四级唤醒漏斗与帧 58–59 双模自动化**：新增 `inbox-triage-and-funnel.tsx`，基于真实消息台账计算近 7 日「监听范围 → 规则过滤 → 专家判断 → 主动程度」四级计数并提供一键「生成处理草稿」（不自动外发）；`automation-form.tsx` 支持「运行 Playbook / 运行一段指令」双模切换无损保态（指令模式自动先铸造单步 Playbook 再落盘调度定义），并在脏表单退出时弹出 `296×200` 确认框。

## Alternatives considered

- **修改 `automation/definitions.v1` 底层存储 schema 直接塞入自由指令字段**：否决。单步指令本质即 1-step Playbook，先经 `/.sage/playbook` 铸造再引用 `playbookRef` 既保持存储契约向后兼容，又让该指令天然复用 Playbook 运行记录与泳道观测。
- **收件高优消息直接后台自动调用外部渠道回复**：否决。违反 `any2skill` 动作空间可逆性与人工确认安全红线；仅生成待确认任务草稿（`draft/create`）。

## Consequences

- 正面：打通「单次成功验收 → 沉淀 Playbook → 跨步交接 + 独立审校运行 → 定时自动化巡检」与「外部消息入站 → 四级漏斗分诊 → 一键转任务草稿」两条端到端业务闭环。
- 边界：维持 91 条顶层路由不变；`desktop/` 全目录单文件严格 `< 800` 行。
