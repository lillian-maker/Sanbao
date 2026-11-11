---
title: inbox provider 适配器切片——文件投递 provider 与 HTTP 阻断点
doc_type: architecture
module: sage-shell
topic: inbox-provider-adapter
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: human+ai
---

# Note · inbox provider 适配器切片（ADR-0468，ADR-0464 遗留收口）

## Problem

域 5d 的轮询器与消息账本已交付，但 provider 边界只有 unavailable stub。本批要求「接口 + 可用实现 + 凭据缺失路径」的设计切片。

## Decision

1. **关键发现**：`/.sage/credentials` 桥 write-only（ADR-0334）——describe 只答存在性，没有取值动作。飞书/企微 HTTP 适配器在当前架构下结构性不可达。
2. **`inbox-provider-file.ts`**：文件投递 provider，读 `$SAGE_ROOT/inbox/drop/<channelId>/*.json`；字段边界与 `message-record` 完全一致；目录缺席答空、畸形文件答 `inbox-drop-file-invalid`；按文件名排序保证确定性。
3. **不接默认轮询**：渠道记录无 `source` 字段；接默认会把所有渠道的 lastError 从 `inbox-provider-not-wired` 改为 `fetched:[]`，超出批准范围。provider 随 5 例 spec 交付待接线决策。
4. **凭据缺失路径不变**：poller 契约保证 `credentialsRef` 缺席/未配置时 provider 不被调用，secret 结构上不可达。

## Alternatives considered

- mock provider 假数据：违反不伪造红线，且污染 dedupe 账本。
- env 直读 secret：绕过凭据治理面。
- 立即接默认：改变渠道可观测语义，需契约变更先行。
- host 侧 `credentials/resolve`：方向正确但动 pin 的 vendor 边界，需单独批准。

## Consequences

- 文件投递是今天就能用的真实数据源（接线后）；平台 API 等 secret 解析缝决策。
- 遗留更新：渠道 `source` 字段契约 + provider 接线 + HTTP 适配器（阻断于 D3）。
