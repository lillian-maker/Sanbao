---
title: P06 模型行登录态视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-models-signed-in-visual-evidence
status: review
created: 2026-10-25
updated: 2026-10-25
owner: self
source: ai
---

# P06 模型行登录态视觉证据包

**一句话结论**：3 条依赖已配置模型数据的模型行在真实登录态下走查成立。两次独立运行都是
`14/14` 断言、`11/11` 行可关。本文不含 `verified`，也不含 owner 签字。

## 1. 装置与读数来源

- 启动：`node apps/sage-shell/dev-debug.mjs --no-build --no-materialize`（dev root
  `/Users/pray/Library/Application Support/Sage Dev`）。**不是打包版**。
- 采集：
  `node apps/sage-shell/scripts/capture-models-visual.mjs --port 9222 --inspect-port 9229 --require-login 60`
- 登录态：`auth.status=200`，`auth.auth=signed-in`，`runtime=ready`。账号按钮文案「已登录」。
- 窗口：请求内容区 `1270×919`，实际 `1270×919`。`devicePixelRatio=1`（当前显示器
  工作区 2560×1472）。截图因此是 `@1x`，不是前一批的 `@2x`。
- 两次运行：

  | 运行 | capturedAt（UTC） | 断言 | 可关行 |
  | --- | --- | --- | --- |
  | run 1 | `2026-10-24T17:15:07.615Z` | 14/14 | 11/11 |
  | run 2 | `2026-10-24T17:15:29.058Z` | 14/14 | 11/11 |

- 证据 JSON：`assets/sage-reference/screenshots/2026-10-24-p06-models/models-visual-result.json`。
- 截图目录：`assets/sage-reference/screenshots/2026-10-24-p06-models/`。

## 2. 数据面（登录后）

- `POST /.sage/model-config {action:'list'}` 返回 `state=read`、`routeCount=0`。
  模型页显示 `暂无自定义模型，点击添加模型开始使用`。这是本行定义的**空列表**态。
- 没有新建、编辑、删除、测试连接或保存任何模型路由。采集前后路由数都是 0。
- DeepSeek 添加表单的模型菜单来自已安装 catalog：`DeepSeek-V41-Flash`、`DeepSeek-V4-Pro`
  两个条目。当前实现首次打开菜单会全选；本包记录这一产品事实，并用真实「全选」控件清空到
  0 选中。
- 未输入 API Key，未点「校验并添加模型」。凭据状态行在面板初次读数时仍显示
  `正在读取凭据状态…`；本包不据此行签字。

## 3. 三行逐行事实

| 行 | 输入 | 结果 | 截图 |
| --- | --- | --- | --- |
| `QDR.P06.settings.models.default` | 登录后进入设置 → 模型，等列表读取稳定 | `state=read`、`routeCount=0`、空列表文案正确、heading=`模型` | `sage-settings-models-default-signed-in-1270x919@1x.png` |
| `QDR.P06.settings.models.add.deepseek` | 打开添加表单 → 供应商选 DeepSeek → 打开模型菜单 | 供应商=`DeepSeek`；类型=`按量付费`；模型触发器存在；catalog 2 条；首次全选（3 个 checked）→ 真实「全选」清空到 0；dialog 仍开 | `sage-settings-models-add-deepseek-model-menu-1270x919@1x.png` |
| `QDR.P06.settings.models.deepseek.models.open` | DeepSeek 表单打开模型菜单 | `role=menu`、`aria-label=选择模型`；条目=全选 + 2 个模型；Escape 关闭菜单、dialog 仍开、焦点回到模型触发器 | `sage-settings-models-deepseek-models-open-1270x919@1x.png` |

供应商菜单的打开路径：`openedVia=click`（真实坐标点击），不是键盘兜底。

## 4. 七项读数

| 项 | 读数 | 状态 |
| --- | --- | --- |
| 布局 | pane heading=`模型`；3 个面板控件全部在 pane 内；`documentElement/body scrollWidth=1270` | 已查（面板级） |
| 主题 | `requested=system`、`effective=light`、body 背景 `rgb(249,249,249)` | 已查（当前 system→light） |
| density | `data-sage-density=comfortable`；空列表无行，`rowGap=null` | 部分：只覆盖根属性 |
| 焦点 | 12 个 Tab 停点；pane 内 2 个（`添加模型`、`实例 API Key 输入`）都有 2px outline；第 3 个停点离开 pane | 已查（面板级 + 开态焦点返回） |
| 键盘 | 供应商/模型菜单真实点击打开；模型菜单 Escape 关闭且 dialog 保持；焦点回到触发器 | 已查（开态） |
| 320px | `innerWidth/htmlScrollWidth/bodyScrollWidth=320`；pane `x=45, width=210, right=255`；无控件越界 | 已查（面板级） |
| 可访问性 | 菜单 `role=menu`、`aria-label=选择模型`；条目有 `aria-checked`；面板控件有可读名 | 部分：未做「缺 aria-label 假控件」阴性对照 |

## 5. 已知边界

1. 只覆盖 dev 实例，不覆盖打包版。
2. 截图是 `@1x`（当前显示器 dpr=1），与前一批 `@2x` 不同；布局读数是 CSS px，不受 dpr 影响。
3. 模型菜单的 live catalog 名称是 `DeepSeek-V41-Flash` / `DeepSeek-V4-Pro`，与 Qoder 观察记录
   `DeepSeek-Flash` / `DeepSeek-V4-Pro` 不完全一致。这是已安装目录的数据事实，不是 UI 缺陷。
4. Qoder 的 tracked 模型页基线展示的是已配置列表；本行定义是空列表，两者不是同一状态。
5. 模型菜单开态有独立截图；没有 Qoder 对应开态 PNG，按 QB20-05 文本核对。
6. 凭据状态行在面板读数时仍为「正在读取凭据状态…」；本包不覆盖凭据卡片的 VA。
7. 可访问性未做缺名假控件的阴性对照。
8. 同一 dev 实例可重复运行：脚本末尾已真实点击「返回应用」并确认桌面挂载
   （`returnedToDesktop=true`），第二次运行仍为 signed-in。

## 6. 签字状态

- 矩阵 3 行的 `visualAcceptance` 保持 `pending`，直到 owner 逐行签字（ADR-0379 D3）。
- 本文状态 `review`，结论 `pending-user-review`。
- owner 签字后，再更新矩阵 `visualAcceptance` 与 `integrationStatus`，并用 `deriveSummary()` 重算 summary。
