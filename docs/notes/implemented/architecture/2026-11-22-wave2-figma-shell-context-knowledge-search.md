---
title: Wave 2 主稿壳层几何、上下文前缀稳定、自动记忆四检与工作区知识联邦检索记录
doc_type: architecture
module: sage-shell
topic: wave2-figma-shell-context-knowledge-search
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 2 主稿壳层几何、上下文前缀稳定、自动记忆四检与工作区知识联邦检索

- 日期：2026-11-22
- 对应 ADR：[ADR-0520](../../../adr/ADR-0520.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 F01/A18/A19/A20/F05](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

完成 Wave 1 宿主加固与异源清理后，对照 Figma 主稿 `8LZxd2KgLGVNfBwlmjCzMr` 与 `any2skill/sources/ai-agent-book-zh` 第 02–03 章，核心交互面与上下文知识链路仍存在五处结构性断层：

1. **动态提示污染前缀降低 KV Cache 命中率，外部语料缺防注入围栏（A18）**：`resolveEffectiveContext` 将动态变化的时间/召回/账本前缀拼在用户问题最前面，破坏多轮前缀稳定性；检索到的知识与记忆直接裸拼进入提示，未转义潜在的标签闭合攻击；`image/offload` 事件未被折叠展示，输入框看不到缓存命中率。
2. **自动记忆设置空转，缺四检候选确认闭环（A19）**：`autoMemory` 开关在设置页仅落盘布尔值，回合结束后无提炼流程；若直接自动写入 `memory/items.json` 又会引发未审记忆投毒（`AP-SYNTH-T12-05`）。
3. **工作区知识库召回被一刀切屏蔽，缺引用开关、被引用计数与 CSV 分块（A20）**：`memory-recall.ts` 跳过了全部 `scope === 'workspace'` 的知识库，每次发送无条件读取重算全量 JSON 摘要，且无法响应知识库/资料级引用开关，亦不支持带表头保持的 `.csv` 导入与知识图谱实体召回。
4. **首次引导缺五套命名风格选择，窄屏与极端内容规范未成文（F01）**：首次引导第 1 步仅能切明暗，缺少主稿 `2333:242` 的五套命名视觉风格；首页示例未随引导所选渠道/市场动态排序；侧栏工作区行缺帧 24 的快捷新建笔形钮与 400ms 悬停概览卡；`DESIGN.md` 缺间距、密度、动效与主稿 Page 2 两行省略防破版规则。
5. **搜索仅 4 分类且无单源重试，知识中心缺帧 41「资料详情」与四处同步「引用关闭态」（F05）**：`SearchPage` 缺资料、专家、技能、成果、收件分类及 `Tab` 键循环与单源 `[重试]`；知识中心无法进入单篇「资料详情」查看页数、索引状态与被引用次数，也无法切换引用开关。

## Decision

1. **A18 尾部 `<sage_context_bar>` 与 `<untrusted_reference>` 隔离**：`resolveEffectiveContext` 保持用户问题起始前缀零篡改，将动态上下文移至消息尾部 `<sage_context_bar>`；所有知识库与记忆召回正文经 `sanitizeUntrustedReference` 转义闭合标签后包裹进 `<untrusted_reference>`；`stripInjectedUserContext` 同时兼容新旧头尾两种剥离；`session-channel-fold` 折叠 `image/offload` 计数并由 `session-channel` 派生 `cacheHitPercent`，在 `ComposerBindingsRow` 展示。
2. **A19 事件触发提炼与四检候选队列**：新增 `memory-candidates.ts`，落盘于独立 `$SAGE_ROOT/memory/candidates.json`（不进入 `recallMemory`）。当 `deliverTurnAdjudicated` 判定回合 `completed` 且 `autoMemory=true` 时，执行来源、ISO 时间戳、Jaccard 冲突检测与密钥/PII 脱敏四检生成候选卡；`/.sage/memory` 扩展 `candidate-accept`（支持冲突项原地合并更新）与 `candidate-discard`，并在设置记忆页渲染确认卡。
3. **A20 工作区权限过滤召回、增量签名与 CSV/图谱接入**：`recallMemory` 升级至 FTS5 schema v2，按 `global` 与 `ws:<workspaceId>` 分域建索引；仅当主进程传入已核实的 `activeWorkspaceRef` 时放行对应工作区知识库（缺省严格关闭）；引入文件 `(size, mtimeMs)` 增量签名跳过无变更 JSON 重扫；命中后回写条目 `citationCount`；接入 `chunkCsvKnowledgeText` 表头保持分块、文档上下文头与 `current` 图谱实体召回。
4. **F01 主稿风格引导、侧栏工作区新建与 `DESIGN.md` v2**：首次引导补齐五套命名视觉风格并写回 `device-preferences.style`；`rankHomeSuggestions` 按引导业务画像重排首页推荐；侧栏工作区行补帧 24「在此工作区新建任务」笔形钮与 400ms 悬停概览卡；更新 `DESIGN.md` 与 `styles-shell.ts` 落地紧凑密度、宽列与两行省略防破版规则。
5. **F05 九分类联邦搜索、资料详情与四处引用关闭态**：新增 `search-federated.tsx` 提供帧 26 九分类标签、`Tab` 循环切换与单源失败独立 `[重试]`（零额外搜索网络请求）；新增 `knowledge-document-detail.tsx` 实现帧 41「资料详情」（预估页数、索引态、被引用次数、全文预览），并在知识中心列表、知识库详情、资料详情、知识图谱四处同步呈现与切换 `引用关闭态`（复用 `/.sage/knowledge/bases` 的 `citation-toggle` 分支）。

## Alternatives considered

- **把自动提炼记忆直接写入 `memory/items.json` 并标记 `unverified`**：否决。任何混入主表的设计一旦遗漏 `WHERE` 条件即造成未审提示注入；物理分文件 `candidates.json` 从根源阻断召回读取。
- **在前端过滤工作区知识库召回结果**：否决。违反 `any2skill` 第 03 章 R2「权限先过滤再检索」铁律，必须在主进程 SQLite `WHERE scope_key` 层按已核实 `activeWorkspaceRef` 过滤。
- **为 9 类搜索新增 5 条后端搜索路由**：否决。资料、专家、技能、成果、收件均已在壳层状态槽或静态注册表中就绪，本地只读聚合既零延迟又不膨胀 91 条路由权威矩阵。

## Consequences

- 正面：多轮对话前缀稳定可最大化利用模型 KV Cache；工作区知识库在严格隔离前提下正式进入对话召回并统计被引用次数；搜索与知识中心对齐 Figma 主稿帧 26 与帧 39–42。
- 边界：所有 `desktop/*.ts(x)` 文件严格保持在 `< 800` 行红线内（`page.tsx` 796 行、`monitor-and-search-pages.tsx` 614 行、`observed-pages.tsx` 691 行），`main/index.ts` 保持 1667 行（`< 1680`）。
