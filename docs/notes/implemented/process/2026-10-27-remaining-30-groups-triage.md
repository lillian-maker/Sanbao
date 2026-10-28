---
name: remaining-30-groups-triage
description: 剩余 30 条零叶伞行的四档分流，涵盖源侧工作台覆盖与 Sage 侧契约字段两个维度的实测结果。当决定下一批建叶顺序或复核零叶工作量时使用。
---

# 剩余 30 条零叶分流（2026-10-27）

- 前序分流：[32 条零叶分流](2026-10-26-zero-leaf-triage-and-deferral.md)（B 档已全部处理）
- 当前矩阵：[tracked 矩阵](../../../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 上游证据：`vendor/sanbao-prototype/src/pages/`（32 个工作台）、`src/catalog-data.json`

## 分档方法

两个维度，都来自实测，不来自印象：

| 维度 | 怎么测 |
| --- | --- |
| **源侧** | 工作台是否在 `stateId: 'QDR.<组>.'` 里引用该组 |
| **Sage 侧** | 是否存在契约字段（`contracts.ts`）与路由（`route-authority-matrix.json`） |

为什么不用「catalog 的 sourceKind」：那 30 条**全部**写着 `static-only`，一个都没指向 `src/pages/`——照它分档会把 30 条全判成「无源」，与事实不符（实测 26 条有工作台）。

**这是 catalog 的证据等级，不是「源侧没有实现」。** 本次分档靠直接读工作台，不靠这个字段。

## 分档结果

### A 档 · 18 条（源有工作台 + Sage 有契约字段）

可直接建叶核销，不需要先补能力。

```
P10  P12  P15  P17  O03  O07  O13  O14
S05  S06  S07  S09  S11  S13
M03  M05  A05  A06
```

抽查过的对应关系：

| 组 | 源工作台 | Sage 事实来源 |
| --- | --- | --- |
| S05 | ExecutionLifecycleWorkbench | `modelQueue` |
| S06 | ExecutionLifecycleWorkbench | `turnProcess` |
| S07 | ExecutionLifecycleWorkbench | `pending` / `queue` + 两条路由 |
| S09 | SessionInteractionWorkbench | `sideChats` |
| S13 | SessionResilienceWorkbench | `artifact-preview` |
| M03 | ToolResultWorkbench | `terminal` + `/.sage/session/terminal-read` |
| M05 | ToolResultWorkbench | `toolResults`（走会话流折叠，**无独立路由**） |
| A05 | ArtifactWorkspaceWorkbench | `artifact-version`（session-view） |

M05 值得单独说：它有事实来源，但载体是会话流的 fold，不是独立路由。判它 A 档是因为「能核销」，不是因为它有一比一的路由。

### B 档 · 8 条（源有工作台，Sage 缺契约）

```
A03  A04  M04  O05  O06  O10  O11  P11
```

要建叶必须先补 Sage 侧能力。典型缺口：

| 组 | 缺什么 |
| --- | --- |
| O05 | 文件夹访问权限（无 `folder-access`） |
| O06 | SSH 连接与认证（无 `ssh`） |
| O11 | Mermaid 全屏与链接预览 |
| P11 | Runtime 配置与环境创建 |

### C 档 · 3 条（源无工作台，Sage 有实现）

```
O09  S03  S04
```

源侧 32 个工作台里没有对应引用，但 Sage 侧有真实实现（`deep-link`、`sessionApprovals`、`sessionPlanMode` + `sessionPlanModeSwitch`）。

**这三条最容易被误判为「没做」**——实际上做了一半：事实在，源侧没登记。建叶前要先补源观察，否则叶没有 trigger / exit 可写。

### D 档 · 1 条（两边都缺）

```
P05  应用插件页面与插件设置页
```

源侧无工作台引用，Sage 侧无 `plugin-settings` 契约字段。

## 工作量判断

| 档 | 条数 | 建叶前要做什么 |
| --- | --- | --- |
| A | 18 | 只差流程（上游 PR + 矩阵 + 真机） |
| B | 8 | 先补能力，再建叶 |
| C | 3 | 先补源观察，再建叶 |
| D | 1 | 先补两边 |

**A 档 18 条是主要可推进面。** 按 B 档的节奏（S12 五叶、O04 四叶各一天），18 条约需 3–4 轮。

## Consequences

1. **不必再猜哪组有源。** 此前对「30 组只有静态锚点」的判断是错的，现在有逐组实测。
2. **C 档揭示一种遗漏模式**：Sage 已实现但源侧没登记。今后建叶前应先查这一档，而不是先查「有没有做」。
3. **catalog 的 `sourceKind` 不足以判断工作量**。它记录的是证据等级，不是实现状态——这条要在下次分档时继续说，否则会再次误判。
