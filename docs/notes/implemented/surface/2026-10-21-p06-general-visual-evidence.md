---
title: P06 常规行视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-general-visual-evidence
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# P06 常规行视觉证据包（T03）

**一句话结论**：常规页**零控件**——4 组 19 行全是只读文本行，状态徽标一律「未接线」。
因此外观包里的「控件清单 / 值 / Tab 顺序 / 焦点环 / 键盘」在本页**结构性不适用**：没有可
聚焦元素，就没有焦点环与键盘行为可查。这不是「证据不足」，是「该页没有交互面」。

Qoder 基线 PNG 存在；**Sage 侧真实截图、窗口几何、AX 节点数、320px 实测本包均未做**，
留给捕获步骤。本包不伪造任何读数。

每行状态一律 `pending-user-review`。本文**不含**任何 `verified`。

## 1. 条件与装置

### 读数层级声明（与外观包最大的不同）

| 层级 | 来源 | 本包覆盖 |
|---|---|---|
| A · 源码可证 | `settings-view.tsx` / `settings-observed.ts` / `styles.ts` | 结构、控件数、焦点面、断点规则 |
| B · 既有测试可证 | `desktop-settings-entries.spec.tsx`、`desktop-settings-view.spec.tsx` | 标题与文案、行渲染 |
| C · 需真实运行 | —— | 真实几何、焦点环 computed、AX 节点、320px 实测、截图 |

**本包只交 A 与 B。C 全部标「未测」，不写估算。**

### 装置

- 落点：`ObservedGroupsPane`（`settings-view.tsx:233`），general 分支 `settings-view.tsx:1322`。
  渲染面：`return <section className="settings-observed" aria-label={heading}>`（`:260`）。
- 打包窗口可达性：属 desktop bundle（`product/app/desktop/*`）→ 可达。本包未引任何
  legacy-only spec（`session-region` 等 12 个一律不用）。
- Qoder 基线：`assets/qoder-reference/screenshots/base-20261013/settings-general-mint-light-1270x919.png`，
  2540×1838（1270×919 @2）。与外观包同目录、同尺寸。
- Sage 侧截图：**未做**。建议捕获装置与外观包一致（真实窗口 1270×905@2、dSF=2、
  不用合成视口；320px 除外并声明 synthetic）。
- 窗口尺寸：本包未测。外观包实测上限 905（frame 32，随菜单栏/Dock 浮动 905–907），
  常规页应同；**未验证**。

### 结构证据来源（已可复核）

矩阵 `QDR.P06.settings.general.default` 的 `source.evidence` 引
`docs/research/qoder/batch15-capture.md`。该文件已随 `bfcad647` 入仓；QB15-01 在 `:13-15`，
含「任务与工具 13 行」的逐行表格与**观察值**（运行中发送方式=排队、提示建议=on、
产物文件默认打开位置=右侧工作区、耗时显示格式=整数秒、目标驱动执行=20 等）。

本包做过一次程序化比对：

- **任务与工具 13 行**：标签、顺序、说明与观察表**逐字一致（13/13）**。
- **通知 / 隐私 / 托盘 6 行**（QB15-01 用散文记录）：3 行一致，**3 行说明文字有差异**，见
  §1.1。

**general family 的 9 个键默认值取 `null` 与这些观察值不矛盾**：`null` 的语义是「Sage 没有
记录本地选择」，不是「Qoder 的观察值不可得」。Qoder 当时显示的值（排队 / on / off / 右侧
工作区…）是**参考产品的状态**，不是 Sage 的本地存储事实；本页也没有把那些值渲染成控件值。

### 1.1 说明文字与观察的三处差异（如实记录）

| 行 | QB15-01 原文 | `settings-observed.ts` | 性质 |
|---|---|---|---|
| `系统通知设置` | 「系统已关闭 **Qoder** 通知。打开系统设置后即可恢复提醒。」 | 「系统已关闭通知。打开系统设置后即可恢复提醒。」 | 品牌词被删除 |
| `数据共享模式` | 「…以便提供更好的服务。**更多信息可参考**」＋隐私政策按钮＋「。」 | 「…以便提供更好的服务。」 | 随附链接与按钮不存在，尾句被截断 |
| `显示菜单栏图标` | 「在 macOS 菜单栏显示 **Qoder**，可快速打开任务或退出应用。」 | 「在 macOS 菜单栏显示**应用图标**，可快速打开任务或退出应用。」 | 品牌词被替换为「应用图标」 |

这三处不改变结构，但**「描述逐字复刻」这个说法对它们不成立**。签收时若要按「verbatim」判，
需要 owner 判定这三处是否可接受。

