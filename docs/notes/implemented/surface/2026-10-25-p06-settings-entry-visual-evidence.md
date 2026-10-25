---
title: P06 外观入口与常规行 EA+VA 证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-settings-entry-visual-evidence
status: review
created: 2026-10-25
updated: 2026-10-25
owner: self
source: ai
---

# P06 外观入口与常规行 EA+VA 证据包

**一句话结论**：`QDR.P06.settings.appearance.entry` 与 `QDR.P06.settings.general.default`
在真实 dev 窗口完成 EA 四项与 VA 七项读数，`13/13` 断言通过，真实重启一次。
两条路由是 identity-exempt 的本地投影，所以 signed-out 仍可读；这也是与 OBS02 的关键差异。

本文不含 `verified`，也不含 owner 签字。

## 1. 装置与读数来源

- dev 实例：`node apps/sage-shell/scripts/dev-debug.mjs --no-build --no-materialize`。
  本次启动使用 `pnpm run gate` 在 HEAD `b71defd6` 构建出的 renderer。
- 采集：`node apps/sage-shell/scripts/capture-settings-entry-acceptance.mjs --port 9222 --inspect-port 9229`。
- 读数时 `auth.auth=signed-out`、`runtime=ready`。两条路由 identity-exempt，读数不依赖登录。
- 窗口：请求 `1270×919`，实际 `1270×919`，`devicePixelRatio=1`（当前显示器工作区 2560×1472）。
- 运行：13/13 断言；`restart.performed=true`。
- 证据 JSON：`docs/notes/implemented/surface/evidence/2026-10-25-p06-settings-entry-acceptance-result.json`。
- 截图目录：`assets/sage-reference/screenshots/2026-10-25-p06-settings-entry/`。

## 2. 两行 EA 四项

| 行 | 输入 | 结果 | 拒绝/失效 | 重启 |
| --- | --- | --- | --- | --- |
| `QDR.P06.settings.appearance.entry` | 账号菜单 → 账号与设置页 → 真实点击「设置项 外观与显示」 | `section.settings-appearance` 出现；h2=`外观与显示`；8 个 select；当前值 theme=system、language=zh、density=comfortable、fontStyle=sans、contentWidth=standard、terminalTheme=follow、fileIcons=product、iconAppearance=system；状态文本为已保存/主题读数 | `Network.setBlockedURLs` 阻断 `GET /.sage/device-preferences` → 8 个 select 变 disabled、值为空、显示「未核验」；状态=`本机显示设置当前未核验。`；解除阻断后重新挂载恢复 | 重启后 signed-out，重新进入外观页；8 个 select 仍可读、状态恢复，identity-exempt 路由不受登录态影响 |
| `QDR.P06.settings.general.default` | 账号菜单 → 账号与设置页 → 真实点击「设置项 常规」 | `section.settings-observed[aria-label="常规"]`；h2=`常规`；copy=`设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。`；19 行、4 组、0 个可聚焦后代 | `Network.setBlockedURLs` 阻断 `GET /.sage/settings` → copy=`设置项与说明来自产品观察记录。本机设置读取不可用。`；解除阻断后重新挂载恢复 | 重启后 signed-out，常规页仍显示已读取 copy |

### 2.1 诱导失效的诚实读法

- CDP `Fetch` **不能**拦截特权 `dsh-app://` scheme。实测：`Fetch.enable` 后直接 fetch
  `dsh-app://app/.sage/device-preferences` 返回 200，`Fetch.requestPaused` 事件为 **0**。
- 改用 `Network.setBlockedURLs` 后，同一 fetch 真实 reject（`TypeError: Failed to fetch`）。
  控制器进入 `unavailable`，code 为 `null`（transport 失败先于路由响应）。
- 因此本包记录的是**真实 transport 失效**，不是路由原生具名拒绝。两种读数不同，不能互相冒充。
- 解除阻断后，重新挂载 pane 触发 controller 的 `refresh()`，读数恢复。恢复读数在同一份证据里。

## 3. VA 七项

| 项 | 读数 | 状态 |
| --- | --- | --- |
| 布局 | 外观 pane `x=486,y=34,w=684,h=655`；9 个控件全部在 pane 内；`html/body scrollWidth=1270` | 已查 |
| 主题 | `requested=system`、`effective=light`、body `rgb(249,249,249)` | 已查（system→light） |
| density | `data-sage-density=comfortable` | 已查（根属性） |
| 焦点 | 外观页 8 个键盘停点：language/density/fontStyle/contentWidth/terminalTheme/fileIcons/iconAppearance/保存到本设备，均有 2px outline；第 9 个停点离开 pane | 已查 |
| 键盘 | 原生 select 与按钮均可 Tab 到达；未改值、未保存 | 已查（结构） |
| 320px | 外观与常规 `innerWidth/htmlScrollWidth/bodyScrollWidth=320`；无控件越界 | 已查 |
| 可访问性 | 8 个 select 有标签；保存按钮可读名；常规页 19 行文本；常规页 0 个可聚焦后代（ADR-0385 D1 负数对照） | 部分：未做缺名假控件阴性对照 |

## 4. 数据改动

- 没有修改、保存或重置任何设备偏好。外观页只读当前值；没有点「保存到本设备」。
- 没有修改常规页；它是只读结构页，0 个可聚焦控件。
- 诱导失效只阻断网络请求，不写盘。

## 5. 已知边界

1. 只覆盖 dev 实例，不覆盖打包版。
2. 截图 `@1x`（当前显示器 dpr=1）。
3. 拒绝读数是 transport 失效（code=null），不是路由原生具名拒绝；CDP Fetch 在
   `dsh-app://` 上不可用是本次实测的仪器边界。
4. 重启后 signed-out；两条路由 identity-exempt，所以读数仍成立。本包不把 signed-out 当异常。
5. 没有切换主题或 density，因此不声称跨主题/跨 density 的视觉读数。
6. 可访问性未做缺名假控件阴性对照。
7. 外观页的 8 个 select 当前值来自真实读取；没有验证保存后的权威回读（本批不写）。

## 6. 签字状态

- 2 行 `visualAcceptance` 保持 `pending`，直到 owner 逐行签字（ADR-0379 D3）。
- 本文状态 `review`，结论 `pending-user-review`。
- owner 签字后更新矩阵并 `deriveSummary()` 重算。
