---
title: B08 用量与账单核销——本地估算已交付，真实账单/发票/加购记 deviation，配额卡补模型设置入口
doc_type: other
module: sage-shell
topic: usage-billing
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B08 票面：「接入真实账单查询、发票申请端点与外链加购，落地回合额度耗尽专用恢复卡（用量/重置时间/加购入口）」。侦察确认诚实子集大部分已交付，真实缺口收窄为一处 UI 不一致 + 一组 provider 依赖项。

## Decision

**核销（已交付）**：

- 本地估算账单：`billing-store.ts` + `/.sage/billing` + 可编辑价目本（Q-L1 批准的本地推算，`estimated:true` 如实标记，绝不冒充厂商账单）。
- 用量页三态：plan quota `unavailable` 如实、tokens 读 `contextPressure` 真实投影、「账单与发票」卡具名缺口（第三方账单/发票/官网加购未接入，不显示占位金额或外链，Q-L2 决策不接外部支付页）。
- 额度耗尽识别：`QUOTA`/`ACCOUNT_QUOTA` → `kind:'quota'` 独立失败卡（label「配额耗尽」+ 说明 + 下一步指引）。

**deviation（产品决策阻塞，非工程缺口）**：

- 真实账单查询/发票申请端点：需要外部计费服务，Q-L1/Q-L2 明确不接第三方计费与支付——Sage 是 BYOK 桌面应用，没有自有账单后端。
- 外链加购：无真实购买 URL（额度属于模型服务商而非 Sage），虚构链接违反红线；诚实入口是应用内「模型设置」。
- 重置时间：provider 依赖、不可知——保持缺席，不猜。

**本批唯一代码改动**：失败卡「前往模型设置」按钮原只对 `MISSING_CREDENTIAL` 显示，但 quota/throttled/credential/license/model-unavailable 各 kind 的 nextStep 都指向模型设置——把条件改为 kind 集合判定（`MODEL_SETTINGS_FAILURE_KINDS`），MISSING_CREDENTIAL 经 `KIND_BY_CODE→credential` 自动覆盖无回归；network/timeout/filesystem/aborted/unknown 不显示（无模型设置救济）。

## Alternatives considered

- **虚构加购外链**：无真实店铺 URL，否决。
- **把 token 消耗写进 plan.remaining**：contracts.ts:2841-2845 明令禁止——token 数不是配额，填充即谎报。
- **显示重置时间**：provider 不可知，否决。
- **给所有失败 kind 都显示按钮**：network/filesystem 等无模型设置救济，否决——按 kind 白名单收窄。

## Consequences

- TODO-B08 核销：诚实子集已交付；provider 依赖四项记 deviation 并注明阻塞决策（Q-L1/Q-L2）。
- 所有模型服务类失败卡现在都有可执行入口，指引与动作一致。
- kickoff 确认卡状态机抽为 `use-quick-start.ts` hook（page.tsx 804→756 行）：Wave 144 census 要求 desktop/ 全部文件 <800 行，page.tsx 在 bfc07bf2 已越线，抽取是唯一合规出路；行为逐行等价（session 对象依赖保留，覆盖 composing+已有会话的边界）。
- 若未来接入真实计费 provider，deviation 四项按 provider 事实重估。
