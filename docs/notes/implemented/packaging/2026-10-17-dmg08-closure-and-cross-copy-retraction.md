---
title: dmg-08 出货包收口——跨副本转移裁定撤回、关键腿重跑与 P0-8b 时序读回
doc_type: architecture
module: packaging
topic: dmg08-closure-and-cross-copy-retraction
status: stable
created: 2026-10-17
updated: 2026-10-17
owner: self
source: human+ai
---

# dmg-08 出货包收口——跨副本转移裁定撤回、关键腿重跑与 P0-8b 时序读回（ADR-0363）

## Problem

dmg-07 是 **dirty build**：`sage-build.json` 记 `source.commit = 2af26c11` 且
`relevantTrackedWorktreeClean = false`。它组装于 2026-10-16 21:33，而承载 P0 主链的
`07f75fec` 提交于同日 22:50 —— 即 dmg-07 的字节**不对应任何单一 commit**。

在此之前的六条真机腿（P0-5-T4 / B2-T4 / OS-2 / B1-T2 / A2-T5 / P7-E1）全部绑在 dmg-07
安装副本上。这使得 P0 的收口证据挂在一个无法复现的构建上。

### 我犯的错误：用「构造等价」绕开同包同根

产出 dmg-08 后，我做过一次全树逐文件对比，得到事实：

- `.app` 全树 29936 文件，仅 **78 行** hash 差异
- 其中真正代码变更只有 2 个：`lib/main/desktop-bundle.js`（renderer bundle）、
  `lib/product/theme-tokens.js`
- 约 20 个 Mach-O 二进制差异来自**重签名**（新证书 `6fb4e7b8` vs 旧 `63052d97`）
- `lib/appservice`（12）/ `lib/security`（12）/ `lib/profile`（6）/ `lib/persistence`（2）/
  `lib/domain`（2）**逐字节相同**

我据此写下「main 侧五条腿可转移到 dmg-08」，理由是「构造等价（byte identity）强于行为等价」。

**该裁定无效。** 它与仓内两条约束直接冲突，且两条都是我自己写的：

1. `RUNBOOK.md:28-30`：「判据是『同一份 installed copy 的同一路径』，不是『内容等价』。
   跨副本等价不构成证据。」
2. plan:258 停止条件 14：「同包同根判据被分包/分根替代，或 dev 腿被当作最终 Green：
   停止 closure。」

这是 P-02 形态——**用叙述替代仪器**：我把一个真事实（字节相同）当成了绕开既有判据的许可，
而不是当作一个需要用户裁定的新前提。

## Decision

### D1 · 撤回跨副本转移裁定，在 dmg-08 上重跑关键腿

用户裁定「选项 1：新包重跑」。已执行：

| 腿 | dmg-08 结果 |
|---|---|
| A2-T5 | PASS（首跑闭环 3.4s；四链对齐 + 独立 provider/model 读数） |
| B2-T4 | PASS（新 matter `matter:4376eae3-…`，draft→confirm→convert 全链） |
| P0-8b | PASS（见 D2） |

证据绑定在 dmg-08：`source.commit = 0f888b92`，`relevantTrackedWorktreeClean = true`，
DMG `sha256 = 94eb43e1…`，`accept-dmg passed = true`。

**不**再用「字节相同」替代同包同根。原因：若接受该替代，就必须先论证「重签名不改变行为」，
那又是一个未验证前提，套在同一个位置上。

### D2 · P0-8b 的「第二进程」只能是时序形态，不能是并发

产品**明确拒绝**同根并发实例：`main/index.ts:1533` 的 `app.requestSingleInstanceLock()`
键于配置后的 userData（per-root），注释原文：

> two live instances could otherwise clear each other's in-flight transactions

（ADR-0338：每个 data root 一个打包实例。）

因此 P0-8b 采用**时序**：停第一进程 → 同一 `SAGE_ROOT`、同一 installed copy 起第二进程。
这与 `accept-dmg` 的 `restart` 相位同形（记录 `sameRootUsedForRestart: true`）。
绕过单实例锁去造并发，等于测一个产品禁止的状态，不构成验收。

**读回判据不得循环论证**：两侧都经**产品 API** 读（`GET /.sage/state` 的 `sessionChannel`
+ `POST /.sage/session/attempt-status`），不是各自解同一个 `session.v4.jsonl.zstd`
（后者读两遍必然相同，什么也不证明）。

实测九项全等：

```
replyTextSha256  e2c6751f828b50fd875237fcdd905fe728fc8466df462ca425e61496cec4c904
replyTextLen 2 · lastTurnEnd completed · lastTurnEndEdge 28:completed
execution idle · streamBroken false · activePresent false
lastAttemptId attempt:sage.fc68bb55-… · lastStatus succeeded
```

