---
title: Sage Agent 组成模块缺口分析与执行票据
doc_type: workflow
module: sage-shell
topic: agent-module-gap
status: draft
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# Sage Agent 组成模块缺口分析与执行票据

- 日期：2026-11-17
- 状态：执行基线（draft）
- 参照：`zjgulai/any2skill`（`sources/ai-agent-book-zh` 10 章 + `prompts/agent-dev` 10 模块提示词包 + `skills/` 17 个已发布技能）
- 取证方式：3 路只读代码检索子代理（60 项能力、17 条缺口），人工复核 7 处高风险结论，修正 2 处（工作区规则**已**注入会话；edit-draft 回写**已**接线）。未运行任何新代码作为验证。
- 票据文字是范围与依赖，不是完成状态。

## 0. 结论

1. **壳、主链与治理完整**：边界（九步准入、路由授权矩阵、能力注册表）、交付（流式、产物、草稿、验收、通知）、交互外壳（19 页、14 设置面板、命令面板）已成型。
2. **Agent 工程的三块最缺**：**评估（07）**没有评测集、评分器与 judge；**持续进化（08）**没有轨迹→失败挖掘→提案→回归闭环；**多 Agent 协作（09）**有并行调度，但完成判定把 `accepted` 回执当成功（P0）。
3. **记忆与知识只到 CRUD**：无 embedding/vector/rerank/BM25（全仓 0 命中）；知识库只能手工追加条目，不能摄入文件；autoMemory 只是设置字段。
4. **上下文有读数无管理**：只读 token 圆环，压缩状态固定 `unknown`；host 侧压缩已挂载（compaction-basic / command-compact），Sage 未消费。
5. **工具与交互有骨架缺运行期**：MCP 只保存配置、会话不连接；技能是静态 SOP 目录，无装载/版本/授权；自动化到期永远 `skipped`；语音与 Computer Use 只有设置位。
6. **模型层有路由无策略**：无按任务选路、无 route 级 token/延迟/失败率聚合；不做微调（诚实选择）。

## 1. 模块对照

| # | 模块（any2skill） | 章节 | Sage 现状（wired/partial/absent） | 主要缺口 | 结论 |
|---|---|---|---|---|---|
| 01 | 定义边界与骨架 | ch1 | 5 / 1 / 0 | 企业管理无后端；6 处 protected-effect bypass；外部能力证据未绑定执行连接 | 保留，收口 |
| 02 | 上下文工程 | ch2 | 4 / 1 / 1 | 无压缩可见性、无预算与阈值、无状态栏 | 补齐 |
| 03 | 记忆与知识 | ch3 | 3 / 2 / 1 | 无语义检索；无自动记忆提炼；无文件摄入 | 新建检索层 |
| 04 | 工具设计 | ch4 | 4 / 2 / 0 | MCP 会话不连接；技能无运行期；无工具目录与审计 | 补齐运行期 |
| 05 | 代码与交付 | ch5 | 5 / 0 / 0 | 生成物真实渲染/执行验收未纳入评分 | 由 A03 覆盖 |
| 06 | 交互与动作空间 | ch6 | 6 / 0 / 0 | 语音、Computer Use、Inbox 真实源未接 | 二选一与接线 |
| 07 | 评估与可观测 | ch7 | 3 / 2 / 1 | 无评测器；四轴 unknown；遥测无出口 | 新建基座 |
| 08 | 持续进化 | ch9 | 3 / 2 / 1 | 无轨迹闭环；SOP 静态；无回归门 | 新建闭环 |
| 09 | 多 Agent 协作 | ch10 | 3 / 3 / 0 | ack≠完成；专家 preset 未物化；无子运行读模型 | 先修判定 |
| 10 | 模型层与后训练 | ch8 | 3 / 2 / 1 | 无路由策略与指标；明确不做微调 | 补策略 |

## 2. 分模块解决方案

### 01 定义边界与骨架

保持九步准入与路由矩阵不动。新增能力只走「先登记 action-authority，再加路由」两处。把 6 处 bypass 按季度收口为正式 family。企业管理 4 个 pane 在组织后端落地前维持诚实占位，不上假数据。外部能力证据增加「同一次执行连接 + 可失效」语义后再接入。

### 02 上下文工程

先读后管：读取 host 的 tokenUsage/contextBreakdown 与压缩事件，再暴露阈值、`/compact` 入口与结果回执。稳定前缀与工具定义不动；动态状态只追加末尾。压缩前把关键进展落文档，压缩记录可审计。

