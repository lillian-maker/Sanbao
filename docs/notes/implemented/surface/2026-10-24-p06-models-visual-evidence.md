---
title: P06 模型行视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-models-visual-evidence
status: review
created: 2026-10-24
updated: 2026-10-24
owner: self
source: ai
---

# P06 模型行视觉证据包（P0-1）

**一句话结论**：11 行里有 8 行的自有 trigger 在未登录 dev 实例上走查成立。两次独立冷启动都是 `13/13` 断言、`8/11` 可关。3 行依赖已配置模型数据，本次只看到具名拒绝，不得关闭。本文不含 `verified`，也不含 owner 签字。

## 1. 装置与读数来源

- 采集规格：[P06 模型页 VA 采集规格](2026-10-24-p06-models-va-capture-spec.md)。
- 启动命令：

  ```bash
  node apps/sage-shell/scripts/dev-debug.mjs --no-build
  node apps/sage-shell/scripts/capture-models-visual.mjs --port 9222 --inspect-port 9229
  ```

- dev 根：`/Users/pray/Library/Application Support/Sage Dev`。**不是打包版**。
- 真实窗口：请求内容区 `1270×919`，实际 `1270×918`（工作区 949，frame 31）。dSF=2，截图为 2540×1836。
- 两次独立冷启动读数：

  | 运行 | capturedAt（UTC） | 断言 | 可关行 |
  | --- | --- | --- | --- |
  | run 12 | `2026-10-24T13:50:53.923Z` | 13/13 | 8/11 |
  | run 13 | `2026-10-24T13:52:37.417Z` | 13/13 | 8/11 |

- 证据 JSON：[models-visual-result.json](../../../../assets/sage-reference/screenshots/2026-10-24-p06-models/models-visual-result.json)。以 run 13 为准。
- 截图（同一目录）：
  - `sage-settings-models-default-1270x918@2x.png`（2540×1836）
  - `sage-settings-models-focus-1270x918@2x.png`（2540×1836）
  - `sage-settings-models-320.png`（640×1600）

## 2. 登录态与数据面

- `auth.status = 200`，`auth.auth = signed-out`，`runtime = ready`。
- 页面 header 文案：`使用自有 API Key 管理自定义模型。保存不会请求供应商；「测试连接」会显式发起一次请求。`
- 凭据区读数：`凭据状态读取失败（identity-refresh-unavailable）。`
- 模型列表区读数：`模型列表读取失败（unrecognised）。`
- 结论：本次数据面是**具名拒绝态**，不是正常数据态。`models.default`、`models.add.deepseek`、`models.deepseek.models.open` 三行不得据此关闭。

## 3. 七项读数（面板级）

| 项 | 读数 | 状态 |
| --- | --- | --- |
| 布局 | pane heading=`模型`；3 个控件全部在 pane 内；`documentElement/body scrollWidth = 1270`（无横向溢出） | 已查（默认态） |
| 主题 | `data-sage-theme-requested=system`，`effective=light`，body 背景 `rgb(249,249,249)` | 已查（默认态） |
| density | `data-sage-density=comfortable`；默认列表为空，首行不存在，`rowGap=null` | 部分：只有属性读数，无行距读数 |
| 焦点 | 12 个 Tab 停点；pane 内 2 个（`添加模型`、`实例 API Key 输入`）；焦点停点都有 `outline: 2px solid`；第 3 个停点离开 pane | 已查（默认态） |
| 键盘 | 添加表单打开后焦点在 dialog 内；Escape 关闭 dialog 且留在模型页 | 已查（默认态）；各开态见第 4 节 |
| 320px | `innerWidth/htmlScrollWidth/bodyScrollWidth = 320`；pane `x=45, width=210, right=255`；无控件越界 | 已查（默认态） |
| 可访问性 | pane 内 3 个控件都有可读名；`保存实例 API Key` 在未输入时 disabled；开态菜单有 `role=listbox`/`role=option` 与 `aria-label` | 部分：未逐控件枚举 `aria-disabled`；未做「缺 aria-label 假控件」阴性对照 |

## 4. 逐行结果（11 行）

`openedVia` 是证据 JSON 里的实测字段。`click` 表示真实坐标鼠标点击。没有 `openedVia` 的行不使用供应商菜单。

