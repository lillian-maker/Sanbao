---
title: QDR.P07 协作工作面视觉验收签字（owner，2026-10-26）
doc_type: workflow
module: sage-shell
topic: collaboration-p07-visual-acceptance
status: stable
created: 2026-10-26
updated: 2026-10-26
owner: self
source: human+ai
---

# QDR.P07 协作工作面视觉验收证据包

- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（`visualAcceptance` 由 owner 逐行签字，AI 只产出 pending-user-review 证据包）
- 机器读数：[2026-10-26-collaboration-va-readings.json](evidence/2026-10-26-collaboration-va-readings.json)
- 截图目录：`assets/sage-reference/screenshots/2026-10-26-collaboration-va/`
- 实现记录：[P07 UI](../architecture/2026-10-25-collaboration-ui-p07.md)

## 签字

**owner 于 2026-10-26 签字通过，四项确认全部成立。**

| 确认项 | owner 裁定 |
| --- | --- |
| 三种数据状态的说法与视觉 | 通过 |
| 列表行信息密度（标题 / 摘要 / 状态 chip / Issue 计数） | 通过 |
| 320px 单列降级 | 通过 |
| 本批是否接状态迁移控件 | 同意签字；迁移控件留待后续批次 |

### 签字的矩阵落点：一处必须说明的边界

签字成立，但**矩阵里没有一行可以承载它**。

`QDR.P07.scope.unexpanded` 是组级伞行，`applicability = unreviewed`，组内零叶。按 [ADR-0379](../../../adr/ADR-0379.md) D1：

- 伞行不承载自身 UI，核销只能由**组内叶状态**表达；
- 伞行不进 required 分母（`required = 148` 不变）。

所以本页记录的是 P07 这一批实现的视觉裁决，矩阵中该行保持 `pending`，blocker 写明等待建叶。

三条不会做的替代方案，逐条说明为什么不做：

| 做法 | 为什么不做 |
| --- | --- |
| 把伞行 `visualAcceptance` 直接置 `verified` | 违反 ADR-0379 D1：伞行不承载自身 UI，它没有可验收的界面 |
| 手改矩阵 JSON 加一行叶 | 矩阵是生成物，`gen-sage-sanbao-state-matrix.mjs` 钉死 `states.length === 206`，手改即判红 |
| 改生成器的 206 断言 | 那是改判据去迁就结果——本仓反复记录过的失败模式 |

## 截图清单

| 文件 | 场景 | 宽度 / 主题 |
| --- | --- | --- |
| `01-empty-state-1440-light.png` | 真实空态（store 可读，0 行） | 1440 / light |
| `02-draft-form-1440-light.png` | 新建项目表单 | 1440 / light |
| `03-list-real-data-1440-light.png` | 有真实数据的列表 | 1440 / light |
| `04-detail-1440-light.png` | 项目详情 | 1440 / light |
| `05-list-320-dark.png` | 320px 窄宽列表（视口首屏） | 320 / dark |
| `06-list-320-row-complete.png` | 320px 单行完整形态（补齐裁切缺口） | 320 / dark |
| `07-unavailable-state-1440-light.png` | 具名不可用态 | 1440 / light |

## 逐项检查记录

| 项 | 读数 | 状态 |
| --- | --- | --- |
| 布局 | 1440 下无重叠、无裁切、卡片四边框完整 | pass |
| 主题 | 1440 采样 `data-sage-theme-effective=light`；320 采样 dark | pass |
| density | 所有采样宽度 greedy comfortable | pass |
| 焦点 | 10 个可聚焦控件，全部带 `aria-label` | pass |
| 键盘 | Tab 序：筛选 5 → 搜索 → 新建项目 → 新建 Issue → 行 → 重置筛选 | pass |
| 320px reflow | 页面 `scrollWidth 278 === clientWidth 278`；文档 `320 === 320` | pass |
| 320px 单列 | `gridTemplateColumns: 252px`、`gridTemplateAreas: "title" "status" "summary" "meta"` | pass |
| 可访问性 | 行是 button + aria-label；状态消息 `role=status`；不可用 `role=alert` | pass |

## 三种数据状态的区分（本证据包的核心判据）