### 03 记忆与知识

第一步用 SQLite FTS5 建本地索引（memory items + knowledge entries），零新服务；第二步发送前按 query 取 top-k 并带来源注入；第三步把 autoMemory 改成「回合结束生成候选→人工确认写入」。知识摄入走「pick 文件→hash→分块→索引」，先复用现有 append 写面。embedding/rerank 作为第二阶段替换项，不一次上。

### 04 工具设计

MCP 从「保存配置」升级为「会话期连接 + 健康检查 + 重连」；技能从静态目录升级为「版本化装载 + 授权 + 运行期可见」；工具目录读模型聚合 builtin/preset/MCP 三类并标注审批策略；工具审计从会话日志派生只读视图。

### 05 代码与交付

交付链保持现状。新增一项验收要求：产物在隔离环境真实渲染或执行后才算交付，禁止以静态检查冒充。该要求并入 A03 的评测任务集。

### 06 交互与动作空间

异步事件已有调度器与 Inbox 骨架。先接通 Inbox 文件源（已写好未接线），再二选一处理语音（挂载 voice bundle 或删除无效承诺），Computer Use 先出准入设计再实现。

### 07 评估与可观测

建 20–30 个真实任务集（prompt + 期望产物 + 机器断言/LLM 判分标注）。规则优先、LLM judge 兜底。结果落 JSON，可对比 baseline。先作为 `gate:full` 的非阻塞报告。观测侧把每轮 token、延迟、工具调用、回合结果写 `$SAGE_ROOT/telemetry/runs.jsonl`，填充 run-monitor 的 budget/context 两轴。

### 08 持续进化

在线只记录、离线才进化。轨迹账本 → 失败按 reason code 聚类 → 在 `drafts/` 生成最小 diff 提案（知识/提示词/程序分载体）→ 边界集与保留集回归 → 人工批准后晋级。验证器、阈值与发布门槛对 Agent 只读。

### 09 多 Agent 协作

先修 P0：步骤完成判定改为「等回合结束 + 独立验证」，ack 只表示已投递。再把 `agt-*` preset 物化进 profile generation，发送前用运行时 roster 校验 expertRef。最后出子运行读模型（父链、状态、产物引用），共享上下文只允许显式发布的产物引用。

### 10 模型层与后训练

不做微调。先做「按任务默认 route + fallback 链」与「每 route token/延迟/失败率」两块；轨迹导出与数据集脱敏只在未来确需后训练时启动。

## 3. 执行批次

| 批次 | 票据 | 串行汇合点 |
|---|---|---|
| A 编排可信 | A01 | 完成判定写入 Playbook 运行记录 |
| B 观测与评估基座 | A02 → A03 → A04 | 遥测出口与评测基座先于进化环 |
| C 记忆与知识 | A05、A06、A07 | 检索端口共享（A05 先建） |
| D 运行时接线 | A08、A09、A10 | A08/A10 依赖 A01 |
| E 工具与交互 | A11、A12、A13、A14、A15 | A12 依赖 A11 |
| F 进化与模型 | A16、A17 | A16 依赖 A03；A17 依赖 A02 |

依赖图：

```text
A01 ─> A08 ─> A10
  └──> A03 ─> A16
A02 ─> A03
A02 ─> A17
A05 ─> A06
A05 ─> A16
A11 ─> A12
```

## 4. Tickets

### A01 步骤完成判定与独立验证（P0，collaboration）

- 依赖：无
- 现状：`main-playbook-wiring.ts:55,58` 把 `accepted/deferred` 直接记为 `succeeded`；`session-channel.ts:9-12` 明确「ack ≠ execution」；仓库无 verifier/critic 运行时。
- 实现记录：[A01 Note](../notes/implemented/architecture/2026-11-17-a01-playbook-step-completion.md)（ADR-0493 D12）
- 方案：① 步骤发送后跟随该 session 到 `turn/end`，捕获最终 `assistant/message` 与工具结果；② 只在 `turn/end` 后写 `succeeded`，超时/错误写 `failed` 并带原因码；③ 增加验证端口：先确定性检查（产物存在、schema、digest、rubric），再按需 critic 回合；④ ack 与 completion 分字段存储，UI 分开展示。
- 验收：一次真实 Playbook 运行，每一步都有完成判定与证据引用；中途取消的步骤显示「未完成」，不显示成功。