| 行 | 本次走查事实 | openedVia | 结论 |
| --- | --- | --- | --- |
| `QDR.P06.settings.models.entry` | heading=`模型`；添加按钮存在 | — | pending-user-review |
| `QDR.P06.settings.models.add.default` | dialog=添加模型；4 个字段；取消后 dialog 关闭且仍在模型页 | — | pending-user-review |
| `QDR.P06.settings.models.provider.open` | listbox 打开；3 组（推荐/更多/自定义）；17 个条目；Escape 关闭 | click | pending-user-review |
| `QDR.P06.settings.models.deepseek.type.open` | 供应商选 DeepSeek；类型菜单打开；1 个条目（按量付费）；Escape 关闭且焦点回到触发器 | click | pending-user-review |
| `QDR.P06.settings.models.add.openai-compatible` | 供应商选 OpenAI Compatible；dialog 存在；API 类型触发器存在；值=`Chat Completions API` | click | pending-user-review |
| `QDR.P06.settings.models.openai-compatible.api-type.open` | API 类型菜单打开；2 个条目；Escape 关闭；值保持 `Chat Completions API` | — | pending-user-review |
| `QDR.P06.settings.models.add.anthropic-compatible` | 供应商值=`Anthropic Compatible`；字段=供应商/接口地址/Model ID/API Key；无 API 类型触发器（该表单本来就没有） | click | pending-user-review |
| `QDR.P06.settings.models.discard.open` | 默认供应商=`阿里云百炼 - 中国`；改为 DeepSeek；取消后出现 `放弃未保存的模型配置？`；按钮=`继续编辑`/`放弃更改`；继续编辑回到表单 | click | pending-user-review |
| `QDR.P06.settings.models.default` | 列表读取为具名拒绝（`unrecognised`） | — | 采集待完善：需登录 |
| `QDR.P06.settings.models.add.deepseek` | DeepSeek 表单可选；但模型清单依赖已配置数据，本次只看到拒绝面 | — | 采集待完善：需登录 |
| `QDR.P06.settings.models.deepseek.models.open` | 模型菜单依赖已配置模型清单，本次未进入可读态 | — | 采集待完善：需登录 |

## 5. 障碍与修复记录

- 第五条路径（键盘 Enter/Space）已验证：供应商菜单在键盘路径下可以打开。状态污染修复前，5 条依赖供应商菜单的 walk 记录到 `openedVia=keyboard:Space`。
- 鼠标点击路径随后也恢复。根因不在产品，在采集工具的 `closeAnyDialog()`：它的兜底选择器 `.settings-modal button` 按 DOM 顺序先命中了**供应商 combobox**，不是「取消」按钮。于是上一个 walk 的表单从未关闭，下一个 walk 继承上一个草稿与已打开的面板。
- 修复后，供应商菜单由真实坐标点击打开（run 12 / run 13 的 `openedVia=click`）。`discard.open` 也从行定义要求的默认供应商标 `阿里云百炼 - 中国` 起跑。
- 产品侧无缺陷发现。`provider.open` 自始至终可用。

## 6. 已知边界

1. 本文只覆盖 dev 实例，不覆盖打包版。
2. 开态菜单没有独立截图；第 4 节的开态结论来自 DOM 读数（listbox 渲染、条目数、Escape 关闭、焦点返回）。
3. density 只有根属性读数；默认列表为空，没有行距读数。
4. 焦点与 320px 是面板级读数，不是每个开态各自的读数。
5. 可访问性未做「缺 `aria-label` 假控件」阴性对照。
6. 采集脚本不能在同一个实例内重复运行：首次导航要求桌面态，脚本结束时停在设置页。每次取证都要冷启动。这是仪器前置条件，不是产品状态。
7. 本次运行期间出现过一次 CDP `Runtime.evaluate` 超时。原因是旧 Electron 实例仍占用 9222/9229，新实例绑定失败；清理进程后重跑通过。该次读数已作废，未进入证据。

## 7. 签字状态

- 矩阵 11 行的 `visualAcceptance` 保持 `pending`。
- 本文状态是 `review`，结论是 `pending-user-review`。
- 按 [ADR-0379](../../../adr/ADR-0379.md) D3，`visualAcceptance` 由 owner 逐行签字。本文不是签字文件，不包含 `verified`。
- owner 签字后，再更新矩阵的 `visualAcceptance` 与 `integrationStatus`，并用 `deriveSummary()` 重算 summary。
