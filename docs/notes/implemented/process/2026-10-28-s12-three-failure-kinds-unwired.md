---
name: s12-three-failure-kinds-unwired
description: S12 配额/限流/许可证三条失败态为何判 N/A——生产路径根本不产出这三个码，数据源不存在；含 99.4% 与 95.5% 两个口径必须同时报告的说明。当复核 S12 失败态、汇报完成率或准备接入数据源时使用。
---

# S12 三条失败态判为不适用：数据源不存在（2026-10-28）

- 受影响：`QDR.S12.failure.quota` / `QDR.S12.failure.throttled` / `QDR.S12.failure.license`
- 决策：[ADR-0405](../../../adr/ADR-0405.md)
- 代码：`apps/sage-shell/src/product/app/turn-failure.ts:4-7,36-51`

## Problem

三条叶此前一直是 `blocked`，暗示「等某个东西修好就能做」。
核实 `turn-failure.ts` 的 `KIND_BY_CODE`：

- Sage 能收到并映射的完整失败码集合共 13 个：`TRANSPORT` / `EPIPE` / `ETIMEDOUT` / `ENOTFOUND` / `ECONNREFUSED` / `ECONNRESET` / `TIMEOUT` / `LLM_DOWN` / `MISSING_CREDENTIAL` / `EACCES` / `EROFS` / `ENOSPC` / `ASK_ABORTED`。
- `QUOTA_EXHAUSTED` / `RATE_LIMITED` / `LICENSE_UNAVAILABLE` 在整个仓库里**只出现在注释与测试中**，无任何生产代码产出。
- 源工作台那三条是静态 fixture 文案，不是从真实数据派生的。
- 三条各自缺的事实来源：`HostQuota` / `readUsage` 未接路由、无 429 或等价字段进入会话日志、无 license authority。

## Decision

1. 按 ADR-0379 D2（前件为假即判 N/A）与 ADR-0402 / ADR-0404 同一口径，将三条从 `blocked` 改判为 `not-applicable`。
2. 对外汇报必须同时给出两个口径：
   - 当前 required 口径：`171 / 172`（`99.4%`）
   - 含本轮 7 条因「能力未接入/前件不可达」移出分母的口径：`171 / 179`（`95.5%`）
3. 任一数据源落地即可独立把对应叶拉回 `required`，无需新 ADR。

## Alternatives considered

- 保持 `blocked`：把外部能力缺失伪装成临时受阻，否决。
- 在 `turn-failure.ts` 里预先写死三段文案：代码注释已明确反对「拿不到的类别不编」「配额读数都没接，怎么知道配额恢复了」，否决。
- 从错误消息字符串正则猜 429 / 配额：消息格式不固定，猜错比归入 `unknown` 原样展示更糟，否决。

## Consequences

- `required`：175 → 172；`not-applicable`：7 → 10；`blocked`：4 → 1（仅剩 `QDR.O04.admin.rename`）。
- 单个 `99.4%` 数字具有误导性，任何对外材料都必须并列写出 `171/179 (95.5%)` 及 7 条 N/A 清单。