### A02 会话运行指标与遥测出口（P1，evaluation/observability）

- 依赖：无
- 现状：`run-monitor.ts:12-20` 四轴全部常量 `unknown`；`src` 内 `tokenUsage/contextBreakdown` 0 命中；host `dsh-token-meter` 提供这两项投影。
- 实现记录：[A02 Note](../notes/implemented/architecture/2026-11-17-a02-run-telemetry.md)（ADR-0493 D13）
- 方案：① 从 session projection 读 `tokenUsage`（uncached input/output/cache read/cache write）与 `contextBreakdown`；② 每轮写 `$SAGE_ROOT/telemetry/runs.jsonl`（model、route、latency、tokens、tool calls、turn outcome）；③ run-monitor 的 budget/context 用记录填充，无数据保持 `unknown`；④ 增加按 matter 的只读指标路由与 UI。
- 验收：一次真实回合后 run-monitor 显示真实 token 与上下文构成；文件可被 `jq` 读取。

### A03 Agent 评测基座（P1，evaluation）

- 依赖：A02（指标）、A01（步骤判定用于编排题）
- 现状：`scripts/` 无 eval；测试全是契约与 UI 探针；最近评分只是电商正则 rubric（`overseas-commerce-engine.ts:503-533`）。
- 实现记录（首版：[任务集](../eval/tasks.v1.json) + replay/model runner；harness 在环与 LLM judge 为后续）：[A03 Note](../notes/implemented/architecture/2026-11-17-a03-eval-harness.md)（ADR-0493 D14）
- 方案：① 定义 20–30 个任务（prompt + 期望产物 + 判定标准），落 `docs/eval/` 与 fixtures；② `scripts/eval/run.mjs`：对指定 route 跑任务，采集产物、token、工具调用、耗时；③ 规则优先（文件/字段/断言），LLM judge 兜底；④ 结果 JSON 与 baseline 比较；⑤ 先生成非阻塞报告接入 `gate:full`。
- 验收：一条命令输出每任务通过率、token、失败原因；同一提示词改动前后可出分差。

### A04 反馈与遥测单出口（P1，evaluation）

- 依赖：无
- 现状：`feedback.ts:105-109` 只写本地文件；`src` 内无 `feedback/record` 生产者；session telemetry 为 `FEEDBACK_ONLY`，product telemetry 因 profile 名被关。
- 实现记录（选 B：保持关闭并披露）：[A04 Note](../notes/implemented/architecture/2026-11-17-a04-feedback-telemetry-policy.md)（ADR-0493 D15）
- 方案：二选一并写清。A) `feedback.submit` 同时调用 host feedback 端点，释放 `FEEDBACK_ONLY` 前缀；B) 明确保持遥测关闭，删除无效挂载并加显式披露。反馈回执显示当前策略。
- 验收：一次反馈提交后，回执显示 `policy=disabled` 或「已释放」，两者不能含混。

### A05 记忆检索与注入（P1，memory）

- 依赖：无
- 现状：`memory-store.ts:31,161-183` 为扁平 JSON，无查询接口；全仓无 embedding/vector/rerank/BM25；发送链未读 memory。
- 实现记录（FTS5 检索端口 + 单点注入 + recallEnabled 开关；embedding/rerank 与 autoMemory 确认流留后续）：[A05 Note](../notes/implemented/architecture/2026-11-17-a05-memory-recall.md)（ADR-0493 D16）
- 方案：① 新增检索端口，SQLite FTS5 覆盖 memory + knowledge entries；② 发送前按 query 取 top-k，带来源与时间注入 enrichment，可在 UI 关闭；③ 记录命中与引用，便于归因；④ 第二阶段再评估 embedding/rerank。
- 验收：开启后同一问题能命中已保存记忆；注入内容可在会话中查看来源；可一键关闭。

### A06 知识摄入流水线（P1，memory）

- 依赖：A05（索引）
- 现状：`createKnowledgeBase` 对 `note-append/install-extension` 返回 unavailable（`knowledge-store.ts:189-191`）；`appendKnowledgeEntry`（同文件 277）是唯一写入口；无分块、无全文搜索。
- 实现记录（document-import 路由 + 段落分块 + 详情页导入入口；note-append 已归位 store）：[A06 Note](../notes/implemented/architecture/2026-11-18-a06-document-import.md)（ADR-0493 D17）
- 方案：① pick 文件 → hash → 复用 append 写面写入 base；② 按标题/段落分块（256–1024 token，10–20% 重叠），落 FTS；③ 详情页显示导入状态与失败原因；④ 接入 A05 检索端口。
- 验收：导入一个 md 文件后可被搜索命中；`documentCount` 与索引条数一致。

