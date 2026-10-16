---
title: P7-O1 登录链路收敛——实施记录
doc_type: architecture
module: product
topic: login-convergence
status: stable
created: 2026-10-15
updated: 2026-10-15
owner: self
source: human+ai
---

## Problem

Sage renderer 登录路径存在三个协调失败，导致 OIDC 授权流完成后 UI 无法自动收敛：

1. `AbortSignal.timeout(5_000 ms)` 与 `OIDC_LOGIN_TIMEOUT_MS = 5 * 60_000` 不匹配。
2. HTTP 200 + 具名 code（如 `idp-unreachable`）被 `response.ok` 误读为登录成功。
3. 无重读机制：main 写入 signed-in 后 renderer 不知道。

## Decision

ADR-0350 确立四项决定：

- D1：移除 login fetch 的 5s client abort；logout 仍保有界超时。
- D2：按回执定性（具名 code / signed-in / 在途）分三路处理；catch 不写假错误文案。
- D3：`loginConverging` 有界轮询（2s × 150 次）：由点击置真，signed-in 后 `refreshNow()` 一次停止。
- D4：pending 态菜单新增「重新读取身份状态」入口；`settings-view.tsx` 新增可选 `onRefresh`。

## Key design correction

轮询初版以「观察到 `auth === pending`」为 key，但 main 的 `startLogin` 阻塞整段 OIDC 流导致 renderer fetch 悬挂——`refreshAccount` 不执行，`accountRead` 永远不会到达 `pending`。红用例暴露此缺陷。修正：以 `loginConverging` 意图标志为 key，与 main 的阻塞行为解耦。

## Files changed (DT lane)

- `apps/sage-shell/src/product/app/desktop/page.tsx`
- `apps/sage-shell/src/product/app/desktop/settings-view.tsx`

## Tests (4 红用例)

| 用例 | 断言 |
|---|---|
| abort 无假文案 | 推进超过 5s → 不含「未能送达」 |
| pending→signed-in 有界轮询 | 定时器推进 → bootstrap 重读次数递增且显示「已登录」 |
| 200-code 具名拒绝 | `{code:'idp-unreachable'}` → 含 `idp-unreachable`，不含「登录请求已发出」 |
| pending 重读入口 | pending 态菜单含「重新读取身份状态」，点击后重读 |

## Alternatives considered

取舍的完整理由见 [ADR-0350](../../../adr/ADR-0350.md)，此处只记结论：

- **延长客户端截断到 5 分钟**：否决。截断在 fetch 悬挂期间无价值。
- **Server 端推送完成通知**：否决。需要额外 IPC 通道；有界轮询成本更低且自包含。
- **保留「未能送达」文案**：否决。abort 时请求仍在进行，该文案是假信息。

## Consequences

- 登录 UX 正确：OIDC 流完成后 renderer 自动收敛，无需用户手动刷新。
- 具名拒绝码在 UI 可见，不再被 `response.ok` 吞掉。
- 轮询上限 150 × 2s = 5 分钟，与 `OIDC_LOGIN_TIMEOUT_MS` 等长，之后自然停止。
- logout 不受影响（保有界超时）。
- **未闭合**：P7-E1（真机腿）未运行，需真实 OIDC 登录环境。本 Note 的验证读数均为本机离线项。

## Verification

- typecheck: exit 0
- desktop-page.spec.tsx: 44/44
- 全量 suite: 249 files / 2410 passed

## Remaining

P7-E1（真机腿）未运行，需真实 OIDC 登录环境。
