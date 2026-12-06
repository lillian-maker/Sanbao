---
title: Sage Phase 2 深度改造：默认时尚主题、Chat-UI/UX 抛光、增量 FTS5/门禁提速、内存实证与 6 套 TLA+ 收口
doc_type: architecture
module: sage-shell
topic: phase2-overhaul-fashion-default-incremental-fts5-tla
status: implemented
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# Sage Phase 2 深度改造：默认时尚主题、Chat-UI/UX 抛光、增量 FTS5/门禁提速、内存实证与 6 套 TLA+ 收口

- 对应 ADR：[ADR-0630](../../../adr/ADR-0630.md)
- 关联记录：[ADR-0628](../../../adr/ADR-0628.md)、[ADR-0629](../../../adr/ADR-0629.md)、[TLA+ 形式化验证套件](../../../formal/tla/README.md)

## Problem

Phase 1 合并后，仓库与桌面端仍存在五类待收口问题：

1. **视觉默认与 Chat-UI/UX 细节缺口**：桌面默认主题仍为 `sage`，未切换至用户指定的 `fashion-editorial`（时尚·编辑）；亮色时尚主题下 `.hljs-title` 与 `.style-card.is-selected` 误用表面色 `var(--sage-action)` 导致浅色代码函数名与选中环不可见；`/state` 轮询尚未支持 ETag `304 Not Modified` 与指数退避。
2. **门禁、Electron 实测与入库检索热路径耗时**：33 项门禁自测耗时 8.88 s，Electron `materialize` 与 `all-pages-sweep` 存在全量安装与固定盲等，FTS5 召回与知识图谱写入仍存在全量重建与双文件误写。
3. **低于 100 MB 内存目标缺乏实测分项数据**：`ADR-0629` 设想的 Cordis 拆分、外置 `/app.js` 与 `WKWebView` 方案尚未在真实 macOS 26 arm64 环境通过 `vmmap -summary` 验证。
4. **剩余 4 项 P1 状态机缺陷与次级状态机未形式化**：`host-process.ts` 后置 `runtime-invalidated` 遗留 in-flight 请求永久挂起；`session-edits.ts` 仅 8 条 FIFO 容量；`session-turn-close.ts`/`session-control-close.ts` 遇到时钟回拨会永久卡住活跃 attempt；`session-channel.ts` `send()` 与 `stop()` 存在按 matter 竞态。
5. **历史未决 ADR 与结构性代码重复**：10 余篇已落地或已生效治理 ADR 停留在 `proposed` / 空状态，同时存储与解析层存在同类样板重复。

## Decision

按 Stage 1 至 Stage 6 顺序在 `phase2/overhaul` 分支全量实施并实证：

1. **Stage 1（默认时尚主题、ETag 304 与 Chat-UI/UX 抛光）**：
   - 默认风格全链路切换为 `fashion-editorial`（保留显式 `sage` 用户的向后兼容），在 `styles-overhaul.ts` 与 `styles.ts` 修复浅色时尚主题 `.hljs-title`（`color-mix` 9.7:1 对比度）与 `.style-card.is-selected`（`var(--sage-brand)`）可见性缺陷，完成 4 轮实机 Electron 截图核验。
   - 主进程 `/.sage/state` 接入 ETag + `304 Not Modified`，客户端复用缓存解析结果并启用 `[2s, 4s, 8s, 15s]` 退避与 `focus`/`visibilitychange` 即刻唤醒；`vitest.electron.config.ts` 按 CI 环境自动限流 worker 避免 3-core OOM。
