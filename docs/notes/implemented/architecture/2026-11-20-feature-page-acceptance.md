---
title: 新界面验收脚本化——功能页 CDP 验收首版与实机读数
doc_type: architecture
module: sage-shell
topic: feature-page-acceptance
status: stable
created: 2026-11-20
updated: 2026-11-20
owner: self
source: human+ai
---

# 新界面验收脚本化（ADR-0503）

- 日期：2026-11-20
- 状态：implemented
- 决策记录：[ADR-0503](../../../adr/ADR-0503.md)
- 来源：上一批推荐（出包只验 DMG-06 三相，功能页靠手工走查）

## Problem

0.1.16 的功能页（A11 工具目录、A12 工具审计、A13 文件投放、A16 经验进化环、A17 按任务选模型、A07 压缩读数）只被手工验收过一次；DMG-06 不覆盖这些页面，下一次出包没有任何机械证据。手工走查还暴露过仪器问题：通知形状读错、审计断言可由用户 prompt 自身满足、promote 只查按钮属性、A07 条件恒真。

## Decision

1. 新建 `scripts/acceptance/` harness：驱动已安装 `Sage.app`，一次性 realpath 临时根，两阶段启动（完成 profile 安装 → 写 Playbook 种子 → 业务启动），不干扰用户正在运行的应用。
2. 每项检查在声称的元素内断言；负向路径直接调用（空证据晋级、voice 写 + general 写阳性对照）。
3. 版本/凭据不满足记 skipped 并写原因；`--skip` 只阻止执行；期望清单 missing 即失败。
4. 最小环境 allowlist；启动失败杀本进程组；信号统一 cleanup；只删自建根，拒绝 home/根/默认 Sage 根。
5. 模块拆分 cdp / lib / checks / entry（均 <500 行），纯函数自测进 `test:gate`。

## Alternatives considered

- **扩写 accept-dmg**：把功能页耦合进安装验收的三相位，失败定位变差，且 DMG-06 需要在卷内复制安装，不适合反复跑功能页。
- **Playwright 对 dev server**：不证明打包产物；本仓已有 CDP 直连先例。
- **每功能一个脚本**：登录引导、`SAGE_ROOT` 生命周期与清理逻辑会重复多份。

## Consequences

- 0.1.16 实机读数（`feature-pages-run14`）：15 通过 / 2 具名跳过 / 0 失败 / 0 missing，退出 0；截图与报告落 `tmp/acceptance/feature-pages-run14/`。
- 跳过的两项：`A12.user-text`（0.1.16 早于 ADR-0502，需 ≥0.1.17）、`A07.compaction`（本轮无压缩事件）。
- 先跑过程中的真实缺陷全部在脚本层修复：非 pristine 根、安装完成信号、页面目标竞态、端口泄漏、引导竞态、`details` 双重切换、`matter-store-non-canonical-root`（/var→/private/var）。
- 不进 CI；A12 真实回合需要 API Key。
