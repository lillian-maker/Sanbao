---
title: renderer 插件面三条路径的可行性评估
doc_type: architecture
module: sage-shell
topic: renderer-plugin-surface
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# renderer 插件面三条路径的可行性评估

只读评估。未改代码。结论先行：**现在选 C；若产品要求 renderer 插件，下一步选 B1；A 只有在用户明确决定回到官方壳时才成立；B2 拒绝。**

## 已核实的事实

1. Sage renderer 自持：`src/product/renderer.ts:1` 自述无上游 UI/slot/runtime 依赖；默认桌面是 `src/product/app/desktop/main.tsx` 的单个 React 树，esbuild `format: 'iife'` 打成自包含脚本（`scripts/build-renderer.mjs:18`）。
2. `src/main/desktop-document.ts:24` 只服务 `/` 与 `/index.html`，其余路径 404（`/.sage/*`、`/assets/experts/*` 除外）。
3. `SAGE_DOCUMENT_CSP`（`src/product/contracts.ts:34`）为 `script-src 'unsafe-inline'`，没有 `'self'`，也没有外部 origin。ADR-0261 第 3 条把它固定为「CSP 零变更」，并预留「服务化」票才允许改为 `script-src 'self'`。
4. `config/shell.cordis.patch.yml` 刻意关闭 `web-startup` / `webserver` / `web-runtime` / `client-hmr`；`hmr` 另有 ADR-0339 的关闭理由；`open-in-app` / `ui-open-in-app` / `directory-picker` 同样关闭。
5. **纠正 sage-71 的第 6 条事实**：`@deepseek-ai/dsh-client-modules` **在** seed 依赖里（`apps/sage-shell/seed/package.json:27`）。它由 web-app bundle 的 `modules` 行装载（`dsh-web-app/cordis.patch.yml:176-177`），`static inject = ["loader"]`，shell patch 未禁用。按 P3-T3 的 Loader 审计推断：它已激活；没有 `webServer` 时它只是不注册 `/plugins` 路由、收不到 `webserver/index-inject`。
6. 官方 client 加载链：
   - node 半：扫描已装载 entry 的 `dsh.client`，组合 `__DSH_BOOT__` 图，`/plugins/<id>/client.js` 供 bundle，`fetchBundle(request)` 可在**没有 Web server** 时服务 bundle；
   - 浏览器半：`lib/client.js` 先被预加载为 `window.__ModuleLoader__` 队列，`.create({ boot, staticModules })` 建立懒 CJS 模块表；
   - 平台 seed 由官方 frontend 的 `by()` 提供，固定 9 个模块：`react`、`react/jsx-runtime`、`react-dom`、`react-dom/client`、`@deepseek-ai/cordis`、`@deepseek-ai/dsh-client-store`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-primitives`、`@deepseek-ai/dsh-client-ui-dockkit`；
   - 但 `runPluginBoot` / `mountApp`（客户端 cordis 插件启动与 UI 挂载）只存在于官方 frontend 的 Vite dist bundle 内，没有独立包可复用。
7. `@deepseek-ai/dsh-client-runtime` **在整个发行物里不存在**（`vendor/`、`.dsh-types/`、`packages/` 均无）。task-board 的 `dsh.client.inject` 仍声明它。加载器对缺失 inject 静默跳过（`if (dependency !== void 0)`），故不阻断启动；该声明是陈旧事实。
8. 官方 frontend 面 = `dsh-host-frontend-static` 在 webServer 上注册 fallback，服务 `dsh-web-frontend/dist` 并在 index 上套 `webServer.renderIndex()`（client-modules + theme 的注入表）。
9. Sage 桌面没有贡献层：`src/product/**` 内没有 `registerPlugin` / `pluginHost` / `extensionHost` / contribution registry（唯一命中是一处 heatmap 注释）。
10. 插件 client 半注册的 slot：task-board 为 `conversation.view`、`conversation.session.header.utilities`；my-quotes 为 `settings.section`。Sage 桌面有对应的**功能区域**（`session-view.tsx`、`settings-view.tsx`），但没有官方 slot 的宿主组件，也没有 slot 名到 Sage 区域的映射。
11. P3-T3 实测：`window.__ModuleLoader__` 在 main world 与 isolated world 均为 undefined；`document.scripts` 为空；当前唯一 composed 包 task-board 的 host 半因缺 `webServer` 停在 pending。即当前运行时**没有任何已装配插件在跑**。

## 路径 A · 恢复官方 frontend 面

### 改什么（文件清单）

1. `apps/sage-shell/config/shell.cordis.patch.yml`：去掉 `web-startup` / `webserver` / `web-runtime` 的 `disabled: true`；`client-hmr` 保持关闭（ADR-0065 生产 HMR guard）。
2. `apps/sage-shell/src/main/index.ts`：窗口装载目标改为 Host 提供的官方文档；`protocol.handle` 的文档分支让位。
3. `apps/sage-shell/src/main/window.ts`：`loadTrustedUrl` 的 URL 与导航策略。
4. `apps/sage-shell/src/main/frame-policy.ts`：新 origin 的 generation/contamination 判据。
5. `apps/sage-shell/src/main/desktop-document.ts`：`/` 不再服务 Sage 桌面（否则官方 index 被遮蔽）。
6. `apps/sage-shell/src/product/contracts.ts` + `apps/sage-shell/src/main/appservice-binding.ts`：`SAGE_APP_ORIGIN` / `isExactSageAppUrl` / `verifySageServiceCaller`。HTTP origin 必须扩进 caller binding，否则全部 `/.sage/*` 拒绝。
7. `apps/sage-shell/src/main/host-process.ts`：文档与静态资源的转发路径（可能已具备，需核对 MIME/CSP）。
8. `apps/sage-shell/src/product/**`：桌面实现不再被加载；不删即成为死代码。

### 红线冲突

- `desktop-document.ts:24` 的单文档服务：直接冲突，必须改。
- `SAGE_DOCUMENT_CSP`：若官方文档走 HTTP，Sage 的 CSP 被绕过；若仍用 `dsh-app://app` 承载，则必须把 CSP 改为 `script-src 'self'`，直接破 ADR-0261 第 3 条。
- `shell.cordis.patch.yml` 的关闭项：直接反转 3 项；这些不是遗忘，是 Sage 自持前端的设计前提。
- AGENTS.md「不碰 shadows-shipped-ui slot」：不触碰 slot，但整窗换回官方 UI，等于放弃自持桌面；ADR-0261 必须被 supersede。
- caller binding / frame policy：origin 精确性是安全边界，改动面比装配票大。

### 代价

7–8 个文件 × 替换产品壳；其中 2 个是安全边界（contracts/appservice-binding），1 个配置反转，2 个窗口/文档，1 个转发，1 个产品废弃说明。不是增量，是方向反转。

### 可验证性

运行时可观察：启动后 renderer URL 是 Host 文档；`window.__ModuleLoader__` 有值；`performance` 出现 `/plugins/.../client.js`；任务看板 tab 与「我说」settings section 实际渲染；Host 启动审计无 pending。

### 不可逆程度

**高**。ADR-0261 与整个 Sage 桌面实现被废弃；代码可回滚，产品方向不可悄悄回滚。

## 路径 B · 自建 renderer 插件面

### B1 · Sage-native contribution（推荐变体，如必须做）

#### 改什么（文件清单）

1. `apps/sage-shell/src/product/plugin-registry.ts`（新）：Sage-owned 贡献模型（slot、order、render、id）。
2. `apps/sage-shell/src/product/app/desktop/main.tsx`：初始化 registry。
3. `apps/sage-shell/src/product/app/desktop/page.tsx`：在选定区域渲染 contributions。
4. `apps/sage-shell/src/product/app/desktop/session-view.tsx`：session 区域 slot host。
5. `apps/sage-shell/src/product/app/desktop/settings-view.tsx`：settings 区域 slot host。
6. `apps/sage-shell/src/product/app/desktop/styles.ts`：contribution 容器样式（可并入现有 styles）。
7. `apps/sage-shell/src/main/desktop-document.ts`：注入插件字节/贡献数据；若外部加载则服务 `/plugins` 资源。
8. `apps/sage-shell/src/product/contracts.ts`：仅在外置脚本时改 `SAGE_DOCUMENT_CSP` 加 `script-src 'self'`；内联则不改。
9. `apps/sage-shell/scripts/build-renderer.mjs`：把 adapter/插件打进桌面 bundle，或暴露 React 供 adapter 使用。
10. `apps/sage-shell/src/product/plugins/dsh-task-board-adapter.tsx`、`apps/sage-shell/src/product/plugins/dsh-my-quotes-adapter.tsx`（新）：把插件的 client factory 映射到 Sage slot；不编辑 `packages/` 内的 client 产物。
11. （可选）`apps/sage-shell/src/main/host-process.ts` + `apps/sage-shell/src/host/bridge-endpoints.ts`：若复用 Host 已激活的 `clientModules.graph()/fetchBundle()`，需要新的 bridge 端点；若插件随 build 静态打包，则不需要。

#### 红线冲突

- 单文档：扩展 `serveDesktopDocument`，不是绕过。
- CSP：外置脚本需破 ADR-0261 的「CSP 零变更」，须单开「服务化」票；内联可保持零变更，但插件字节在物化时固定，插件变化需要重新物化/重启。
- `shell.cordis.patch.yml`：不修改；Host 侧 `clientModules` 已激活，bundle 可通过 `fetchBundle` 取，无需 webServer。
- `shadows-shipped-ui`：定义 Sage 原生 slot 名，不碰官方 slot；现有插件注册官方 slot 名，需要 adapter 做语义映射。

#### 代价

9–11 个文件 × 新增一层 Sage 贡献模型 + 每插件适配。性质是增量，不是替换。

#### 可验证性

运行时 DOM 可观察：真实窗口中出现带固定 id 的 contribution 节点并可交互；CDP 读取 DOM 与 registry 状态；adapter 的映射 id 可断言。不能用「代码存在」或 Fake DOM 直投事件代替。

#### 不可逆程度

**低**。additive；现有桌面与 ADR-0261 保留。

### B2 · 复用官方 client loader + slots（不推荐）

- 需要平台 seed 的 9 个模块、官方 frontend 内的 `runPluginBoot` / `mountApp`（无独立包）、官方 slot 宿主组件；否则要移植客户端 cordis runtime。
- 文件：12+，并引入**第二个 React/组件层**；直接违反 ADR-0261 的「no second component layer」与 CSP 零变更。
- 可验证性与 A 相同，但宿主是 Sage 文档；不可逆程度高（客户端 runtime 分叉）。
- 结论：与 A 相比只多出「保留 Sage 外壳」的错觉，实际成本更高。

## 路径 C · 承认桌面不是插件

### 改什么

0 个文件。只记录边界：Host 侧插件可 mount；renderer 保持自持。

### 红线冲突

无。

### 代价

0。但产品事实是：当前唯一 composed 包 task-board 的 host 半因缺 `webServer` 停在 pending，所以运行时插件数为 0。要让至少一个 host 插件真正跑起来，仍需单独决定：启用 `webserver` 面，或改包 inject。两者都不属于本路径。

### 可验证性

Loader 启动审计（P3-T3 已用）：列出 active / pending / failed；renderer 无 `__ModuleLoader__`、无插件资源。运行时事实，不是代码存在。

### 不可逆程度

无。

## 推荐

1. **现在选 C。** 它是唯一零改动、零红线冲突、可立即用运行时审计证明的路径。诚实记录「桌面不是插件」这一当前产品事实。
2. **若产品要求 renderer 插件，选 B1。** 它保留自持桌面，增量可回滚；代价是每插件一个 adapter 与一套 Sage-owned 贡献合同。CSP 只有在外置脚本时才动，且 ADR-0261 已把该动作留给独立「服务化」票。
3. **A 只在用户明确决定「回到官方壳」时成立。** 它要 supersede ADR-0261、重做 caller binding 与 frame policy，并把现有桌面变成死代码；这不是装配票能顺手完成的事。
4. **B2 拒绝。** 它需要官方 frontend 的私有 boot 机制与第二组件层，成本高于 A，收益不高于 B1。

## 红线内 / 红线外

| 路径 | 是否在现有红线内 | 先要破的红线 |
| --- | --- | --- |
| C | 是 | 无 |
| B1（内联） | 是 | 无 |
| B1（外置脚本） | 否 | ADR-0261 的 CSP 零变更（需「服务化」票） |
| A | 否 | desktop-document 单文档、ADR-0261 自持桌面/CSP、caller binding 的 origin 精确性、shell patch 的关闭项 |
| B2 | 否 | 同上 + ADR-0261 的「no second component layer」 |

## 未决问题

1. 任务看板 host 半的 `webServer` 依赖：产品上是否允许 Sage 为它启用一个仅本机监听的 web 面？这决定 C 能否从「0 个运行插件」变成「1 个」。
2. Sage 原生 contribution 的 slot 集合与 IA 归属：由产品决定，不能由现有插件注册名反推。
3. task-board 的 `@deepseek-ai/dsh-client-runtime` 陈旧声明：无论选哪条路径，都应在其包的产品票里修正或删除。