### A07 上下文预算与压缩可见性（P1，context）

- 依赖：A02（读数）
- 现状：host 已挂载 compaction-basic / command-compact；Sage 仅一个上下文环（`composer-context-ring.tsx`），run-monitor `compaction: 'unknown'`。
- 方案：① 读压缩事件或投影，显示状态、释放 token、摘要模型与时间；② settings 增压缩阈值与摘要路由，写入 host 配置；③ composer 提供 `/compact` 入口与回执；④ 接近阈值时明确提示，不静默截断。
- 验收：长会话触发压缩后 UI 显示真实结果，run-monitor 不再写 `unknown`。

### A08 自动化到期执行接线（P1，tools/interaction）

- 依赖：A01（完成判定）
- 现状：`automation-scheduler.ts:77` 到期固定写 `skipped/executor-not-wired`；手动 Playbook run 已能执行步骤（`main-playbook-wiring.ts:42-62`）。
- 实现记录（到期先写 running 行再跑绑定 Playbook，落步级结果与 playbookRunRef；并发同上一次即跳过；退出恢复与 workspaceRoot 校验）：[A08 Note](../notes/implemented/architecture/2026-11-18-a08-automation-executor.md)（ADR-0493 D18）
- 方案：① due trigger 调 `playbookStore.run(bookRef)`，把 `runRef` 写入 AutomationRun；② 并发策略显式：同定义未结束写 `skipped` 并带原因；③ 失败写 `failed` 与原因码；④ UI 显示步级统计与跳转。
- 验收：一条分钟级规则到点后产生真实步骤结果记录；重复触发不并发。

### A09 专家运行时身份与技能运行期（P1，tools/collaboration）

- 依赖：无（roster 已存在）
- 实现记录：[第一部分 发送前校验](../notes/implemented/architecture/2026-11-18-a09-expert-preset-validation.md)（D19）、[第二部分 53 位专家物化为 agent preset](../notes/implemented/architecture/2026-11-18-a09-expert-preset-materialization.md)（D20，隔离根 smoke PASS 读到 57 个 preset）；[第三部分「可运行/仅目录」UI 徽标](../notes/implemented/architecture/2026-11-23-a09-expert-runtime-marker.md)（D21/ADR-0537，`expertRuntimeState` 四态分类器骑 `capability.agentPresets` 投影，目录/资料页/composer 三面同源，未观测诚实显示「未核验」）。
- 现状：注册表 `designStatus: 'design_only'`；`agt-*` preset 只在 `assets/experts/pilot/read-only-overlay.json`；seed 依赖 0 处 `agt-`；`session-channel.ts:378` 用文本正则推断 preset。
- 方案：① 把 `agt-*` preset 物化进 profile generation（sealed manifest，不动 pin）；② 发送前用 runtimeEffective roster 校验 expertRef，未知/broken 具名拒绝；③ 技能绑定 preset 与 tool allowlist，设计态与运行态分字段；④ UI 区分「目录专家」与「可运行专家」。
- 验收：选择一位 AGT 专家发起会话，host roster 显示该 preset；未知专家返回具名错误。

### A10 子运行读模型（P2，collaboration）

- 依赖：A01、A08
- 现状：host 已挂载 subagent 与 spawn/fork provider；`session-page.ts:157` 读取时拒绝 `origin=subagent`；产品层无子运行视图。
- 实现记录（第一部分：放开子会话读取 + 子运行读模型；路由与 UI 未接）：[A10 Note](../notes/implemented/architecture/2026-11-18-a10-subagent-runs-read-model.md)（ADR-0493 D21）
- 方案：① 读子会话父链、状态、输出摘要；② 在 Playbook 步骤与侧栏展示；③ 共享 scratchpad 只允许显式发布的产物引用；④ 子运行数量/深度/预算硬上限。
- 验收：一个并行步骤的子运行可在 UI 定位到父步骤与产物。

### A11 工具目录读模型（P2，tools）

