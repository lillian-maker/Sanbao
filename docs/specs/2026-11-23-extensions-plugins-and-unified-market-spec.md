---
title: Sage 扩展-插件深度规划、预装分层与统一扩展市场（插件 + 技能）架构规格
doc_type: architecture
module: sage-shell
topic: extensions-plugins-and-unified-market
status: draft
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Sage「扩展-插件」深度规划、预装分层与统一扩展市场（插件 + 技能）架构规格

- 日期：2026-11-23
- 状态：架构规格草案（`draft`，按波次获批后实施；本文件不代表已上线）
- 关联执行票据：[扩展-插件与统一市场执行票据（PM01–PM15）](../plans/2026-11-23-extensions-plugins-and-unified-market-tickets.md)
- 当前基座与产品基线：Sage `0.1.16` / Electron `43.3.0` / Harness `0.2.2-rc.5` / `cordis@4.1.0`（[ADR-0525](../adr/ADR-0525.md)–[ADR-0530](../adr/ADR-0530.md)）
- 参照基准：
  1. **插件审计与预装治理参照**：`/Users/pray/project/Sage_hub/Plugins/`（`DEEPSEEK-HARNESS-TOP20-EVALUATION.md`、`SAGE-DSH-PLUGIN-ADVERSARIAL-RECOMMENDATION.md`、`HANDOFF-SAGE-DSH-PLUGIN-INTEGRATION.md`）——产品主权门、E1–E4 证据晋级梯、单一 Owner 铁律（单一 Compaction / 单一 Memory / Sage 唯一业务事实权威）。
  2. **市场框架参照**：`anywhere-labs/dsh-desktop` 的 `dsh-community-market`（MIT）——四视图壳层（发现 / 可安装 / 已安装 / 来源）、多目录源可插拔 Adapter、npm `latest` + `dsh.bundle.patch` 预检、一次性 `previewId` 确认令牌、严禁执行远端拼装命令，以及 `@deepseek-ai/dsh-plugin-manager@0.2.2-rc.5` 生命周期语义。
  3. **既有产品边界与治理锚**：[ADR-0159](../adr/ADR-0159.md)（Sage 自有产品壳）、[ADR-0477](../adr/ADR-0477.md)（市场注册表）、[ADR-0486](../adr/ADR-0486.md)（世代插件安装管线）、[ADR-0490](../adr/ADR-0490.md)（生成期兼容叠加层）、[ADR-0517](../adr/ADR-0517.md)（扩展能力本体）、[ADR-0530](../adr/ADR-0530.md)（APFS 写时复制首启暂存）。

---

## 1. 现状深度剖析：为什么当前「扩展-插件」与「扩展-市场」割裂且不可闭环

基于对 Sage 现行源码的逐文件审计，当前实现存在 **6 处结构性缺口**：

