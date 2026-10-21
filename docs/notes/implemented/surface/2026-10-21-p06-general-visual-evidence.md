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

### 结构证据来源缺口（必须知道）

矩阵 `QDR.P06.settings.general.default` 的 `source.evidence` 引
`docs/research/qoder/batch15-capture.md`，**该文件不在仓内**（全仓搜索只命中 `settings-observed.ts`
与一个测试）。所以本页的**观察默认值不可复核**——这也是 general family 的 9 个键默认值取
`null`（「未记录本地选择」）而不是 `false` 的原因。基线 PNG 在，观察文字记录不在。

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
| AX | 节点数与角色 **未测**（需真实窗口）。可陈述的结构：`section[aria-label="常规"]` > `h2` > `section[aria-label=<组名>]` > `h3` > `ul` > `li`（无 role、无 aria-*） | A（结构）／C（读数） |
| 320px reflow | **未测**。结构依据：`@media (max-width: 700px)` 把 `.settings-observed-row` 压成两列，状态徽标换到整行（`styles.ts:614-616`）。同族 voice 页在该规则生效前实测 `scrollWidth=354`（`styles.ts:609-613` 注释），规则落地后未复测。常规页无控件，风险面更小，但**没有读数** | A（规则）／C（读数） |
| 主题 / density | 消费同一点集：行距与内距走 `--sage-density-*`，颜色走 `--sage-muted` / `--sage-quaternary` / `--sage-surface`（`styles.ts:202-215`）。真实渲染 **未测** | A |

## 3. 逐行检查表（19 行 × 7 项）

19 行由同一模板渲染，**没有 per-row 变体**：结构、样式、焦点面完全相同，差异只有文本。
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

## 4. 边界与未证

1. **无 Sage 侧截图**。基线 PNG 在（2540×1838），Sage 侧一张都没有；`compare.mjs` 因此**跑不出读数**。
2. **无窗口几何**。宽度 1270 / 高度上限未测。
3. **无 AX 节点数与角色**。只有源码里的 ARIA 结构。
4. **无 320px 实测**。只有 `@media (max-width: 700px)` 规则本身。
5. **无焦点环 computed style 与键盘读数**——因为**没有可聚焦/可交互元素**。这一项是
   「不适用」，不是「未测」；请 owner 按不适用处理，不要当作缺口。
6. **观察默认值不可复核**：`docs/research/qoder/batch15-capture.md` 不在仓内。
7. **主题只覆盖浅色预期**。基线是 mint-light；深浅两主题的真实渲染未测。
8. **本页与 Qoder 页的结构对应关系未在此逐条复核**。19 行的标签与说明来自
   `settings-observed.ts` 的字面复刻；它与基线 PNG 的逐行对应需要人眼比对（捕获步骤做）。