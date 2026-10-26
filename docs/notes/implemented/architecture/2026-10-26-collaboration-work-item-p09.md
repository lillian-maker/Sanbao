---
name: collaboration-work-item-p09
description: P09 我的工作业务对象的设计记录，涵盖种类即筛选、无处置入口、双形状回执与新建生产者。当需要理解工作项为何没有状态迁移或修改其读写链路时使用。
---

# P09 样板：我的工作（WorkItem）

- P07 先例：[Collaboration 真实业务对象](2026-10-25-collaboration-business-objects-p07.md)
- P08 先例：[P08 讨论对象全链路](../process/2026-10-26-p08-discussion-object-and-leaves.md)
- 源工作台：`vendor/sanbao-prototype/src/pages/CollaborationCollectionWorkbench.tsx`（`my-work` section）
- 视觉验收：[P09 视觉验收](../surface/2026-10-26-mywork-visual-acceptance.md)

## Problem

P07 与 P08 共用 `CollaborationCollectionWorkbench`，证明了「先业务对象、后叶行」这条路可复用。P09 是同一工作台里的第三个 section，复用度最高，因此作为第三条样板。

开工前必须先回答一个问题：**my-work 的「筛选」到底是什么维度。**

## Decision

### D1 · 筛选是「种类」，不是「状态」

源工作台的筛选定义：

```ts
'my-work': [
  { id: 'all', label: '全部' },
  { id: 'needs', label: '待处理' },
  { id: 'clarification', label: '澄清' },
  { id: 'updates', label: '动态' },
]
```

项目/Issue 那边是 `active`/`backlog`/`review`/`done`（工作状态），讨论那边是 `open`/`waiting`/`resolved`（进度状态）。my-work 这三项不是进度，是**事项的种类**。

因此域模型里没有 `WorkItem.status`，只有 `kind: 'needs' | 'clarification' | 'updates'`。

这条判断是可检验的：源工作台的条目另外带一个展示用 `status` 文案（「待处理」「需要澄清」「动态」），它恰好是 kind 的中文名，不是独立状态。把 kind 塞进状态词汇表，会让「待处理」和「进行中」并列——两者不是同一维度的词。

### D2 · 没有迁移图，因为源产品没有迁移

项目、Issue、讨论都有显式迁移图。工作项没有，这不是遗漏：

```ts
// my-work 没有状态迁移：源工作台的处置动作只产生日志式反馈，不改状态。
```

源码依据：

```ts
setFeedback(`已记录"${selected?.title ?? '当前工作项'}"的本地处置；没有更新真实任务。`);
```

处置只写一句反馈，不改任何状态、不动真实任务。若加迁移图，就等于发明「这条工作项从待处理变成了已完成」的语义——源产品明确否认它有这个能力。

因此路由层也没有 `work-item-move` kind。测试里有一条负向用例钉住这点。

### D3 · 回执分两个精确形状

`CollaborationWriteReceipt` 原本强制带 `status`。工作项没有 status，于是有两种写法：

| 写法 | 后果 |
| --- | --- |
| 把 kind 塞进 `status` | 「待处理/需要澄清/动态」进入前两族的状态词汇表 |
| 另立一个带 `workItemKind` 的形状 | 回执如实报告存储提交了什么 |

选后者：

```ts
export type CollaborationWriteReceipt =
  | { state: 'saved', entity: 'project' | 'issue' | 'discussion', status: ..., id, savedAt }
  | { state: 'saved', entity: 'work-item', workItemKind: ..., id, savedAt }
```

校验器 `isCollaborationWriteReceipt()` 按 `entity` 分派到两个精确键集。这样「回执报告存储提交的事实」这条不变量对三族都成立，而不需要让任何一族借用别人的词汇。

### D4 · 新建是 Sage 侧的生产者，沿用 P08 先例

源工作台对 my-work 的主动作是「记录本地处置」，没有新建。若照抄，Sage 的工作项列表永远为空——一个只能读不能写的对象不是业务对象。

P08 已确立这个先例（源讨论区也只有「调整本地讨论状态」，没有新建，而 Sage 侧实现了 `discussion-create`）。P09 沿用：`work-item-create` 让列表有真实生产者，读面由 `/.sage/state` 重读。

### D5 · 详情页明说没有处置入口

既然不能实现处置（D2），就不画一个按了不生效的按钮。详情页写一句实话：

> 本地工作项没有处置入口：源工作台的处置动作只产生日志式反馈，不改变状态。

### D6 · meta 是上下文行，必须可输入

源工作台每条 item 带 `meta`，形如「今天 · 设计评审」「本周 · 取证边界」。它出现在列表行，搜索也匹配它。

首版实现漏了表单输入，真机暴露：每条工作项的 meta 恒为空，列表行永远画「—」，而搜索那一维永远搜不到东西。补输入后才闭合。

## Verification

| 命令 | 结果 |
| --- | --- |
| `test.mjs run`（全量） | 276 files，**2962 passed / 1 skipped** |
| `gate --scope sage --mode quick` | **51/51**，objects 998/998 |
| 真机 | 新建返回 saved；列表 2 行真实数据；meta 行显示「今天 · 设计评审」；行 sw 740 = cw 740 |

## Consequences

- 三个 section 共享同一 store、同一 `/.sage/collaboration` 路由、同一读面结构。
- `required`/`integrated` 分母在 P09 建叶后由 153 变为 155。
- 详情页的「无处置入口」是一个明确的产品取舍，owner 已在视觉验收中确认。

## Alternatives considered

1. **把 kind 当 status**：省一个回执形状，但污染状态词汇表，且让「待处理」与「进行中」并列。否决。
2. **实现处置（写一条反馈日志）**：能做，但那需要先有「处置记录」这个域概念，而源产品只把它当一次性 UI 反馈。留给后续批次。
3. **不加新建，列表只读**：最省事，但对象没有生产者，`fixture-not-business` 的差距没被真正消除。否决。
