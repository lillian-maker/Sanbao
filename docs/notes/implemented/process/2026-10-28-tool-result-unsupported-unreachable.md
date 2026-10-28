---
name: tool-result-unsupported-unreachable
description: M05 工具结果「未知类型」为何在生产路径上永远不可达——session-channel 把声明 type 写死为 text；含四种富类型同样不可达的发现与两种「已实现但不可达」形态。当复核工具结果类型、M05 或判断某分支能否真机取证时使用。
---

# 工具结果的 unsupported 分支不可达（2026-10-28）

- 受影响：`QDR.M05.result.unsupported`
- 决策：[ADR-0404](../../../adr/ADR-0404.md)（判 N/A）
- 代码：`session-channel.ts:1008-1017`、`tool-results.ts:131`

## 原 blocker 的归因不准

原 blocker 写：

> 模型不会主动产出未知类型，无稳定构造手段

**把原因归到了模型行为。** 真实原因在更上游，而且是代码事实。

## 决定性事实

`session-channel.ts` 是声明进入 `tool-results` 的唯一生产来源：

```ts
declarations: (streamBroken ? [] : fold.toolResults).map((entry) => ({
  resultId: entry.resultId,
  tool: entry.tool,
  title: entry.tool,
  at: entry.at === null ? '' : String(entry.at),
  type: 'text',          // ← 字面量，不是从 fold 读的
  text: entry.text,
})),
```

`type` 是字面量 `'text'`。后果：

| 分支 | 可达性 |
| --- | --- |
| `text` | ✓（唯一可达） |
| `key-values` | ✗ |
| `table` | ✗ |
| `link` | ✗ |
| `image` | ✗ |
| `unsupported` | ✗ |

**这与模型产出什么无关。** 无论模型给什么，到 tool-results 的声明都是 `type: 'text'`。

## 测试能过、真机走不到

`tool-results.spec.ts:61` 直接构造 `declaredType: 'webgl-scene'`，断言：

- `state: 'unsupported'`
- `declaredType` 正确传递
- **不近似渲染**（`'fields' in unsupported` 为 false）

测试是对的，判定逻辑也是对的。**但它在生产路径上没有输入。**

这印证了一条：**只跑单测会把这类分支全判绿。**

## 顺带发现：四种富类型同样不可达

`key-values` / `table` / `link` / `image` 也走不到。它们没有对应的矩阵叶，所以不影响
矩阵数字，但意味着**富类型工具结果的渲染是从未被真机走过的路径**。

若将来要做，前提是让 `session-channel` 从 fold 读真实 type——那是一件独立的功能变更，
不是本条叶的取证问题。

## 两种「已实现但不可达」的形态

本轮撞到两种，值得区分：

| 形态 | 例子 | 特征 | 怎么发现 |
| --- | --- | --- | --- |
| **端口未接线** | `O04.admin.rename`、artifact opaque 解析器 | 接口在，没人调 | 追调用链，发现 `undefined` 兜底 |
| **输入被写死** | 本条 | 接口在，输入永远只有一种 | 读到字面量赋值 |

共同点：**测试能过、代码有分支、真机永远走不到。**

判 N/A 之前必须先分辨是哪一种：

- 端口未接线 → 那是功能缺失，应该修（artifact 那条已按此处理）
- 输入被写死 → 若写死是设计（当前只支持 text），判 N/A 合理；若要接入，那是新功能

两者都不能用「模型不会这么干」当理由——那归因到了外部，掩盖了代码事实。

## 一个我自己的教训

这条我一开始接受了原 blocker 的说法（「模型不会主动产出」），差点据此判 N/A 却不查代码。

是「先核实再判」这一步救了它：读到 `type: 'text'` 那行才发现归因完全错了。
**判 N/A 的理由必须来自代码事实或实测，不能来自别人的 blocker 文本。**
