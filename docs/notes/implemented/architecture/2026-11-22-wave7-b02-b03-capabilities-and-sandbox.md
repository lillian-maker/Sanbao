---
title: Wave 7 B02–B03 准入 0.2.2 原生能力（Agent Team / Worktree / 会话全文检索）与进程沙盒伴随门控记录
doc_type: architecture
module: sage-shell
topic: wave7-b02-b03-capabilities-and-sandbox
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 7 B02–B03 准入 0.2.2 原生能力与进程沙盒伴随安全门控

- 日期：2026-11-22
- 对应 ADR：[ADR-0526](../../../adr/ADR-0526.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 B02/B03](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

在 `B01`（`ADR-0525`）独立完成 `0.2.2-rc.5` + `cordis@4.1.0` 基座升级后，新基座包集中的 `dsh-agent-team`、`dsh-experimental-tool-worktree`、`dsh-session-query-sqlite` 与 `dsh-sandbox-policy` 尚缺面向用户的持久化开关与本地补丁编排；同时桌面伴随能力（侧栏受控浏览器、局域网移动审批一次性配对码与受 `ADR-0500` 约束的 Computer Use）需在「设置 › 安全」提供诚实、默认保守的受控门控。

## Decision

1. **B02 实例本地补丁编排与 `ADR-0518` 代际自愈重封**：新增 `runtime-capabilities-store.ts`，将用户能力与沙盒偏好持久化于 `$SAGE_ROOT/preferences/runtime-capabilities.json`（`0600`），并与 `mcp.ts` 无损共存地将 `sandbox-policy`、`tool-agent-team`、`worktree` + `tool-worktree`、`session-query-sqlite` 投影至 `cordis.local.patch.yml`，触发 `applyLocalPatchRemint` 自动重封运行代际（全默认配置时移除空补丁回归出货干净面）。
2. **B03 进程沙盒环境变量桥接、一次性配对码与高敏能力默认锁定**：`runtime.ts` 在 `sandboxMode === 'read-only'` 时向 Host 子进程桥接 `DSH_PERMISSION_MODE=read-only`；移动审批配对使用密码学安全随机 `randomInt` 签发 10 分钟有效的 6 位一次性配对码并支持一键吊销；`Computer Use` 保持硬编码 `locked-adr-0500` 关闭态。
3. **设置 › 安全面板实装**：新增 `settings-sandbox-companions-pane.tsx` 嵌入「设置 › 安全」，零挂载自发请求（保持既有控制器单测纯净），每次切换真实落盘并反馈重封状态。

## Alternatives considered

- **直接把 `worktree` 等实验能力写死进出货 `shell.cordis.patch.yml` 默认全开**：否决。实验与高权限能力必须默认关闭、按需显式开启，且走 `cordis.local.patch.yml` 可保持干净安装的出货兼容矩阵零改动。
- **未签发 `ADR-0500` 即直接开放桌面屏幕点击（Computer Use）开关**：否决。严格遵守仓库安全红线，未获专项授权前仅展示锁定说明。

## Consequences

- 正面：完整兑现七波次 26 张执行票据（Wave 1–7 全闭环），`0.2.2-rc.5` 原生能力与沙盒边界全部纳入 `0600` 持久化与代际验签治理。
- 边界：维持 91 条顶层路由不变；`desktop/` 全目录单文件严格 `< 800` 行。