## 2. 真实读数表（A / B 层）

| 项 | 读数 | 层级 |
|---|---|---|
| 控件 | **0 个可聚焦控件**。`extraRows` 未传，连那个 disabled 的「设置」按钮都不渲染（`settings-view.tsx:274-276`） | A |
| 行与组 | 4 组 19 行：任务与工具 13 / 通知 4 / 隐私 1 / 托盘与菜单栏 1（`settings-observed.ts:27-66`） | A |
| 每行状态徽标 | 一律 `未接线`（`settings-view.tsx:277`） | A |
| 页头标题 | `常规` | A/B |
| 页头文案（生产） | 三态，随 `GET /.sage/settings` 读取结果切换：读取中「设置项与说明来自产品观察记录。正在读取本机设置…」；成功「…本机设置已读取，保存尚未开放。」；失败「…本机设置读取不可用。」（`settings-view.tsx:256-259`） | A |
| 页头文案（无 controller，测试态） | 「设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。」 | A/B |
| Tab 顺序 | **结构上不适用**：本页零可聚焦元素，Tab 不落入 | A |
| 焦点环 | **结构上不适用**：无元素可聚焦 | A |
| 键盘 | **结构上不适用**：无交互元素，无键处理 | A |
| AX | 节点数与角色 **未测**（需真实窗口）。可陈述的真实层级（`settings-view.tsx:260-269`）：`section[aria-label="常规"]` 下**并列**两项——`header`（含 `h2`、`p`）与每个 `section.settings-observed-group[aria-label=<组名>]`（含 `h3`、`ul`、`li`）。组 section 与 `header` 平级；`h3` 与 `ul` 平级。`li` 自身无 role、无 aria-*；其子 `span.settings-row-tile` 带 `aria-hidden="true"`（`:269`） | A（结构）／C（读数） |
| 320px reflow | **未测，且是捕获的必测项**（§3.5 第 4 条）。结构依据：`@media (max-width: 700px)` 把 `.settings-observed-row` 压成两列，状态徽标换到整行（`styles.ts:614-616`）。同族 voice 页在该规则生效前实测 `scrollWidth=354`（`styles.ts:609-613` 注释） | A（规则）／C（读数） |
| 主题 / density | 消费同一点集：行距与内距走 `--sage-density-*`，颜色走 `--sage-muted` / `--sage-quaternary` / `--sage-surface`（`styles.ts:202-215`）。真实渲染 **未测** | A |

## 3. 逐行检查表（19 行 × 7 项）

19 行由同一模板渲染（`settings-view.tsx:268-278` 只有一个 map），**没有 per-row 结构变体**。
但两处不能说成「完全相同」，已按实测修正：
1. **每组有自己的图标**：任务与工具 `bolt`、通知 `chat`、隐私 `panel`、托盘与菜单栏 `monitor`
   （`settings-observed.ts:42/60/69/75`），行首 `span.settings-row-tile` 渲染它（`:269`）。图标不是文本。
2. **每组的首行没有上边框**：`styles.ts:209` 的 `li + li` 只给非首行加分隔线。

所以准确说法是：**per-row 差异只有文本；每组另有一个代表图标，组内首行无上边框。**
因此下表每行的 7 项读数相同；这不是偷懒，是本页的实际形状。

词汇：`结构` = 源码可证的结构事实（**不等于**视觉通过）；`不适用` = 结构性不存在；
`未测` = 需真实运行，本包未做。

| 行（Qoder 观察行） | 布局 | 主题 | density | 焦点 | 键盘 | 320px | 可访问性 | 状态 |
|---|---|---|---|---|---|---|---|---|
| 运行中发送方式 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（规则见 §2） | 未测（AX）；结构：li 无 aria | pending-user-review |
| 问答面板静默跳过 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 产物文件默认打开位置 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 提示建议 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 新消息保持在阅读起点 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 显示工具调用次数 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 默认展开工具调用 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 折叠回复过程 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 耗时显示格式 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 思考状态 Loader | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 思考状态文案 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 目标驱动执行 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 首页小游戏 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 轮次完成通知 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 权限请求通知 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 等待回答通知 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 系统通知设置 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 数据共享模式 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |
| 显示菜单栏图标 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测 | 未测；同上 | pending-user-review |

