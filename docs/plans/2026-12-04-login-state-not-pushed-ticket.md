---
title: 登录成功后界面不离开登录页
doc_type: other
module: product
topic: login-state-not-pushed
status: review
created: 2026-12-04
updated: 2026-12-06
owner: self
source: human+ai
---

# DEF-AUTH-01 · 登录成功后界面不离开登录页

> 本票不进 BR-01–78 台账：`scripts/gates/billing-desktop-reuse-admission.mjs:85` 把两张台账的 `### BR-NN ·` 块钉为 BR-01–78 连续唯一，新增编号会判红。故用独立缺陷票登记。

## Problem

登录已经完成，界面仍停在「登录 Sage」落地页。用户看到的是「点了没反应」。手动重载渲染进程后才进入主界面。

## Evidence（2026-12-04）

| # | 形态 | 动作 | 服务端结果 | 界面 |
| --- | --- | --- | --- | --- |
| ① | dev 实例（`SAGE_ROOT` 隔离根，`electron .`） | 点「使用账号登录」，浏览器完成授权 | 主进程日志 `sage login outcome: signed-in`；Logto `POST /oidc/token 200` | 停在落地页；`cmd+r` 后进入主界面 |
| ② | 打包 App（`packaging-sage/staging/verify-oidc/Sage.app`，含 `oidc-config.json`） | renderer 调 `GET /.sage/login` | `202 {"auth":"signed-in","displayName":"g6_smoke"}` | 停在落地页 |

两次的共同点：登录状态在主进程成立，渲染进程没有据此切换界面。

## Root cause（待确认到函数级）

1. 登录状态由主进程 `vault.status()` 持有，只在启动与路由读取时计算（`apps/sage-shell/src/main/index.ts:311`）。
2. `apps/sage-shell/src/product/app/desktop/page.tsx:397` 在登录回执后设置「登录成功；正在同步状态。」并调用 `refreshAccount()`，但该读取是否在 vault 落定之后执行、以及落地页是否依据该读取切换，尚未逐行核实。
3. 打包形态（②）连登录按钮都没点过，说明问题不依赖按钮路径：界面只在挂载时读一次账号状态。
4. 未排除：`api.sagegogo.com` 资源域名不可解析时，账号同步读取失败但不报错。

## Impact

1. 真实用户登录后仍看到登录页，会重复点击，进而消耗短信或触发限流（2026-12-04 已实际发生 `LimitExceeded.PhoneNumber*`）。
2. 打包版的登录能力被误判为「不可用」，曾导致按发布缺陷排查一轮（实际可用）。

## Tasks

1. 定位账号状态从主进程到渲染进程的传递方式：是否存在推送事件，还是只有挂载时读取。
2. 登录回执后主动触发一次账号状态刷新，并保证在 vault 落定之后执行。
3. 覆盖两态：dev（`electron .`）与打包 App。
4. 负例：登录失败时界面保持登录页并显示具名原因，不得静默。

## Red → Green

- Red：登录成功后界面仍为落地页（本票 Evidence ①② 已复现）。
- Green：授权完成后 3 秒内界面自动进入主界面，无需手动重载；失败时显示具名错误码。

## 停止 / 回退

- 不得以「让用户手动重载」作为修复。
- 不得为掩盖本缺陷放宽短信去重或限流。

## Consequences

1. 本缺陷不阻塞 BR-56；但会阻塞任何以界面为准的登录验收。
2. 修复前，验收登录一律以 `/.sage/login` 回执与 Logto 日志为准，不以界面为准。

## Verification Update（2026-12-06，0.2.4 打包版）

- **打包 App 正向已验证**：`/Applications/Sage.app` `0.2.4` 公证版（`source.commit=fa82b7623`、包含 `1228b47f7` 收敛修复）在日常根完成真实生产 OIDC 登录。回调 `http://127.0.0.1:3000/callback` 完成后，界面自动离开 `S001` 进入主界面，CDP `/.sage/bootstrap` 实测 `auth.status: "signed-in"`、`desktopRead: "read"`、账号行显示「已登录」，且未出现“绑定手机”页面。详见[0.2.4 打包 MCP 验收证据](../evidence/2026-12-06-mcp-prod-04-05-06-packaged-0.2.4.json)。
- **未运行范围**：本轮仅验证打包 App `0.2.4` 正向登录路径；dev 实例（`electron .`）同口径复验与登录失败负例分支未运行，故本票状态维持 `review`。

## Resolution（2026-12-06，打包正向收口 / 仅限已验口径）

- **打包正向已收敛**：`1228b47f7` 收敛修复进入 `0.2.4` 发布提交 `fa82b7623`，并在公证版 `/Applications/Sage.app` 日常根上经 `http://127.0.0.1:3000/callback` 实机通过——登录后无需手动重载即可自动进入主界面（`auth.status: "signed-in"`、`desktopRead: "read"`）。
- **关联策略核实（MCP-PROD-09）**：只读核实 `https://auth.sagegogo.com/api/.well-known/sign-in-exp` 确认强制「绑定手机」来源于 Logto 生产 `signUp.secondaryIdentifiers: phone (verify: true)`，且生产 Logto 保持现状不改（详见 [账号统一票据](2026-11-25-account-unification-logto-tickets.md#6a-g3-sms--腾讯云短信连接器2026-12-06-现场核实已生效)）。
- **状态保留边界**：`dev` 实例（`electron .`）复验与登录失败展示具名错误码的负例分支在本轮未运行，故 `status` 继续保持 `review` 至余下两支补测完成。
