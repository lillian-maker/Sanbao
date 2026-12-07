---
title: Sage 桌面端全量后端闭环、知识中心 Hybrid RAG 与运行时加固规格
doc_type: architecture
module: sage-shell
topic: backend-closure-knowledge-rag-and-runtime
status: stable
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage 桌面端全量后端闭环、知识中心 Hybrid RAG 与运行时加固规格

- 决策记录：[ADR-0633](../adr/ADR-0633.md)
- 执行票据：[后端闭环与知识库 RAG 票据台账](../plans/2026-12-07-backend-closure-knowledge-rag-tickets.md)
- 实施说明：[决策与架构 Note](../notes/implemented/architecture/2026-12-07-backend-closure-knowledge-rag-and-runtime.md)

## §1 范围与审计基线

本规格基于 2026-12-07 对 `apps/sage-shell` 19 个顶层页面、15 个设置子面板、99 条 `/.sage/*` 路由及 10 项 `FEATURE_GATES` 的逐行盘点制定，解决 6 项线上运行时断层、知识中心核心能力缺失，并定义四波次前后端闭环路线图。

### 1.1 底座兼容与硬约束

1. **基座只读 Pin**：`vendor/dsh-desktop`（`v2.0.10`）与 `deepseek-harness`（`b830ec95`）只读参考；实际运行时锁定 `apps/sage-shell/seed/package.json`（`@deepseek-ai/*@0.2.2-rc.5`、`@deepseek-ai/cordis@4.1.0`）与 `electron@43.3.0`（Node `24.18` / SQLite `3.53.1`）。
2. **可扩展位置**：渲染层仅走 `/.sage/*` 契约；主进程持久化一律入账 `src/persistence/data-files.ts`（`DATA_FILES`）并使用 `writeAtomicJson0600` / `createDeviceSealer`；Host 扩展仅走 `config/shell.cordis.patch.yml`、`$SAGE_ROOT/cordis.local.patch.yml`（需 `withLocalPatchMutex` + `applyLocalPatchRemint`）与 `src/host/bridge-endpoints.ts`（登记于 `scripts/gates/sage-service-consumption.json`）。
3. **打包与资源边界**：内置 stdio MCP Server 必须显式加入 `packaging-sage/scripts/runtime-graph.mjs:RUNTIME_ASSETS`；`desktop-bundle.js <= 3,600,000` 字节；严禁在桌面运行时引进重型原生 C++ 编译依赖或常驻本地大模型以守住 `ADR-0629` 内存基线（6 进程常驻 `414.8 MB`）；渲染端严禁 `localStorage` 与裸 `<iframe>` 绕过 `frame-src 'none'`。

---

## §2 Wave A 规格（`BC-01`–`BC-06`，P0 运行时止血，零新依赖）

1. **`BC-01` 收件消息转草稿/转任务**：
   - `parseDraftRequest`（`appservice/route-skeleton.ts`）对 `POST /.sage/draft/create` 仅接受 `{ rawInput, forkSource? }` 并在 `state === 'unlocked'` 返回 `{ state: 'unlocked', drafts }`。
   - 新增共享辅助函数 `createDesktopDraftWithFields(rawInput, fields?)`：先以 `{ rawInput }` 创建草稿，再从 `drafts.at(-1).draftId` 提取新 ID，存在结构化字段（`goal` / `deliverable` / `responsibility`）时续调 `POST /.sage/draft/update`。`inbox-triage-and-funnel.tsx` 与 `inbox-messages-section.tsx` 统一切换至该辅助函数。
2. **`BC-02` 工作区目录树下钻**：
   - `/.sage/workspace/files/candidates` 请求体允许可选布尔字段 `includeDirectories?: boolean`（严格拒绝其余未声明字段以维持契约测试不变）。
   - `workspace-files.ts` 默认保持 `includeDirectories = false`（仅返回 `type === 'file'`）；`includeDirectories === true` 时同时返回 `type === 'directory'` 项（名称与相对路径带 `/` 尾斜杠，目录排在文件前），供 `WorkspaceFilesTab` 完成多级目录展开与面包屑回退。
3. **`BC-03` 域 Webhook 真实端点回传**：
   - `DomainSourceStatus` 的 `webhook` 分支增加可选只读字段 `endpointUrl?: string`。
   - `main-domain-wiring.ts` 直接基于 `webhookSource.port() ?? 48123` 生成 `http://127.0.0.1:<port>/<sourceId>` 并透传前端 `DomainSourcesPanel`「复制地址」，替换 `/.sage/webhook/<id>` 错误拼装。
