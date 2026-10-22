---
title: edit-drafts 归属判定的三次修正——从「放行」到「三分 fail closed」
doc_type: architecture
module: sage-shell
topic: edit-drafts-ownership-scope
status: stable
created: 2026-10-22
updated: 2026-10-22
owner: self
source: ai
---

# edit-drafts 归属判定的三次修正

对应 ADR：[ADR-0387](../../../adr/ADR-0387.md)。

## Problem

`/.sage/edit-drafts/*` 的四条路由只吃一个裸 `draftId`，而 `/.sage/state` 发布每份草稿的
`draftId`、`matterRef` 与 `proposedText`。任何能读 state 的调用方都能编辑、求差、备卡、写回
另一个事项的草稿。

同一天里这道判定被改了三次，每次都是上一个是错的。记下来是因为第三次错误值得单独说明：
它不是实现 bug，是**我的一句断言没有经过攻击就写进了注释**。

## Decision

见 ADR-0387 的 D1–D6。要点：

1. 调用方范围是三分判别联合（`no-context` / `no-matter` / `matter`），`no-matter` 必须拒绝。
2. state 草稿槽按 active matter 过滤，不只在 inactive 时清空。
3. diff 的 opaque resolver 与 file-reference 同构且合取（事项 + 根都要比）。
4. 门禁的旧断言（「edit-draft 必须保持显式阻断」）随 resolver 落地而删除，换成 resolver 自身契约。

## 三次修正的实际经过

| # | 做了什么 | 结果 |
|---|---|---|
| 1 | 在 store 加 `ownsDraft`，由 `callerMatter()` 传 active matter | 声称「调用方绕不过去」——**错的** |
| 2 | 给 state 草稿槽加 `scopedOr` | 只挡了 inactive 一侧，active 时仍全量 |
| 3 | 三分判定 + `list` 按事项过滤 + diff resolver | 对抗性复核的五路攻击未再推翻 |

第 1 次的具体错误：`ownsDraft` 写成 `if (requested === undefined) return true`，而
`callerMatter()` 在非 active 时返回 `{}`。两处单独看都合理，合起来是「最常见的一个状态
下门不存在」。

## 攻击路径（已修，留作回归依据）

```
令牌 refresh 成功
  → identitySessions.invalidate = invalidateActiveMatterContext   (main/index.ts:1262)
  → 同一个请求继续往下（identity gate 在 dispatch 之前，index.ts:1619-1630）
  → callerMatter() 看到 state !== 'active'，返回 {}
  → ownsDraft(draftId, undefined) → true
  → update / prepare-writeback / writeback 全部放行
```

这四条路由只有 `diff` 走投影读准入，其余三条**没有第二道门**。

复现断言见 `test/edit-drafts.spec.ts` 的
「fails closed when the caller has a context but no matter selected」。

## Consequences

- 四条路由在 `no-matter` 下拒绝；`no-context`（fixture/测试装配）行为不变。
- state 草稿槽在 active 时只发布本事项的草稿正文。
- `diff` 首次可用，edit-drafts 四条得以上接线（renderer 可达路由 52 → 56）。
- **仍未修**：`update` / `prepare-writeback` / `writeback` 仍绕过投影读准入，
  矩阵记 `violation` 不变。本次补的是跨事项隔离，不是准入链。

## 方法教训

安全声称不能由写代码的人自己宣布成立。这次是外部对抗性复核（5 个独立攻击视角，
各自被要求尝试推翻而不是复述）发现的；在此之前我自己写的注释已经声称「绕不过去」。

可复用的做法：**声称 → 指定攻击面 → 独立复核 → 复核有权推翻 → 改动附回归用例**。
