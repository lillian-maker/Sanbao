---
title: Gate 0 发版收口：六项运行时伪闭环修复、三大业务 MCP 完备接入、登录态 safeStorage 密封持久化与 53 席专家预设折叠懒挂载
doc_type: architecture
module: sage-shell
topic: gate0-runtime-closures-vault-and-preset-folding
status: implemented
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Gate 0 发版收口：六项运行时伪闭环修复、三大业务 MCP 完备接入、登录态 safeStorage 密封持久化与 53 席专家预设折叠懒挂载

- 对应 ADR：[ADR-0634](../../../adr/ADR-0634.md)
- 关联记录：[ADR-0633](../../../adr/ADR-0633.md)、[ADR-0629](../../../adr/ADR-0629.md)、[ADR-0588](../../../adr/ADR-0588.md)、[ADR-0543](../../../adr/ADR-0543.md)、[ADR-0493](../../../adr/ADR-0493.md)

## Problem

在完成 `0.2.5 RC` 发版前的全量代码与愿望清单核查后，识别出四类阻断产品闭环的仓内缺口：

1. **六项运行时「伪闭环」（原语已实现但生产入口半接线）**：
   - `BC-09` Hybrid RAG v4 的 `createOpenAiEmbeddingClient` 与 `recall_vectors` 已实现，但主进程入库与会话检索未接入运行时 Embedding 客户端，向量表始终为空。
   - `BC-13` 飞书长连接 `WSClient` 仅对文本做 `JSON.parse`，缺少飞书官方 `pbbp2.Frame` 二进制 Protobuf + `gzip` 解压 + 分片重组与二进制 ACK/Ping，直连真实飞书网关时无法解码事件帧。
   - `BC-15` macOS `LaunchAgent` 生成器在 `src/` 中零生产调用，缺少表单 `wakeWhenClosed` 开关、`installLaunchAgent` / `uninstallLaunchAgent` 接线与 `--automation-wake=<id>` 冷启动/单实例唤醒触发。
   - `BC-17` 记忆提炼 `createBridgeDistillInvoker` 接收了 `distillModel` 却未调用 `session/select-model` 透传模型选择。
   - `BC-21` `i18n.english-pack` 在词典覆盖率不足 5% 的情况下提前标为 `wired`，导致切换 English 后出现中英混杂界面；同时 `auth.oidc-cloud` 文案与已接通的打包态 Logto OIDC 登录事实不一致。
2. **三大外部业务 MCP 最后一公里缺口与专家主题头像遗漏**：
   - 缺少 **守衡 · 内容审核 MCP**（`content-audit`，`https://ca.luteos.com/mcp`，7 工具）与 **云端广告投放知识库**（`kb-agent-qa-prod`，`https://ad.sagegogo.com/mcp/`）一键预设模板；`resolveKnownMcpPresetRef` 与 `getDefaultKbProtocolTemplate` 未匹配 `-prod` 变体，且 `review_*` 只读审核工具会被默认误判为 `write`；编排页与收件分诊条尚未接入随主题切换的 `ExpertPortrait`。
3. **打包态重启/升级丢失登录态**：
   - `TokenVault` 纯驻留内存，用户每次退出重启或安装自动更新后均掉回未登录页，必须重新拉起浏览器完成 OIDC 授权。
4. **53 席专家预设 6,527 行配置重复与启动期子纤维树内存膨胀**：
   - `apps/sage-shell/config/sage-expert-presets.patch.yml` 将 117 行 `standard` 插件树逐字复制 53 遍（6,527 行），导致 Cordis Host 启动时全量挂载 53 棵隔离预设子纤维树（`MEM100-01/02` 实测额外占用约 `83.5 MB` 物理常驻）；而 `dsh-web-app` 与 `shell.cordis.patch.yml` 受签名兼容矩阵 `runtimeDescriptorDigest` 锁定，不可在未重签兼容矩阵前直接删改。

## Decision

在不改动任何只读基座（`vendor/dsh-desktop`、`@deepseek-ai/*` pin）、不改变 `EXPECTED_ROUTES = 99` 且保持 `runtimeDescriptorDigest` 零漂移的前提下，一次性收口全部四类仓内缺口：

1. **闭合六项运行时伪闭环**：
   - 在 `base/env-registry.ts` 登记 `SAGE_EMBEDDING_BASE_URL`、`SAGE_EMBEDDING_API_KEY`、`SAGE_EMBEDDING_MODEL`，在 `embedding-client.ts` 提供 `resolveRuntimeEmbeddingClient`，并在知识入库（异步后台补齐缺失向量 `syncMissingRecallVectorsAsync`）与会话发送（预计算 `queryVector` 传入同步 `recallHybridWithQueryVector`）两侧完成接线；未配置端点时继续零报错退回 FTS5。
   - 在 `inbox-provider-feishu-ws.ts` 实现零外部依赖的 `pbbp2.Frame` 二进制 Protobuf 编解码器、受限 `gunzipSync`（上限 1 MiB）、多帧分片重组（`sum`/`seq`/`message_id`）及二进制 Ping/ACK 回执，同时保留纯文本 JSON 测试帧兼容。
   - 在自动化契约、表单、`automation-store.ts`、`main-domain-wiring.ts` 与 `main/index.ts` 全链路打通可选 `wakeWhenClosed`，在打包态 macOS 自动同步 `LaunchAgent` plist，并在冷启动与 `second-instance` 事件解析 `--automation-wake=<id>` 触发运行。
   - 在 `memory-candidates.ts` 增加 `resolveDistillModelChoice`，当 `distillModel !== 'sage-standard'` 时在提炼会话首轮前调用 `session/select-model`。
   - 将 `feature-gate.ts` 中 `i18n.english-pack` 恢复为 `deferred` 并在设置页禁用未完成英文切换、展示诚实门控说明；更新 `auth.oidc-cloud` 文案以准确区分已可用打包态 OIDC 登录与待接入的云端组织同步。
