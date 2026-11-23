---
title: 方案 2 运行时深度接线：跨境算子独立 stdio MCP 服务、手机审批局域网桥与侧栏受控伴随浏览器记录
doc_type: architecture
module: sage-shell
topic: phase2-commerce-mcp-mobile-bridge-companion-browser
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# 方案 2 运行时深度接线：跨境算子独立 stdio MCP、手机审批桥与侧栏伴随浏览器

- 日期：2026-11-22
- 对应 ADR：[ADR-0528](../../../adr/ADR-0528.md)
- 关联记录：[ADR-0521](../../../adr/ADR-0521.md)（A22 确定性算子）、[ADR-0526](../../../adr/ADR-0526.md)（B02–B03 安全门控）

## Problem

在完成七波次基础架构与 `0.2.2-rc.5` 打包验真后，三项高杠杆能力需进一步从「声明/预注入」升级为真实独立运行进程与交互执行面：

1. **跨境确定性算子仅在发送前预检注入，模型回合中途无法动态调用（A22+）**：`commerce-operator-service.ts` 需要以标准只读 stdio MCP 服务暴露给 Host，让模型在多步推理过程中主动传参调用毛利、材积重、1688 到仓价与合规扫描。
2. **移动审批配对仅落盘 6 位随机码，缺少真实 HTTP 审批桥（B03d+）**：点击「生成配对码」后需要真实绑定本机随机空闲端口，以一次性 OTP 换取短效 Bearer 令牌并支持手机端拉取与审批待授权操作，吊销时立即关闭监听套接字。
3. **侧栏受控浏览器开关已持久化但会话右栏缺实际浏览器面与防注入摘录（B03b+）**：开启后需在会话右栏 6 标签上限内按需出现「浏览器」标签，拦截危险协议与元信息网段，并将网页摘录包裹 `<untrusted_reference>` 后送入输入框。

## Decision

1. **A22+ 独立只读 stdio MCP 服务（`commerce-mcp-server.ts`）**：零外部 SDK 依赖实现标准 JSON-RPC 2.0 换行分帧 MCP（`2024-11-05`），暴露四项跨境确定性工具；在 `runtime-capabilities-store.ts` 接入 `commerceOperatorsMcpEnabled` 开关，开启时通过 `cordis.local.patch.yml` 挂载 `mcp-client-sage-commerce-operators` 并联动代际 `remint`。
2. **B03d+ 真实随机端口手机审批 HTTP 桥（`mobile-approval-bridge.ts`）**：默认完全停服零端口暴露；签发配对码时绑定 `127.0.0.1:0`（OS 分配随机端口），`POST /pair` 用 `timingSafeEqual` 校验 10 分钟有效的一次性 6 位 OTP 并在首次换取 256-bit Bearer 令牌后立即销毁 OTP；`GET /api/approvals` 与 `POST /api/approvals/answer` 仅放行单次 `allowed-once | rejected` 决断；`revoke()` 立即关闭 HTTP 服务并清空全部内存令牌。
3. **B03b+ 右栏受控沙盒伴随浏览器（`session-companion-browser.tsx`）**：仅当用户在「设置 › 安全」开启后作为右栏 `浏览器` 标签出现（受 `ARTIFACT_RAIL_TAB_LIMIT = 6` 硬上限约束）；`validateCompanionBrowserUrl` 仅允许 `https://` 与本机 `localhost/127.0.0.1`（拦截 `file://`/`javascript:`/`data:`/`169.254.169.254`）；摘录文本经 `fenceCompanionExcerpt` 剥离伪闭合标签并包裹 `<untrusted_reference source="companion-browser">` 填入输入框。

## Alternatives considered

- **桌面端默认常驻打开局域网 HTTP 监听端口**：否决。扩大本机攻击面；仅在用户显式点击「生成配对码」后绑定随机端口，10 分钟到期或点击吊销即停服。
- **直接让伴随浏览器脚本把页面全文无围栏拼接到系统提示**：否决。第三方网页含恶意提示注入风险，必须包裹 `<untrusted_reference>` 隔离。

## Consequences

- 正面：三项高杠杆能力全部打通真实子进程 / HTTP 套接字 / 沙盒 iframe 执行面，均默认保守关闭、按需开启。
- 边界：维持 91 条顶层路由与 `< 800` 行单文件上限不变。
