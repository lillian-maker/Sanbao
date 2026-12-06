# Sub-100MB 架构专项分期执行票据（MEM100）

- 对应 ADR：[ADR-0629](../adr/ADR-0629.md)
- 架构提案：[Sub-100MB 提案记录](../notes/proposed/architecture/2026-12-06-sub-100mb-native-shell-and-lazy-cordis.md)
- 起点实测基线：`vmmap -summary` 6 进程总常驻 **414.8 MB** / 总峰值 **639.6 MB**（`ADR-0628` 实测）
- 终局准入门槛：实机 `vmmap -summary` 总常驻 **≤ 100 MB**、总峰值 **≤ 180 MB**、9 项安全与体验契约零降级

---

## Phase 0 · 实证解剖与 Cordis 基座边界评估（轨道 A）

| 票据 | 标题 | 核心产物与验证标准 | 依赖 |
| --- | --- | --- | --- |
| **MEM100-01** | Cordis Host 200.8 MB 堆快照与保留树解剖 | 采集隔离根实机 Host V8 HeapSnapshot 与 `vmmap` 分段，量化 Node 底盘、Cordis 核心、53 份专家子纤维树、闲置 `seed` 包四部分的精确 MB 占比，输出结构账单 | 无 |
| **MEM100-02** | 53→1 参数化专家挂载与懒加载上游 RFC | 基于 `MEM100-01` 数据编写上游 RFC，明确按需激活专家上下文的契约与 `vendor/dsh-desktop.pin` 升级策略（遵守 `ADR-0008` 只读基座红线）；以原型测算 Host 实机常驻能否压至 **≤ 35 MB** | `MEM100-01` |

## Phase 1 · 原生桌面壳与对照组 Spike（轨道 B）

| 票据 | 标题 | 核心产物与验证标准 | 依赖 |
| --- | --- | --- | --- |
| **MEM100-03** | 对照组：Electron 外置 `/app.js` 与 `codeCache` 实测 | 在隔离分支将内联 `<script>` 改为受控 `dsh-app://app/app.js` + 流式资产读盘，记录 `SAGE_DOCUMENT_CSP` 与 `desktop-entry.spec.ts` 变更代价，实测 Main+Renderer `vmmap` 降幅作为基线对照 | 无 |
| **MEM100-04** | WKWebView 安全边界原型（协议、CSP、CB1 绑定） | 在独立 Spike 目录构建最小 macOS `WKWebView` 壳，验证 `WKURLSchemeHandler` 承载现有 `desktop-bundle`、`SAGE_DOCUMENT_CSP`、CB1 单帧调用方绑定与 OIDC loopback 登录，实测壳+WebKit 常驻内存 | 无 |
| **MEM100-05** | Swift/AppKit vs Tauri v2 横向工程评估 | 在 `MEM100-04` 基础上对比 Swift+薄 sidecar 与 Tauri v2 的内存、包体积、构建/公证复杂度（`ADR-0538`/`ADR-0539`）、进程数收敛（6→2 进程）与跨平台演进成本，输出选型结论 | `MEM100-04` |

## Phase 2 · 体验对等验收与 Go/No-Go 裁决

| 票据 | 标题 | 核心产物与验证标准 | 依赖 |
| --- | --- | --- | --- |
| **MEM100-06** | 预览工作面几何与 WebKit 视觉对账 | 在选定原生壳原型上跑通预览子视图几何命中测试（对应 `P-87`）与主要页面视觉对比（Manrope + Noto Sans SC 600、亮/暗主题、60fps 流式渲染） | `MEM100-05` |
| **MEM100-07** | 自动化内存与空闲功耗对等门禁 | 搭建原型版 `vmmap -summary` 预算检查与 60s 空闲零帧探针（`productFrames = 0`、无孤儿进程泄漏），证明总常驻 **≤ 100 MB** 且总峰值 **≤ 180 MB** | `MEM100-02`, `MEM100-06` |
| **MEM100-08** | 架构评审与 Go/No-Go 升级 ADR | 汇总轨道 A 与轨道 B 实测证据；若全部 9 项安全/体验对等项与 `≤ 100 MB` 门槛全绿，撰写新的 `accepted` ADR 启动分切片生产迁移；否则记录止损结论与可回流至 Electron 主线的收益 | `MEM100-03`, `MEM100-07` |