2. **补齐三大业务 MCP 模板、工具风险分类与响应式专家头像**：
   - 在 `mcp-preset-templates.ts` 新增 `kb-agent-qa-prod` 与 `content-audit` 模板（零本机路径、零明文密钥）；在 `mcp-tool-classifier.ts` 将 `review_describe`、`review_get_job`、`review_get_image`、`review_get_annotation`、`review_health` 归入 `readonly`，保持 `review_submit` 与 `review_cancel` 为逐次审批 `write`。
   - 在 `expert-kb-protocol.ts`、`expert-kb-bindings.ts`、`mcp-actions.ts` 与 `assets/experts/expert-kb-recommendations.json` 补齐 `content-audit` 规程（「未命中 ≠ 合规」人工签核铁律）与 8 席合规/创意专家映射（总计 28 席绑定），并支持 `-prod` 等环境后缀自动归一化。
   - 在 `orchestration-page.tsx`（步骤绑定行、已保存流程列表、SVG 分工泳道头）与 `inbox-triage-and-funnel.tsx` 接入随 `data-sage-style` 实时响应的 `ExpertPortrait`。
3. **落地 `TokenVault` 的 `safeStorage` 密封持久化（`authority/session-vault.sealed.v1`）**：
   - 在 `persistence/data-files.ts` 登记 `authoritySessionVault` 与唯一写者 `main/authority/token-vault-persistence.ts`。
   - 仅在打包态（`app.isPackaged`）且系统钥匙串 `safeStorage.isEncryptionAvailable()` 可用时密封持久化 OIDC 令牌与已验证声明；绝不落盘明文，绝不落盘运行时 `identityHandle`（启动恢复时通过 `IdentityRegistry.resolve` 重新铸造句柄以保持刷新连续性），试用模式绝不落盘（遵守 `trial-mode.ts` D4）；登出或刷新被拒时立即物理删除密封文件，损坏密文自动隔离并退回 `signed-out`。
4. **折叠 53 席重复专家预设并落地 Host 按需懒挂载（`MEM100-02` 回灌）**：
   - 升级 `scripts/experts/build-expert-presets.mjs`，将 `apps/sage-shell/config/sage-expert-presets.patch.yml` 从 `6,527` 行折叠至 `60` 行（顶层 YAML 为 `[]` + 单份 `standard` 插件 JSON 模板 + 53 条紧凑席位人格记录）。
   - 新增 `apps/sage-shell/src/host/lazy-expert-presets.ts`（登记于 `HOST_LIB_FILES` 与 `sage-service-consumption.json`），在 Cordis `AgentPresetRegistry` 原型实例上拦截 `list`/`remoteExportList`/`resolve`/`mount`/`recompose`/`select`/`acquireScope`/`readDocument`/`compositionInventory`：启动期零纤维分配即可向主进程完整上报 57 项可用预设，保留用户 `cordis.local.patch.yml` 覆盖优先级，并在首次请求某专家席位时以单飞（single-flight）方式在 `standard` 解析上下文按需挂载。

## Alternatives considered

- **直接从 `seed/package.json` 剥离 `@deepseek-ai/dsh-web-app` 或在 `shell.cordis.patch.yml` 批量禁用 48 个 `ui-*` 行**：拒绝。`dsh-web-app` 与 `shell.cordis.patch.yml` 字节直接参与 `runtime-inventory-pmap.ts` 的 `runtimeDescriptorDigest` 计算，且受签名发布物 `session-prompt.compatibility-matrix-bundle.json` 与 `smoke.mjs` 双重锁定；在未开展独立兼容矩阵重签与基座升级前擅自改动会导致 `session/prompt` 兼容准入失败。
- **在非打包开发态（`!app.isPackaged`）也调用 macOS `safeStorage`**：拒绝。未签名的裸 `Electron.app` 访问 macOS 钥匙串会弹出系统级模态密码框，阻塞无头 `test:electron` 自动化验收；限定 `app.isPackaged` 启用钥匙串密封，单测通过注入式 AES-256-GCM `SafeStorageCipherPort` 完整验证加解密与故障关闭分支。
- **把 `identityHandle` 一并写入磁盘**：拒绝，违反 `WT-02B.2C`「运行时不透明句柄不落盘」契约；启动恢复时由已验证 `(issuer, subject)` 经 `IdentityRegistry.resolve` 重新生成句柄即可同时满足不落盘契约与 `IdentitySessionManager` 刷新连续性校验。

## Consequences

- 六项运行时半接线能力全部形成端到端真实闭环，未完成英文界面不再误暴露给用户。
- 三大核心外部业务 MCP 均具备开箱即用预设模板、精确读写风险分层与 28 席专家协议自动绑定。
- 打包态 `Sage.app` 重启与自动更新后可无感恢复登录会话并在后台单飞刷新过期令牌。
- `sage-expert-presets.patch.yml` 从 `6,527` 行降至 `60` 行（`-99.1%`）；隔离根实机验证证明 `runtimeDescriptorDigest` 零漂移（`covered-by-shipped`），Host 启动后 `vmmap` 物理常驻从 `253.2 MB` 降至 `174.1 MB`（立减 **`79.1 MB`**），V8 `heapUsed` 从 `121.82 MB` 降至 `75.44 MB`（`-38.1%`），57 项预设 0 损坏，`agt-001` 首次按需挂载仅需 `49 ms`。