| # | 现状位置 | 真实状态 | 根因与影响 |
| --- | --- | --- | --- |
| G1 | `monitor-and-search-pages.tsx:426-434` | `扩展 › 插件` 仍展示过时提示「插件安装链尚未建立，因此没有预置项」，且顶栏计数常显 `—`。 | 只读 `readPluginsLayer(cordis.local.patch.yml)`，**未合并** `seed` 预装插件、Host `pluginRuntime`（`listPlugins`）实时装载证据与 `<root>/plugin-installs.json` 安装台账。 |
| G2 | `extensions.ts:52-87` | `readPluginsLayer()` 读取 `cordis.local.patch.yml` 全量条目。 | `cordis.local.patch.yml` 同时承载 `mcp-client-*`、`sandbox-policy`、`worktree`、`tool-agent-team`、`session-query-sqlite` 等非社区插件系统行，缺乏命名空间隔离会导致系统策略行误显为「已安装插件」。 |
| G3 | `plugin-install.ts:254` | 打包版 `Sage.app`（`deps.packaged === true`）点击安装直接返回 `plugin-install-packaged-unsupported`。 | `T17 (ADR-0486)` 依赖仓库源码侧 `seedDir` + `pnpm`，未建立面向打包态 `sage-profile-template` 的受控用户覆盖世代管线。 |
| G4 | `plugin-market.tsx` & `plugin-catalog.ts` | 插件市场仅接入单一硬编码源 `dsh-plugin-catalog`（CDN format 1）与 8 条静态策展条目。 | 缺少 `dsh-community-market` 的四视图框架（发现 / 可安装 / 已安装 / 来源）、多目录源切换（1024Store v2 / dshfind / 自定义 HTTPS 源）、npm `latest` + `dsh.bundle.patch` 实查预览与一次性确认令牌，也缺少启用/停用/更新/卸载完整生命周期。 |
| G5 | `extensions-market.tsx:26-39, 250-320` | `技能` 板块与 `插件` 板块框架分裂。 | `技能` 仅硬编码 12 条静态 `SKILLS_DEFAULT`，没有与插件市场同构的「发现 / 可安装 / 已安装 / 来源」框架，也无法浏览已装插件贡献的技能（如 `seller-protocol` 的 19 个亚马逊专家技能）或挂载外部 `SKILL.md` 技能源。 |
| G6 | 跨页同步与重封边界 | 在 `扩展 › 市场` 发起插件安装后，切回 `扩展 › 插件` 不会自动刷新且看不到 `物化中 / 待重启生效` 状态卡片。 | `PluginMarketBoard` 内部私有持有 `installStatus`，未与 `ExtensionsPage` 的 `extensions-controller` 共享单一安装投影与事件回调。 |

---

## 2. 架构总原则：吸收 `dsh-community-market` 框架，坚守 Sage 产品主权

**关键架构裁决（严禁踩坑）：**

1. **绝不直接挂载上游 `dsh-community-market` 的 Client UI Bundle**：上游包依赖 `react@18.3.1` 与 `@deepseek-ai/dsh-client-ui-*`（侧栏/设置/插槽直注），直接加载会破坏 Sage React 19 自有产品壳边界（[ADR-0159](../adr/ADR-0159.md)）并引发双重 UI 所有权冲突。
2. **完整复用其框架模型与安全契约，以 Sage Main + React 19 原生重建**：
   - **Main 进程独占网络与包管理权威**：Renderer 只发送 `(sourceId, itemId)` 与一次性 `previewId`，**绝不**传原始 npm 命令、文件路径或 shell 参数。
   - **所有目录源均为「发现源」而非「信任源」**：远端源声明的版本、徽章、安装命令一律丢弃；安装前必须由 Main 现查 npm `latest`（或经审查的固定 commit spec）校验包名、`dsh.bundle.patch` 相对路径与 `0.2.2-rc.5` peer 兼容性。
   - **不破坏 Sage 不可变世代与防篡改收据（[ADR-0479](../adr/ADR-0479.md) / [ADR-0486](../adr/ADR-0486.md)）**：不直接就地修改正在运行的 `activeGeneration/package.json`；任何安装、更新、卸载都经「APFS `cp -cR` 克隆新暂存世代 → 隔离执行依赖变更 → 平台原生裁剪（[ADR-0527](../adr/ADR-0527.md)）→ 重签 `profile-manifest.json` + `runtime-artifact-attestation.json` + `mintCompatibilityOverlay`（[ADR-0490](../adr/ADR-0490.md)）→ 原子切换 `profile-current.json`」闭环执行，失败自动回退上一健康世代。
   - **单一能力所有权不变（继承参考资料 1 铁律）**：
     - 业务事实与完成回执唯一归属 Sage `BusinessMatter`；
     - Compaction 唯一 Owner（默认 `@deepseek-ai/dsh-compaction`，第三方 challenger 只能互斥切换）；
     - 长期记忆唯一 Owner（默认 Sage 原生四检审核记忆，外部插件默认只读或互斥切换，严禁并发自动写同一事实域）；
     - 路由收敛：复用既有 `/.sage/extensions/*` 路由族（通过封闭 `action` 扩展），保持 91 条顶层路由权威表零膨胀。

---

## 3. 「扩展-插件」子页面深度规划与预装分层方案

### 3.1 `扩展 › 插件` 三区信息架构（彻底取代过时空态）

