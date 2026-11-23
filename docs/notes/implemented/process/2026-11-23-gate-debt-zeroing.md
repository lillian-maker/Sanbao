---
name: gate-debt-zeroing
description: 门禁归零波次：session-view.tsx 与 main/index.ts 纸老虎行数压降、AutomationPage 脏表单取消用例对齐真实丢弃确认流、check-note-facts fixture 对齐 packages/ 退役事实、ADR-0535/0536/0537 机器可读决策块 schema 修复。
---

# 门禁归零波次（2026-11-23）

- 关联：[ADR-0429](../../../adr/ADR-0429.md) D69（index.ts 行数合同与 satellites 溢出惯例）、[ADR-0296](../../../adr/ADR-0296.md)/[ADR-0347](../../../adr/ADR-0347.md)（turn 收口闭合证据）、[ADR-0423](../../../adr/ADR-0423.md)（readSendState 不可用状态转发）、[ADR-0535](../../../adr/ADR-0535.md)–[ADR-0537](../../../adr/ADR-0537.md)（本波次修复其决策块 schema）

## Problem

`pnpm run gate`（quick）暴露四类存量红，均与 A09 运行时徽标无关、在干净 HEAD 上同样复现：

| 违例 | 读数 |
| --- | --- |
| `paper-tiger-census` | `session-view.tsx` 800 行、`main/index.ts` 1684 行，超 split<800 / split<1680 线 |
| `desktop-page.spec.tsx` AutomationPage | 「取消」在脏表单上实际先弹丢弃确认框，用例仍按直接关闭断言 |
| `check-note-facts.test.mjs` | fixture 写 `composed.packages = 1`，`packages/` 退役后真实值为 0 |
| `adr-agent-records` | ADR-0535 决策块 JSON 非法（constraints 串后多一个 `]`）；ADR-0536/0537 `constraints` 为字符串而非数组 |

`main/index.ts` 行数问题不能靠删空行凑数：`session-turn-close-reads` 的持久化终态证明（`readPersistedTurnEnd`）含 route-authority 钉死的源码事实（`host.bridgeCall('session/durable-end'`、跨 Session 守卫字面量），整体外移会让 `mainIndexText` 拼接面（index.ts + main-session-satellites.ts）丢事实判红。

## Decision

- `session-view.tsx`：合并两处同元素相邻 JSX spread props（`matterRef`/`workspaceRoot` 成对出现两次），800→798 行，语义不变。
- `main/index.ts`：仅把 `readPersistedTurnEnd`（22 行）下沉为 `main-session-satellites.ts` 的 `createSessionPersistedTurnEndRead(host, readSessionId)` 导出工厂（+31 行含注释），index.ts 1684→1663 行。`readSessionId`、`readSendState`、`readDurablePage` 逐字保留在 index.ts——ADR-0423 门禁用 `const readDurablePage =` 作 `readSendState` 代码块的切片终点，外移会把 955 行处的 `status.state !== 'read'` 卷进被检块判红。卫星文件本就在 `mainIndexText` 拼接内，被钉字面量（`host.bridgeCall('session/durable-end'`、`sessionId === undefined || sessionId !== request.sessionId`）随函数体一起留在受检面内，门禁零改动。
- `desktop-page.spec.tsx`：取消脏表单改为先点「确认放弃自动化修改」再断言关闭，与产品真实行为一致。
- `check-note-facts.test.mjs`：fixture `composed.packages` 1→0，对齐 `computeComposedPackages()` 当前真值。
- ADR-0535/0536/0537：`constraints` 字符串改为单元素数组，修复 0535 两处游离 `]`；`decisions.json` 用 `adr-agent-records.mjs --write` canonical 重生成（537 篇 / 416 决策块 / 2075 条）。

## Alternatives considered

- **两读函数整体外移到新模块 + 门禁 concat 加文件**：`readDurablePage` 反正必须留在 index.ts（切片终点），拆两半收益减半且要动门禁基线，否决。
- **修改门禁判据跟随代码**：事实没有变弱，只是换了文件；把字面量保住在拼接面内是零成本方案，改判据是负资产。
- **index.ts 删注释/空行凑 −6**：治标不治本，下个提交又会顶线；satellites 溢出是 ADR-0429 D69 已批准的惯例。

## Consequences

- `paper-tiger-census` 94/94、`sage-route-authority` 69/69、`adr-agent-records` PASS、`check-note-facts` 6/6 全绿。
- 新 spec `session-turn-close-reads.spec.ts`（5 例）钉住工厂的四分支语义；编写过程揪出并修复一处转写笔误（`typeof answer !== 'object'` 应为 `===`），正是该 spec 拦下的真实回归。
- `pnpm run gate` 预期 60/61：唯一红项 `sage-shell-quality` 的 `host-entry.spec.ts` ×2 为 Electron 43.3.0 / Node 24.18.1 pin 环境预存失败（已在干净 HEAD `76d4ba2c` stash 复现同样 2 红），`domain-e2e`/`watch-source` 各 1 例为高负载下 fs 时序抖动（隔离重跑即过）。
