---
title: P06 模式配置行视觉证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: p06-mode-visual-evidence
status: review
created: 2026-10-21
updated: 2026-10-21
owner: self
source: ai
---

# P06 模式配置行视觉证据包（T03）

**一句话结论**：模式配置页**零控件**——2 组 12 行全是只读文本行，状态徽标一律「未接线」。
与常规页同形：焦点与键盘两项**结构性不适用**（行内没有可聚焦元素）。文案是**静态**的
（本页未接 settings controller），不随读取结果切换。

Qoder 基线 PNG 存在；**Sage 侧真实截图、窗口几何、AX 节点数、320px 实测本包均未做**，
留给捕获步骤。本包不伪造任何读数。

每行状态一律 `pending-user-review`。本文**不含**任何 `verified`。

## 1. 条件与装置

### 读数层级声明

| 层级 | 来源 | 本包覆盖 |
|---|---|---|
| A · 源码可证 | `settings-view.tsx` / `settings-observed.ts` / `styles.ts` | 结构、控件数、焦点面、断点规则 |
| B · 既有测试可证 | `desktop-settings-r17.spec.tsx` | **只有行渲染与分组**（`:88-95` 断言两组、12 行、「绑定主题」）。标题只被 `[aria-label="模式配置"]` 选择器间接钉住，未断言 `h2` 文本。**页头文案没有任何测试断言**（全仓 grep「设置项与说明来自产品观察记录」命中 0）。`desktop-settings-view.spec.tsx` 与模式页**无关**（「模式配置 / MODE_GROUPS / settings-observed-row」命中 0），不应列为本案 B 层来源。 |
| C · 需真实运行 | —— | 真实几何、焦点环 computed、AX 节点、320px 实测、截图 |

**本包只交 A 与 B。C 全部标「未测」。**

### 装置

- 落点：`ObservedGroupsPane`（`settings-view.tsx:233`），mode 分支 `settings-view.tsx:1326-1327`。
- 渲染面：`return <section className="settings-observed" aria-label={heading}>`（`:260`）。
- 打包窗口可达性：属 desktop bundle（`product/app/desktop/*`）→ 可达。本包未引任何
  legacy-only spec（`session-region` 等 12 个一律不用）。
- Qoder 基线：`assets/qoder-reference/screenshots/base-20261013/settings-mode-mint-light-1270x919.png`，
  2540×1838（1270×919 @2）。与外观、常规同目录同尺寸。
- Sage 侧截图：**未做**。捕获装置与常规页一致（真实窗口 1270×905@2、dSF=2、不用合成视口；
  320px 除外并声明 synthetic）。

### 结构证据来源（已可复核）

矩阵 `QDR.P06.settings.mode.default` 的 `source.evidence` 引
`docs/research/qoder/batch15-capture.md`（QB15-02）。该文件已随 `bfcad647` 入仓；QB15-02 在
`:43`，含 6 行 ×（编程 / 通用）的观察值表（绑定主题：森林 / 蜜蜂；运行位置入口：on / off；
其余四行均为编程 on、通用 off）。

本包做过一次程序化比对：**6 个标签与顺序逐字一致（6/6）**；说明文字 **5 行逐字一致，1 行有差异**：

| 行 | QB15-02 原文 | `settings-observed.ts` | 性质 |
|---|---|---|---|
| `运行位置入口` | 「控制 Local、Worktree、SSH 和分支选择是否展示。**编程默认展示，通用默认收起。**」 | 「控制 Local、Worktree、SSH 和分支选择是否展示。」 | 行为说明的第二句被删除 |

**「描述逐字复刻」这一说法对它不成立**，签收时需 owner 判定该处是否可接受。

另：QB15-02 的观察值是**参考产品状态**（森林 / 蜜蜂 / on / off），Sage 侧把这些行渲染成
`未接线` 的只读文本，没有渲染成控件值——这是有意的，不是遗漏。

### 一个形态特征（捕获时必须知道）

