---
title: P06 外观入口与常规行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: p06-settings-entry-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# P06 外观入口与常规行视觉验收签字

- 证据包：[P06 外观入口与常规行 EA+VA 证据包](2026-10-25-p06-settings-entry-visual-evidence.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 2 条 P06 设置行。**

owner 已阅读证据包的读数与边界，并接受以下限制：

1. 读数来自 dev 实例；截图 `@1x`（当前显示器 dpr=1）。
2. 拒绝读数是 `Network.setBlockedURLs` 造成的 transport 失效，code=null；CDP Fetch 不能
   拦截 `dsh-app://`。这不是路由原生具名拒绝，二者不互相冒充。
3. 读数时 signed-out；`GET /.sage/device-preferences` 与 `GET /.sage/settings` 是
   identity-exempt 本地投影，登录态不是本行的前置。
4. 没有修改、保存或重置任何设备偏好；外观页只读当前值。
5. 没有切换主题或 density，不声称跨主题/跨 density。
6. 可访问性未做「缺 `aria-label` 假控件」的阴性对照。

## 签字范围

- `QDR.P06.settings.appearance.entry`
- `QDR.P06.settings.general.default`

## 后果

矩阵中上列 2 行的 `electronAcceptance` 与 `visualAcceptance` 置 `verified`，
`integrationStatus` 置 `integrated`。summary 由 `deriveSummary()` 重算。

签字不等于「像素级一致已证明」。它等于「在上述证据范围内，这 2 行的视觉呈现可以接受」。
