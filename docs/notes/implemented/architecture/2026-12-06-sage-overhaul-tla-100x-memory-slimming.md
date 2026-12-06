---
title: Sage 系统级性能、内存、TLA+ 形式化验证与精简改造决策记录
doc_type: architecture
module: sage-shell
topic: sage-overhaul-tla-100x-memory-slimming
status: implemented
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage 系统级性能、内存、TLA+ 形式化验证与精简改造决策记录

- 关联 ADR：[ADR-0628](../../../adr/ADR-0628.md)
- 形式化模型入口：[docs/formal/tla/README.md](../../../formal/tla/README.md)

## Problem

在多波快速交付后，Sage 仓库面临五类系统性瓶颈：

1. 多处跨进程与异步状态机存在未形式化验证的竞态与边界漏洞（启动根锁顺序、登出与重登租约覆盖、活动上下文 TOCTOU、并发偏好覆盖、事务异常未回滚、扩展切换清理时机等）。
2. `gate`、`gate-scope`、`sage-sanbao-state-matrix`、Electron 套件重复全量编译、`business-matter-event-store` 重复全量重放以及 `memory-recall` 重复开关 SQLite 并整文件重写 `notebook.json` 拖慢反馈循环数十倍。
3. 桌面常驻内存偏高（Sage 0.2.4 基线 516.3 MB resident / 974.1 MB peak），且渲染器存在无依赖 `scroll` 监听重建、隐藏窗口持续 2s 轮询、未变化状态全树重渲染、长回复流式 $O(N^2)$ Markdown 重解析以及 150ms 固定预览回流采样。
4. 仓库积累了上千份历史一次性报告、草稿、过时 DMG 证据批次以及 24 个零引用的视觉验收脚本。
5. `local-system-runners.ts`、`app-service.ts`、`composition.ts` 与 `sage-route-authority.mjs` 存在上百处高度重复的准入与校验样板。

## Decision

在隔离工作树 `/Users/pray/project/Sage_hub/Sage-overhaul-wt`（分支 `overhaul/sage-100x-tla`）分五组原子提交完成改造：

1. **TLA+ 形式化建模与 P0/P1 缺陷清零**：编写 4 份 TLA+ 模型并经 TLC 2.19 穷举验证，修复 9 项 P0 与多项 P1 状态机与边界条件缺陷，补充 `tla-state-machine-regressions.spec.ts`。
2. **门禁、构建、存储与召回无损加速**：实现门禁受控并发波次与 `serial` 屏障、单次 `git ls-files -z` 与 `git status --porcelain=v2 -z` 快照复用、TS 增量构建与全量 SHA-256 构建戳、事件存储预编译语句与双校验流缓存、FTS5 持久 WAL 句柄缓存与 SQLite `recall_citations` 边表。
3. **三进程内存压降与 60fps 渲染优化**：提升 Main 不变服务闭包、主进程与宿主进程启动后 V8 堆压缩、头像 `immutable` 缓存、按需延迟注册 `highlight.js` 语法、状态原文指纹去重、隐藏暂停轮询、`session-view` memo 化与 scroll 依赖修复、块级流式 Markdown memo、自适应预览窗口布局及 `prefers-reduced-motion` / `:focus-visible` 补齐。
4. **文档与代码精简**：基于可达闭包清理 1,711 份过时文档/草稿/旧批次证据（占失效文档 52.5%+、字节 93%+）与 37 份零生产引用的废弃脚本/组件；将 40 组 local-system 运行器、25 组受保护效应组合器方法与 32 组路由权威校验函数收束为共享规范原语与声明式表格。

## Alternatives considered

- **直接按字面删除 50% 代码或放宽门禁**：不采纳。静态可达图证明 `apps/sage-shell/src/` 97% 文件属于活跃生产闭包，强删必然破坏功能或覆盖率。
- **弱化事件存储刷盘策略或跳过门禁自测**：不采纳。必须在不降低任何测试质量与持久化安全保证的前提下提速。

## Consequences

- 全部核心状态机获得可执行 TLC 验证基线，且在无损提速与代码精简后继续保持全量单元测试、路由权威门禁、架构分层门禁与界面契约门禁通过。
- 主工作树保持零改动，与并行会话完全隔离；最终实测基准、实机 `vmmap` 内存画像与 diff 将交由用户审阅后决定合并。
