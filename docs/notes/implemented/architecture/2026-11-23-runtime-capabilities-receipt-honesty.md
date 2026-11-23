---
title: runtime-capabilities-update 回执诚实性修复（写后误报 unavailable）
doc_type: architecture
module: app-service
topic: knowledge-write-receipt-validation
status: implemented
created: 2026-11-23
updated: 2026-11-23
owner: self
source: ai
---

## Problem

PM15 后的 dev 模式 CDP 走查（`tmp/probes/a09-cdp-walkthrough.mjs`）发现：设置页「安全」面板的能力开关每次切换都提示「安全与基座策略更新未生效：服务暂时不可用」，但 `/.sage/state` 的 `runtimeCapabilities` 槽位显示写入**实际已提交**。裸 POST `/.sage/knowledge/bases {kind:'runtime-capabilities-update'}` 复现：HTTP 200 `{code:'knowledge-store-unavailable', stage:'local-system'}`，而 `preferences/runtime-capabilities.json` 已更新。

根因：`isKnowledgeBaseSavedReceipt`（`src/main/app-service-verdicts.ts`）的 baseId 词表只承认 `kb-<uuid>` 与 `ext-declaration`。写侧联合的真实回执词表还包括 `runtime-capabilities`、`PAIR:<6位配对码>`（`mobilePairingAction:'mint'`）与 `v<n>`（`artifact-restore-version`）。`admitLocalSystemWrite` 的 `validatesWriteValue` 拒绝这些合法回执 → kernel 在写已落盘后坍缩为 `unavailable` → 路由误报失败。受影响面：全部 runtime-capabilities 开关、沙盒档位、手机配对签发/撤销、artifact 版本回滚——自 `0efa0a71`（方案 2，ADR-0528）引入 remint 写路径起即存在，UI 侧从未见过成功回执。

## Decision

把 `isKnowledgeBaseSavedReceipt` 的 baseId 判定扩为写侧联合的完整词表：`kb-[0-9a-f-]{36}`、`ext-declaration`、`runtime-capabilities`、`PAIR:[0-9]{6}`、`v[0-9]+`。回执仍是封闭集，不放宽为任意字符串。

## Alternatives considered

- **改写侧 baseId 为 `kb-` 形态**：拒绝。`PAIR:<code>` 被设置页消费（`startsWith('PAIR:')` 取配对码展示），`runtime-capabilities`/`v<n>` 是真实实体引用，伪造 kb-id 是说谎回执。
- **删除 `validatesWriteValue`**：拒绝。封闭回执校验是 kernel 防伪造的既有纪律，只缺词表条目。

## Consequences

- 已验证：`test/knowledge-bases-routes.spec.ts` 新增回归例（commits AND reports saved）转绿，22/22；相关套件 51/51；typecheck/build 通过。
- 已验证：CDP 复测——开关往返 `已关闭/已允许侧栏受控沙盒浏览器。` 提示与 `checked`/`slot` 一致，裸 POST 回 `{state:'saved', baseId:'runtime-capabilities'}`。
- 遗留：53 位专家 preset 在本 dev 运行时全部 `preset-failed-to-activate`（`/.sage/state` 实测），UI 四态标记如实呈现「预设未启用」；preset 激活失败的根因不在本票射程，另行立项。
