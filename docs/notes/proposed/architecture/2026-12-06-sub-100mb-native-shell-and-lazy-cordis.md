---
title: Sage 突破 100 MB 常驻内存上限架构提案（Cordis 懒加载与原生壳评估）
doc_type: architecture
module: sage-shell
topic: sub-100mb-native-shell-and-lazy-cordis
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage 突破 100 MB 常驻内存上限架构提案

- 对应 ADR：[ADR-0629](../../../adr/ADR-0629.md)
- 执行票据：[分期评估票据](../../../plans/2026-12-06-sub-100mb-memory-project-tickets.md)
- 实测基线来源：[ADR-0628 实施记录](../../implemented/architecture/2026-12-06-sage-overhaul-tla-100x-memory-slimming.md)

## Problem

[ADR-0628](../../../adr/ADR-0628.md) 已完成全部应用层可安全落地的内存压降：总常驻物理内存由 516.3 MB 降至 **414.8 MB**（-19.7%），总峰值物理内存由 974.1 MB 降至 **639.6 MB**（-34.3%）。实机 `vmmap -summary`（6 进程、隔离 `SAGE_ROOT`）揭示剩余内存的结构性下界：

| 进程 | `ADR-0628` 后常驻 | `ADR-0628` 后峰值 | 占比 | 根因与结构约束 | `<=100 MB` 目标预算 |
| --- | ---: | ---: | ---: | --- | ---: |
| **Cordis Host** | **200.8 MB** | **205.5 MB** | 48.4% | 启动全载 53 份专家插件子纤维树与 50 个 `seed` 包；受 `ADR-0008` 只读基座边界约束 | **≤ 35 MB** |
| **Main 进程** | **107.8 MB** | **262.8 MB** | 26.0% | Electron Browser Process + Chromium 基础设施 + 静态导入 3.29 MB `desktop-bundle.js` | **≤ 20 MB**（原生宿主 + 轻 sidecar） |
| **Renderer** | **59.8 MB** | **60.1 MB** | 14.4% | 独立 Chromium Renderer V8/Blink + 单体 2.1 MB IIFE 内联脚本（无 V8 `codeCache`） | **≤ 35 MB**（系统共享 WebKit/WKWebView） |
| **GPU Process** | **37.5 MB** | **104.9 MB** | 9.0% | Chromium 独立 GPU 合成进程 | **≤ 10 MB**（合并至系统 WindowServer/WebKit） |
| **Network + Crashpad** | **8.9 MB** | **9.0 MB** | 2.1% | Chromium 网络与崩溃辅助进程 | **含于系统框架** |
| **总计** | **414.8 MB** | **639.6 MB** | 100% | 当前技术栈物理下界约 320–400 MB | **≤ 100 MB（峰值 ≤ 180 MB）** |

仅靠应用层微调无法把 414.8 MB 再压缩 75%。必须把 **Host 运行时常驻** 与 **桌面壳底盘** 作为两个解耦架构命题单独立项验证。

## Decision

设立独立架构专项，按三阶段推进评估与原型验证，未过 Go/No-Go 门禁前不触碰现行出货构建链：

### 1. 轨道 A：Cordis Host 懒加载与 53→1 预设折叠（200.8 MB → ≤ 35 MB）

- **现状量化**：使用 `--heapsnapshot-near-heap-limit` 与 V8 HeapSnapshot 拆解 200.8 MB 的精确构图（Node 底盘 vs Cordis 内核 vs 53 份重复子纤维树 vs 未启用 web-frontend 包）。
- **目标架构**：将 53 份结构相同的专家预设从「启动期挂载 53 个 Cordis 插件实例」折叠为「1 个参数化专家路由实例 + 按需激活的专家上下文」，并从 `seed/package.json` 剥离无桌面消费者的 web-frontend 依赖。
- **边界守则**：严格遵守 [ADR-0008](../../../adr/ADR-0008.md)，通过上游 RFC 与受控 `vendor/dsh-desktop.pin` 升级落地，不在仓内维护私有分叉补丁。

### 2. 轨道 B：桌面壳评估（214.0 MB → ≤ 65 MB）

对比三条候选技术路线，要求在同一份实测基准与安全对等清单下横向打分：

