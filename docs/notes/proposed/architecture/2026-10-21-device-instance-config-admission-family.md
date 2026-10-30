---
title: device-instance-config admission family——model-config / credentials 从 bypass 记账升为具名 protected-effect 家族（ADR-0381 accepted）
doc_type: architecture
module: appservice
topic: device-instance-config-admission-family
status: stable
created: 2026-10-21
updated: 2026-10-24
owner: self
source: human+ai
---

# device-instance-config admission family（ADR-0381 草案）

- 对应决策：[ADR-0381](../../../adr/ADR-0381.md)
- 关联：[ADR-0334](../../../adr/ADR-0334.md) D6（credentials 的 bespoke main-owned admission）、[ADR-0315](../../../adr/ADR-0315.md) D1（admission 收口独立成批）、[ADR-0379](../../../adr/ADR-0379.md)（维度适用范围）
- 状态：已裁定并全部实现（ADR-0381 accepted，2026-10-24；2026-10-29 由 [ADR-0421](../../../adr/ADR-0421.md) 补齐 `admitDeviceInstanceConfig` 源码调用门禁，D6 的 11 行 `QDR.P06.settings.models.*` 已全部 `verified` / `integrated`）。

## Problem

`QDR.P06.settings.models.*` 11 行的 `ui` 与 `electronAcceptance` 已有 verified 读数，
但 `applicationService` 全部 blocked。blocker 文本在
`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json:15549-16512`（例如 `:15658`）
指向两条路由：

- `POST /.sage/model-config`
- `POST /.sage/credentials`

两条路由在 `apps/sage-shell/src/appservice/route-authority-matrix.json` 的
`currentAuthority` 都是 `violation / direct-provider-bypass`
（credentials `:1234-1236`；model-config `:1265-1267`）。
`scripts/gates/sage-sanbao-route-crosscheck.mjs:19-35` 只允许 verified service 落在
`compliant` 路由上，因此 11 行不能升 verified。

### 调查结论：标签不是字面 bypass

1. **实际终止在 main。** `route-skeleton.ts:306-316` / `:319-329` 在语法与 body
   校验后调用 `deps.providers.modelRoutes` / `credentials`；`index.ts:1613-1614`
   在分发前跑 identity freshness gate；`model-config.ts:184-193` 与
   `instance-credential.ts:60-89` 在身份为空时零 bridge 调用直接拒绝。
   两条路由都是 main-owned、caller-bound、identity-gated、bridge-only。
2. **判据是「未登记 family」。** `sage-route-authority.mjs:226-238` 的
   `authorityFor()` 对任何不在已登记 admission slice 内的 `protected-effect`
   路由返回 `violation / direct-provider-bypass`。触发条件不是「调用外部 provider」，
   而是「不属于任何已登记 admission family」。
3. **这是既有裁决的显式记账。** ADR-0334 D6 写明 credentials 有 bespoke
   main-owned admission，但不是任何已登记 family 的成员，因此作为 bypass 记账；
   ADR-0315 D1 写明 admission 收口独立成批、壳批不改变 violation 计数。

### 计数（脚本实测）

- protected-effect 路由 40 条。
- `compliant` 23 条；`violation` 17 条。
- violation 构成：direct-provider-bypass 11、prepare-only-bypass 3、
  auth-special-bypass 2、protected-effect-source-read-admitted（status violation）1。
- 门禁 pin：`sage-route-authority.mjs:2301` 17 条 protected-effect bypass；
  `:2306` 11 条 direct-provider-bypass。

## Decision

采用 ADR-0381 的方案：

1. 新建 `device-instance-config` protected-effect admission family，只覆盖
   `POST /.sage/model-config` 与 `POST /.sage/credentials`。
2. 把两条路由的 bespoke admission 抽成一个具名契约
   `admitDeviceInstanceConfig`；两条路由共用，拒绝时零 bridge 调用，不留第二份实现。