- 依赖：无
- 现状：`mcp.ts:191-207` 只读写 patch 行与挂载态；工具结果只做类型化渲染；无工具目录读取。
- 方案：从 host `tools.schemas()` 与 `mcp/tools` 汇总工具，按来源（builtin/preset/MCP）与风险分组；提供搜索与「当前会话可用」过滤；显示每类审批策略；只读。
- 验收：MCP 挂载后工具出现在目录，来源与审批策略可核对。

### A12 工具审计（P2，tools）

- 依赖：A11
- 现状：审批是 host relay 等待态；`action-authority-table` 是 intent 静态映射，不是调用流水；无按 matter 的审计查询。
- 方案：从会话日志派生只读投影（`tool/call`、`tool/result`、`approval/request`、`approval/decided`）；按 matter、工具名、时间、结果过滤；导出仅脱敏字段。
- 验收：一次被拒的工具调用能在审计视图定位到审批回执与原因。

### A13 Inbox 首个真实源（P2，interaction）

- 依赖：无
- 现状：`index.ts:1134-1141` 默认 provider 恒 unavailable；`inbox-provider-file.ts:16-24` 自述已测未接。
- 方案：① channel 增加 `source` 字段并迁移；② 文件投递 provider 设为默认；③ 补 lastError 语义测试；④ 之后按真实需求接飞书/企微。
- 验收：放入一个 drop JSON 后产生一条 inbox 消息与一次投递通知。

### A14 语音输入二选一（P2，interaction）

- 依赖：无
- 现状：语音是 12 个设置键的本地存储；composer 无麦克风；voice bundle 随 seed 安装但未挂载。
- 方案：A) 挂载 voice-input bundle（pin/依赖单独提交），composer 加麦克风与状态，识别结果只进草稿；B) 标注「本版无语音输入」并从设置移除。二选一必须写进 ADR。
- 验收：录音到转写一条真实链路，或设置不再展示不可用能力。

### A15 Computer Use 准入设计（P2，interaction）

- 依赖：无
- 现状：仅 `settings-leaves.ts:19,50` 一个设置叶；无执行器、无授权模型。
- 方案：先出设计：动作白名单、逐步人工批准、截图证据、可中止、审计；通过后接 host 工具并走现有 approval relay；未批准前移除设置叶或标注设计态。
- 验收：设计记录先于实现；实现后每个动作有批准与证据。

### A16 经验进化环（P1，evolution）

- 依赖：A03（回归）、A05（记忆作为载体）
- 现状：反馈只落本地；lessons 手工增删；Playbook 运行记录已落盘但无消费者；技能是静态 TS 常量。
- 方案：① 运行结果账本（每轮/每步 outcome、错误码、人工反馈）；② 失败按 reason code 聚类；③ 生成 `drafts/lessons` 提案（只进 drafts/）；④ 每次 skill/prompt 改动跑 A03 回归；边界集改善且保留集不退化才晋级；⑤ 验证器与发布门槛对 Agent 只读。
- 验收：一个真实失败样本能沿链路生成提案并触发回归；未通过回归的提案不能合入。

### A17 模型路由策略与指标（P2，model）

- 依赖：A02（指标）
- 现状：model-config 只有 CRUD 与连通性测试；latency 只在内存；无按任务策略。
- 方案：① settings document 定义按任务默认 route 与 fallback 链；② 从 A02 记录聚合每 route 的 token、延迟、失败率；③ UI 显示真实读数；④ 文档明确不做微调。
- 验收：切换默认路由后新会话按策略选路，指标页显示每 route 真实读数。

## 5. 建议执行顺序

1. **A01 → A02**：先让「成功」可信、让读数真实。这是其余所有验收的地基。
2. **A03 → A04**：评测基座与反馈出口，之后任何改动才有回归依据。
3. **A05 → A06 → A07**：记忆/知识/上下文三件套，可并行 A08。
4. **A08 → A09 → A10**：运行时接线，A09 可与 A05 并行。
5. **A16 → A17**：进化环与路由策略，必须有 A03/A02 才能验收。
6. **A11 → A12、A13、A14、A15**：P2 收口，按用户优先级插入。

## 6. 诚实边界

- 本文件是缺口分析与票据，不是实现；所有票据状态为未开始。
- 取证为只读代码检索 + 人工抽检；行号可能随代码变动，开工前以最新 HEAD 复核。
- 未做外部专家评审；未跑任何 eval（基座尚不存在）。
- 企业管理组织域后端、语音与 Computer Use 属产品取舍项，需用户拍板后再开工。
