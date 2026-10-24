---
title: P06 十一条模型行补判 hostIntegration——按 ADR-0379 D2 逐行判定
doc_type: architecture
module: sage-shell
topic: p06-models-host-integration-ruling
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# 十一条模型行补判 hostIntegration

对应决策：[ADR-0379](../../../adr/ADR-0379.md) D2（条件句；逐行判定，不得按组继承）。

## Problem

`QDR.P06.settings.models.*` 11 行在今天之前 `hostIntegration = pending`，且**没有任何
证据或裁定**填过它。这 11 行是 ADR-0381 讨论的对象，但那份 ADR 只裁了 service 维与
路由 authority，一次都没提 hostIntegration。

于是出现一个说不清的状态：11 行的 `applicationService` 现在是 verified、
`electronAcceptance` 是 verified，却因为一个从没被看过的维度而停在 pending。

## 判据（ADR-0379 D2 的四条门槛，逐条核）

一句前提：**前件为真 = 该状态在正常交付路径上触发 Host/capability 调用。**

### 1. 该行的 routeRefs 全部是 identity-exempt 的 main-owned 本地投影？

11 行的 routeRefs 只有两条 path，都是 device-local：

| 路由 | classification | providers | persistence |
| --- | --- | --- | --- |
| `POST /.sage/model-config` | protected-effect（ADR-0381 具名 family） | `modelRoutes` | 写 `llm-pi-ai` 用户层设置文档 |
| `POST /.sage/credentials` | 同上 | `credentials` | 写密封的实例凭证文档 |

两条都终止在 main-owned 端口，`main/model-config.ts` 与 `main/instance-credential.ts`
在身份为空时零 bridge 调用直接拒绝。**这不是 host 路径，是设备本地设置在 main 里的读写。**

### 2. 该状态有没有其它 Host/capability 路径？

逐个检查这 11 行的 `source.trigger` 与 `source.exit`：切换供应商、展开模型清单、
切 API 类型、录入 endpoint、放弃草稿、切换默认模型。**没有任何一条触发器会去调
Host 会话、artifact、matter 或 capability。**

唯一可能引起误判的是 `testConnection`（模型页有「测试连接」）。它确实会向外部供应商
发请求——但那是 main-owned 端口的 outbound probe，走的不是 Host/capability 适配层，
且**它的结果只回填本行的 `test` 字段**，不产生 Host 回合。这 11 行里也没有一行的定义性
行为是「测试连接成功」（那是另一批行的内容）。

### 3. 逐行成立，还是按组继承？

逐行核过。这 11 行的差异在 UI 形状（entry / default / add.default / provider.open /
add.deepseek / deepseek.models.open / deepseek.type.open / discard.open /
add.openai-compatible / openai-compatible.api-type.open / add.anthropic-compatible），
不涉及数据来源差异——它们读写的都是同一对 device-local 路由。

**但按 ADR-0283「不得按组继承」的字面要求，每行仍写自己的 rationale**，指名该行
自己的触发器为什么不触达 Host（见矩阵）。

### 4. N/A 不等于免检，且不抬高 integrated

按 ADR-0379 D5，N/A 维在带 tracked `notApplicableDecisionRef` 与非空
`notApplicableRationale` 时才计入完成公式。本批照做，且不因此产生任何 `integrated`：
这 11 行的 `visualAcceptance` 仍是 pending。

## Decision

11 行的 `hostIntegration` 由 `pending` 改为 `not-applicable`，
`notApplicableDecisionRef` 指向 [ADR-0379](../../../adr/ADR-0379.md)，
`notApplicableRationale` 逐行不同。

## Alternatives considered

**留 pending 不动。** 拒绝。pending 的含义是「还没做完」，而这 11 行需要的不是
做完，是判定。留着一个从没被看过的维度，会让后来者以为这里有活要干。

**按 ADR-0381 顺带判掉。** 拒绝。ADR-0381 是 service 维与 authority 的裁决，
拿它给另一个维度背书，是让一份决策替两件事说话。

**判成 verified。** 拒绝。前件为假时没有「验证通过」这种形态，只有 N/A。

## Consequences

### 正面

- 11 行从「差三维」变成「差一维（VA）」，pending 的含义恢复准确。
- `hostIntegration` N/A 从 32 增到 43。

### 代价

- 这 11 行仍未 `integrated`：VA 要 owner 签字，见
  [采集规格](../surface/2026-10-24-p06-models-va-capture-spec.md)。

### 未覆盖

1. `testConnection` 的 outbound probe 是否该单独成维，本 Note 不判。
2. 其余 `QDR.P06.settings.*` 行（general / shortcuts / voice / task-monitor 等）
   的 hostIntegration 仍未判——本批只做 models 这一族。