点击左侧「扩展」默认进入「扩展管理」，「插件」子页从单一空列表升级为 **三层真实投影**，顶栏计数实时等于 `预装已装载数 + 社区已安装数`（不再显示 `—`）：

1. **区 1 · 预装与官方插件（`Preinstalled & Built-in`）**：
   - 展示随 Sage `0.2.2-rc.5` 预置并实证激活的核心能力插件。
   - 每张卡片展示：**插件名 / 分类 / 来源徽标（`官方` 或 `Sage 预装`）/ 运行状态（`运行中 active` / `已停用` / `异常`）/ 版本 / 贡献清单（如 `19 个技能`、`4 个 MCP 工具`、`Office 读写`）**。
   - 支持操作：`查看详情`（含贡献的技能/工具清单、权限边界、运行时 Fiber 状态）与受控 `启用 / 停用`（对标 `dsh-plugin-manager` 的 `readOnlyReason`，核心基座依赖如 `dsh-base` 不可停用，预装可选插件允许用户停用）。
2. **区 2 · 社区已安装插件（`Community Installed`）**：
   - **单一数据真源**：由 Main 进程折叠 `<root>/plugin-installs.json` + 当前活跃世代 `package.json` + `cordis.local.patch.yml`（严格过滤仅属于 `plugin-installs.json` 登记的 `mountId`，彻底排除 `mcp-client-*` 与 `sandbox-policy`/`worktree`/`tool-agent-team`/`session-query-sqlite` 系统行！）+ Host `pluginRuntime`（`listPlugins`）四源合一！
   - 清晰展示 **5 种真实生命周期态**（拒绝把未重启的登记态谎报为运行中）：
     - `物化中 (installing)`：显示后台世代构建进度条与阶段说明；
     - `已安装 · 重启后生效 (installed-pending-restart)`：显示「立即重启应用以激活」快捷按钮与新世代号；
     - `运行中 (active)`：来自 Host `listPlugins` 实测 `enabled=true`；
     - `已停用 (disabled)`：保留依赖，仅从 `cordis.local.patch.yml` 暂停挂载；
     - `安装失败 / 装载异常 (failed / error)`：显示具名错误码、有界诊断日志与一键「重试 / 清理残留」。
   - 每张卡片支持完整生命周期操作：**启用 / 停用**、**检查更新 / 一键更新**（校验新版本兼容 `0.2.2-rc.5` 且非弃用/非预发布）、**卸载**（二次确认，展示将同步移除的技能与工具）、**查看详情**。
3. **区 3 · 快速操作与空态引导**：
   - 顶栏提供「刷新」「搜索已安装插件」「前往扩展市场发现更多插件」主按钮；移除历史过时的「插件安装链尚未建立」文案；保留开发者模式下的本地安装（`添加 › 通过对话创建` / 本地文件夹导入）。

### 3.2 预装插件分层矩阵（结合参考资料 1 × `0.2.2-rc.5` 实况重审）

对照 `/Users/pray/project/Sage_hub/Plugins/` 中的 TOP20 与 0.2 兼容性审计，结合 Sage 在 Wave 1–7 已原生交付的能力（避免重复造轮子与多循环竞争），预装与推荐清单收敛为 **四档处置**：