1. **路线 B1（渐进基线，仍留 Electron）**：将 `desktop-bundle.js` 从内联 `<script>` 迁出为 `dsh-app://app/app.js` 外部受控脚本（需修订 `SAGE_DOCUMENT_CSP` 与 `desktop-entry.spec.ts` 契约），激活 Chromium V8 `codeCache` 并停止在 Main V8 堆常驻 3.29 MB 静态字符串。预计仅能减 25–45 MB，作为对照组。
2. **路线 B2（Swift / AppKit + WKWebView + Node/SQLite Sidecar）**：复用 macOS 系统共享 `WebKit.framework` 与 `WKURLSchemeHandler` 承载现有 React UI；业务领域逻辑与 SQLite 事件库留在轻量 Node sidecar（后续可进一步合并进瘦身后的 Host 进程，将 6 进程收敛为 **2 进程**）。
3. **路线 B3（Tauri v2 / Rust + WKWebView）**：利用 Tauri 原生自定义协议、IPC 权限能力模型与跨平台潜力，保留现有 React 渲染层与 SQLite/Host 通信契约。

### 3. 9 项强制安全与体验对等矩阵（Go/No-Go 红线）

任何原生壳方案进入实施前，必须逐项证明以下 9 项能力零降级：

| 编号 | 现行契约 | 必须验证的等效机制 |
| --- | --- | --- |
| **P1** | `dsh-app://app` 自定义协议与 `SAGE_DOCUMENT_CSP` | `WKURLSchemeHandler` 精确 origin/path 白名单，禁止越权读盘与外部脚本注入 |
| **P2** | CB1 单帧调用方绑定与主进程鉴权门禁 | 仅主文档 frame 可访问内部 IPC/API，子 frame / 外部导航零权限 |
| **P3** | 原生预览工作面几何隔离（`WebContentsView` 边界） | 原生子视图坐标与侧栏/菜单命中测试完全一致，不遮挡系统控件 |
| **P4** | 本地根锁（`root-lock.json`）与优雅停机排空 | 沿用 `RootLockAndLifecycle.tla` 模型，关停排空时间与锁释放顺序零退化 |
| **P5** | OIDC loopback 登录、Keychain 凭证与 `0600` 原子持久化 | 原生系统浏览器拉起与本地 `0600` 密钥封装与既有用户根 100% 向后兼容 |
| **P6** | 本地文件选择器、拖拽上传与沙箱路径校验 | 原生 `NSOpenPanel` 与路径规范化/防穿越守卫完全等价 |
| **P7** | `sage-idle-render` 60s 空闲零帧门禁 | 实机 WebKit 测量 60s 空闲 CPU < 150 ms、产品帧 0 抖动、无孤儿进程泄漏 |
| **P8** | macOS Developer ID 签名与公证链（`ADR-0538` / `ADR-0539`） | `packaging-sage/` 产物通过 `codesign --verify`、`spctl` 与 `notarytool` |
| **P9** | 前端渲染一致性（CSS / 字体 / 暗黑主题 / 无障碍） | WebKit 与 Chromium 渲染 diff 过视觉对账，Manrope + Noto Sans SC 600 与 Batch 10 主题零偏移 |

## Alternatives considered

- **直接用单进程方案把 Host 塞进 Electron Main**：拒绝。无法摆脱 Chromium 214 MB 多进程底盘，且会破坏 Host 崩溃隔离与 seatbelt 沙箱边界。
- **把现有全部 TypeScript 业务层重写为 Rust/Swift**：拒绝。`apps/sage-shell/src/` 拥有完整的领域状态机、SQLite 事件库、450+ 单元契约测试与 4 套 TLA+ 模型；重写业务层成本高且引入全新缺陷面，正确边界是「原生薄壳 + 现有 TS 业务核心（或精简单 sidecar）」。

## Consequences

- **正面**：把「应用层提速与减重」和「运行时底盘换代」解耦，既守住当前出货基线的稳定性，又为 `≤ 100 MB` 给出可执行、可量化、可回退的架构路线图。
- **成本**：需要安排独立 Spike 周期采集 Host 堆快照、推动上游 Cordis 懒加载设计并完成 WebKit 安全/渲染兼容性验证。
- **下一步**：按 [分期评估票据](../../../plans/2026-12-06-sub-100mb-memory-project-tickets.md) 从 `MEM100-01` 启动 Phase 0 实证测量。

## Phase 0 & Phase 1 实机测量证据（2026-12-07）

本节记录 `MEM100-01` 至 `MEM100-05` 在 macOS 26 arm64 本机隔离根下的实测 `vmmap -summary` 结果，所有数字来自真实进程采样，用于修正纸面预算并指导后续 Go/No-Go 裁决：

### 1. `MEM100-01` / `MEM100-02`：Cordis Host 四组控制变量消融