2. **Stage 2（门禁、测试池、增量 FTS5 与 APFS 缓存提速）**：
   - 优化 6 项高频门禁脚本与自测（33 项门禁自测 `8,883 ms -> 2,753 ms`，3.23x）。
   - `materialize.ts` 引入 macOS APFS CoW（`/bin/cp -cRpP`）内容寻址缓存，`runtime-artifact-attestation.ts` 实施 24 路有界并发哈希并保留 TOCTOU 复核，`all-pages-sweep-probe.mjs` 以 DOM 锚点事件驱动替代固定 sleep（`81.02 s -> 37.60 s`）。
   - `memory-recall.ts` 升级 `INDEX_SCHEMA_VERSION = '3'` 按文档 `O(delta)` 增量同步（避开 SQLite NUL 截断，改用 `\u001f` 分隔符；1,000 条语料增量同步 `0.59 ms` vs 全量 `38.57 ms`，65.4x），`atomic-json-store.ts` 与 `knowledge-store.ts` 增加 `lstat` 校验 LRU 缓存，`graph-store.ts` 按实改文件精准落盘。
3. **Stage 3（内存实证 `MEM100-01..05` 与运行态压缩）**：
   - 预缓存 `desktop-document.ts` 静态头样式并复用单 `vm.Context` 触发 Host GC。
   - 完成 4 组 Cordis Host 消融（`13.7 -> 126.7 -> 169.7 -> 253.2 MB`）、Electron 外置 `/app.js` 对照实验（净增 `+9.37 MB`，证伪并拒绝）以及真实 Swift 6.3.3 `WKWebView` 原生壳原型（`141.62 MB`，较 Electron 省 `72.4 MB / -33.8%`，证伪纸面 `<= 65 MB` 估计），全部回写 [ADR-0629](../../../adr/ADR-0629.md) 与分期票据。
4. **Stage 4（4 项 P1 收口、2 套次级 TLA+ 模型与未决 ADR 清零）**：
   - 修复 `host-process.ts` 后置失效排空 pending、`session-edits.ts` 64 项 LRU 与拒绝保存零淘汰、`session-turn-close.ts`/`session-control-close.ts` 单调时钟钳位及 `session-channel.ts` 按 matter 串行化 `send`/`stop` 与派发前暂停复查。
   - 新增 `DraftLifecycleAndReconcile.tla`（2,863 states / 935 distinct）与 `AutomationAndProfileReconcile.tla`（381 states / 80 distinct），全部 6 套 TLA+ 模型经 TLC 2.19 校验 `.buggy.cfg` 复现反例、`.fixed.cfg` 零错误。
   - 将已落地的 `ADR-0368..0371`、`ADR-0373..0375`、`ADR-0382`、`ADR-0383`、`ADR-0625` 升为 `accepted`，`ADR-0372` 标为 `superseded`（2026-11-14 Tier E 退役），补齐 `ADR-0577..0581` 正文状态行；严格保持 `ADR-0500`（禁止实现）与 `ADR-0629`（单独立项）为 `proposed`。

## Alternatives considered

- **放宽 `business-matter.ts` 领域单调时钟断言**：拒绝，领域不变量是底线，改为在调用方（`session-turn-close.ts`/`session-control-close.ts`）钳位次级时钟回拨。
- **启用外置 `/app.js` 替代内联脚本以降低 Electron 内存**：拒绝，`MEM100-03` 实机 `vmmap` 证明外置脚本使总物理占用增加 `+9.37 MB`。
- **把 `resume()` 与 `stop()` 放入同一互斥锁**：拒绝，`resume()` 契约要求允许 `stop()` 在循环间隙打断继续派发；仅串行化 `send()` 与 `stop()` 并保留派发前暂停复查。
- **将 `ADR-0500` 或 `ADR-0629` 一并改为 `accepted`**：拒绝，`ADR-0500` 明文不授权实现，`ADR-0629` 处于独立架构立项评估阶段。

## Consequences

- 桌面默认体验统一为 `fashion-editorial` 主题，亮色与暗色对比度缺陷清零，未变更状态轮询降为 `304`。
- 门禁自测提速 3.23x、Electron 套件冷缓存压至 94 s、增量 FTS5 同步提速 65.4x。
- `ADR-0629` 获得真实 `vmmap` 证据锚点，避免基于纸面估算的盲目迁移。
- 6 套 TLA+ 模型与对应 Vitest 回归测试覆盖全部核心与次级隐式状态机；历史已落地 ADR 状态账本 `docs/adr/decisions.json` 彻底对齐。
