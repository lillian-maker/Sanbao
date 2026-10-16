---
title: P7-O2/O3/O4 拆票与重排（production 缺口取证）
doc_type: architecture
module: sage-shell
topic: p7-o2-o3-o4-split-and-resequence
status: stable
created: 2026-10-15
updated: 2026-10-15
owner: self
source: human+ai
---

# P7-O2/O3/O4 拆票与重排（production 缺口取证）

决策记录：[ADR-0354](../../../adr/ADR-0354.md)

## Problem

`docs/plans/2026-10-15-sage-p0-closure-execution-plan.md:139-141` 把 P7-O2/O3/O4 各自列为 Phase 1 的 **offline** 任务（已是三条独立条目）；tickets 文档把它们合在单一 P0-7 段下。「offline」标记暗示「补测试即可闭合」。2026-10-15 的磁盘取证推翻这一判断：三者都是 production 缺口，且三者在 `docs/adr/` 与 `docs/notes/` 零命中（违反 ADR-0015 的留痕要求）。

以下每条都带 `file:line` 与实测命令。

### P7-O2 · 具名 readiness 只有三态

生产代码（`apps/sage-shell/src/product/app/desktop/page.tsx:1155-1165`）：

```
  const submit = () => {
    if (!draft.trim() || busy || uncertain) return
    void onAction('send')
  }
  // P7-O2: named send readiness — the reason the send button is blocked, for honest UX.
  const sendBlocked: string | null =
    executing ? '执行中' :
    uncertain ? '结果未知' :
    !draft.trim() ? null :
    busy ? '正在处理' :
    null
```

发送按钮（`page.tsx:1183`）：

```
<button className="send-button" aria-label="发送任务" data-send-readiness={sendBlocked !== null ? sendBlocked : undefined} disabled={!draft.trim() || busy || uncertain} onClick={submit}>
```

两条缺口：

1. `disabled` 不消费 `executing`，也不消费 credential / policy / workspace readiness。票据要求的五态只落了 `executing` / `uncertain` / `busy` 三态，且 `executing` 只在 `data-send-readiness` 里出现，未进 `disabled`。
2. 断言零：`grep -rn "data-send-readiness" apps/sage-shell/test/` → exit 1。

### P7-O3 · 侧栏硬编码，chip 已接线但无断言

侧栏（`apps/sage-shell/src/product/app/desktop/page.tsx:972`）：

```
<button className="sidebar-row workspace-row" aria-label="工作区" onClick={() => navigate('工作区')}><span className="workspace-mark"><Icon name="folder" size={14} /></span><span>工作区待接入</span><Icon name="down" size={12} /></button>
```

`Sidebar` 的参数（`page.tsx:951`）是 `{ page, navigate, account, preferences }`，不含 workspace 数据。该行无条件显示「工作区待接入」。

composer chip（`page.tsx:1187-1188`）已接线：

```
<button onClick={() => navigate('工作区')}><Icon name="folder" size={13} />{workspaceTitle !== undefined ? workspaceTitle : '工作区待接入'} <Icon name="down" size={11} /></button>
<button aria-label="运行模式" onClick={() => navigate('运行模式')}><Icon name="monitor" size={13} />{runMode !== undefined ? runMode : '运行模式未知'}</button>
```

数据由 `page.tsx:1386-1398` 从 `workspaceSummaryOf(state)` 与 `state.monitor` 投影。

断言现状：三处 chip 标签绑定在 `test/` 零断言。`desktop-page.spec.tsx:377` 是 `getComputedStyle(...).display` 的 CSS 检查；`:708` / `:719` / `:732` 检的是 HomeContent 的 `.workspace-summary` 卡片。两者都不是 composer chip。

### P7-O4 · catalogDefault 是死链路

声明（`apps/sage-shell/src/product/app/desktop/page.tsx:1136` 与 `:1151`）：

```
  /** P7-O4: the default model name read at mount for the first-screen label. */
  readonly catalogDefault?: string
```

消费（`page.tsx:1178`）：

```
<ModelSelector controller={modelRoutesController} {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})} />
```

