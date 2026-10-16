---
title: 侧栏工作区行接入真实绑定——实施记录（P7-O3）
doc_type: architecture
module: product
topic: sidebar-workspace-binding
status: stable
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

## Problem

`apps/sage-shell/src/product/app/desktop/page.tsx` 的侧栏工作区行显示硬编码字面量。

读数（改动前）：

1. `Sidebar` 参数（`:951`）为 `{ page, navigate, account, preferences }`，不含 workspace 数据。
2. `:972` 无条件渲染 `<span>工作区待接入</span>`。
3. composer chip（`:1187`）同一事实已接线：`workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'`。
4. 绑定真源是 `workspaceSummaryOf(state)`（`:847`）。
5. 该函数在改动前有**两个**调用点：`:1323`（chip 用）与 `:1334`（首页卡片用）。

证据缺口：三处标签在 `test/` 零断言。既有断言覆盖 `.workspace-summary` 卡片文本与 `.sidebar-row` 的 CSS display，均不覆盖侧栏行文本。

## Decision

ADR-0356 确立四项决定：

- D1：在桌面根求值一次 `boundWorkspace = workspaceSummaryOf(state)`；侧栏行、chip、首页卡片全部消费该值。
- D2：`Sidebar` 新增可选 `workspaceTitle?: string`；未传即「未读出」。
- D3：断言必须双向（已读出显示真 title 且不含 fallback；未读出反之）。
- D4：一致性断言的能力边界如实登记。

## Implementation

改动落在两个文件。

### `apps/sage-shell/src/product/app/desktop/page.tsx`

1. `Sidebar` 签名新增可选 `workspaceTitle?: string`。
2. `:972` 改为 `{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'}`。
3. 桌面根新增单次求值：

```
const boundWorkspace = workspaceSummaryOf(state)
const boundWorkspaceTitle = boundWorkspace.bound ? boundWorkspace.title : undefined
```

4. `Sidebar` 调用点用条件展开传参：`{...(boundWorkspaceTitle === undefined ? {} : { workspaceTitle: boundWorkspaceTitle })}`。
5. 首页卡片的 `workspaceSummaryOf(state)` 调用改为消费 `boundWorkspace`——`workspaceSummaryOf` 的调用点由两处收敛为一处。

### `apps/sage-shell/test/product-app/desktop-page.spec.tsx`

新增 3 条断言：

1. `P7-O3: the sidebar workspace row shows the real title when the binding is read`。用 `boundRead` fixture，断言 `textContent` 含 `一号工作区` 且**不含** `工作区待接入`。
2. `P7-O3: the sidebar workspace row keeps the honest fallback when the binding is not read`。用 `ready` fixture，断言相反方向。
3. `P7-O3: the sidebar row and the home card agree on the same binding (one home, not two reads)`。同一 fixture 下断言 `.sidebar-row.workspace-row` 与 `.workspace-summary` 都含 `一号工作区`。

## Key design correction

**双向断言的必需性**：只断言「未读出时显示 fallback」的测试对旧硬编码实现**同样通过**——旧代码无条件渲染的字面量与新的「未读出」fallback 是同一个字符串 `工作区待接入`，该断言无法区分「诚实的 fallback」与「仍然写死」。必须同时钉住「已读出时显示真 title」（对旧代码必然失败，因为旧代码永不显示 `一号工作区`），两条方向相反的断言才构成证据。

**取证副作用（2026-10-16 修正）**：本 Note 与 ADR-0356 早期版本把上述理由写反了（称「显示真 title 的测试对旧字面量同样通过」）。该表述不由前提导出：真 title 为 `一号工作区`、旧字面量为 `工作区待接入`，故 `toContain('一号工作区')` 对旧代码必然失败。已订正。

**第 3 条断言的边界**：它钉的是「两个消费者消费同一绑定事实」。它**不能**发现「同一纯函数被调用两次」——同输入必同输出，该形态恒真。它能发现的是消费者改换来源（例如改读 bootstrap 投影）导致的分叉。实施时不得把这条断言宣称为「单一读出点的守卫」；单读出点由代码形态（D1 的一次求值）保证。

## 验证

读数以命令输出为准。

```
pnpm --dir apps/sage-shell test run test/product-app/desktop-page.spec.tsx
→ Test Files  14 passed (14)
   Tests  139 passed | 1 skipped (140)
```

`pnpm --dir apps/sage-shell run typecheck`（`tsc --noEmit`）无输出，退出 0。

未运行：Electron 真机窗口验收。本票只改 renderer 文本绑定，未触发 `window open` 路径。

## Alternatives considered

取舍的完整理由见 [ADR-0356](../../../adr/ADR-0356.md)，此处只记结论：

- 把 `workspaceTitle` 设为必填：否决（与「未读出」状态冲突）。
- 各消费者各自读投影：否决（分叉不可被发现）。
- 只补测试不改 production：否决（缺口是行为）。

## Consequences

- 侧栏行与 composer chip 对同一绑定给出一致文本。
- `workspaceSummaryOf` 的调用点由两处收敛为一处。
- 后续更换绑定真源只需改一处。
- 第 3 条断言的边界已登记，避免后续被当作过度承诺引用。
