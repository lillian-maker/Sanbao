---
title: P08 讨论对象全链路与建叶——复用 P07 范式的第二条样板
doc_type: process
module: sanbao-integration
topic: p08-discussion-object-and-leaves
status: stable
created: 2026-10-26
updated: 2026-10-26
owner: self
source: human+ai
---

# P08 讨论对象全链路与建叶

- P07 样板：[P07 业务对象](../architecture/2026-10-25-collaboration-business-objects-p07.md)
- 建叶先例：[P07 建叶走上游 PR](2026-10-26-p07-leaf-expansion-upstream-pr.md)
- 上游 PR：[zjgulai/sanbao_ui#2](https://github.com/zjgulai/sanbao_ui/pull/2)
- 观察记录：[36 条零叶伞行的源产品观察结论](2026-10-25-zero-leaf-scope-source-observation.md)

## Problem

P07 验证了「先业务对象、后叶行」这条路走得通。P08（讨论与参与者）被选为第二条样板：它与 P07 共用 `CollaborationCollectionWorkbench`，域模型可直接扩展，是 36 条零叶组里成本最低的一条。

## Decision

### D1 · 讨论有自己的一套状态词汇，不借用项目族

| 族 | 状态 |
| --- | --- |
| Project / Issue | `backlog` / `active` / `review` / `done` |
| Discussion | `open` / `waiting` / `resolved` |

源工作台的 `FILTERS.discussions` 就是这三态。让讨论借用四态会让「已完成」这类词出现在讨论上——那不是源产品的语义。

迁移图同样是显式受限的：

```
open     → waiting | resolved
waiting  → open | resolved
resolved → open            （必须先回到 open，不能直接跳 waiting）
```

`resolved → waiting` 不在图里，非法迁移抛 `invalid-transition`。

### D2 · 参与者与消息是计数，不是名单或正文

源工作台的 meta 原文是「N 位本地参与者 · N 条消息」。域模型因此只有 `participantCount` 与 `messageCount` 两个有界整数，没有成员数组、没有消息正文。

理由：源产品里没有那些事实。加成员列表就等于发明一个讨论系统，而本批只做「可读的本地工作面」。

### D3 · 三态诚实规则在讨论区同样成立

讨论列表复用了 P07 的三态分离：

| 状态 | 文案 |
| --- | --- |
| `undefined` | 协作数据尚未读取。 |
| `unavailable` | 协作存储不可用（…） |
| `read` + 0 行 | 当前筛选下没有本地讨论。 |

三条各有测试与负向对照。

### D4 · 老索引缺 `discussions` 键读成空集合，不是损坏

P07 时期的 `collaboration/index.json` 没有 `discussions` 字段。读取时按「缺失即空集合」处理，不判 unavailable——那是一份更早的、可读的文档，不是坏数据。数组存在但格式不对仍然判红。

### D5 · 建叶另开分支与 PR，基于 P07

P08 的建叶依赖 P07 的 catalog 结构（209 条）。`feat/p08-discussion-leaves` 基于 `feat/p07-collaboration-leaves`，PR #2 的目标分支也是 P07 分支，合并顺序 P07 → P08。

不混进同一个 PR：两个组件的建叶应当能被独立评审。

## Verification

| 命令 | 结果 |
| --- | --- |
| `node scripts/test.mjs run` | 276 files，**2940 passed / 1 skipped**（P08 新增 18 条） |
| `gen-...-matrix.mjs --check` | PASS（211 rows；integrated 153） |
| `node scripts/gate.mjs --scope sage --mode quick` | **51/51**，objects 998/998 |
| 真机 | 创建讨论返回 `{state:'saved',entity:'discussion',status:'open'}`；切到讨论区显示 1 行真实数据；`scrollWidth 740 === clientWidth 740` |

读数变化：

| 项 | 之前 | 之后 |
| --- | --- | --- |
| rows | 209 | **211** |
| `required` | 151 | **153** |
| `integrated` | 151 | **153** |
| 组数 | 59 | 59（不变） |

## Consequences

- P08 两层都完成：Sage 侧全链路（域 → 存储 → 路由 → 读面 → UI），上游侧两个叶 + PR #2。
- `required` 分母 151 → 153。与之前任何一次描述都不能混用。
- 剩余零叶组 34 条。
- P08 伞行可按 P07 的先例派生 `ui` 维（组内两叶已 integrated），留下一批。

## 未决

1. **两个 PR 待合并。** #1（P07）与 #2（P08，基于 #1）。合并后 `upstream-sha` 会变，pin 需再对齐。
2. **P08 伞行 `ui` 未派生。**
3. **剩余 34 条零叶组**：28 条 `fixture-not-business`、2 条 `scope-undecided`、1 条 `correction-ui-missing`、1 条 `parameter-required`、2 条 `deferred-real-integration`。前置都是真实业务对象或范围裁定。
