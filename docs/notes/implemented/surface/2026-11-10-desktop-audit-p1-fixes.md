---
title: macOS 桌面端状态机审计 · P1 修复（启动拒绝文案、「新任务」语义、原始错误码退出界面）
doc_type: architecture
module: sage-shell
topic: desktop-audit-p1
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# macOS 桌面端状态机审计 · P1 修复

- 对应 ADR：[ADR-0450](../../../adr/ADR-0450.md)
- 审计台账与证据在 `.scratch/desktop-audit/`（不入库）。本 Note 只记录决策与可复核的结论。

## Problem

对 dmg 安装后的 Sage.app 做全量状态机驱动实测（agent-desktop，60 个状态机 / 1320 格事件矩阵 / 253 张卡片截图）。P1 三条：

1. F-001：默认数据根已有正式版 policy 时，试用构建启动即弹原生错误框「sage shell: trial mode refused — foreign-policy-present」，点「好」退出。内部码直出、无处理路径、对话框 AX 不可读。根因 `apps/sage-shell/src/main/index.ts:157` 把 `prepared.reason` 原样抛出。
2. F-002：侧栏「新任务 ⌘N」在已有活动事项时渲染当前会话而不是任务输入；没有任何入口能开第二个任务。根因 `apps/sage-shell/src/product/app/desktop/page.tsx:457` 以 `session === undefined` 决定首页/会话，把「任务面」和「新任务」混为一谈。
3. F-003：原始错误码与开发者文案直出界面：会话错误卡 `MISSING_CREDENTIAL · llm-deepseek: no API key … export DEEPSEEK_API_KEY …`、用户消息上的 `EffectiveContext · sha256:…`、用量弹层「（usage-provider-unavailable）」、通知中心「（原因 notification-store-unavailable）」、用量页四处「（原因码 …）」。Figma 帧 83 规定错误码只出现在「帮助与诊断」。

## Decision

1. 启动拒绝改为面向用户的中文文案：说明原因（数据目录已有正式版策略 / 内测策略过期）、给出数据目录路径、给出处理方式（移走目录或设置 `SAGE_ROOT`）；原因码只作为末行参考并写入启动日志。fail-closed 行为不变。
2. `page.tsx` 新增单一状态 `composeNew`：侧栏「新任务」置真；任何打开既有会话的路径（lifecycle 页选中、搜索选中、自动化运行）置假；会话标识（`session.context.matterRef`）变化时置假。渲染 `session === undefined || composeNew ? HomeContent : SessionView`；快速开工条件放宽为 `activeContext inactive || composeNew`，发送按钮在 `composeNew` 时走快速开工链而不是向当前会话发送。
3. 错误码退出正文：会话错误卡删除 `turn-failure-raw` 行（具名标签 + 摘要 + 两个动作保留）；EffectiveContext 芯片改为「上下文来源 N 项（…）」；用量/通知/用量页的原因码从正文移到 `data-reason` 属性，正文保留「不据此断言…」的诚实表述。对应测试改为「正文不含原因码 + `data-reason` 存在」。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| F-001 试用构建自动退回独立数据根 | 否 | 改数据根语义，需 ADR-0371 系列重审；本轮只修反馈 |
| F-002 「新任务」时调用 `context/select` 取消活动事项 | 否 | 无取消选择路由；且会丢「进行中」的当前事项 |
| F-002 新增 Page 值「首页」 | 否 | 契约导航固定 11 项（ADR-0448），不增面 |
| F-003 整体迁入帮助与诊断面板 | 后续 | 本轮只做退出正文；诊断面板的原因码展示留 plan.md |

## Consequences

- 复验（重新打包、覆盖安装的 dmg，sha256 `4776c456…`）：F-001 对话框为中文可操作文案（`shots/fix-F001-dialog.png`）；F-002 有活动事项时点「新任务」出现首页建议卡、无会话（snapshot `s1smtbryl9fu13`）；F-003 会话与用量弹层正文无任何原始码（snapshot `s95kkt1lza3ca` / `srzi5no7mftg3`）。
- `pnpm exec tsc`：0 错；`test/product-app`：520 passed（5 条钉原因码正文的断言改为反向 + `data-reason`）；`trial-mode.spec.ts` 新增 2 条钉住拒绝文案。
- 复验用 dmg 构建自文案内联在 `main/index.ts` 的版本；提交版本因 `main/index.ts < 1680 行` 预算（paper-tiger Wave 146）把同一字符串移入 `main/trial-mode.ts#describeTrialRefusal`，字符串逐字相同并由单测钉住；未再次打包复验。
- 残留：F-001 对话框 AX snapshot 仍 TIMEOUT（pre-ready 模态框），登记为 P2；P2/P3 共 10 条见审计 plan.md。
- 本仓库首次拥有 dmg 安装包级的状态机台账与 `audit-check`；台账不入库，仅保留本 Note 与 ADR。