| 档位 | 插件 / 扩展 ID | 来源与当前 `0.2.2-rc.5` 兼容状态 | 面向出海/跨境业务价值 | 预装与治理处置 |
| --- | --- | --- | --- | --- |
| **Tier 0 · 现已预装（立即在「扩展 › 插件」亮灯）** | `dsh-plugin-seller-protocol` | 社区已验 · 零依赖 · 已在 `seed/package.json` | 19 位亚马逊运营专家方法论 Skill 集（选品/广告/合规/利润） | **保留默认预装**；详情页直接联动展示其贡献的 19 项技能。 |
| **Tier 0 · 现已预装** | `@deepseek-ai/dsh-experimental-translator` | 官方 `0.2.2-rc.5` · 已在 `seed/package.json` | 跨语种商品标题、五点描述、邮件与客服话术翻译 | **保留默认预装**；支持用户在「扩展 › 插件」按需停用。 |
| **Tier 0 · 现已预装** | `@deepseek-ai/dsh-office-kit` + `dsh-skill-office` | 官方 `0.2.2-rc.5` · 已过 `ADR-0527` 纯 `arm64` 投影 | Word / Excel / PPT 运营报表与选品清单直接读写 | **纳入预装可见卡片**，标明 `官方内置 · 只读受控`。 |
| **Tier 0 · 现已预装** | `sage-commerce-operators`（内置 stdio MCP） | Sage 原生 `ADR-0528/0529` · 已随 `Sage.app` 落包 | 毛利/ROAS、材积重头程、1688 MOQ、欧美日合规四项确定性核算 | **纳入预装可见卡片**，联动「设置 › 安全」开关状态。 |
| **Tier 1 · 预装晋级候选（须逐一过 `0.2.2-rc.5` E3/E4）** | `@nexscope/dsh-nexscope` | `engines.dsh >=0.2.0-rc.2 <0.3.0`（曾在 `0.2.1-rc.5` 实测激活 8 工具） | Amazon / TikTok / Temu / Shopee / 1688 多平台选品与竞品数据 | 在 `0.2.2-rc.5` 重跑 E3 后晋级为 **Sage 跨境推荐首位（可选一键预装/首装）**；凭据走 OAuth 交互，零静态密钥。 |
| **Tier 1 · 精选推荐（市场一键装，不强塞默认包）** | `@wxg-prc-cpg/browser-skill-dsh-plugin` | `^0.2.0-rc.1` · `lazyTools` 6 工具（曾在 `0.2.1-rc.5` 激活） | 复用已登录浏览器自动化抓取店铺与广告后台 | 留在市场「精选推荐」，显式标注「操作本机浏览器会话」高权限提示，避免扩大默认权限面。 |
| **Tier 1 · E3 待测候选** | `dsh-web-search-pro` / `dsh-websearch`、`dsh-univer-office`、`modlens`、`@xmanrui/dsh-im` | 上游未声明 `engines.dsh`（`peerOk: unknown`） | 多引擎站外舆情检索、电子表格增强、竞品图 OCR、多 IM 渠道 | 在市场「发现 / 可安装」展示，安装预览时实时读取 npm `latest` 并由 `0.2.2-rc.5` 兼容检查放行或警示。 |
| **Tier 2 · 隔离实验 / 互斥高级插件** | `dsh-dcp`（`>=0.2.0-rc.2`）、`dsh-mnemon`（`^0.2.0-rc.1`）、`dsh-memoir`（`>=0.2.0-rc.1`） | 静态兼容 `0.2.x`；参考资料 1 列为 A/B 实验池 | 上下文裁剪 challenger、外部长期记忆后端 | **不进入默认预装**；仅允许高级用户在市场手动安装，并受「单一 Compaction / 单一 Memory Owner」互斥提示保护。 |
| **Tier 3 · 明确阻断 / 拒绝预装** | `DSH-better-sidebar`、`dsh-cordis-mcp`、`oh-my-deepseekharness`、`dsh-answer-reviewer`、`dsh-advisor`、`dsh-meow-memory`；以及 `0.1.x` 不兼容包（`dsh-memento`、`dsh-noema`、`dsh-library`、`dsh-context-doctor`、`billion-context-dsh`、`dsh-infinite-context`） | 产品主权冲突或 `<0.2.0` 强不兼容 | — | 1. 违背产品主权/私用 React Fiber/双控制循环的 6 个包列入 **Sage 市场黑名单（阻断安装并说明原因）**。<br>2. `<0.2.0` 不兼容包在发现页标红 `与 0.2.2-rc.5 不兼容` 并禁用安装按钮，待上游发布兼容版本自动解锁。 |

---

## 4. 「扩展-市场」统一框架设计（移植 `dsh-community-market` + 双板块「插件 + 技能」）

### 4.1 顶层结构：资产轴 × 四视图壳层

在「扩展管理」点击右上角「市场」进入统一扩展市场：

