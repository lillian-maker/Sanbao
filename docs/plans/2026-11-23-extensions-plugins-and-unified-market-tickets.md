---
title: Sage 扩展-插件深度规划、预装分层与统一扩展市场（插件 + 技能）执行票据
doc_type: workflow
module: sage-shell
topic: extensions-plugins-and-unified-market-tickets
status: draft
created: 2026-11-23
updated: 2026-11-23
owner: self
source: human+ai
---

# Sage「扩展-插件」与「统一扩展市场（插件 + 技能）」执行票据（PM01–PM15）

- 日期：2026-11-23
- 状态：执行计划与票据基线（`draft`；等待确认波次启动后按序实施）
- 架构规格：[Sage「扩展-插件」深度规划、预装分层与统一扩展市场架构规格](../specs/2026-11-23-extensions-plugins-and-unified-market-spec.md)
- 基座基线：Sage `0.1.16` / `0.2.2-rc.5` / `cordis@4.1.0`（`f69e11a8`）

---

## 0. 串行锁点与五波次执行路线图

### 0.1 串行锁点

1. **锁点 L1（路由与契约）**：`apps/sage-shell/src/appservice/contracts.ts` + `route-skeleton.ts` + `route-authority-matrix.json`（只扩展既有 `/.sage/extensions*` 动作与投影字段，维持 91 条路由总数不变）。
2. **锁点 L2（本地补丁共存写者）**：`cordis.local.patch.yml` 的三类写者（`mcp.ts`、`runtime-capabilities-store.ts`、`plugin-install.ts`）必须互不覆盖且在 `extensions.ts` 读取时严格按命名空间隔离。
3. **锁点 L3（文件行数上限）**：`apps/sage-shell/src/main/index.ts < 1680` 行；`apps/sage-shell/src/product/app/desktop/*.{ts,tsx} < 800` 行（新增市场四视图与详情组件独立拆文件）。

### 0.2 五波次执行路线图

| 波次 | 核心目标 | 票据组合 | 里程碑验收出口 |
| --- | --- | --- | --- |
| **Wave M1 · 数据真源隔离与「扩展 › 插件」实况重构** | 清理 `cordis.local.patch.yml` 串扰、建立三层插件投影、点亮 Tier 0 预装插件、彻底替换过时空态 | `PM01`、`PM02`、`PM03` | 「扩展 › 插件」实时展示 4 项预装插件 + 社区已装插件，不再把 `sandbox-policy`/`mcp-client-*` 误列为插件，计数与运行态全真。 |
| **Wave M2 · 多源目录引擎与两阶段安全预览（移植 `dsh-community-market` 内核）** | 实现多目录源持久化、1024Store v2 / dshfind / CDN / 技能索引 Adapter、npm `latest` + `dsh.bundle.patch` 预检与一次性 `previewId` | `PM04`、`PM05`、`PM06` | Main 进程零信任完成 4 插件源 + 3 技能源标准化；SSRF/黑名单/不兼容包全拦截；`previewId` 防重放单测全绿。 |
| **Wave M3 · 统一扩展市场四视图 UI（插件 + 技能双板块同构）** | 上线 `发现 / 可安装 / 已安装 / 来源` 四视图市场壳层、确认弹窗与技能板块对齐，打通「市场安装 → 扩展插件即时显卡」 | `PM07`、`PM08`、`PM09` | 在市场点装任意合法插件或技能，切回「扩展 › 插件 / 技能」立即显示真实卡片与状态；支持来源切换与详情查看。 |
| **Wave M4 · 打包态插件安装打通 + 启停/更新/卸载完整生命周期** | 攻克 `plugin-install-packaged-unsupported`（APFS `cp -cR` 暂存世代重封），补齐启用/停用、版本检查/更新与卸载回滚 | `PM10`、`PM11`、`PM12` | 打包版 `Sage.app` 可真装社区插件并在重启后激活；启停/更新/卸载均有失败回滚与单测闭环。 |
| **Wave M5 · Tier 1 预装候选 E3/E4 实测、真机视觉验收与内测 DMG 终验** | 在 `0.2.2-rc.5` 对 `@nexscope/dsh-nexscope` 等候选跑 E3/E4，完成真窗 CDP 走查、DMG-06 验收与 ADR 留痕 | `PM13`、`PM14`、`PM15` | 真机窗口走查零报错零溢出；打包态装插件→重启激活→卸载全链录证；更新 `agent-modules.json` 与飞书台账。 |

