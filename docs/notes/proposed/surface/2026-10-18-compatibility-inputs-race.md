---
title: 首运 send 的 compatibility unavailable 收窄到 inputs 分支——启动 inventory 竞态
doc_type: analysis
module: sage-shell
topic: compatibility-inputs-race
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# 首运 send 的 compatibility unavailable 收窄到 inputs 分支

## 结论

`/.sage/session/send` 的 `protected-effect-unavailable` 在 compatibility 阶段来自
`src/main/session-prompt-compatibility.ts:77` 的 `inputs` 分支，触发条件是
`options.runtimeObservation()` 返回 `undefined`。

不是 publication 内容不匹配，也不是 digest 对不上：

```
COMPATIBILITY-PROBE {"branch":"enter","operation":"session.send","matterRef":"matter:b68f5e58-...","revisionRef":"revision:sage.b5bc9904-..."}
COMPATIBILITY-PROBE {"branch":"inputs","bundleOk":true,"publicationOk":true,"bundleNow":true,"publicationNow":true,"observed":false}
ADMISSION-PROBE {"state":"unavailable","code":"protected-effect-unavailable","stage":"compatibility","retryable":true,"correlation":"1dec938c-..."}
```

## 静态链条

1. `session-prompt-compatibility.ts:72-73` 在构造时绑定 `bundleOk`、`publicationOk`。
2. 请求时先取 `options.runtimeObservation()`。
3. `:77` 的条件是 `!bundleOk || !publicationOk || !bundle.ok || !publication.ok || observation === undefined`。
4. 探针显示前四项全为 true，只有 `observed:false`（即 `observation === undefined`）。
5. 因此后面的分支都未执行：`:80` authority entry、`:84` requirement declaration、`:89` revision digest、`:92` policy、`:106` matrix、`:176` evaluation evidence、`:193` resolution fallback。
6. 也排除「port 未接线」：`sessionCorePorts` 在 `app-service.ts:1103-1118` 需要全部输入才接线；port 已执行并输出了 `enter` 行。

## 为什么 observation 是 undefined

`src/main/index.ts:300-305` 异步执行 `runtimeInventory.read()`，在其 `.then` 里才给
`runtimeInventoryResult` 赋值并打印一行 stdout（available 或 unavailable(code)）。
`runtimeInventoryObservation`（`:1300-1304`）在 result 未就绪时返回 `undefined`。

首运探针的启动 stdout 只有三行：

```
sage shell: host ready, dsh 0.2.0-rc.2
sage shell: trial mode active (unpackaged)
sage shell: trial banner injected
```

没有 `runtime inventory available`，也没有 `runtime inventory unavailable (...)`。
这说明异步读取在 send 发生前**尚未结算**，而不是结算为失败并给出具名 code。
真机时间线：boot → adopt → draft → convert → link → select → send 约 2–4 秒；
inventory 组合读取比这条链慢。

结论：**启动竞态**。不是数据问题，不是 digest 不匹配。

## 修它需要改什么（本票不改）

1. **产品级等待/就绪门**：在 session family 可用前等待 `runtimeInventory.read()` 结算（有界），
   或把 readiness 投影给 renderer，让 composer 在 inventory 未就绪时禁用发送。
   - 文件：`src/main/index.ts`（暴露就绪状态或 await）、`src/main/app-service.ts`（把就绪事实传入端口）、
     可能 `src/appservice/composition.ts`（send 的具名未就绪 code）、renderer 投影与页面。
   - 性质：改变 send 的时序/可操作性，触及 protected-effect 链与 UI 可用性，需要单独决策与红线复核。
2. **保持 fail-closed，不做等待**：把「boot 后首次 send 可能因 inventory 未就绪被拒绝」记录为已知行为，
   由用户重试。拒绝发生在任何外部效果之前，是有界且可重试的。
3. **缩短 inventory 读取**：属于性能/启动顺序优化，仍需保证 trusted observation 的完整性。

不改 `publications/**`；本次没有可命名的 digest 对不上。

## 诊断开关

本次新增的 `COMPATIBILITY-PROBE` 复用既有 `SAGE_DISPATCH_PROBE=1`，只在 unavailable 分支前
输出一行 `console.error`，不改变返回结果；关闭开关时无任何输出。
