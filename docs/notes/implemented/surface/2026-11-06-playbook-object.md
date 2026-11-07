---
title: Playbook 落地（B6）：引用型编排对象，运行只记「已开始」
doc_type: note
module: sage-shell
topic: playbook-orchestration-object
status: implemented
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# Playbook 落地（B6）

- 日期：2026-11-06
- 决策依据：[ADR-0441](../../../adr/ADR-0441.md) D1–D8
- 计划：[执行计划](../../../plans/2026-11-06-figma-final-implementation-plan.md) B6
- 前序：[B6/B7 骨架 Note](2026-11-06-figma-final-b6-b7-orchestration-breakpoints.md)（当时 B6-2/3/4 记为「未做（无领域）」）

## Problem

B6 首轮只交了帧 21 的说明页，B6-2/3/4 记为无领域。要真做，先得确认有没有可复用的东西。取证结果：

| 候选 | 实际形状 | 能否承载 Playbook |
| --- | --- | --- |
| `automations/schedules.json` | `AutomationScheduleRecord { scheduleId, cronExpr, expiresInDays, status, createdAt }` | **否**。只有调度元数据，没有内容字段；指令塞进去会被静默丢弃 |
| 「WakerFlow 编排」模板 | 生成一段 Markdown 填进草稿 | 否。是文本，不是对象 |

所以必须新建领域。约束是别造第二事实家。

## Decision

### 1. Playbook 只拥有名字、步骤、来源

`PlaybookStep { ordinal, instruction, expertRef }`。不复制事项标题、专家详情、交付结论——那些各有 owner。`ordinal` 落盘，因为排序是作者的决定，数组位置是存储实现细节。

### 2. 运行只记「已开始」

`PlaybookRunRecord { runRef, playbookRef, playbookName, stepCount, startedAt }`——**没有完成状态、没有结果字段**。产品没有多专家执行运行时，`started` 是诚实终态；加 `status: 'completed'` 就是声称一件没发生的事。

### 3. 与 cron 调度明确分开

不写进 `schedules.json`（它承载 cron 且无内容字段），也不自动把 Playbook 变定时任务——帧 59 是「立即运行」，不是「每小时运行」。两者是不同的决定。

### 4. 两文件存储，各有上限

`playbooks/playbooks.json`（≤256）与 `playbooks/runs.json`（≤512）分开。有界运行历史不能截断 Playbook 清单。

### 5. 写路由如实登记

路由 `/.sage/playbook`，`POST`，`{action: 'save' | 'run'}`。走 session-core precheck 准入，再由自己的 store 写入——与 `/.sage/draft/prepare-confirm` 同形态。路由 authority 门禁要求它 `classification: protected-effect` / `policyProfile: prepare-only` / `currentAuthority: violation + prepare-only-bypass`。这是**事实登记**：它确实还不是完整派发链。

### 6. UI 两处入口，都对缺失诚实

- 帧 22：编排视图「存为 Playbook」——无 store 时按钮禁用并写明「Playbook 存储不可用，因此不能保存」，不是死按钮。
- 帧 59：自动化页「运行内容 › Playbook」——无清单时写「还没有保存过 Playbook：先到编排视图「存为 Playbook」」，不给空下拉。

帧 21 的顶栏「编排」入口也在本轮补上（此前 `page === '编排视图'` 只有渲染分支，没有任何导航入口）。

## 实施中修掉的真实缺陷

1. **类型重复定义。** `PlaybookRecord` 在 `appservice/contracts.ts` 与 `product/app/desktop/client.ts` 各定义一次，product-boundary 门禁以「duplicate exported type」判红。修法是 renderer 侧改名 `DesktopPlaybook` 并写明理由——同名两处就是一条事实两个家。
2. **`main/index.ts` 越界。** 内联 12 行接线把它推到 1690，越过 paper-tiger Wave 146 的 1680 上限。抽成 `main-playbook-wiring.ts` 后回到 1677，**未抬上限**。
3. **`{}` 被答成 `playbook-not-found`。** 空 ref 是请求形状错误，不是「找不到」。修产品逻辑：非字符串或空串一律 `invalid-playbook-run`。
4. **路由矩阵计数。** 68→69 路径、`EXPECTED_ROUTES`、`protected-effect` 47→48、bypass 4→5、两处测试钉住值全部同步。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 复用 `schedules.json` | 否决 | 无内容字段，指令被静默丢弃 |
| WakerFlow 模板当 Playbook | 否决 | 是文本不是对象 |
| 复制事项/专家快照 | 否决 | 第二事实家，随后必然漂移 |
| `run` 返回 `completed` | 否决 | 无运行时，声称完成是造假 |
| 运行即写 cron | 否决 | 帧 59 是立即运行 |
| 运行记录与 Playbook 同文件 | 否决 | 有界历史会截断清单 |
| 内联接线 + 抬上限 | 否决 | P-46：把判据失效伪装成合法值 |

## Consequences

- 正面：帧 22 → 59 全链路可跑，真机验证通过。
- 正面：不复制跨域事实，因此不会随事项或专家变更漂移。
- 正面：`started` 诚实；将来接上执行运行时只需加字段。
- 负面/代价：路由与门禁登记值增长；bypass 4→5 是事实增长而非放宽。
- 未决：编排视图仍不画泳道；没有多专家并行运行时。
- 未决：Playbook 不能定时，只能立即运行一次。
- 未决：运行记录没有执行结果——因为没有任何东西执行步骤。

## 验证

- `npm run typecheck` 0；`npm run build` 0
- `npm run test` **2946 passed / 1 skipped**（含新增 `playbook-store.spec.ts` 7 条）
- `npm run test:electron` **47 passed / 1 skipped**
- `pnpm run gate` **57/57**
- 真机（CDP）：`POST /.sage/playbook` save → 200 + `state: saved`；`/.sage/state` 读到 1 条
- 真机（CDP）：run → 200 + `state: started` + `stepCount: 2`；`playbookRuns` 1→2
- 真机（UI）：编排视图填名+步骤点保存 → 「已保存」+ 列表 2 条；自动化页选中 → 运行 → 「已启动一次运行，并记入运行记录。」
- 真机（UI）：未知 ref → `{state: 'refused', code: 'playbook-not-found'}`

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"Playbook 与运行记录分两文件，各有条数上限。","constraints":["playbooks 256","runs 512","历史不截断清单"]},
    {"id":"N2","text":"运行记录不含完成状态；未知 ref 与空 ref 分别答 not-found 与 invalid。","constraints":["字段集固定五项","空/非字符串为 invalid-playbook-run"]},
    {"id":"N3","text":"renderer 类型改名 DesktopPlaybook，避免与 service 契约同名双定义。","constraints":["product-boundary 的 duplicate exported type 判据必须过"]},
    {"id":"N4","text":"main 接线外移为 main-playbook-wiring.ts，index.ts 保持 1677 < 1680。","constraints":["不抬 paper-tiger 上限"]},
    {"id":"N5","text":"路由登记为 protected-effect + prepare-only-bypass violation，并同步全套计数。","constraints":["EXPECTED_ROUTES 69","protected-effect 48","bypass 5"]},
    {"id":"N6","text":"帧 21 顶栏「编排」入口补上，session-view 保持 < 800 行。","constraints":["抽 session-header-actions.tsx","不提上限"]}
  ]
}
```