```text
Wave M1: PM01 (补丁命名空间隔离) ─> PM02 (三层插件投影) ─> PM03 (扩展-插件 UI 重构)
                                                               │
Wave M2: PM04 (多源与 SSRF 引擎) ─> PM05 (1024Store/dshfind/技能源) ─> PM06 (npm previewId 预检)
                                                               │
Wave M3: PM07 (四视图市场壳层) + PM08 (技能板块同构) ─> PM09 (市场↔已装实时联动)
                                                               │
Wave M4: PM10 (打包态世代安装) ─> PM11 (启停/更新/卸载) ─> PM12 (安全与回滚回归)
                                                               │
Wave M5: PM13 (Tier 1 E3/E4 实测) ─> PM14 (真窗 CDP 走查) ─> PM15 (DMG-06 终验与 ADR)
```

---

## 1. Wave M1 · 数据真源隔离与「扩展 › 插件」实况重构

### `PM01` · `cordis.local.patch.yml` 所有权分区与读取过滤
- **目标**：避免 `sandbox-policy`、`worktree`、`tool-agent-team`、`session-query-sqlite` 与 `mcp-client-*` 行污染「扩展 › 插件」列表。
- **涉及文件**：`apps/sage-shell/src/main/extensions.ts`、`apps/sage-shell/src/main/runtime-capabilities-store.ts`、`apps/sage-shell/src/main/plugin-install.ts`
- **验收判据**：
  1. `readPluginsLayer` 仅返回社区插件挂载行（排除 `mcp-client-*` 与 `OWNED_CAPABILITY_ROW_IDS`）。
  2. 写入插件挂载行不破坏已有 MCP 行与安全能力行；反过来更新安全开关也不破坏已装插件行（双向共存单测通过）。

### `PM02` · 主进程三层插件投影（`Preinstalled + Community + Runtime Fold`）
- **目标**：在 `GET /.sage/extensions` 中输出结构化 `pluginsProjection`，统一合并：
  - Tier 0 预装项（`dsh-plugin-seller-protocol`、`@deepseek-ai/dsh-experimental-translator`、`@deepseek-ai/dsh-office-kit`、`sage-commerce-operators`）及各自实测运行态；
  - `<root>/plugin-installs.json` + 活跃世代 `package.json` + `listPlugins` 折叠的社区已装项与五态状态机（`installing / installed-pending-restart / active / disabled / error`）；
  - 贡献能力摘要（技能数/工具数）。
- **涉及文件**：`apps/sage-shell/src/main/plugin-inventory-projection.ts`（新建）、`apps/sage-shell/src/appservice/contracts.ts`、`apps/sage-shell/src/main/index.ts`（≤ 5 行接线）
- **验收判据**：
  1. 未装社区插件时，`preinstalled` 准确返回 4 项真实状态，`community` 返回空数组。
  2. Host `listPlugins` 不可用时显式标注 `runtimeState: 'unavailable'`，不谎报 `active`。

### `PM03` · 「扩展 › 插件」子页面 UI 重构与详情页
- **目标**：替换 `monitor-and-search-pages.tsx:426-434` 过时的空态文案，新建独立组件 `apps/sage-shell/src/product/app/desktop/installed-plugins-section.tsx`（`< 400` 行）：
  - 分区渲染「预装与官方插件」「社区已安装插件」；
  - 顶栏「插件」计数显示真实已装数，不再显示 `—`；
  - 卡片展示来源、状态徽标、版本、贡献技能/工具数与「查看详情 / 启停 / 更新 / 卸载」入口；
  - 详情页支持查看贡献的技能列表（点击直达技能详情或任务使用）与权限/运行诊断事实。
- **涉及文件**：`apps/sage-shell/src/product/app/desktop/installed-plugins-section.tsx`（新建）、`apps/sage-shell/src/product/app/desktop/monitor-and-search-pages.tsx`
- **验收判据**：`monitor-and-search-pages.tsx < 800` 行；jsdom 单测验证预装 4 项与社区 5 态渲染准确且无过时文案。

---

## 2. Wave M2 · 多源目录引擎与两阶段安全预览（移植 `dsh-community-market` 内核）

### `PM04` · 目录源存储（`market-sources.json`）与 SSRF 安全拉取器
- **目标**：建立 Main 进程统一目录源配置与有界 HTTPS 客户端（对标 `dsh-community-market/src/network`）。
- **涉及文件**：`apps/sage-shell/src/main/market/market-sources-store.ts`（新建）、`apps/sage-shell/src/main/market/safe-fetch.ts`（新建）
- **验收判据**：
  1. 支持保存/排序/切换激活源与添加/移除自定义 HTTPS 源，`0600` 原子写入。
  2. 单测验证 `http://`、`file://`、`127.0.0.1`、`169.254.169.254`、私有网段与超 4 MB 响应体全部具名拒绝。

