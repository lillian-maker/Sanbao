---
title: Repo Wiki 的五个开关只改自己的 aria-pressed——补 CSS 与真实行为
doc_type: architecture
module: sage-shell
topic: repo-wiki-controls-inert
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# Repo Wiki 的五个开关只改自己的 aria-pressed

对应 ADR：[ADR-0397](../../../adr/ADR-0397.md)。上一批（读链记账）的决策记录在
[知识库写入只加一条路由](../architecture/2026-10-24-knowledge-base-write-route.md)。

## Problem

上一批把 13 条 `QDR.OBS02.*` 里的 7 条记成 verified，剩下 5 条的 blocker 全部指向
同一类缺陷：**开关只改自己的 `aria-pressed`，不改变任何被观察的东西**。

查证后发现比「开关没接」更根本的一层：

```
grep -c "repo-wiki" src/product/app/desktop/styles.ts   → 0
```

`repo-wiki-*` 这十一个 class **在唯一样式源里一条规则都没有**。`styles.ts` 是
`main.tsx:5` 导入的 `SAGE_DESKTOP_CSS`，它给 `knowledge-page`、`knowledge-bases`、
`knowledge-dialog` 都有规则，唯独 Repo Wiki 一条没有。

后果：观察里的「左侧目录栏 / 右侧配置栏」两栏布局从来没被布局过，只是两个堆叠的 div。
所以即使把 `layout` 开关接上，也不会有任何视觉变化——**没有 CSS 可切换**。

这一层决定了工作形状：样式是五行里四行的共同前置，先补样式再接行为。

## Decision

四条，见 ADR-0397。这里只记三处最容易被下一个人改回去的地方。

### 查询与筛选是一个交集，不是两个真相

`filter` 先筛，`query` 再筛同一个结果集。若两者各自决定「显示什么」，
同一次空结果会有两种解释。实测：已生成筛选 + 「示例」查询 → 都应该无结果，
此时必须报「没有匹配的 Repo Wiki 项目」，而不是筛选自己的「没有已生成的项目」。

三种空态必须分开，它们是三个不同的事实：

| 空态 | 短语 | 事实 |
|---|---|---|
| 查询无匹配 | `没有匹配的 Repo Wiki 项目。尝试调整搜索词或生成状态。` | 有项目，查询没命中 |
| 筛选无结果 | `没有${filter}的项目` | 有项目，筛选没命中 |
| 真的没有 | `还没有生成 Wiki 页面` / `还没有知识卡片` | 没有项目 |

第一条是观察原文，逐字照抄。

### 宽视图是移除配置列，不是给它加个属性

观察写的是「实际收起右侧生成配置，左侧阅读内容扩满主区，搜索与内容视角控件移至顶部；
顶栏改『打开侧边栏』」。

所以 `wide` 必须**卸载**配置列，并把 `data-wide` 写到布局容器上让 grid 变单列。
只改按钮的 `aria-pressed` 而配置列还在，读屏用户会被告知进了一个不存在的视图。

### 选中项目后，目录列是该项目的，不是目录表的

观察的 setup 页：左侧是**该项目的**未生成空态，不是项目清单。
所以 `selectedProject !== null` 时目录列换成空态，配置列标题带上项目名。

退出路径也是观察事实：「点顶部 Repo Wiki 返回全部/卡片默认页，**不保留此前列表选择**」。
因此切标签时 `wikiSelected` 与 `wikiLayout` 一起重置——这两个状态必须同生共死。

## Alternatives considered

**只补测试，不补 CSS。** 拒绝。jsdom 不做布局，测试无法证明两栏真的成了两栏。
但反过来，只补 CSS 不补测试也不行：`layout` 有没有到达 DOM 是测试能证明的，
而「到达 DOM」正是它之前缺的那一环。两者互补，都不是对方的替代。

**把 `layout` 做成真实表格。** 拒绝。观察明确写「没有表头，不作表格还原」。
列表视图是一行一个项目，不是 `<table>`。

**给宽视图加一个 CSS class 而保留 DOM。** 拒绝。见上：会向读屏软件声明一个不存在的视图。

**顺手把 `kbQuery`（知识库搜索）与知识库的卡片/列表开关也接上。** 推迟，不并入本批。
它们属同一族缺陷，但不在本批的 5 行射程内（属 `knowledge.empty` / `knowledge.entry`
之外的观察面）。同批扩容会让「这 5 行完成」与「那 2 个开关完成」混成一个提交。

## Consequences

### 正面

- 5 行的 blocker 从「开关是假的」变成具体残留：jsdom 不做布局、指标语义未核实、
  快捷键未核验。矩阵里能读出真实距离。
- Repo Wiki 第一次有了两栏几何。`styles.ts` 里 11 个 class 从 0 条规则变成 13 条。
- 顺带修掉一处与观察相反的文案（见下）。

### 顺带纠正的错

知识卡片视图的说明文字原本是：

```
Wiki 与知识卡片共同生成、共同更新；知识卡片导出到 .qoder/repowiki/knowledge。
```

而观察原文说「**联合生成说明不在此视图**，导出说明为 `.qoder/repowiki/knowledge`」。
前半句正是观察说不在的那句。改成只留导出路径。

这条错在上一批的 blocker 里被我写成了「section 只改文案」，方向错了——
它改的文案本身就是错的。**旧 blocker 已作废并改写。**

### 代价

- `styles.ts` 增 13 条规则。样式没有门禁保护，改坏了只有截图能发现。
  本批没有截图取证（需要真实窗口），所以视觉验收仍是 pending，不是 verified。
- `RepoWikiPane` 的 props 从 6 个增到 9 个。这是局部组件的内部接口，不是跨包契约。

### 未覆盖（登记，不是完成）

1. 5 行的 `hostIntegration` / `electronAcceptance` / `visualAcceptance` 全 pending，
   所以 `integrated` 仍 13。本批**没有把任何一行推到完成**。
2. **jsdom 不做布局**，所以「两栏真的成了两栏」和「列表视图真的横排」没有测试证明，
   只有 CSS 规则在。要证明它们需要真实窗口截图。
3. `kbQuery` 与知识库的卡片/列表开关仍惰性——同一族缺陷，不在本批射程。
4. `SitesPage` 的 `layout` 与 `query` 同样惰性，同样未处理。

### 一次未能解释的门禁波动

本批期间，`node scripts/gate.mjs --scope sage` 有一次报 `46/47`，随后连续 5 次报 `47/47`
（其中 3 次留下完整日志、2 次只记退出码）。**那次 46/47 的失败项没有抓到**——
第一次运行时没有保留日志，后续复现不出。

记录这一点而不是抹掉它：一次没抓到证据的红，不能当它没发生，也不能当它已知。
下次再出现，第一步是保留日志而不是重跑。
