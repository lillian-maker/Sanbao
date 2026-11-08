---
title: 空闲渲染门禁落地：把「空闲不吃 CPU」变成退出码，含两次仪器自证错误
doc_type: note
module: sage-shell
topic: idle-render-gate
status: implemented
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# 空闲渲染门禁落地

- 日期：2026-11-08
- 决策依据：[ADR-0443](../../../adr/ADR-0443.md) D1–D9
- 来源：BUI 调研的三条可借鉴点中的第 3 条（前两条见后续 Note）

## Problem

BUI 的空闲零 CPU 来自 damage rendering：没有脏矩形就不渲染。这条主张值得借鉴，但不能照抄（GPL-3.0-or-later），也不该只写成一句话。

Sage 的纪律是「不接受口头验收」。所以需要一条可复跑的门禁：**空闲时产品自己排了多少帧**。

## Decision

建了 `apps/sage-shell/test/support/idle-render-probe.mjs`（探针）与 `scripts/gates/sage-idle-render.mjs`（门禁），注册为 `sage-idle-render`，full-only。

探针连已有实例的 CDP，静置 60 秒，产出：

| 字段 | 性质 | 说明 |
| --- | --- | --- |
| `productFrames` | **阻塞判据** | 产品自己调用的 rAF 次数，≤ 2 |
| `productFrameStacks` | 诊断 | 前 5 个来源调用栈 |
| `styleDelta` / `layoutDelta` | 报告 | 样式重算 / 布局增量 |
| `taskDeltaMs` / `scriptDeltaMs` | 报告 | 主线程 / 脚本 CPU |

## 两次仪器自证错误（本 Note 的重点）

### 错误 1：自递归 rAF 量的是显示器

第一版这样计数：

```js
const tick = () => { frames += 1; requestAnimationFrame(tick) }
```

读数 **3600 帧 / 60 秒**——恰好 60fps。但同一份报告里 `styleDelta: 0`、`layoutDelta: 0`、CPU 仅 440ms（0.73%）。

**这个矛盾说明仪器在自证**：自递归 rAF 由规范驱动，无论页面做什么都以刷新率回调。我量的是显示器，不是产品。

修法：hook `requestAnimationFrame`，包装内调用记作产品发起，并记录调用栈。

### 错误 2：模板字符串嵌套导致的转义地狱

把多行页内脚本塞进模板字面量后，`split('\\n')` 到页内变成 `split('` + 真换行，抛 `SyntaxError: Invalid or unexpected token`。而我的错误处理只抛 `Uncaught`，看不到真因。

修法两步：
1. 页内脚本改成**函数序列化**（`(${fn.toString()})(${arg})`），函数源码自带引号，不经模板转义
2. 错误处理把 `exception.description` 带出来，而不是只报 `text`

## 修正后的读数与判据收窄

四轮实测（三轮带 hook，一轮零侵入只读计数器）：

| 轮次 | productFrames | styleDelta | layoutDelta | cpu |
| --- | ---: | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 | 4ms |
| 2 | 0 | 92 | 4 | 343ms |
| 3 | 0 | 85 | 14 | 201ms |
| 零侵入 | —（不 hook） | 122 | 25 | 197ms |

**关键结论**：`productFrames` 恒为 0，而样式与 CPU 波动明显。零侵入那轮同样波动，证明这不是 hook 副作用。

MutationObserver 定位到波动的形态：INPUT 属性 24 次、BUTTON 属性 16 次、文本 8 次、小型 childList。这些写入被浏览器合并成少量重算，**没有排帧**。

于是判据收窄为单一阻塞项 `productFrames`，`styleDelta`/`layoutDelta`/`taskDeltaMs` 降为报告项。原因写进代码注释：把波动量设成阈值，会让门禁在**正确的产品**上判红——与本门禁目的相反的失败。

## 反例验证

判据必须能说不。实测：