### `PM05` · 多目录源标准化 Adapter（插件 4 源 + 技能 3 源）
- **目标**：在 `apps/sage-shell/src/main/market/adapters/` 实现统一分页标准化输出：
  - 插件：`sage-curated-plugins`、`dsh-1024store`（`/api/v2/plugins`，严格正则抽取 npm 包名，丢弃命令文本）、`dsh-plugin-catalog`（复用现行 `plugin-catalog.ts`）、`dshfind`、`generic-catalog-v1`；
  - 技能：`sage-curated-skills`、`installed-plugin-skills`（扫描活跃世代插件贡献的 `skills/`）、`community-skill-index`。
- **涉及文件**：`apps/sage-shell/src/main/market/catalog-service.ts`（新建）、`apps/sage-shell/src/main/market/adapters/*.ts`（新建）
- **验收判据**：
  1. 反例单测证明恶意源注入 `dsh plugin add foo && rm -rf ~` 时被严格拒绝标为不可自动安装。
  2. 任一外部源网络超时或返回非法 JSON 时，返回具名 `unavailable` 且不阻断其他源切换或应用启动。

### `PM06` · 两阶段预检与一次性 `previewId` 确认引擎（含黑名单与 `0.2.2-rc.5` 兼容门）
- **目标**：实现 `POST /.sage/extensions/install { action: 'preview' | 'confirm' }`：
  - 对插件：拉取 `https://registry.npmjs.org/<pkg>/latest`，校验包名一致、精确稳定版本、相对路径 `dsh.bundle.patch` 合法、不在 Sage 阻断黑名单（如 `DSH-better-sidebar`、`dsh-cordis-mcp`、`dsh-meow-memory`），并计算 `0.2.2-rc.5` peer 兼容结论；
  - 对技能：预检 `SKILL.md` 大小、UTF-8 与合法 frontmatter；
  - 铸造 5 分钟一次性 `previewId`（绑定 `activeGeneration`），消费即焚毁，世代变化返回 `stale-preview`。
- **涉及文件**：`apps/sage-shell/src/main/market/install-preview-service.ts`（新建）、`apps/sage-shell/src/appservice/contracts.ts`、`apps/sage-shell/src/appservice/route-skeleton.ts`
- **验收判据**：单测覆盖正常预检、黑名单拦截、`0.1.x` 不兼容拦截、重放 `previewId` 拒绝、跨世代 `stale-preview` 拒绝。

---

## 3. Wave M3 · 统一扩展市场四视图 UI（插件 + 技能双板块同构）

### `PM07` · 统一四视图市场壳层（`发现 / 可安装 / 已安装 / 来源`）
- **目标**：参照 `dsh-community-market` 重构 `plugin-market.tsx` 与 `extensions-market.tsx` 为统一四视图框架：
  - 一级切换：`插件 / 技能 / 连接器`；
  - 二级视图：`发现 / 可安装 / 已安装 / 来源`；
  - 发现页支持搜索、分类筛选、信任/兼容徽标、来源归属与详情抽屉；
  - 来源页支持切换当前源、上移/下移排序、新增/删除自定义 HTTPS 源与健康检测。
- **涉及文件**：`apps/sage-shell/src/product/app/desktop/unified-market-shell.tsx`（新建）、`apps/sage-shell/src/product/app/desktop/market-sources-panel.tsx`（新建）、`apps/sage-shell/src/product/app/desktop/extensions-market.tsx`
- **验收判据**：`desktop/` 所有文件 `< 800` 行；通过 `check-hook-order.mjs` 与 `desktop-copy-voice`（零禁用词）。

### `PM08` · 技能板块同构接入（预置 + 插件贡献 + 社区技能源）
- **目标**：让「扩展 › 市场 › 技能」与插件板块完全共享四视图体验：
  - 发现/可安装支持按来源浏览 12+ 精选技能、已装插件贡献技能（如 `seller-protocol` 19 项）与社区技能索引；
  - 安装技能免重启即时生效，并同步出现在「扩展 › 技能」与任务输入框技能选择器；
  - 支持在「已安装」视图卸载用户自装技能（同时清理技能目录与回执）。
- **涉及文件**：`apps/sage-shell/src/product/app/desktop/market-skills-panel.tsx`（新建）、`apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts`
- **验收判据**：安装并卸载一项技能的端到端单测通过；卸载后技能选择器立即不再可见。

