---
title: composer 发送就绪——修 executing 缺口与五态窄化（P7-O2）
doc_type: architecture
module: product
topic: composer-send-readiness
status: stable
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

## Problem

ADR-0354 把 P7-O2 记为「composer 首用具名 readiness」，要求 `executing` / `unknown` / `credential` / `policy` / `workspace` 五态各带前置禁用与具名文案。

改动前实测四类事实：

1. **`executing` 有文案、无禁用**：`page.tsx:1188` 的 `disabled={!draft.trim() || busy || uncertain}` 不含 `executing`；而 `sendBlocked`（`:1160-1165`）已把 `executing` 映射成「执行中」写入 `data-send-readiness`。按钮可点，点击后 round-trip 到后端 `session-send-not-idle`（`session-prompt-dispatch.ts:46` 的 `isIdleFirstSend` 要求 `execution === 'idle'`）。
2. **`policy` 在 renderer 不可达**：`/.sage/*` 路由表无 policy 面；`DesktopRead`（`client.ts:4-28`）无 policy 槽；`grep -rn "policy" src/product/` 只命中一处注释。
3. **`credential` 有控制器但 composer 不读**：`createInstanceCredentialController()` 在 `page.tsx:1216` 构造，仅传给 `DesktopSettingsView`（`:1381`）。要在首屏显示凭据 readiness 就需新增挂载期读，与 ADR-0340 D4「composer 懒加载、无挂载期请求」冲突。
4. **`workspace` 已诚实表达**：`workspaceTitle` / `runMode` 经 P7-O3（ADR-0356）接入，未读出时 chip 显示具名 fallback。但该 fallback 不进入 `disabled`。

另有一层：`session.canSubmit`（`session.ts:505-507`）把 matter 的四维（`actionability` / `authorizationState` / `compatibilityOutcome` / `availabilityState`）压成**单个布尔**。`canSubmit === false` 时 renderer 说不出是哪一维失败。

## Decision

ADR-0359 确立四项决定：

- D1：本票只修 `executing`（`disabled` 补 `executing`，与 `submit` 的拒绝集对齐）。
- D2：另外四态窄化——`unknown` 已正确、`workspace` 已由 P7-O3 表达、`credential` 与 `policy` 登记为受阻。
- D3：`credential` / `policy` 若要做须单开票，前置工作是主进程侧投影。
- D4：不得用 `canSubmit` 布尔冒充具名 readiness。

用户的裁定为「只修 executing 那一条」。

## Implementation

### `apps/sage-shell/src/product/app/desktop/page.tsx`

1. `submit` 入口补 `executing`，使它与 `disabled` 的拒绝集一致：

```
if (!draft.trim() || busy || uncertain || executing) return
```

2. 发送按钮的 `disabled` 补 `executing`：

```
disabled={!draft.trim() || busy || uncertain || executing}
```

3. 两处注释更新：说明 `executing` 为何必须进 `disabled`（后端已恒定拒绝）、以及 `disabled` 现在与 `submit` 消费同一组条件。

未改 `sendBlocked` 的文案与优先级顺序。

### `apps/sage-shell/test/product-app/desktop-page.spec.tsx`

新增 describe `P7-O2 composer send readiness`，3 条：

1. `blocks the send and names the reason while a turn is executing`——用真实的 running-session fixture 驱动 `execution: 'executing'`，断言 `data-send-readiness === '执行中'` **且** `disabled === true`。
2. `leaves the send enabled with no named reason once the draft is real and no turn runs`——断言 `disabled === false` 且无 `data-send-readiness`。
3. `keeps the button disabled but claims no reason while the draft is empty`——空草稿禁用，但不借用具名 readiness。

## Key design correction

**断言的必需性**：`executing` 的**文案**在改动前就已存在（`data-send-readiness="执行中"`）。因此只断言属性文本的测试**对旧代码同样通过**——它对缺口完全不敏感。

必须断言 `disabled`，因为那才是缺口所在。第 1 条断言同时钉两半，正是为此。

**负向对照已执行**：把 `disabled` 还原成改动前形态（去掉 `|| executing`）后重跑，第 1 条判红于 `expect(send.disabled).toBe(true)`，其余 49 条仍绿。证明该断言能抓回旧 bug，不是恒真。

## 验证

```
pnpm --dir apps/sage-shell test desktop-page
→ Test Files  1 passed (1)
   Tests  50 passed (50)
```

```
pnpm --dir apps/sage-shell run typecheck   # tsc --noEmit
→ 无输出，退出 0
```

未运行：Electron 真机窗口验收。本票只改 renderer 的按钮禁用条件。

## Alternatives considered

取舍的完整理由见 [ADR-0359](../../../adr/ADR-0359.md)，此处只记结论：

- 实现全部五态：否决（`policy` 不可达；`credential` 与 ADR-0340 D4 冲突）。
- 用 `canSubmit === false` 作 `disabled`：否决（语义不同，且已在两处消费）。
- 在 composer 内自读 credential：否决（新增挂载期请求）。
- 只补断言不改 `disabled`：否决（缺口是行为）。

## Consequences

- 运行中的回合不再允许点击发送；按钮在后端拒绝之前即禁用。
- P7-O2 在票据层面**部分闭合**：`executing` 完成；`credential` / `policy` 受阻；`workspace` 记为已由 P7-O3 表达。
- `credential` / `policy` 若后续要做，前置工作是主进程侧投影，不是 composer 改动——票据里若写成「加个禁用条件」会严重低估工作量。
- `canSubmit` 仍折叠 matter 四维；「具名」交付需要 main 侧另做投影。