**「不适用」的口径**：这 19 行的焦点与键盘两项是**结构性不存在**（行内没有可聚焦元素），
不是「没查」。这不是证据不足，是该页没有交互面。**这是编排者的判断，不是 owner 的裁定。** 仓内唯一在册的 owner 裁定是 ADR-0379
D1/D2/D3 三项（叶行 required、hostIntegration 条件式 N/A、visualAcceptance 由 owner
逐行签字），其中没有「结构性不存在算满足该行」这一条。本包把它写成待裁事项：
**owner 已于 2026-10-21 裁定：接受。** 裁定落 [ADR-0385](../../../adr/ADR-0385.md)：
同时满足「DOM 中无可查对象」「包内写出源码依据」「同模板其他行一并说明」三条时，
记 `结构性不适用` 并**计入该项已覆盖**。本包三项均已满足，故焦点与键盘两项按第三态计入，
不是缺口，也不改写为 verified。

## 3.5 捕获规格（供捕获步骤执行）

模板：`apps/sage-shell/scripts/capture-voice-visual.mjs`（同装置、同读数形状）。改三处即
可：`PANE`、导航项、等待条件。

1. **`PANE`**：`section.settings-observed[aria-label="语音"]` → `section.settings-observed[aria-label="常规"]`。
2. **导航**：`button[aria-label="设置项 语音"]` → `button[aria-label="设置项 常规"]`（前置步骤不变：账号与设置 → 账号与设置页）。
3. **等待条件（必须，且不得用固定 sleep）**：等页头文案稳定为
   `设置项与说明来自产品观察记录。本机设置已读取，保存尚未开放。`。
   理由：本页文案是三态，随 `GET /.sage/settings` 切换；「正在读取…」是过渡态，拿它比对
   必然不一致。
4. **320px 必须单独测**。不接受「同规则、风险更低」的推论：
   - 那条 `@media (max-width: 700px)` 规则当初是为语音页写的，写的时候也没测过常规页；
   - 溢出不来自控件，来自固定宽度元素与 `white-space: nowrap`——常规行的状态徽标
     正是 `nowrap`（`styles.ts:215`）；
   - 语音页在规则生效前实测 `scrollWidth=354`（溢出 34px，真缺陷），所以「同规则」是必测的
     理由，不是豁免的理由。
   读数沿用模板的 `htmlScrollWidth` / `bodyScrollWidth` / 逐行 rect（本页行数应为 19）。
5. **行数断言**：`EXPECTED_ROWS` 改为 19（四组：13 / 4 / 1 / 1）。
6. **无控件断言（必须能红）**：模板里的输入/按钮段（「添加词汇」相关）整段删掉；本页断言
   `pane.querySelectorAll('input, select, button, textarea, [tabindex]').length === 0`。
   这条比截图更有价值：它把「零交互面」变成机器可判的事实。
   **阴性对照（必做）**：先在**语音页**上跑同一条断言，确认它**报出非零**而不是恒真。语音页实测有 **3 个**
   `input, select, button, textarea, [tabindex]` 匹配（添加词汇输入、添加按钮、修改快捷键按钮）；
   空草稿时「添加」按钮 disabled，但它仍命中选择器，所以计数是 3、不是 2。
   把期望写成 2 会造出假红，或诱导捕获者把真实读数 3 当成异常。一条永远为真的断言等于没有断言。

## 4. 边界与未证

1. **无 Sage 侧截图**。基线 PNG 在（2540×1838），Sage 侧一张都没有；`compare.mjs` 因此**跑不出读数**。
2. **无窗口几何**。宽度 1270 / 高度上限未测。
3. **无 AX 节点数与角色**。只有源码里的 ARIA 结构。
4. **320px 本包未测，但它是捕获的必测项**（见 §3.5 第 4 条）。规则在 `styles.ts:614-616`，
   本包不给读数、也不接受「同规则即安全」的推论。
5. **无焦点环 computed style 与键盘读数**——因为**没有可聚焦/可交互元素**。这一项是
   「不适用」，不是「未测」；请 owner 按不适用处理，不要当作缺口。
6. **观察记录已可复核，但「verbatim」不成立**：`docs/research/qoder/batch15-capture.md` 已随
   `bfcad647` 入仓（QB15-01 在 `:13-15`）。任务与工具 13 行逐字一致；另 3 行说明有差异，
   见 §1.1。签收若要按「描述逐字复刻」判，需 owner 裁定这 3 处。
7. **主题只覆盖浅色预期**。基线是 mint-light；深浅两主题的真实渲染未测。
8. **本页与 Qoder 页的结构对应关系未在此逐条复核**。19 行的标签与说明来自
   `settings-observed.ts` 的字面复刻；它与基线 PNG 的逐行对应需要人眼比对（捕获步骤做）。