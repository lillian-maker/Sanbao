---
title: kickoff 七段规划卡——一次性工具会话的 AI 计划草稿
doc_type: other
module: sage-shell
topic: kickoff-plan
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# kickoff 七段规划卡（Figma 帧 04）

决策已登记 [ADR-0475](../../../adr/ADR-0475.md)。

## Problem

Figma 帧 04 的开工确认卡要求七段结构化计划（目标/范围/交付物/约束/验收清单/能力缺口/执行计划）。此前评估结论是：生成侧需要一次模型调用，通道可行性未验证，记为 deviation 待立项。用户 2026-11-14 裁决「同意按此最小方案立项实现」。

侦察确认的技术事实：

- `session/create` 只需 `{ cwd, agentPreset? }`，**不要求 matterRef**——host 会话可以不受事项绑定存在。
- bridge 面无 session delete API：每次规划留下一个单回合会话（转录留在 session 搜索面内）。
- 这是一次完整 agent 回合（可带工具调用），不是单次 completion——秒级到分钟级、成本约等于一个正常回合。
- 会话折叠链（`session/page` + `foldSessionFrames`）已是现役机制，无需第二套转录解释。

## Decision

新增 `POST /.sage/draft/kickoff-plan`（body 严格 `{draftId}`），复用 draft 准入前置 + 一次性工具会话规划器：

- **准入**：`draft.kickoff-plan` 注册为 `DraftConversionOperation`，走 `admitDraftConversionPrecheck` 同一前置（caller→context→identity-policy→frame→candidate-match，identity/frame 先于候选读库——ADR-0351 序不变）。`ACTION_AUTHORITY_TABLE` 独立条目 `role:owner`、`effectClass:'external-write'`：目标文本离开本机交给模型，与 convert 的 create-matter grant 是两笔独立授权，不合并。
- **规划器**（`src/main/kickoff-planner.ts`）：`session/create{cwd:$SAGE_ROOT/kickoff-planning}` → `session/prompt`（结构化 prompt 要求纯 JSON 七字段）→ `session/page` 轮询至 `turn/end` → `foldSessionFrames` 折叠 → 抽取 JSON（fenced 块优先，否则最外层花括号区间）→ 严格形状校验（七字段全为非空字符串、单字段 ≤4000、总长 ≤24000）→ 超时（默认 90s）取消会话并答 `kickoff-plan-timeout`。
- **组合**：`ServiceOptions.draftKickoffGoal`（读草稿目标，locked→missing、unreadable→具名 unavailable）+ `kickoffPlanner`；两端缺一答 `refused kickoff-planner-unavailable`，不静默降级。
- **UI**：确认卡出现后并行拉取（100s 独立超时，通用 5s 请求超时会砍断真实回合）。`loading`→状态提示；`unavailable`/`denied`/`refused`→具名 code，不阻塞卡片；`read`→七段原样呈现 + 「AI 生成的计划草稿，确认前可编辑」标注。plan.deliverable 仅展示，不回写草稿——交付物/责任方仍以卡上可编辑输入为准。
- **失败语义**：规划是建议性的。任何失败都不伪造字段、不阻塞 draft/convert 链。

## Alternatives considered

- **复用事项会话做规划**：会把规划转录混进用户事项历史，且需要 matterRef 绑定——违背 utility session 初衷，不采用。
- **main 直连 provider API**：provider 可插拔，凭据解析与 HTTP 客户端需覆盖所有已配置路由，成本与风险都高于复用 host bridge，不采用。
- **确定性规则生成计划**：无事实源即虚构，违反诚实性红线，不采用。
- **follow-up chips 同批做**：recurring 成本（每回合额外调用）需单独裁决，维持 deviation。

## Consequences

- 路由权威矩阵 83→84 路径、93→94 方法记录；`draft.kickoff-plan` 为第 3 条 precheck-only 路由（`prepare-only-bypass` 语义保留：记录 `protectedAdmission.actual:true`，不冒充完整授权）。
- 每次规划产生一个无删除 API 的 host 会话；`session/search` 可能命中规划转录——已知成本，后续可按 utility-session 名单过滤。
- 新增测试：planner 8 例（create/prompt/page 折叠/JSON 抽取/超时取消/形状校验）、生产准入 8 例（六类前置拒绝 + grant 独立 + 正向 + 端口缺失 + 幽灵 draftId）、路由级 5 例（透传/具名失败/未接线/严格 body/传输拒绝）、UI 2 例（七段渲染+AI 标注、unavailable 具名不阻塞）。
- 遗留 deviation：follow-up chips（recurring 模型调用待裁决）、B09 企业组织域（产品决策门）、规则→会话注入/命中拦截（F14 后半）。
