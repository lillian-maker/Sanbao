---
title: 电商插件凭据配置指南（Nexscope / BrowserSkill / DeepSeek API）
doc_type: workflow
module: product
topic: ecommerce-plugins-credentials
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 电商插件凭据配置指南

适用范围：Sage 基座 `0.2.1-rc.5`，插件 `@nexscope/dsh-nexscope@0.1.2` 与 `@wxg-prc-cpg/browser-skill-dsh-plugin@0.5.0` 已经世代级安装管线实装并 `active`（ADR-0486/0488）。

T8 实测确认三个具名缺口。补齐任意一项后，对应能力即可在会话中真实调用。

## 1. DEEPSEEK_API_KEY（LLM provider，所有会话的前置）

缺口实证：`turn/end = MISSING_CREDENTIAL: llm-deepseek: no API key for provider route "deepseek-official"`。

配置路径（二选一）：

1. **产品面**：设置 → 模型路由 → `deepseek-official` 路由的 API key 字段。该字段写入凭证服务，凭证值不落仓库、不落配置文档（ADR-0339）。
2. **路由面**：`/.sage/credentials` 路由 `credentials/set {name: "DEEPSEEK_API_KEY", value: <key>}`。凭证名须满足 `^[A-Z][A-Z0-9_]*$`。

验证：`credentials/describe DEEPSEEK_API_KEY` 返回 `configured:true`。

## 2. Nexscope OAuth 授权（选品/调研工具）

缺口实证：桥白名单拒绝凭证名查询（`bridge-credential-name-refused`）——Nexscope 授权**不走** credentials 路由，走插件自带工具。

配置路径：

1. 注册 Nexscope 账号并开通额度（付费服务，官网开通）。
2. 在 Sage 会话中调用插件工具 `nexscope_sign_in` 发起 OAuth；按返回链接完成授权。
3. `nexscope_status` 查询授权状态；`nexscope_account` 查账户；`nexscope_find_tools` / `nexscope_describe_tool` / `nexscope_call_tool` 浏览并调用服务端发布的调研工具。

验证（2026-11-16 已实证）：`nexscope_sign_in` OAuth 完成后 `nexscope_status` 返回「已连接，发布工具数 768」；真实调研调用 `nexscope_find_tools` / `describe_tool` / `call_tool`（keyword_expansion ×4、keyword_overview ×1、keyword_intelligence ×1）取得 Amazon US Pet Supplies 真实关键词数据。具名失败：`keyword_intelligence` 返回 `{"code":13007,"msg":"The API request failed. Please try again later."}`（服务端错误，按规范不重试计费调用）；`NEXSCOPE_API_KEY` 环境变量仅用于账户查询，当前 key 无账户读取权限（`nexscope_account` 返回 unknown）——**OAuth 是调研工具的充分凭据，API key 非必需**。

### 2.1 headless/CLI 路径实证（`dsh headless`，无 Sage GUI）

- `dsh headless` 模板将 `credentials`（`@deepseek-ai/dsh-credentials-local`）声明为 `disabled: true`，nexscope 等 `inject: [credentials]` 的插件会停在 `pending (waiting for service: credentials)`。
- 解法：patch 层启用——`dsh headless --patch /tmp/enable-creds.yml "<prompt>"`，文件内容：
  ```yaml
  - id: credentials
    disabled: false
  ```
- `dsh plugin --profile headless add @nexscope/dsh-nexscope@0.1.2` 装包后需 `cd ~/.dsh/profiles/headless && pnpm approve --all -y` 批准 agent skills，否则 skill 不注册。
- OAuth 授权结果持久化在 `~/.dsh`（credentials-local 服务），headless 与 GUI 各跑各的根——Sage 根内的授权需经 Sage 会话单独完成一次 `nexscope_sign_in`。

## 3. bsk CLI + 浏览器扩展（BrowserSkill 已登录浏览器自动化）

缺口实证：`[browser-skill] bsk probe failed (spawn bsk ENOENT)`，`which bsk` 缺席。

配置路径（按官方 quick-start）：

1. 安装 CLI：
   ```sh
   curl -fsSL https://raw.githubusercontent.com/Tencent/BrowserSkill/main/install.sh | sh
   export PATH="${BSK_INSTALL_DIR:-$HOME/.local/bin}:$PATH"
   ```
2. 确认 `bsk` 在 Sage 启动环境 PATH 上；否则在插件配置中设置 `bskPath` 为绝对路径。**注意**：Electron 应用不继承 shell rc 的 PATH，若 GUI 启动找不到 `bsk`，用 `bskPath` 配置兜底。
3. 安装浏览器扩展：[Chrome Web Store](https://chromewebstore.google.com/detail/hhcmgoofomhgciiibhipgmgkgnoenaoi) 或 [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/browserskill/emacgiaaaiojkkpkddmmdfhmokgmnikg)，在扩展中启用连接。
4. 可选本地配对：`bsk daemon pair`，把链接粘到扩展「Connection settings → Pairing link」。不配对也能用，但显示身份警告。
5. 插件已内置 `browser-skill` skill，**不需要** `bsk install-skill`。

验证（2026-11-16 已实证）：`bsk 0.5.0` 装至 `~/.local/bin`，daemon `ws://127.0.0.1:52800`，`bsk doctor` 全绿（Chrome 156 实例连接、扩展 0.5.0、protocol 1.9）。Sage 会话内实测：`skill browser-skill` → `bsk_session start` → `bsk_page navigate` example.com（load 到达）→ `bsk_session sync` baseline observation → `bsk_inspect snapshot` 返回真实 VOM 快照（"Example Domain" 段落文本）→ `bsk_session stop`——skill 调用后 `bsk_*` 工具武装（lazyTools 设计，初次 schema 为空非缺陷）。注意：会话工作区内调用，`bsk` 需在宿主进程 PATH（或配 `bskPath`）。

## 4. 闭环验收

已验收（2026-11-16，headless 路径）：`dsh headless` + 两项凭据 → DeepSeek 模型真实 turn → `nexscope_*` 6 次真实计费调用 → Amazon US Pet Supplies 关键词数据表 + 选品结论。证据日志为一次性产物，不落正式区。

已验收（2026-11-16，Sage GUI 路径）：`Sage-Internal` 根 ADR-0326 重观测重发解除 `matrix-pair-not-found` → `context/select` 激活 matter → `session/send` 排队执行。会话 `session-1066044c` 实证：DeepSeek 真实 turn（env 注入 key，等价于设置面写入 credential store）→ `nexscope_sign_in` OAuth（token 落 Sage 根凭据服务）→ `find_tools`×2/`describe_tool`×4/`call_tool`×4 真实调用（expansion×2 返回 code:0 真实数据；intelligence×2 具名 13007 服务端错误）→ 5 关键词数据表 + 选品结论（宠物用品类目：猫砂长尾词低竞争高增长）。`turn/end: completed`。

已验收（2026-11-16，BrowserSkill 面）：bsk CLI + Chrome 扩展 + Sage 会话内 `skill browser-skill` → `bsk_*` 真实页操作（navigate/sync/snapshot/stop）——三凭据缺口全部闭合。

剩余验收项：定时任务（schedule + executorRef 选定专家）驱动的无人值守版闭环；`steer`/`schedule` 的 `protected-effect-unavailable` 准入（trial 受控效应态）尚未解除。

任一项缺失时的具名行为：LLM key 缺失 → `MISSING_CREDENTIAL`；Nexscope 未授权 → `nexscope_status` 返回 not connected / 工具发布数为 0；bsk 缺失 → `bsk probe failed (spawn bsk ENOENT)` 且 `bsk_*` 不武装。