4. **`BC-04` 知识召回 MCP 打包与记忆总开关解耦**：
   - 将 `'lib/main/knowledge/knowledge-recall-mcp.js'` 纳入 `packaging-sage/scripts/runtime-graph.mjs:RUNTIME_ASSETS`。
   - 新增独立能力开关 `knowledgeRecallMcpEnabled: boolean`（默认值 `true`），使 `mcp-client-sage-knowledge-recall` 从 `commerceOperatorsMcpEnabled` 拆出并拥有独立开关控件。
   - 拆分 `RecallOptions` 的 `{ includeMemory?: boolean; includeKnowledge?: boolean }`：当「对话参考记忆 (`recallEnabled`)」关闭但存在可引用本地知识库时，`syncIncremental` 跳过全部 `memory` 条目同时保留知识库条目与 FTS5 索引，确保关闭个人记忆不连坐瘫痪知识库自动检索；无任何可引用知识库且关闭记忆时维持删除 `recall.sqlite` 行为。
5. **`BC-05` 预会话知识库选择竞态、相关性召回与库级引用守卫**：
   - `useQuickStart` 在 `startQuickMatter` 完成后、`actOnSession('send')` 派发前同步 `await` 注册 `pendingBaseIds`（`selectDesktopInput({ kind: 'knowledge', ref })`），彻底消除预会话首条消息竞态。
   - `session-kb-context.ts` 显式检查 `base.citationEnabled !== false`（关闭时跳过并记录 `kb:<id>(citation-disabled)`），同时将 `.slice(-5)` 盲截升级为基于当前提问词元（复用 `tokenizeRecallQuery`）的标题/正文加权排序 Top-5（零命中时回退最近 5 条）。
6. **`BC-06` Kickoff 临时会话清理与文档状态核对**：
   - `kickoff-planner.ts` 对 `session/create` 之后的执行链路包裹 `try/finally` 守卫，在未达到终态即异常退出或不可解析返回时主动发送最佳实践 `session/cancel`。
   - 同步核对 `ADR-0140`、`ADR-0625`、`ADR-0630` 状态表残留描述。

---

## §3 Wave B 规格（`BC-07`–`BC-10`，知识中心 Hybrid RAG v4 与统一检索）

1. **`BC-07` 纯 JS 多格式文档解析流水线**：
   - 在 `apps/sage-shell` 引入纯 JS/WASM 解析依赖（`unpdf`、`mammoth`、`fflate`；严禁 `.node` 原生绑定）。
   - 新增 `src/main/knowledge/document-parser.ts`：支持 `.md`/`.txt`/`.csv`/`.json`/`.yaml`/`.yml`/`.pdf`/`.docx`/`.xlsx`。`.pdf` 提取结构化分页文本；`.docx` 转语义 Markdown 保留标题与列表；`.xlsx` 读取 `sharedStrings` + `worksheets` 输出 Markdown 表格；纯文本检测 NUL 字节拒绝未知二进制（返回 `'source-unsupported-binary'`）。
   - 维持 `BR-65` 信任边界：`source-admission.ts` 新增 `admitSourceBytes` 对原始磁盘字节计算 `sha256` + `stat` 并核对受保护根，`source-token-store.ts` 持有经主进程签名验证的原始字节或解析结果，不信任渲染端传入文本。
2. **`BC-08` 结构感知 Markdown 分块**：
   - 升级 `knowledge-chunk.ts`：追踪 `#`–`######` 标题栈并在分块头部注入 `[文档名 › 标题路径]` 面包屑；完整保护 Markdown 表格块与围栏代码块，超长表格参照 CSV 分块保留表头行重复拆分；向后兼容所有既有分块函数签名。
3. **`BC-09` `recall.sqlite` Schema v4 Hybrid RAG 与 Repo Wiki 入库**：
   - 升级 `memory/memory-recall.ts` 至 `INDEX_SCHEMA_VERSION = '4'`：新增 `recall_vectors(doc_key TEXT PRIMARY KEY, model_id TEXT NOT NULL, dim INTEGER NOT NULL, vec BLOB NOT NULL)` 存 `Float32Array` 字节流；将 `Repo Wiki`（`knowledge/repo-wiki/index.json`）纳入 `kind = 'wiki'`、`scope_key = 'ws:<workspaceId>'` 增量索引。
   - 新增 `src/main/knowledge/embedding-client.ts`：提供 OpenAI-Compatible `/v1/embeddings` 客户端、Float32 Pack/Unpack、余弦相似度计算与 RRF 融合算法（`score = sum(1 / (60 + rank))`）。未配置远端 Embedding 路由或离线时自动平滑降级为 FTS5 BM25。
   - `knowledge-document-detail.tsx` 文案同步改为如实表述当前关键词/语义混合检索与工作区隔离。
