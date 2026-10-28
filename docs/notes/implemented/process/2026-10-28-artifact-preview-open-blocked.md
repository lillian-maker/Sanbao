---
name: artifact-preview-open-blocked
description: 产物预览打不开的根因——artifact 的 opaque 解析器未接线，open 一律 candidate-match unavailable；含真机读数与对 S13/A05 两条叶的影响。当复核产物预览、artifacts/open 或 S13/A05 时使用。
---

# 产物预览打不开：artifact 的 opaque 解析器未接线（2026-10-28）

- 症状：点产物卡片的「打开」后预览不出现，`/.sage/artifacts/open` 返回
  `projection-read-unavailable`，`stage: candidate-match`
- 根因位置：`apps/sage-shell/src/main/app-service.ts:719`
- 影响叶：`QDR.S13.preview.unavailable`、`QDR.A05.artifact.version-failed`

## 真机读数（sage-real 根，真实模型）

用真实 provider 跑了一个回合，让模型 `write` 一个文件再 `present`：

| 读数 | 值 |
| --- | --- |
| 回合结果 | `已完成 · 耗时 6s · 3 步` |
| artifact 卡片 | `report-demo.md`，`kind: markdown`，`bytes: 441` |
| 卡片 version | `16777232:345629445:441:1793210867840865707:1793210867846366886` |
| 界面点击「打开」 | 请求发出，但预览状态仍 `closed` |
| 该请求的响应 | `{"state":"unavailable","code":"projection-read-unavailable","stage":"candidate-match"}` |

**这是用户可见的功能失效**：产物能产出、卡片能显示、按钮能点，但预览打不开。

## 根因

`app-service.ts` 的 `matchCandidate` 逐个处理 opaque 资源，末尾留着一句自述的债：

```ts
// Artifact and current-artifact ids still need their own main-owned resolver.
```

`file-reference` 与 `edit-draft` 都有解析器；`artifact` 没有。
于是 `artifacts.open` 传进来的 `{kind:'opaque', resource:'artifact', id}` 一律走到
`unavailable`，被投影读的 candidate-match 步骤拒掉。

route-authority 矩阵也如实记着这个状态：

```
"runtimeLevel": "L3 local read surface behind unified admission;
                 object resolver and production read policy unavailable-first"
"activeContext": "request-scoped ActiveContext; caller artifactId is an opaque candidate pending resolver"
```

**所以这不是回归，是已登记的技术债。** 与 `QDR.O04.admin.rename`（托管侧权威未接入）同类：
端口在、界面在、解析器不在。

## 对 S13 / A05 两条叶的影响

两条都要求呈现「预览装载失败」这一状态（`artifact-preview.ts:167-178` 的
`state: 'failed'`，含 `artifact-source-absent` / `artifact-version-changed` 两种 code）。

但预览**根本走不到那一步**——它在更前面的 candidate-match 就被拒了。

这与 S05 的情形不同，必须分清：

| 条目 | 卡在哪 | 性质 |
| --- | --- | --- |
| S05 三条 | 前件（真实 provider 失败）不可控 | 不可构造 |
| S13 / A05 | **功能路径断了**（解析器未接线） | 可构造，但现在跑不通 |

所以这两条**不能判 N/A**。判 N/A 会把「功能坏了」写成「不需要」，那是掩盖。

## 正确处置

修解析器，而不是给这两条换状态。修好后：

1. 预览能正常打开（健康路径可验）
2. 删掉磁盘文件或改版本 → `artifact-source-absent` / `artifact-version-changed` → `state: 'failed'`
3. 两条叶的真机读数自然可得

## 修法（未做）

在 `matchCandidate` 里给 `artifact` 补一段，形状对齐 `file-reference` 那两段：

```ts
if (candidate.resource === 'artifact' && candidate.id !== undefined) {
  const record = options.artifactScope?.(candidate.id)   // 需要 main 提供按 id 查记录
  return record !== undefined
    && record.matterRef === scope.matterRef
    && record.workspaceRoot === scope.trustedWorkspaceRoot
    ? { state: 'allowed', value: { candidateRef: `artifact:${record.artifactId}` } }
    : { state: 'unavailable' }
}
```

`artifacts.ts` 已经有 `recordFor(artifactId)`（`index.ts:905` 在用），所以缺的只是把它
作为一个 main-owned 端口传进 `matchCandidate`。

**注意**：`recordFor` 现在返回的是完整记录，需要确认它带 `matterRef` 与 `workspaceRoot`
（`ArtifactRecord` 有这两个字段，`artifacts.ts:38-46` 定义）。

## 未做

- 没有实现上面的修法。它要动 `matchCandidate` 与 app-service 的端口装配，
  属于发送/读准入链的改动，应当单独一轮做并有回归测试。
- 没有给 S13/A05 改任何状态。它们保持 `pending`，blocker 待更新为「解析器未接线」。