3. 契约拥有 identity admission：两个方向都要求会话，为空时按 operation 返回具名拒绝，
   拒绝时零 bridge 调用。caller binding 留在 `route-skeleton.ts:190`；grammar 与
   action allowlist 留在 `parseCredentialRequest` / `parseModelConfigRequest` 与
   host 的 name allowlist，不搬进契约。credential 值只写不读回；connectivity test
   只针对已保存 route。
4. 代码批把两条 path 加入 `DEVICE_INSTANCE_CONFIG_ADMISSION_PATHS`，
   `authorityFor()` 返回
   `compliant / device-instance-config-admission-unavailable-first`；矩阵两条记录同步；
   计数 pin 17→15、11→9。
5. 11 行只变「可升」，不自动升；每行仍需补 route 对应的 applicationService 证据。
6. 另外 9 条 direct-provider 路由保持 violation，并新增断言钉住 9 条集合：
   `workspace/adopt`、`workspace/mutate`、`attachments/pick`、`side-chats`、
   `external-link`、`edit-drafts/update`、`action-items`、`projects`、`plans`。

### 11 行清单

```
QDR.P06.settings.models.entry
QDR.P06.settings.models.default
QDR.P06.settings.models.add.default
QDR.P06.settings.models.provider.open
QDR.P06.settings.models.add.deepseek
QDR.P06.settings.models.deepseek.models.open
QDR.P06.settings.models.deepseek.type.open
QDR.P06.settings.models.discard.open
QDR.P06.settings.models.add.openai-compatible
QDR.P06.settings.models.openai-compatible.api-type.open
QDR.P06.settings.models.add.anthropic-compatible
```

### 回退

若契约无法在不复制第二份实现的前提下抽出、拒绝时零 bridge 不可证、或 9 条隔离断言
无法钉住：

1. 不执行 path set / `authorityFor` / 矩阵 / 计数改动。
2. 保留 11 行 blocked 与现有 bespoke admission。
3. 若已有部分代码落地，回退家族注册与 path set，恢复 17/11 与 11 行 blocked。
4. ADR 标记 `rejected`，在本 Note 记录失败原因与实测读数。

回退完成判据：门禁仍钉 17/11，11 行仍 blocked，9 条 direct-provider 路由不变。

## Alternatives considered

| 方案 | 结论 |
|---|---|
| 只改矩阵两条记录的 status/mode | 否决：`authorityFor()` 重算期望值（`sage-route-authority.mjs:2151`），计数 pin（`:2301/:2306`）也会红 |
| 两条 path 塞进已有 `PROTECTED_ADMISSION_PATHS`，实现不改 | 否决：把审计标签改成通行证；bespoke admission 没有被抽成可命名契约 |
| 新增 `compliant-bespoke-admission` 状态但不建 family | 否决：11 行在没有已登记 admission 的情况下变绿 |
| 按 mode 放宽所有 direct-provider | 否决：另外 9 条路由一起假绿 |
| 维持 blocked，什么都不做 | 否决：标签把「未登记 family」说成「bypass」，永久阻塞 11 行 |
| 只改名 | 不充分：审计更准确，但不解除阻塞 |

## Consequences

- 计数：protected-effect bypass 17→15；direct-provider 11→9；
  compliant 23→25；总数 40 不变。
- 11 行从「被路由 authority 挡住」变为「可补 service 证据后升 verified」；
  不自动升，不批量改矩阵状态。
- 另外 9 条 direct-provider 与 6 条非 direct violation 不受影响。
- 代码批需要：新增 admission 模块/契约、改两条路由调用点、改门禁 path set 与计数、
  改矩阵两条记录、新增零 bridge 拒绝测试与 9 条隔离断言。
- 风险：契约抽取不当会产生第二份实现；计数 pin 必须与 path set 同一提交；
  11 行的 service 证据仍需逐行补齐。
- 本 Note/ADR 为 draft/proposed；代码批必须在 owner 裁定后独立提交，遵守
  ADR-0315 D1 的「admission 收口独立成批」。