第二进程启动日志为 `bundled profile existing`（正确复用既有 profile，未再升级）。

### D3 · renderer 腿必须在 dmg-08 上重跑

`desktop-bundle.js` 与 `theme-tokens.js` 是真实代码变更（非重签名痕迹），
故 dmg-07 上的 P7 观测读数**不可转移**。已在 dmg-08 上采集 P7-E2/E3/E4/E5 与 P7-O2/O3/O4。

### D4 · 一条新发现的 high 缺陷：`session/page` 的 `throughSeq: -1` 恒空

**7 处受影响**：`session-history.ts:233`（list）、`:267`（detail）、
`session-anchors.ts:76`、`session-edits.ts:243`、`approvals.ts:163`、
`clarifications.ts:266`、`model-queue.ts:140`。

vendored 实现（`@deepseek-ai/dsh-api-session-controller/lib/index.js:1652-1653`）：

```js
const end = SessionLogOffset(Math.min(throughSeq + 1, beforeSeq ?? throughSeq + 1));
…
events.slice(cut, end)
```

`throughSeq = -1` → `end = 0` → `slice(cut, 0)` 恒空。

**且它掩盖了第二个反向 bug**（sage-3f 发现，我独立验证）：
`paginate` 的 `beforeSeq` 是**排他上界**（只返回 `seq < beforeSeq`），
而 `session-history.ts:296-301` 在本地按 `seq >= input.runSeq` 过滤——两条件互斥：

```
throughSeq=-1, beforeSeq=24 → end=0  → 返回 seq<0  → 本地要 seq>=24 → 必然空
throughSeq=28, beforeSeq=24 → end=24 → 返回 seq<24 → 本地要 seq>=24 → 必然空
```

**含义：只修 `throughSeq` 不足以修好 detail 与 locate，必须同时改分页方向。**

活体确认（dmg-08）：同一时刻 `/state` 报 `lastTurnEndEdge='28:completed'`、
reply 长 2、attempt `succeeded`，而 `POST /.sage/session/history {action:'list'}`
返 `{state:'read',runs:[],hasMore:false}`。

**未修。** 修复预研在 `drafts/analysis/analysis-task-a-and-c1-patches-draft-20261017.json`（sage-3f）。

## Alternatives considered

- **接受「main 侧逐字节相同」作为转移依据**：否决（本 Note 的 Problem 段——它是用叙述绕开既有
  判据，且需额外论证「重签名不改变行为」这一未验证前提）。
- **并发起第二进程（屏蔽单实例锁）**：否决（测产品禁止的状态，不构成验收）。
- **第二进程直接解 `session.v4.jsonl.zstd` 与第一进程比对**：否决（同一文件读两遍必然相同，
  循环论证）。
- **只在 dmg-07 上收口、不重新产包**：否决（dirty build，`relevantTrackedWorktreeClean=false`，
  证据无法绑定单一 commit）。
- **等 sage-3f 修完 A1–A4 再产包**：否决（会把 P0 收口与四条缺陷修复耦合成一个不可分割的批次；
  且 A1 的修复面横跨 7 个文件，风险高于本轮收口本身）。**注意**：这留下一个已知取舍——
  dmg-08 出货包**含** D4 缺陷。

## Consequences

正面：

- 出货包 dmg-08 绑单一 clean commit（`0f888b92`），P0 证据不再挂在 dirty build 上。
- 同包同根判据未被改写；跨副本转移的诱惑被显式记录为反面案例。
- P0-8b 的形态被钉死为「时序 + 产品 API 读回」，后续无需重新讨论。

负面 / 未完成：

- **dmg-08 出货包含 D4 缺陷**（`session/history` 与另 5 处历史读取恒空）。
  closure 必须如实标注，不得因 P0 通过而隐去。
- **P0-8b 的 probe 未登记入仓**：本轮由 `tmp/` 下临时脚本 + 手工序列完成，
  不在 `test/support` 名册里。plan:201 的第一选项要求「机制守代替纪律」——本腿做到了行为，
  未做到机制。
- **四条腿（B2-T4 / OS-2 / B1-T2 / P0-5-T4）的最新读数在 dmg-07 上**（dmg-08 上已重跑
  B2-T4；OS-2 / B1-T2 / P0-5-T4 未在 dmg-08 重跑）。这是 plan:203 的一致性缺口，
  不是目标缺口——但 closure 必须区分二者，不得混写。
- 一次真机运行撞了 3 次 session 窗口过期（约 60-82 分钟），每次需登出+重登。
  该缺陷已单列（见 ADR-0364 待开）。

后续动作：

- 在冻结基点上跑 `gate:strict` + full suite + build（须 sage-3f 源码冻结配合）。
- 用户就「四条腿是否需在 dmg-08 上补齐」作出裁定。