```text
扩展市场（统一市场壳层，对标 dsh-community-market）
├─ 资产板块切换（一级 Segmented Control）：
│    [ 插件 Plugins ]   [ 技能 Skills ]   [ 连接器 Connectors ]
│
├─ 四视图导航（二级 Tabs，插件与技能两板块完全同构）：
│    1. 发现（Discover）     — 浏览当前目录源、搜索、分类筛选、信任/兼容徽标、详情抽屉
│    2. 可安装（Installable）— 仅展示具备唯一合法安装身份的标准化条目，一键触发预检确认
│    3. 已安装（Installed）  — 与「扩展 › 插件/技能」共享同一实时投影，原地启停/更新/卸载
│    4. 来源（Sources）      — 目录源管理（切换激活源、排序、增删自定义 HTTPS 源、健康探针）
└─ 底部 / 顶部统一状态栏：
     当前目录源名称 · 上次刷新时间 · 基座版本 0.2.2-rc.5 · 进行中安装任务条
```

> 注：「连接器 Connectors」保留帧 46 已验证的 MCP 一站式认证详情页（[ADR-0521](../adr/ADR-0521.md)），并与「发现 / 已安装」保持视觉组件一致。

### 4.2 多目录源可插拔 Adapter 契约（Main 进程独占）

对齐 `anywhere-labs/dsh-desktop/dsh-community-market` 的 `catalog-source` 与 `catalog-provider-page` 合同，在 `apps/sage-shell/src/main/market/` 建立统一目录源引擎：

#### 插件板块内置目录源（4 个预设 + 用户自定义 HTTPS 源）

| 源 ID | 名称 | 协议 / Adapter | 默认状态 | 安全与标准化约束 |
| --- | --- | --- | --- | --- |
| `sage-curated-plugins` | Sage 跨境精选 | 内置零延迟投影（`plugin-market-registry.generated.ts`） | **默认激活** | 离线可用，含 Tier 0 预装与 Tier 1 精选插件，附电商业务推荐理由与权限说明。 |
| `dsh-1024store` | DSH 1024Store（社区） | 分页 REST `GET /api/v2/plugins`（对标 `dsh-community-market`） | 预设可选 | 仅从严格 `dsh plugin --profile … add <npm-pkg>` 形状提取包名，**丢弃一切命令字符串**；仅 GitHub 项可浏览不可自动装。 |
| `dsh-plugin-catalog` | DSH Plugin Catalog (CDN) | jsDelivr `dsh-plugin-catalog/index.json`（format 1，复用现行 `plugin-catalog.ts`） | 预设可选 | 10 分钟内存缓存，20,000 条上限，服务端按 `0.2.2-rc.5` 计算 `peerStatus`。 |
| `dshfind` | dshfind（社区） | 分页结构化 REST Adapter（对标 `dsh-community-market`） | 预设可选 | 丢弃 provider 命令，版本仅展示，安装永远重查 npm `latest`。 |
| `custom-https-*` | 用户自定义 HTTPS 目录源 | 标准 `catalog-provider-page.v1` JSON Schema | 用户添加 | 仅允许 `https://`、不带凭据、禁止不安全重定向与私网/回环/元信息 IP（SSRF 守卫）、单源故障不影响启动。 |

#### 技能板块内置目录源（3 个预设 + 用户自定义 HTTPS 源）

| 源 ID | 名称 | 协议 / Adapter | 默认状态 | 交付与安装机制 |
| --- | --- | --- | --- | --- |
| `sage-curated-skills` | Sage 跨境精选技能 | 内置 `market-catalog.ts` 12 项完整 `SKILL.md` + 新增跨境精选包 | **默认激活** | 一键写入 `$DSH_HOME/skills/<id>/SKILL.md` 并登记回执，**免重启即时在 `/` 与技能选择器生效**。 |
| `installed-plugin-skills` | 已装插件贡献技能 | 实时扫描当前活跃世代已装插件（如 `seller-protocol` 19 个技能、`dsh-skill-office`） | 预设可选 | 只读呈现来源插件归属，支持点击「直达对应插件」或「在任务中使用」。 |
| `community-skill-index` | 社区技能索引（HTTPS JSON） | 标准化 `skill-catalog-page.v1`（每条目含 `id`、`title`、`category`、`version`、`author`、`skillMdUrl`、`sha256`） | 预设可选 | Main 进程拉取 `SKILL.md` 并校验最大体积（≤ 256 KB）、UTF-8 合法性与禁止逃逸路径，写入运行时技能根；支持卸载删除目录与回执。 |