| 步骤 | 读数 |
| --- | --- |
| 注入 `setInterval(..., 16)` + 内部 rAF | **938 帧 / 15 秒**，判红，栈指向 `at <anonymous>:1:104`（注入点） |
| `clearInterval` 后复测 | **0 帧**，通过 |

## 实施中被门禁拦下的自身缺陷

门禁上线过程中，我自己的检查器被两条既有门禁各拦一次，都是真问题：

1. **`node-interpreter` 判红**：`sage-idle-render.mjs` 用了 `process.execPath` 起子进程。这在 pnpm 下是宿主 Electron，会「退出码 0 且无输出」（ADR-0040）。改用 `nodeCommand()` 的 `{ command, env }` 整对。
2. **`sage-gate-scope-selftest` 判红**：`gate-scope.test.mjs` 里有一份 allowlist 副本，新增检查要同步两处。这是既有的「一条事实两个家」形态，本次已同步。

另有一次**管道死锁**：`spawn` 用 pipe 但只在 await 端口时挂了监听、没人排空缓冲，Electron 输出填满 64KiB 后阻塞，检查挂了 900 秒。改用 `stdio: 'ignore'`——没人打印的启动日志不值一条挂死的命令。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 自递归 rAF 计数 | 否决 | 实测 3600 帧，量的是显示器 |
| styleDelta / CPU 也判红 | 否决 | 实测 0–122 波动而 frames 恒 0，会在正确产品上判红 |
| 阈值用基线 × 2 | 否决 | 基线可能是缺陷，会固化成合格线（P-46） |
| CPU < 0.5% 做目标 | 否决 | 依赖机器与负载，flaky；rAF 次数离散且机器无关 |
| 放进 quick 模式 | 否决 | 需 60 秒静置真实窗口（P-04） |
| 复用 legacy 的 live probe | 否决 | 不在 Sage allowlist，会污染 Sage 验收口径 |
| 只记录不判红 | 否决 | 记录了没人拦，等于把判据降级成注释 |

## Consequences

- 正面：「空闲不吃 CPU」变成退出码。当前实测 `productFrames=0`。
- 正面：判红点名调用栈，轮询落点直接定位。
- 正面：绝对上限不随负载漂移。
- 负面/代价：full 模式增加约 60–100 秒，仅推送前跑。
- 负面/代价：需要能起 Electron 的机器；无 GUI 会话的 CI 会判红（真实约束）。
- 未决：未纳入首帧时间（受机器影响大，且不属于空闲语义）。
- 未决：只有本机（Apple M2）读数，无跨机器基线。

## 验证

- `node scripts/gate.mjs --scope sage --mode quick` → **57/57**，摘要明确列出 `sage-idle-render` 属未覆盖的 full-only 项
- 门禁本体实跑 → `passed: true`，`productFrames=0（60s 窗口）`，style=40 layout=3 cpu=136ms
- 反例 → 938 帧判红并点名栈；清理后 0 帧通过
- `node scripts/gates/node-interpreter.mjs` 自测 → 9/9
- `node --test scripts/gate-scope.test.mjs scripts/gates/ci-workflow.test.mjs` → 38/38

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"探针用 hook requestAnimationFrame 归属产品帧，禁止自递归计数。","constraints":["自递归测出 3600 帧=显示器刷新率","须保留来源调用栈"]},
    {"id":"N2","text":"页内脚本用函数序列化而非模板字符串嵌套。","constraints":["模板嵌套导致 split 转义错误","错误须带 exception.description"]},
    {"id":"N3","text":"判据收窄为 productFrames 单一阻塞项，样式与 CPU 降为报告。","constraints":["实测波动 0-122 而 frames 恒 0","零侵入复测同样出现"]},
    {"id":"N4","text":"检查器子进程走 nodeCommand()，stdio 用 ignore。","constraints":["process.execPath 在 pnpm 下是 Electron（ADR-0040）","pipe 未排空会 64KiB 死锁"]},
    {"id":"N5","text":"新增门禁需同步 gate.mjs 与 gate-scope.test.mjs 两份 allowlist。","constraints":["既有形态，两处都要改"]}
  ]
}
```
