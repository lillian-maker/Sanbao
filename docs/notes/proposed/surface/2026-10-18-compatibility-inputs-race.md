---
title: 首运 send 的两层 compatibility 阻断——inventory 未结算与 matrix pair 不匹配
doc_type: analysis
module: sage-shell
topic: compatibility-inputs-race
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 首运 send 的两层 compatibility 阻断

## 结论

全新试用根上的 `/.sage/session/send` 被 **两层** compatibility 阻断；修一层不够。

1. **第一层（时序）**：`session-prompt-compatibility.ts:77` 的 `inputs` 分支，`runtimeObservation() === undefined`。启动的 `runtimeInventory.read()` 尚未结算。
2. **第二层（发布数据）**：inventory 结算后，同一 port 的 `:106` matrix 分支返回 `matrix-pair-not-found`。当前装配的 `runtimeDescriptorDigest` 不在 matrix publication 钉死的 pair 里。

## 第一层证据

首运默认时序（boot → adopt → draft → convert → link → select → send 约 2–4 秒）：

```
COMPATIBILITY-PROBE {"branch":"enter",...}
COMPATIBILITY-PROBE {"branch":"inputs","bundleOk":true,"publicationOk":true,"bundleNow":true,"publicationNow":true,"observed":false}
ADMISSION-PROBE {"state":"unavailable","code":"protected-effect-unavailable","stage":"compatibility",...}
```

启动 stdout 只有：

```
sage shell: host ready, dsh 0.2.0-rc.2
sage shell: trial mode active (unpackaged)
sage shell: trial banner injected
```

没有 `runtime inventory available`，也没有 `runtime inventory unavailable (...)`：异步读取未结算，不是失败。

## 第二层证据

同一探针在 send 前等待 25 秒（`SAGE_FIRST_RUN_SEND_DELAY_MS=25000`）：

```
sage shell: runtime inventory available

COMPATIBILITY-PROBE {"branch":"matrix","code":"matrix-pair-not-found","reason":"The requested matrix does not declare the requested stable digest pair.","matrixId":"urn:sage:compatibility-matrix:sha256:acae2ffe...","targetSemanticDigest":"urn:sage:target-semantic:sha256:ad953721...","runtimeDescriptorDigest":"urn:sage:runtime-descriptor:sha256:e2244f57...","evaluatedAt":"..."}
ADMISSION-PROBE {"state":"unavailable","code":"protected-effect-unavailable","stage":"compatibility",...}
```

publication 的 4 条 rule（`session-prompt.compatibility-matrix-bundle.json`）全部钉死同一个 runtime half：

| rule | targetSemanticDigest | runtimeDescriptorDigest |
| --- | --- | --- |
| session-prompt-v1 | `ad953721...`（与本次 target **相同**） | `b046e0f0...` |
| session-approval-v1 / pending-v1 / queue-v1 | 各自不同 | `b046e0f0...` |

本次运行的 runtime half 是 `e2244f57...`。target half 匹配 `session-prompt-v1`，runtime half 不匹配；因此 provider 报 `matrix-pair-not-found`。

结论：matrix publication 对当前装配已过期。运行时 digest 变化的来源是 materialize 的 `artifactSetDigest`（`runtime-inventory-provider.ts:431/438` 把它写入 descriptor 的 host/harness artifactDigest）。

## 修它需要什么（本票未改）

### 第一层：inventory 未结算

1. 在 session family 可用前等待 `runtimeInventory.read()` 结算（有界）；或把 readiness 投影给 renderer，让 composer 在未就绪时禁用发送。
2. 文件：`src/main/index.ts`、`src/main/app-service.ts`，可能 `src/appservice/composition.ts` 与 renderer 投影/页面。
3. 性质：改变 send 时序与 UI 可用性，触及 protected-effect 链。

### 第二层：matrix pair 不匹配（需用户决策）

1. **重新发布 matrix**：用当前装配的 `runtimeDescriptorDigest`（本次为 `e2244f57...`）与既有 target half 重新发布 publication。属于数据发布流程，不改代码；但需要发布权限与审批。
2. **改变 compatibility 匹配策略**：例如忽略 runtime half 或按兼容范围匹配。触及 ADR-0261 与 Compatibility Authority 红线，不应由装配票决定。
3. **试用模式专用 trial matrix**：同样触及 Compatibility Authority 红线。
4. 不改 `publications/**` 以「让它过」；那会把数据问题伪装成代码通过。

## 诊断开关

`COMPATIBILITY-PROBE` 复用既有 `SAGE_DISPATCH_PROBE=1`，只在 unavailable 分支前输出一行
`console.error`，返回结果不变；关闭开关时零输出。

探针新增 `SAGE_FIRST_RUN_SEND_DELAY_MS`（测试侧）用于在 send 前等待 inventory 结算；
默认 0，保持首运原始时序。