唯一 Composer 调用点（`page.tsx:1383-1400`）传入 `draft` / `busy` / `uncertain` / `executing` / `paused` / `contextUsage` / `workspaceRoot` / `workspaceTitle` / `runMode` / `onAction` / `modelRoutesController` —— **不含 `catalogDefault`**。

因此 `initialDefault` 永为 `undefined`。首屏分支（`apps/sage-shell/src/product/app/desktop/model-selector.tsx:75`）：

```
{read === null ? (initialDefault !== undefined ? `默认模型 · ${initialDefault}` : '默认模型') : read.kind === 'loading' ? '默认模型读取中…' : catalog === null ? '默认模型未知' : `默认模型 · ${selectionLabel(catalog)}`}
```

`read` 只在开菜单时被 `refresh()` 置位（`model-selector.tsx:50-56`），所以**首屏（开菜单前）**恒输出裸「默认模型」。三态在**打开菜单后可到达**——`refresh()` 先置 `loading`，再由 `controller.catalog()` 的结果落到 catalog 或 unknown 分支。缺口是「首屏不可达」，不是「永不可达」。

### 共同缺口 · 零留痕

`grep -rn "P7-O2\|P7-O3\|P7-O4" docs/adr/ docs/notes/` → exit 1（**本 Note 与 ADR-0354 落盘前**的读数；落盘后同一命令命中 40 行）。ADR-0015 要求非机械改动同批附 Note。

## Decision

### D1 · 拆为三张独立票

目标形态是每票独立成条，各带 Owner / 依赖 / Allowed files / Red / Green / 停止条件。**本次只落决策与 plan 的三条重排摘要**；tickets 的 P0-7 段拆成三张独立票是后续执行项。

### D2 · 三票都是 production 票

不得以补测试闭合。三票都必须改 `apps/sage-shell/src/product/app/desktop/` 下的 production 代码。

### D3 · 重排 P7-O3 → P7-O2 → P7-O4

理由见 ADR-0354 D3。O3 最局部可探路；O2 需接三类 readiness 状态源；O4 被产品语义阻塞。

### D4 · P7-O4 先裁产品语义

ADR-0340 D4 是「composer 选择器懒加载；no mount-time fetch」，而 P7-O4 要求首屏三态。二者冲突需显式裁定。候选方向：

1. 由既有 `state` 或 bootstrap 投影携带默认模型名（不新增挂载期请求）。
2. 首屏只显示裸文案，把三态降级为「开菜单后可得」。此时需批准放宽票据要求。
3. 若 model-config 投影已带 selection，直接消费它。

裁定前不得实现。

**2026-10-16 更新**：用户已裁定候选方向 1（既有 state/bootstrap 投影）。实测该投影不携带默认模型名，落地仍受阻——阻塞点从「缺裁定」变为「缺数据通路」。见 [ADR-0360](../../../adr/ADR-0360.md) 与 [Note](2026-10-16-p7-o4-data-source-gap.md)。

### D5 · 死代码不等价于完成

`catalogDefault` 这类「已声明、已消费、从未喂数据」的链路，在修正前登记 partial。

## Alternatives considered

- **保持合列**：否决。合列无法表达单票的 Red/Green/Owner 归属。
- **只落测试**：否决。三条缺口都不是断言缺失：O2 的 `disabled` 不消费 executing；O3 的侧栏是硬编码；O4 的 prop 无数据源。
- **先做 P7-O4**：否决。语义未定时会造出很快要推倒的临时方案。
- **删除 `catalogDefault` 未接线路径**：否决。它是完成 P7-O4 的最近路径。

## Consequences

- Phase 1 的票面从 plan 的三条 offline 条目（tickets 单段 P0-7）重定为三张 production 票；**tickets 的实际拆段与 lane/退出判据更新仍是待执行项**。
- P7-O4 阻塞在产品语义裁定上，不能与 O2/O3 并行收口。
- 三票各自需要一篇 Note；本篇只记录「拆票与重排」。
- 未做：未改 renderer 代码；未落三票实现；未裁定 P7-O4 数据源；未运行测试、typecheck、build 或 gate。