### 4.3 两阶段安全安装协议（`Preview → One-Time Token → Execute`）

完整对齐 `dsh-community-market` 的零信任安装模型，并补齐 Sage **打包态（`Sage.app`）** 与 **开发态** 双通闭环：

```text
[1. 用户在市场点击「安装」]
  Renderer ── POST /.sage/extensions/install { action: 'preview', sourceId, itemId } ──▶ Main
  Main:
    a) 按 (sourceId, itemId) 查找 Main 自己观测过的标准化条目，提取唯一合法 npm 包名（拒绝黑名单包）
    b) 请求 https://registry.npmjs.org/<pkg>/latest（带 8s 超时 + 禁止重定向至私网）
    c) 校验：包名一致、存在精确稳定版本（排除浮动 tag）、package.json 声明合法相对路径 dsh.bundle.patch
    d) 计算与 0.2.2-rc.5 的 peer 兼容性（dshPeerOk）+ 权限/风险等级摘要
    e) 铸造 5 分钟一次性 previewId（绑定当前 activeGeneration + pkg@version + patchPath）

[2. Renderer 展示安装确认弹窗]
  展示：插件名、精确版本 pkg@version、来源归属、0.2.2-rc.5 兼容结论、权限风险说明、预计生效方式
  （若不可自动安装：展示只读、有界的手工安装提示，绝不自动粘贴执行）

[3. 用户点击「确认安装」]
  Renderer ── POST /.sage/extensions/install { action: 'confirm', previewId } ──▶ Main
  Main:
    a) 消费并立即焚毁一次性 previewId；校验 activeGeneration 未漂移
    b) 写入 <root>/plugin-installs.json 与 cordis.local.patch.yml 挂载行（事务前登记意图）
    c) 启动受控新世代安装管线（开发态与打包态统一）：
         - 开发态：沿用 materializeProfile(seedDir + whole ledger)
         - 打包态（解决 plugin-install-packaged-unsupported！）：
             i.   用 APFS cp -cR（ADR-0530）将基础模板克隆至暂存世代 dir（~2s）
             ii.  在暂存世代 dir 中以内置 pnpm/tarball 解包器安装精确 pkg@version（隔离执行 --ignore-scripts 默认安全策略，或经用户确认后执行）
             iii. 运行单架构校验 + normalizeProfileTree（ADR-0527）
             iv.  重签 profile-manifest.json + runtime-artifact-attestation.json + mintCompatibilityOverlay（ADR-0490）
             v.   原子切换 profile-current.json；失败则清理暂存世代并回滚 ledger + local patch，保留上一健康世代！
    d) 返回 { state: 'accepted', job }

[4. 实时同步至「扩展 › 插件」]
  Renderer 订阅/轮询 GET /.sage/extensions/install 并在状态变化时联动刷新 extensions-controller：
    - 运行中：卡片显示「物化中（步骤 x/4）」
    - 完成：自动出现在「扩展 › 插件 › 社区已安装」并标示「已安装 · 重启后生效」（附「立即重启」按钮）
    - 重启后：Host listPlugins 实证该插件 enabled=true，状态自动转为「运行中 (active)」！
```

### 4.4 启用、停用、更新与卸载闭环

| 操作 | Main 进程动作 | 生效与回滚保证 |
| --- | --- | --- |
| **启用 / 停用** | 校验该插件不在只读核心保护集（`dsh-base` / `dsh-web-app`）；在 `cordis.local.patch.yml` 精确增删该插件的 `mountId` 行，并调用 `applyLocalPatchRemint`（[ADR-0518](../adr/ADR-0518.md)）重封代际，保留已安装依赖包。 | 停用不删磁盘依赖，二次启用秒级完成；失败保留原补丁文件。 |
| **检查更新 / 更新** | 对带 npm registry spec 的已装社区插件（排除 GitHub / 本地路径），串行查询 npm `latest`（兼容 `0.2.2-rc.5`、非弃用、非预发布）；展示「当前版本 → 目标版本」一次性确认；执行新世代安装，失败保留旧世代指针零损坏。 | 不支持更新的来源明确标明原因（如「GitHub 源码包不支持自动更新」）。 |
| **卸载** | 二次确认（列出即将同步移除的关联技能与工具）；从 `plugin-installs.json` 与 `cordis.local.patch.yml` 移除该插件并重建不含该包的新世代（或清理补丁后卸载），失败回滚登记。 | 卸载完成后从「扩展 › 插件」移除，零幽灵挂载行。 |