`MODE_GROUPS` 的「编程」与「通用」两组**共用同一个 `MODE_ROWS` 数组**
（`settings-observed.ts:79-82`）：6 个标签各出现两次，共 12 行。这是观察记录的形状
（QB15-02「编程／通用各六行，行名与说明一致」），不是渲染缺陷。捕获按行取 rect 时，
**不能按 label 唯一索引**——同一 label 有两行。

## 2. 真实读数表（A / B 层）

| 项 | 读数 | 层级 |
|---|---|---|
| 控件 | **0 个可聚焦控件**。`extraRows` 未传 → 那个 disabled 的「设置」按钮也不渲染（`settings-view.tsx:274-276`） | A |
| 行与组 | 2 组 12 行：「编程」6 + 「通用」6，两组共用同一组标签（`settings-observed.ts:70-82`） | A |
| 每行状态徽标 | 一律 `未接线`（`settings-view.tsx:277`） | A |
| 页头标题 | `模式配置` | A/B |
| 页头文案 | **静态**：「设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。」本页未接 settings controller，无三态 | A/B |
| Tab 顺序 | **结构上不适用**：本页零可聚焦元素 | A |
| 焦点环 | **结构上不适用**：无元素可聚焦 | A |
| 键盘 | **结构上不适用**：无交互元素 | A |
| AX | 节点数与角色 **未测**（需真实窗口）。真实层级（`settings-view.tsx:260-269`）：`section[aria-label="模式配置"]` 下**并列**两项——`header`（含 `h2`、`p`）与每个 `section.settings-observed-group[aria-label=<组名>]`（含 `h3`、`ul`、`li`）。组 section 与 `header` 平级；`h3` 与 `ul` 平级。`li` 自身无 role、无 aria-*；其子 `span.settings-row-tile` 带 `aria-hidden="true"`（`:269`） | A（结构）／C（读数） |
| 320px reflow | **未测，且是捕获的必测项**。结构依据：`@media (max-width: 700px)` 把 `.settings-observed-row` 压成两列、状态徽标换整行（`styles.ts:614-616`）。徽标是 `white-space: nowrap`（`styles.ts:215`），与语音页溢出同源 | A（规则）／C（读数） |
| 主题 / density | 消费同一点集：行距与内距走 `--sage-density-*`，颜色走 `--sage-muted` / `--sage-quaternary` / `--sage-surface`（`styles.ts:202-215`）。真实渲染 **未测** | A |

## 3. 逐行检查表（12 行 × 7 项）

12 行由同一模板渲染，**没有 per-row 变体**：结构、样式、焦点面完全相同，差异只有文本。
「编程」与「通用」两组内容相同，故下表两段读数一致。

词汇：`结构` = 源码可证的结构事实（**不等于**视觉通过）；`不适用` = 结构性不存在；
`未测` = 需真实运行，本包未做。

### 编程组

| 行 | 布局 | 主题 | density | 焦点 | 键盘 | 320px | 可访问性 | 状态 |
|---|---|---|---|---|---|---|---|---|
| 绑定主题 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测（AX）；结构：li 无 aria | pending-user-review |
| 运行位置入口 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 输入区运行环境标签 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 任务监控卡片环境信息 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 浏览器本地服务入口 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 任务文件变更卡片 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |

### 通用组

| 行 | 布局 | 主题 | density | 焦点 | 键盘 | 320px | 可访问性 | 状态 |
|---|---|---|---|---|---|---|---|---|
| 绑定主题 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 运行位置入口 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 输入区运行环境标签 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 任务监控卡片环境信息 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 浏览器本地服务入口 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |
| 任务文件变更卡片 | 结构 | 结构 | 结构 | 不适用 | 不适用 | 未测（必测） | 未测；同上 | pending-user-review |

**「不适用」的口径**：这 12 行的焦点与键盘两项是**结构性不存在**（行内没有可聚焦元素），
不是「没查」。这不是证据不足，是该页没有交互面。**这是编排者的判断，不是 owner 的裁定。** 仓内唯一在册的 owner 裁定是 ADR-0379
D1/D2/D3 三项（叶行 required、hostIntegration 条件式 N/A、visualAcceptance 由 owner
逐行签字），其中没有「结构性不存在算满足该行」这一条。本包把它写成待裁事项：
**owner 已于 2026-10-21 裁定：接受。** 裁定落 [ADR-0385](../../../adr/ADR-0385.md)：
同时满足「DOM 中无可查对象」「包内写出源码依据」「同模板其他行一并说明」三条时，
记 `结构性不适用` 并**计入该项已覆盖**。本包三项均已满足，故焦点与键盘两项按第三态计入，
不是缺口，也不改写为 verified。