4. **`BC-10` 统一 ⌘K 后端联邦检索**：
   - 扩展 `SearchOutcome` 契约与 `src/main/settings/search.ts`（可选 `SearchDeps` 保持既有单测兼容）：`POST /.sage/search` 一并查询 `recall.sqlite` v4（覆盖本地知识库正文卡片与 Repo Wiki 卡片）、自定义与内置专家目录、持久化收件渠道消息；`search-federated.tsx` 优先展示后端实查结果并保留无扩展字段时的向后回退。

---

## §4 Wave C 规格（`BC-11`–`BC-17`，核心交互与本地引擎闭环）

1. **`BC-11` Companion Browser 迁移至 `WebContentsView`**：保留主窗口 `frame-src 'none'` 与 `FramePolicy`，在主进程按需挂载 `WebContentsView` + `session.fromPartition('persist:sage-companion')`（`sandbox: true`、`contextIsolation: true`），通过 `/.sage/companion/*` 暴露导航与正文 Markdown 抽取。
2. **`BC-12` 确定性本机费用估算器**：取消 `action-confirmations.ts` 硬编码 `'estimate-unavailable'`，基于 `billing-store.ts` 价目表与上下文压力值计算带明确「本机参考估算」标识的区间估算，点亮 `SessionEstimatePanel` 全 10 态并收口 `ADR-0600/0601`。
3. **`BC-13` 飞书 `WSClient` 长连接与已确认回复**：接入出站 WebSocket 长连接免公网 Webhook，补齐人审确认门控下的 `reply` 动作，将 `InboxWakeFunnelCard` 档位持久化到 `/.sage/settings`。
4. **`BC-14` MCP 连接器 OAuth 2.1 + PKCE**：复用 `main/authority/oidc-runtime.ts` 的 `S256` PKCE 与 `127.0.0.1` Loopback 能力，补齐 `/.well-known/oauth-protected-resource` 与 RFC 8707 资源绑定并将刷新令牌写入 Host `credentials`。
5. **`BC-15` 自动化统一 Cron 调度与失火策略**：统一 `AutomationForm` 与 `ctx.schedule` Cron/日/周契约（解除对活跃事项强依赖），补充持久化 `misfirePolicy` 与用户授权下可选 `~/Library/LaunchAgents` 唤醒。
6. **`BC-16` 工作区文件只读预览与写回回滚栈**：新增分页只读代码预览（突破 400 行草稿限制）；原子写回前写备份至 `$SAGE_ROOT/edit-drafts/backups/<draftId>` 并支持一键撤销。
7. **`BC-17` 记忆真 LLM 提炼与 Chat 高频能力补齐**：`memory-candidates.ts` 异步调用选定 `distillModel`（失败降级正则）并支持时间/引用衰减；补全回复「重新生成」、直接「写入知识库条目 / 固定到记忆」及跨事项产物导出下载。

---

## §5 Wave D 规格（`BC-18`–`BC-22`，安全守卫、云商务与长线架构）

1. **`BC-18` `ADR-0543` 数据根归属与 O01–O22 全链验收**：完成 `BR-03` 及 `BR-54`–`78` 阻断清零，解锁 `BR-06`–`46` 与 229 帧迁移。
2. **`BC-19` 云端账号/计费/邮件网关接入**：待生产云后端上线后激活 `auth.oidc-cloud`、`billing.*` 与 `notifications.email`。
3. **`BC-20` 应用自动更新（Squirrel.Mac）**：基于 `ADR-0538/0539` 公证链补齐版本检查与签名更新。
4. **`BC-21` 全量英文语言包**：抽离 `copy-catalog.ts` 为轻量懒加载 JSON 词典满足 `3.6 MB` 上限。
5. **`BC-22` 长线评估轨道**：独立跟踪 `ADR-0629`（Sub-100MB 原生壳）与 `ADR-0500`（Computer Use）。

---

## §6 验证与门禁契约

- 每波次收口须执行 `pnpm --dir apps/sage-shell build`、波次新增及回归 Vitest 用例、`node scripts/gate.mjs --scope sage --mode quick`（Wave B 与总收口增加 `sage-shell-pin` 与 `sage-packaging-contracts` 验证），并在本机提交前执行密钥与本机路径扫描。