| 状态 | 文案 | 视觉 | 重置筛选 |
| --- | --- | --- | --- |
| 未读取（`undefined`） | 协作数据尚未读取。 | 中性虚线占位 `.collaboration-pending` | 不出现 |
| 不可用（`unavailable`） | 协作存储不可用（collaboration-store-unavailable） | 红色实线告警 `.collaboration-unavailable` + `role=alert` | 不出现 |
| 真实空（`read` + 0 行） | 当前筛选下没有本地项目或 Issue。 | 灰虚线空态卡片 | **出现** |

「重置筛选」只在有筛选可重置时出现。存储不可用时它既无效又误导——它暗示当前无结果与筛选有关，而实际是读不到。

## 采集过程中发现并修复的三个缺陷

这一节是本证据包最重要的部分：**视觉检查发现的不是样式瑕疵，是真实缺陷。**

| 缺陷 | 发现方式 | 修复 |
| --- | --- | --- |
| 不可用态与空态共用同一个虚线皮肤 | 视觉工具读截图，指出「卡片使用虚线边框，但承载的是不可用错误信息」 | 拆成 `.collaboration-unavailable`（红实线 + `role=alert`）与 `.collaboration-pending`（中性占位） |
| 同一消息重复渲染两次（卡片内 + 卡片下方） | 视觉工具逐字比对，指出文本出现 2 次 | 尾部汇总行只在 `read` 状态下渲染 |
| 存储不可用时仍显示「重置筛选」 | 视觉工具指出「重置筛选动作对存储不可用无效，可能误导」 | 该控件只在 `read` 或 detail 视图渲染 |

三条都有对应测试与变异验证（把不可用态改回空态皮肤 → `× renders the named unavailable and does NOT claim an empty list`，1 failed / 8 passed）。

## 一处必须如实记录的边界

320px 首屏截图（`05`）只露出列表行的标题，行其余内容被视口下边缘截断。这是**截图视口高度**问题而非布局溢出（页面 `scrollWidth 278 === clientWidth 278` 已证明无横向溢出）。

为了不让这条缺口含糊过去，补采了 `06-list-320-row-complete.png`（视口高度 900 + 滚动到行居中），视觉复核确认标题、状态 chip、摘要、meta 四者各占一行，卡片四边框完整。

## 采集方法

- 应用：`SAGE_TRIAL_MODE=1`，独立 `SAGE_ROOT`（`.../opencode/sage-va`），Electron + CDP `127.0.0.1:9222`。
- 截图：`Page.captureScreenshot`。
- 320px：`Emulation.setDeviceMetricsOverride({width:320,...})`。
- 数据：真实写入（新建「发布前页面核对」）后由 `/.sage/state` 重读；不可用态由把一个外 schema 的 JSON 写进 `collaboration/index.json` 触发。

**采集过程中踩到的一个禁令**：我曾用 `Page.reload` 尝试刷新，日志出现 `frame policy contaminated generation 1: unowned-top-navigation-started`。按既有交接笔记，`dsh-app://` 窗口不可 reload——它会毁掉 caller binding。之后改为重启 Electron，读数恢复正常。

这也促成一个真实修复：`navigate()` 原先不重读投影，切页会显示上一次的旧读数。已在 `page.tsx` 中加 `refreshNow()`。

## 请 owner 确认的事项

1. 三种数据状态的说法与视觉是否都合适（尤其「待展开」这类术语风格是否要改）。
2. 列表行的信息密度与层级是否符合预期（标题 / 摘要 / 状态 chip / Issue 计数）。
3. 320px 单列降级是否可接受。
4. 是否需要在此批就接状态迁移控件（`project-move` / `issue-move` 路由已支持，UI 未接）。

## 下一步（建叶）

要把这次签字记进矩阵，必须先建叶。建叶的实质是往 `vendor/sanbao-prototype/src/catalog-data.json` 加 state 行，并同步 ledger 与三处 PIN 摘要；而 AGENTS.md 规定该目录是 pin 的只读参照副本（upstream `github.com/zjgulai/sanbao_ui`）。

所以建叶需要 owner 决定走哪条路：改上游仓并提 PR，还是另立 Sage 侧叶台账。这一决定不在本次签字范围内。