## 4. 捕获规格（供捕获步骤执行）

模板：`apps/sage-shell/scripts/capture-voice-visual.mjs`。**共八处**（原先误写「改四处」，而清单本身就有六条；按模板源码逐点核对后补足为八处）：

1. **`PANE`**：`section.settings-observed[aria-label="语音"]` → `section.settings-observed[aria-label="模式配置"]`。
2. **导航**：`button[aria-label="设置项 语音"]` → `button[aria-label="设置项 模式配置"]`（前置步骤不变）。
3. **等待条件**：等页头文案等于静态注记
   `设置项与说明来自产品观察记录。本页只展示结构，不保存任何设置。`。不要用固定 sleep。
   本页无三态，条件比常规页简单。
4. **行数断言**：`EXPECTED_ROWS` 改为 12。
5. **无控件断言（必须能红）**：删掉模板里的输入/按钮段，改为断言
   `pane.querySelectorAll('input, select, button, textarea, [tabindex]').length === 0`。
   **阴性对照（必做）**：先在**语音页**上跑同一条断言，确认它**报出非零**而不是恒真。语音页实测有 **3 个**
   `input, select, button, textarea, [tabindex]` 匹配（添加词汇输入、添加按钮、修改快捷键按钮）；
   空草稿时「添加」按钮 disabled，但它仍命中选择器，所以计数是 3、不是 2。
   把期望写成 2 会造出假红，或诱导捕获者把真实读数 3 当成异常。一条永远为真的断言等于没有断言。
6. **320px 必测**：沿用模板的 `htmlScrollWidth` / `bodyScrollWidth` / 逐行 rect。
   逐行结果**按数组下标比对，不要按 label 索引**（同一 label 有两行）。
7. **`EXPECTED_GROUPS`**：模板的 `['通用','语音输入','实时语音','录音纪要']` 必须改为
   `['编程','通用']`。不改则组名断言必红。
8. **`pane-heading` 断言**：模板断言 `heading === '语音'`，模式页标题是 `模式配置`。
   不改则第一条断言就红。

## 5. 边界与未证

1. **无 Sage 侧截图**。基线 PNG 在（2540×1838），Sage 侧一张都没有；`compare.mjs` 跑不出读数。
2. **无窗口几何**。宽度 1270 / 高度上限未测。
3. **无 AX 节点数与角色**。只有源码里的 ARIA 结构。
4. **320px 本包未测，但是捕获必测项**（见 §4 第 6 条）。不接受「同规则即安全」的推论。
5. **焦点环与键盘是「不适用」，不是「未测」**——请 owner 按不适用处理。
6. **观察记录已可复核，但「verbatim」不成立**：`docs/research/qoder/batch15-capture.md` 已随
   `bfcad647` 入仓（QB15-02 在 `:43`）。6 个标签与顺序逐字一致；`运行位置入口` 的说明少了
   第二句（见 §1）。捕获仍应人眼比对基线 PNG，但结构对应已有文字依据。
7. **主题只覆盖浅色预期**。基线是 mint-light；深浅两主题的真实渲染未测。
8. **本页的保存面不存在**：矩阵 blocker 自述「save/persistence owner not yet assembled」。本包
   不涉及写路径，也不声明它存在。
9. **标签重复不是缺陷，是观察形状**：两组共用同一 `MODE_ROWS`（`settings-observed.ts:79-82`），
   6 个标签各出现两次。捕获脚本若按 label 唯一索引取行会出错（拿到第一组就停）；按数组下标取。
   这一点写在这里，是因为它不像 bug 那样会自己暴露——下一个写脚本的人只会看到「找到了 12 行，
   但 label 只有 6 个」。