### `PM09` · 安装确认弹窗与「市场 ↔ 扩展插件」实时状态打通
- **目标**：
  - 实现安装确认弹窗（展示精确 `name@version`、来源、兼容结论、权限风险与倒计时 `previewId`），不可自动装条目提供只读手工参考提示；
  - 将 `plugin-install` 状态提升至 `extensions-controller.ts` 共享状态层：市场点击「确认安装」后，不仅市场卡片进入 `物化中 → 已安装 · 重启后生效`，点击返回「扩展 › 插件」**立即可见该新插件卡片**与「立即重启生效」操作！
- **涉及文件**：`apps/sage-shell/src/product/app/desktop/market-install-confirm-dialog.tsx`（新建）、`apps/sage-shell/src/product/app/desktop/extensions-controller.ts`
- **验收判据**：UI 集成测试验证「在市场发起预检 → 确认安装 → 切回扩展 › 插件 → 立即看到新插件卡片（`installed-pending-restart`）」全链路通过。

---

## 4. Wave M4 · 打包态插件安装打通 + 启停/更新/卸载完整生命周期

### `PM10` · 打包态 `Sage.app` 受控世代安装管线（根治 `plugin-install-packaged-unsupported`）
- **目标**：解除 `plugin-install.ts:254` 的打包态硬拒绝：
  - 打包态基于 `Contents/Resources/sage-profile-template/profile`（或当前活跃世代），复用 `ADR-0530` `copyProfileTreeForStage`（APFS `cp -cR`）在 ~2 秒内克隆暂存世代；
  - 在暂存世代中解析并安装确认过的精确 `pkg@version`（默认 `--ignore-scripts` 安全安装；校验 `dsh.bundle.patch` 存在）；
  - 依次运行 `normalizeProfileTree`（`ADR-0527`）、重签 `profile-manifest.json` + `runtime-artifact-attestation.json` 与 `mintCompatibilityOverlay`（`ADR-0490`），最后原子切换 `profile-current.json`；
  - 任一步失败自动删除暂存世代并回滚 `plugin-installs.json` + `cordis.local.patch.yml`，零污染现有健康世代。
- **涉及文件**：`apps/sage-shell/src/main/plugin-install.ts`、`apps/sage-shell/src/profile/packaged-plugin-generation.ts`（新建）
- **验收判据**：模拟 `packaged: true` 单测验证「安装成功切换新世代 + 重启验签通过」以及「下载/验签失败全自动回滚至原世代」双正反例全绿。

### `PM11` · 已装插件的启用 / 停用、版本更新与卸载完整闭环
- **目标**：补齐 `POST /.sage/extensions/install` 的 `toggle`、`check-update`、`update`、`uninstall` 四项动作并接入 `installed-plugins-section.tsx` 与「市场 › 已安装」：
  - `toggle`：受保护核心包返回 `plugin-readonly`；其余精确切换 `cordis.local.patch.yml` 行并触发 `applyLocalPatchRemint`；
  - `check-update / update`：仅对 npm registry spec 包检查 `latest`（兼容 `0.2.2-rc.5`、非弃用、非预发布），两阶段确认更新，失败回滚保留旧版本；
  - `uninstall`：二次确认，从 ledger 与补丁移除并生成不含该包的新世代。
- **涉及文件**：`apps/sage-shell/src/main/plugin-install.ts`、`apps/sage-shell/src/main/plugin-lifecycle.ts`（新建）、`apps/sage-shell/src/product/app/desktop/installed-plugins-section.tsx`
- **验收判据**：启停、更新（含版本回滚反例）、卸载（含核心只读包保护反例）单测全部通过。

### `PM12` · 路由权威表、单一 Owner 互斥提示与异常日志诊断
- **目标**：
  - 同步更新 `route-authority-matrix.json` 与 `scripts/gates/sage-route-authority.mjs`（维持 91 路不变）；
  - 当用户安装 `dsh-dcp`（Compaction）或 `dsh-mnemon`/`dsh-memoir`（Memory）等特殊领域插件时，确认弹窗强制展示「单一 Owner 互斥风险与切换说明」；
  - 安装/更新失败时将有界诊断输出写入 `$SAGE_ROOT/logs/plugin-install.log` 并在失败弹窗展示。
- **涉及文件**：`apps/sage-shell/src/appservice/route-authority-matrix.json`、`scripts/gates/sage-route-authority.mjs`、`apps/sage-shell/src/main/plugin-install.ts`
- **验收判据**：`sage-route-authority.test.mjs`、`paper-tiger-census`、`sage-product-boundary` 全部通过。

---

