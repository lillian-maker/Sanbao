---
title: 参数输入控件落地：封闭文法求值 + Blender 拖拽语义，尚未接入真实场景
doc_type: note
module: sage-shell
topic: parameter-field-semantics
status: implemented
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# 参数输入控件落地

- 日期：2026-11-08
- 决策依据：[ADR-0444](../../../adr/ADR-0444.md) D1–D9
- 来源：BUI 调研的三条可借鉴点中的第 1 条

## Problem

Sage 没有任何可编辑的数值控件（实测全仓 `type="number"` 命中 **0 处**）。Blender 的数字框交互（拖拽调值、Ctrl 吸附、可输入算式）解决的是真实问题，但它的实现在 BUI 里是 GPL 代码，不能采用。

所以要做的是：**采用交互语义，自己实现**。

## Decision

两个模块，纯函数与 UI 分开：

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `parameter-expression.ts` | 344 | 递归下降解析器，封闭文法 |
| `parameter-field.tsx` | 255 | 拖拽/吸附/键盘/无障碍 |
| `styles-lifecycle.ts`（增量） | +10 | 控件样式（`styles.ts` 已 798 行） |

### 表达式文法

算术 `+ - * / % ** ^`、括号、常量 `pi`/`e`/`tau`、一元函数 11 个、二元函数 3 个、比较 `< > <= >= == !=`、逻辑 `and`/`or`/`not`、条件 `a if c else b` 与 `a ? b : c`。

**不用 `eval`，不用 `new Function`。** 测试直接读源码断言三个标识符都不出现，并让 7 条 hostile 输入（`process.exit(1)`、`this.constructor.constructor(...)`、`require("fs")` 等）全部成为解析错误。

### 三态

`null`（未设置）/ 数值 / `disabled`。`null` 时 `aria-valuenow` 不写，读屏读到「未设置」而不是 0——与 ADR-0439 的「缺读数不等于零」同一条纪律。

## 实施中修掉的缺陷

### 1. 文法缺比较运算符（功能缺口）

第一版只做算术，于是 `10 if x > 5 else 20` 无法表达——而**一个没有比较的条件表达式没有用处**。发现后补了比较 + 逻辑三层（`logicalOr` → `logicalAnd` → `logicalNot` → `comparison` → `additive`）。

测试从 6 条增到 7 条，其中新增的 18 个比较/逻辑用例覆盖这条。

### 2. jsdom 没有 `setPointerCapture`（可移植性缺陷）

组件在 `pointerdown` 里直接调用 `element.setPointerCapture(...)`。jsdom 没有这个方法，于是**整个拖拽在测试与任何缺失该 API 的环境里抛错**——10 条交互用例全红。

修法是能力检测：存在才调用。指针捕获丢失不该等于拖拽丢失。

### 3. CSS 注释里的反引号提前闭合模板字符串

在 `styles-lifecycle.ts` 的模板字符串里写 `` `cursor: none` ``，反引号直接把字符串闭合了，TypeScript 报 `TS1005: ',' expected`。CSS 注释不是放 JS 插值的地方，去掉反引号即可。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 移植 BUI 的 C 实现 | 否决 | GPL-3.0-or-later |
| `eval` / `new Function` 求值 | 否决 | 每个参数框变成任意代码面 |
| 只做算术 | 否决 | 条件表达式失去意义（第一版如此，已补） |
| 「未设置」渲染成 0 | 否决 | 与 ADR-0439 自相矛盾 |
| 失败静默回退 | 否决 | 用户看不到自己输错 |
| 无条件调用 setPointerCapture | 否决 | jsdom 及部分环境无此 API，拖拽整体抛错 |

## Consequences

- 正面：Sage 第一次有可拖拽数值控件，15 条交互测试 + 7 条文法测试钉住行为。
- 正面：表达式不可达 JS 引擎，规则由源码断言守。
- 负面/代价：jsdom 能力缺失必须检测，否则测试与部分环境整体失效。
- 负面/代价：样式进 `styles-lifecycle.ts`（`styles.ts` 已 798 行）。
- **未决：尚未接入任何真实场景。** 原定的落点「用量预算阈值」需要先裁定持久化位置。我推荐新开 `/.sage/usage/thresholds` 而不是塞进 `DisplayPreferenceValues`——后者的契约注释写死是「display preference」，阈值是业务告警配置。
- 未决：因此这个控件目前是「可用的零件」，不是「已上线的能力」。这一点必须说清楚，不能当成功能已交付。

## 验证

- `npm run typecheck` → 0
- `npm run test` → **3074 passed / 1 skipped**（含本批 22 条：7 + 15）
- 文法用例含 27 条正常求值、13 条失败路径、7 条 hostile 输入
- 交互用例含拖拽/Shift/Esc/点击进编辑/算式提交/解析失败/吸附/clamp/方向键/Backspace 复位/Ctrl+滚轮/无障碍/禁用

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"文法补比较与逻辑层，条件表达式才可用。","constraints":["logicalOr→and→not→comparison→additive","条件两种写法都支持"]},
    {"id":"N2","text":"setPointerCapture 必须能力检测。","constraints":["jsdom 无此 API","缺失不得丢拖拽"]},
    {"id":"N3","text":"模板字符串内的 CSS 注释不得含反引号。","constraints":["反引号会闭合字符串"]},
    {"id":"N4","text":"控件尚未接入真实场景，报告时必须写明。","constraints":["不得当成已上线能力","阈值持久化位置待裁定"]}
  ]
}
```
