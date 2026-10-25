---
title: P07 UI——协作工作面三视图接入真实 readout
doc_type: architecture
module: sage-shell
topic: collaboration-ui-p07
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# P07 UI：协作工作面三视图

- 读面：[P07 读面](2026-10-25-collaboration-readout-p07.md)
- 写路由：[P07 路由层](2026-10-25-collaboration-route-p07.md)
- 域与存储：[P07 样板](2026-10-25-collaboration-business-objects-p07.md)
- 源工作台：`vendor/sanbao-prototype/src/pages/CollaborationCollectionWorkbench.tsx`（只作样式与视图集参考，数据不取）

## Problem

前几轮交付了 P07 的域、存储、写路由与 readout，但 renderer 没有消费方。真机上看不到列表，也点不动任何操作。

本轮补齐 UI：list / detail / draft 三视图。

## Decision

### D1 · 数据只来自 readout，不取 Sanbao 的 `ITEMS` 常量

Sanbao 的 `CollaborationCollectionWorkbench` 有完整的 list/detail/draft 三视图，但它的数据是写死的 `ITEMS` 常量（4 个项目、4 个 Issue，文案自带「只来自本地示例」）。照抄它就是把 fixture 搬进 Sage——正是 `fixture-not-business` 要消除的东西。

本页只消费 `readoutCollaboration`，三视图的结构参考源工作台，数据零参考。

### D2 · 三种状态必须说三句不同的话

这是本页最重要的一条，对应前几轮反复出现的「缺件伪装成空态」：

| 状态 | 文案 | 含义 |
| --- | --- | --- |
| `readoutCollaboration === undefined` | 「协作数据尚未读取。」 | 还没发起读取 |
| `state: 'unavailable'` | 「协作存储不可用（collaboration-store-unavailable）」 | 存储读不出 |
| `state: 'read'` 且 0 行 | 「当前筛选下没有本地项目或 Issue。」 | 真的没有 |

三者可同时在一个页面上成立过，但任何时刻只有一句。把它们合并成一句，就是让用户相信「没有数据」而实际是「读不到」。

### D3 · receipt 不是列表

写成功后调 `onChanged()` 触发重读 `/.sage/state`，不拿 receipt 构造新行。

失败时留在 draft，保留用户输入，显示具名拒绝码（如 `invalid-transition`）。拒绝擦掉用户写的内容是第二类错误。

### D4 · id 由 UI 铸造，但不是身份

`project-${Date.now().toString(36)}`。域内要求 id 匹配 `[A-Za-z0-9][A-Za-z0-9._-]{0,63}` 且 store 拒绝重复。

这不违反「store 铸造 id」——知识库那条规则的目的是防止两个窗口声明同一个磁盘目录。项目/Issue 是本地对象、无磁盘归属，UI 铸造可接受；重复会被 store 的 `duplicate-id` 拒绝。

### D5 · 挂载点是一个新的一级入口

`Page` 类型加 `'协作'`，导航加一项，路由分支渲染 `<CollaborationPage>`。

没有挂到现有页面内部：项目/Issue 是独立工作面，塞进知识中心或工作区会让那个页面的职责变浑。

## Verification

### 组件测试 9 条

`apps/sage-shell/test/collaboration-page.spec.tsx`：

| 用例 | 断言要点 |
| --- | --- |
| read + 0 行 | 显示真实空态，且**不含**「不可用」 |
| unavailable | 显示具名不可用，且**不含**空态文案 |
| undefined | 第三种文案，且不含前两者 |
| 有数据 | 列表 + 每项目 Issue 计数 + 汇总行 |
| 筛选与搜索 | 状态筛选、关键词过滤、无匹配时真实空态 |
| 详情 | 项目详情含其 Issue、返回列表 |
| 选中项消失 | 说「已不在当前协作数据中」，不渲染空详情 |
| 空标题 | 提交按钮禁用，零 fetch |
| 提交被拒 | 显示具名码，**保留输入**，不触发重读 |

### 变异验证（两条，均红→绿）

| 变异 | 结果 |
| --- | --- |
| `unavailable` 分支渲染成空态文案 | `× renders the named unavailable and does NOT claim an empty list` — 1 failed / 8 passed |
| 写成功后不调 `onChanged`（receipt 当列表） | `× does not submit an empty title, and re-reads only after a committed write` — 1 failed / 8 passed |

两次都恢复后回到 9 passed。

### 全量与门禁

| 命令 | 结果 |
| --- | --- |
| `node scripts/test.mjs run` | 276 files passed；**2924 passed / 1 skipped / 2925** |
| `pnpm --dir apps/sage-shell typecheck` | exit 0 |
| `node scripts/gate.mjs --scope sage --mode quick` | **50/50**，objects 987/987 |

`desktop-client.spec.ts` 的两条 gold envelope 因新字段更新了期望——更新前先确认收到的值形状正确（`unavailable` + 具名 reason，无 `projects` 字段），不是无脑改期望。

## Consequences

- 真机现在可以：看项目/Issue 列表、筛选搜索、开详情、新建项目与 Issue。
- 矩阵未动，P07 仍 `unreviewed`。UI 有了但 VA 未签字、叶未建。
- 新入口 `协作` 在侧栏出现。

## 未决

1. **VA 未签字。** 需要 real-window 截图 + owner 逐项确认（ADR-0379 D3）。
2. **建叶未做。** 叶行进 vendor 源 catalog 涉及改 pin，仍是独立决定。
3. **迁移操作未接 UI。** 域与路由支持 `project-move` / `issue-move`，但页面上还没有状态切换控件。下一步可加，但要先确认「状态迁移是否该由用户直接操作」这个产品问题。
4. **样式类名未接设计系统。** 用了 `collaboration-*` 前缀的新类名，没有对应的 CSS。真机渲染前需要补样式，否则布局会退化为块级堆叠。
