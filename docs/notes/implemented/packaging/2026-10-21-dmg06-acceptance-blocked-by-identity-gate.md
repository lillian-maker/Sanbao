---
title: DMG-06 验收被身份门禁阻断（2026-10-21 首次真实往返）
doc_type: analysis
module: sage-packaging
topic: dmg06-acceptance-identity-gate-blocker
status: stable
created: 2026-10-21
updated: 2026-10-21
owner: self
source: human+ai
---

# DMG-06 验收被身份门禁阻断

- 决策：[ADR-0384](../../../adr/ADR-0384.md)

## Problem

2026-10-21 按完整打包链跑第一次真实 DMG-06 验收：
`build → produce-inputs → assemble → sign-local → dmg --execute → accept-dmg`。

签名链全部成功（身份 `Sage Local Code Signing`，证书 SHA-256
`8ae8af1e68c7b90c0071ba7bd82c76d5f8697bd26c6d720ade5a5a80d4bf152f`），
DMG 生成并通过 `hdiutil verify`。

验收在 `first-save` 相位失败：

```
Condition not reached: document.querySelector('.settings-appearance [role=status]')
  ?.textContent.includes('已保存到本设备：')
```

证据目录：`packaging-sage/staging/dmg-06-acceptance-20261021-181219/`（一次性产物，未入库）。

### 读数

失败相位的请求流水：

```
GET  /.sage/device-preferences  200
GET  /.sage/device-preferences  200
GET  /.sage/device-preferences  200
POST /.sage/preferences         200
GET  /.sage/device-preferences  200
exceptions: []   consoleErrors: []
```

POST 与随后的权威 GET 都返回 200，但直接读该 POST 的响应体：

```
{"code":"identity-refresh-unavailable","stage":"identity","retryable":false}
```

**200 是传输层，body 是身份层拒绝。** 设备偏好没有落盘，`savedAt` 仍是 `null`，
所以状态文案永远不会出现。

### 为什么这是结构问题而不是偶发

`apps/sage-shell/src/appservice/identity-route-gate.ts` 由 `1985dd46` 引入，
提交时间 2026-10-17 23:33 本地。豁免集当时是四条：`login` / `logout` / `bootstrap` /
`device-preferences`。

历史 20 份 `*-acceptance-result.json` 按 `finishedAt` 排序，最后一份通过的是
`2026-10-17-dmg08-p0-acceptance-result.json`，完成于 2026-10-17T23:22:39.684Z
= **2026-10-17 07:22 本地**。

门禁落地在 **23:33 本地**，晚 16 小时。**门禁之后没有任何一份验收结果产生过。**

验收链里没有登录步骤：

```
$ grep -c "\.sage/login" packaging-sage/scripts/accept-dmg.mjs
0
$ grep -c "\.sage/login" apps/sage-shell/test/support/desktop-live-check.mjs
0
```

新鲜 root + 未登录 ⇒ `POST /.sage/preferences` 必然得到 `identity-refresh-unavailable`
⇒ `first-save` 必然失败。

### 同一产品面上的不一致

| 路由 | 矩阵分类 | 状态 | 在豁免集内 |
|---|---|---|---|
| `POST /.sage/settings` | local-system | compliant | 是 |
| `POST /.sage/preferences` | local-preference | partial | 否 |

`preferencesSave`（`main/index.ts:499-505`）只写 `<root>/preferences/display.prefs`
并调用 `nativeTheme`/`displayTheme`，不碰 Host / matter / policy / store / session /
workspace / artifact。它与 `/.sage/settings` 的写路径是同一类对象，落在同一目录。

## Decision

按 [ADR-0384](../../../adr/ADR-0384.md)：把 `/.sage/preferences` 纳入
`IDENTITY_EXEMPT_PATHS`，并写死豁免的四条判据。

## Alternatives considered

见 ADR-0384「Alternatives considered」：验收链先登录（OIDC 不存在）、
跳过 `first-save` 相位（等于删红灯）、改判 local-system（连带动类规则与计数 pin）、
新建合并路由（让路由结构承担治理成本）。

## Consequences

- DMG-06 验收链恢复可用；`first-save` 能在未登录的新鲜 root 上跑通。
- 两处钉死的断言必须同步修改，且必须保留阴性对照（别的不豁免路由仍被拦）。
- `/.sage/preferences` 的矩阵分类仍是 `local-preference / partial`；
  `applicationService` 不因本条升 verified。

## 附带记录：本次运行同时还暴露的另外两件事

1. **语音页 320px 横向溢出**（真缺陷，已在本条之前单独修复并提交 `2ec400ee`）：
   `常用词纠正` 行是 4 列 grid，第三列输入框固定 160px + 第四列徽标 44px 超出 pane，
   文档 `scrollWidth=354`。窄屏改两列后 320/660/1440 三档无溢出。
2. **voice 验收相位三处过时假设**（同一提交）：重复等待公共前缀已走完的步骤、
   `families` 键集写死 `['voice']`（当日已加 `general`）。