## 5. Wave M5 · Tier 1 预装候选 E3/E4 实测、真机视觉验收与内测 DMG 终验

### `PM13` · `0.2.2-rc.5` 上 Tier 1 候选插件 E3/E4 隔离实测与注册表刷新
- **目标**：在隔离数据根上对 `@nexscope/dsh-nexscope`、`@wxg-prc-cpg/browser-skill-dsh-plugin`、`dsh-web-search-pro` 执行真实 E3（安装 → 启动 → `listPlugins` 观测 `fiberPhase: active` → 工具可见 → 卸载无残留），更新 `scripts/plugin-market/plugin-market-registry.json` 并重生成 `plugin-market-registry.generated.ts`。
- **验收判据**：通过 E3 的插件在注册表中标注 `trust: 'verified'` 与实测证据日期；未通过者如实保留 `unknown` 或 `incompatible`，不靠猜测升级。
- **实测结果（2026-11-23，已完成）**：`nexscope`（`@nexscope/dsh-nexscope`，peer `>=0.2.0-rc.2 <0.3.0`，`status: ok`，E3 观测 `fiberPhase:active` + 8 个 `nexscope_*` 工具）、`browser-skill`（`@wxg-prc-cpg/browser-skill-dsh-plugin`，`status: ok`，激活成功、`bsk_*` 工具经 BrowserSkill 技能调用后装载）、`dsh-web-search-pro`（无 `engines.dsh` 声明，`status: unknown` + `trust: unverified`，安装前必须 `pluginManager.inspect`）均已按实测写回 `plugin-market-registry.json` 并重生成 `plugin-market-registry.generated.ts`；三者卸载后台账/补丁行/活动依赖/`node_modules` 零残留。

### `PM14` · Electron 真实窗口 CDP 全态视觉走查
- **目标**：在真实 Electron 窗口（`1280×840` + `1024×768` + `800×640` 断点）走查并截图：
  1. `扩展 › 插件`（4 项预装插件 + 社区已装插件 + 详情页）；
  2. `扩展 › 市场 › 插件`（发现 / 可安装 / 已安装 / 来源四视图 + 确认弹窗）；
  3. `扩展 › 市场 › 技能`（精选 + 插件贡献技能 + 安装回写 `扩展 › 技能`）；
  4. `consoleErrors = []`、`pageErrors = []`、`overflow = false`。
- **实测结果（2026-11-23，已完成）**：r5 轮 `tmp/pm14-visual-r5/` 三视口 21 状态全绿（overflow=false、consoleErrors=0、pageErrors=0、21 张截图）。过程中实测揪出并修复两个真实缺陷：① `dsh-app` scheme 门拒绝 `/.sage/*` 查询串导致 catalog v1/v2 全量 404（自 ADR-0477 起的潜伏缺陷，已修，见 [ADR-0535](../adr/ADR-0535.md)）；② 探针 `waitFor` 顶层 `return` 语法错误造成假超时（探针侧已修）。

### `PM15` · 打包态装插件→重启激活→卸载全链终验与治理留痕
- **目标**：重打 `Sage-0.1.17-internal-arm64.dmg`（或 `0.1.16` 增量版），跑通 `accept-dmg.mjs` 默认 `90s` 验收，并在隔离根实测「打包版市场安装插件 → 扩展 › 插件显示待重启 → 重启后转为运行中 → 停用/卸载回滚」全闭环；补写正式 ADR、`docs/adr/decisions.json`、`docs/plans/agent-modules.json` 并同步飞书台账。
- **实测结果（2026-11-23，已完成）**：`Sage-0.1.16-internal-arm64.dmg`（641,655,034 B，`sha256:06a2e415…`）全链通过——produce-inputs（pnpm-runtime arm64 裁剪后 906 文件）→ assemble（44,691 文件）→ sign-local（ephemeral `Sage Local Code Signing`）→ dmg（UDZO 校验和 VALID）→ `accept-dmg.mjs` `kind=sage.packaged-acceptance.v1, passed=true`，绑定 `d2552c99`，首启/同根重启/知识面 200、三组进程组清空、CDP 端口关闭、DMG 卸载（证据 `packaging-sage/staging/dmg-06-acceptance-pm15-final-170201/`）。隔离根 packaged lineage 探针 PASS：安装→激活回读全真→toggle 往返→卸载后台账/补丁行/活动依赖/`node_modules` 零残留（`tmp/pm15-packaged-lifecycle.json` 事件流）。治理：`ADR-0531`–`ADR-0535`、`decisions.json`（535 篇）、`agent-modules.json` 新增 `EXT01`。