---

## 5. 数据模型、持久化与路由契约（零路由膨胀）

### 5.1 持久化文件布局（全部位于 `$SAGE_ROOT`，`0600` 原子写入）

- `$SAGE_ROOT/plugin-installs.json`（沿用并向后兼容 `v1 → v2`）：增加 `version`、`sourceId`、`enabled`、`installedAt`、`kind: 'community'`、`contributedSkills?: string[]` 字段。
- `$SAGE_ROOT/extensions/market-sources.json`（新增）：存储插件与技能两套目录源的激活项、排序与用户自定义 HTTPS 源列表；损坏时返回具名 `unavailable` 并允许回退内置源。
- `$SAGE_ROOT/cordis.local.patch.yml`（沿用）：明确划分三类行所有权——`mcp-client-*`（MCP 管理器）、系统能力行（`runtime-capabilities-store.ts`）、用户插件行（`plugin-install.ts`），写入互不覆盖、读取互不串扰！

### 5.2 路由收敛方案（维持 91 条路由权威表不变）

不新增任何顶层路由，全部复用现有已治理的扩展路由族：

| 既有路由 | 新增 / 扩展 `action` 或查询参数 | 职责 |
| --- | --- | --- |
| `GET /.sage/extensions` | 扩展响应投影 `pluginsProjection` | 返回三层插件投影（预装 + 社区已装 + 运行时实时状态 + 过滤掉系统补丁行）。 |
| `GET /.sage/extensions/catalog` | 新增 `kind=plugin\|skill`、`sourceId`、`view=discover\|installable`、`category`、`cursor` | 统一承接多源插件与技能目录发现及分页游标。 |
| `GET /.sage/extensions/install` | 扩展返回每条已装插件的 `enabled`、`updateAvailable` 与实时 `job.step` | 统一驱动「市场 › 已安装」与「扩展 › 插件」两面共享状态。 |
| `POST /.sage/extensions/install` | 扩展封闭 `action`: `preview` / `confirm` / `toggle` / `check-update` / `update` / `uninstall` / `sources-update` | 承载两阶段预检安装、启停、更新、卸载与目录源管理，全部经既有路由准入表校验。 |

---

## 6. 安全与治理红线（可证伪门禁清单）

1. **SSRF 与目录源隔离**：所有自定义/社区目录源与技能下载仅允许 `https://`，阻断 `http://`、`file://`、`127.0.0.1`、`169.254.169.254`、RFC1918 私网与不安全跨协议重定向；单次响应体 ≤ 4 MB，超时 ≤ 8s。
2. **零命令执行**：目录源返回的任何 CLI 命令文本（如 `dsh plugin add ...`、`npx ...`）仅做正则提取纯包名，**绝不**传给 shell 或展示为可执行一键运行。
3. **一次性 `previewId` 防重放**：`previewId` 5 分钟 TTL、绑定当前 `activeGeneration` 与精确 `pkg@version`，消费一次立即销毁；若世代在确认前发生变化必须拒绝（`stale-preview`）。
4. **打包态可运行且防篡改**：打包态安装产生的新世代必须通过 `profile-manifest.json`、`runtime-artifact-attestation.json` 与 `mintCompatibilityOverlay` 校验；**绝不**跳过验签或修改 `Sage.app` 包内只读文件。
5. **产品壳与代码门禁**：新增桌面组件严格拆文件（单文件 `< 800` 行）、`main/index.ts < 1680` 行、通过 `check-hook-order.mjs`、`sage-route-authority`、`sage-product-boundary`、`desktop-copy-voice` 与 `paper-tiger-census`。