| 对照配置 | `vmmap` 物理常驻 | `vmmap` 物理峰值 | RSS | V8 `heapUsed` | 挂载预设数 | 增量归因 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| **D · 裸 Node 22.22** | **13.7 MB** | 13.7 MB | 43.11 MB | 3.92 MB | 0 | Node 22 + V8 底盘 |
| **C · 仅 `dsh-base`** | **126.7 MB** | 126.7 MB | 163.73 MB | 46.14 MB | - | **+113.0 MB**（Cordis 核心 + 工具链 + LLM SDK） |
| **B · `dsh-base + dsh-web-app`** | **169.7 MB** | 169.9 MB | 204.22 MB | 74.24 MB | 4 | **+43.0 MB**（闲置 Web 前端包组） |
| **A · 现行全量（+53 专家预设）** | **253.2 MB** | 253.7 MB | 275.61 MB | 121.82 MB | 57 | **+83.5 MB**（53 份专家子纤维树，约 1.58 MB/份） |

- **结论**：将 53 份同构专家预设折叠为按需懒加载（`-83.5 MB`）并从桌面 profile 剥离 `dsh-web-app`（`-43.0 MB`），可立即把 Host 压至 **126.7 MB**（降幅 **50.0%**）；但仅靠折叠预设与剥离 Web 包仍距 `≤ 35 MB` 差 91.7 MB——这 113.0 MB 归因于 `dsh-base` 自身的静态导入链，必须推动上游按工具/模型懒导入（遵守 [ADR-0008](../../../adr/ADR-0008.md)）。

### 2. `MEM100-03`：Electron 外置 `/app.js` 实测对照（已证伪）

| 模式 | 总物理常驻 | 总物理峰值 | Browser | GPU | Utility | Tab (Renderer) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 现行内联 `<script>` | **212.51 MB** | **233.25 MB** | 58.8 MB | 88.3 MB | 6.41 MB | 59.0 MB |
| 外置 `dsh-app://app/app.js` | **221.88 MB** | **242.97 MB** | 66.4 MB | 94.0 MB | 6.38 MB | 55.1 MB |

- **结论**：外置脚本虽令 Renderer 降 3.9 MB，但浏览器端协议流与缓存开销多占 +7.6 MB，净结果 **+9.37 MB 负收益**。否决路线 B1，保留现行内联文档与零放宽的 `SAGE_DOCUMENT_CSP`。

### 3. `MEM100-04` / `MEM100-05`：原生 Swift/AppKit + `WKWebView` 实机原型与路线裁决

使用 Apple Swift 6.3.3 编译独立 `WKWebView` 壳，经 `WKURLSchemeHandler` 挂载 `dsh-app://app` 加载现行 2.11 MB `desktop-bundle.js`（`fashion-editorial` 默认主题、Manrope + Noto Sans SC 600 字体），1440×900 实测渲染通过（`composerRadius: "3px"`、`overflowX: false`、视觉像素与 Electron 一致，满足 P1/P9）：

| 进程 | `vmmap` 物理常驻 | `vmmap` 物理峰值 | 说明 |
| --- | ---: | ---: | --- |
| `SageWKSpike`（Swift/AppKit 主壳） | **45.6 MB** | 85.0 MB | 原生窗口 + `WKURLSchemeHandler` |
| `com.apple.WebKit.WebContent` | **71.5 MB** | 173.9 MB | WebKit 渲染 2.11 MB React SPA |
| `com.apple.WebKit.GPU` | **19.3 MB** | 27.9 MB | 系统 WebKit GPU 辅助进程 |
| `com.apple.WebKit.Networking` | **5.22 MB** | 5.42 MB | 系统 WebKit 网络辅助进程 |
| **原生 `WKWebView` 壳合计** | **141.62 MB** | **292.22 MB** | 较 Electron 壳（214.0 MB / 436.8 MB）降 **33.8% / 33.1%** |

- **诚实裁决（P-01 / P-02）**：
  1. 原生 `WKWebView` 方案确可立减 **72.4 MB** 壳体常驻（且 Swift/AppKit 直连系统签名与公证链，较 Tauri v2 少一层 Rust 运行时与跨进程桥接）。
  2. 但实测推翻了先前「`WKWebView` 壳 ≤ 65 MB」的纸面估算：承载 2.11 MB React SPA 时，macOS 26 `WebKit` 四进程树本身即占 **141.62 MB**。
  3. **总常驻 `≤ 100 MB` 物理结论**：任何保留 WebView/React 浏览器渲染引擎的架构在 macOS 上均存在约 **140 MB（壳）+ 127 MB（`dsh-base`）≈ 267 MB** 的硬物理底线；若业务目标严格要求全应用常驻 `≤ 100 MB`，唯一数学可行路径是「**纯原生 SwiftUI/AppKit 壳（零 WebKit/Chromium）+ 上游懒导入轻量化 Host（≤ 55 MB）**」。在满足 Go/No-Go 前，现行 Electron 主线继续维持稳定出货。
