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
| B2-T4 | PASS（新 matter `matter:4c19dbbf-…`，draft→confirm→convert 全链；四项判据全绿） |
| OS-2 | PASS（CAS select 成功，`contextGeneration` 3→4；stale 负例两次 `active-context-stale` 且无副作用） |
| P0-8b | PASS（见 D2） |

原始读数：`tmp/outputs/p0-6-turn-20261016/{A2-T5,B2-T4,OS-2}-result.json`。

**两个 matter ID 都是真的，不是笔误**（曾被我误记为一处不一致）：

| matter | `occurred_at`（UTC） | 产生者 |
|---|---|---|
| `matter:4376eae3-eda4-4494-9be1-e8ed6329612d` | `2026-10-17T03:12:35Z` | dmg-08 第一进程 pid 7890（P0-8b 的 first_process 相位） |
| `matter:4c19dbbf-5514-4566-a3b4-7aa45f6acad5` | `2026-10-17T08:00:53Z` | dmg-08 第二进程 pid 18727（B2-T4 四判据重跑） |

库级核对：`business_matter_events` 中两者各恰 1 条 `matter-created`。
`P0-8b-result.json` 引用 `4376eae3` 是对的（那是 first_process 的动作）；`B2-T4-result.json`
引用 `4c19dbbf` 也是对的。二者是同一包上的两轮，不是同一事实的两个说法。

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
故 dmg-07 上的 P7 观测读数**不可转移**。

已在 dmg-08（pid 18727，port 59203）上实采的判据：

| 判据 | 读数 | 落档 |
|---|---|---|
| P7-E2 baseline（三态焦点链） | 归零 → 开菜单（focus 移入 `退出登录`）→ Escape 关闭 → focus 归还 `账号与设置` | `p7-dmg08/result-escape-leg-dmg08.json` |
| P7-E3 AX 树 | 节点 177；全部 button 有可读名字 | `p7-dmg08/result-a11y-motion-dmg08.json` |
| P7-E4 reduced motion | `no-preference` 过渡元素 1 → `reduce` 0 | 同上 |
| P7-E5 reflow 320 / 660 / 1440 | 三宽度 `overflow = 0` | `p7-dmg08/reflow-*.png` + `result-ui-legs-dmg08.json` |
| P7-O2 send readiness | 空草稿 `readiness = null`、`disabled = true` | `p7-dmg08/result-ui-legs-dmg08.json` |
| P7-O3 侧栏 / composer chip | 三处一致 `工作区待接入` / `运行模式未知` | 同上 |
| P7-O4 首屏模型 chip | 裸文案 `默认模型` | 同上 |

**未跑**：`executing` 态下的 P7-O2 禁用读数（需进行中的回合）；320/660/1440 下的 AX 复测
（只取默认宽度一次）。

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

- **`accept-dmg` 的 fresh-root 判据不覆盖并发写入者 —— 它的 `passed=true` 证明范围比字面窄。**
  实测时间戳：accept-dmg 的 `sage-root` 目录 `birth 07:22:19`，其 `.DS_Store`
  `birth 14:05:26` / `14:08:21` —— 间隔 **6 小时 43 分**。也就是那次首启成功，
  是在 `.DS_Store` **完全不存在**的时间窗里取得的；失败根是目录 `birth 17:23:11`、
  `.DS_Store` `17:23:38`，间隔 **27 秒**，落在激活窗口内。
  `accept-dmg.mjs:634` 只断言 `assert.equal(existsSync(sageRoot), false, ...)`，
  无并发写入者相位（全文件 `grep writer|concurrent|.DS_Store|noise` 零命中）。
  结论：`passed=true` 只证明「**无并发写入者的首启**通过」，不证明「有写入者的首启」通过。
  RD-6 之所以在真机上复现而 accept-dmg 全绿，根因是仪器射程差，不是偶发。
- **真实回合全部跑在升级根上，fresh install 未验证。**
  六条腿（A2-T5 / B2-T4 / OS-2 / P0-8b / P7-E1 / B1-T2）的 `root` 字段实测**全部**是
  `~/sage-p0-turn2-20261016`。该根是 dmg-07 用过的根，dmg-08 在其上就地升级了 profile
  （`launch-dmg08.log`：`sage profile reconcile unchanged` → `bundled profile upgraded`，
  `profileManifestSha256` 从 `4c8c1d94` 升到 `3a26da40`）。
  故：**升级路径已用真实回合验证**（这是真成果）；**全新安装路径未验证**（裸根被 RD-6 阻断）。
  在解除 RD-6 并用新裸根重跑之前，不得宣称「经真实回合验证的 DMG」——新用户拿到 DMG
  走的是 fresh install。
- **dmg-08 出货包含 D4 缺陷**（`session/history` 与另 5 处历史读取恒空）。
  closure 必须如实标注，不得因 P0 通过而隐去。
- **P0-8b 的 probe 未登记入仓**：本轮由 `tmp/` 下临时脚本 + 手工序列完成，
  不在 `test/support` 名册里。plan:201 的第一选项要求「机制守代替纪律」——本腿做到了行为，
  未做到机制。
- **三条腿缺完整/通过的 dmg-08 读数，这是目标缺口，不是一致性缺口**：
  `B1-T2`、`P0-5-T4`、`P7-E1`。三者在 dmg-08 上都已有尝试记录，但均非完整或通过读数：
  `P0-5-T4-dmg08-result.json`（BLOCKED，RD-6）、
  `P7-E1-dmg08-result.json`（PARTIAL，判据 3 通过、判据 1/2/4 未跑）。

  **`B1-T2` 已于 2026-10-17 19:12 在 dmg-08 上跑通并转 PASS**：sign-out 前后
  `drafts/` 七个文件 hash 全等（`diff` 空），`data/` `drafts/` `matter-links/` `sessions/`
  最近 10 分钟零写入。其 `claim_2`（晚到回执不覆盖）仍只有代码取证，**不计真机通过**。
  故当前剩余缺完整读数的腿是 **`P0-5-T4`（RD-6 阻断）与 `P7-E1`（需登录窗口）两条**。

  已在新包重跑的是 A2-T5 / B2-T4 / OS-2 / P7-E2..E5 / P7-O2..O4；P0-8b 是新包产物。
  `P7-E1-result.json:7` 仍写 `machine = dmg-07 安装副本，pid 34597`；
  `P0-8a-dmg08-result.json:101` 也把 `P7-E1 / P7-E2..E5 在新包上的重跑` 列为 `not_run`
  （其中 E2..E5 已在其后补做，E1 未补）。

  为什么是目标缺口：plan 的 Phase 4「**退出判据**」段原文是「**所有腿在同一 copy/root 上落档、
  证据脱敏（无 token/raw payload/机器路径）**」。
  三条腿不在 dmg-08 上，退出判据即不成立。ADR-0363 D3 的 constraints 同样写明
  `renderer readings not transferable`，P7-E1 属该条射程。

  各腿缺口原因：

  | 腿 | 原因 |
  |---|---|
  | B1-T2 | 撤销授权动作（signout）在 auto mode 下被 `[Account & Standing-Rule Changes]` 拦下；本轮 transcript 无点名 sign-out 的授权 |
  | P0-5-T4 | **BLOCKED**：裸 fresh root 首启失败（新发现缺陷 RD-6，`.DS_Store` 与 artifact 树不变扫描的竞态），未供给相位一个入口都到不了 |
  | P7-E1 | 登录收敛四条判据（收敛耗时 / 无「未能送达」文案 / token 不入日志 / 重启 signed-out）需一次登出+重登；未执行 |

  closure 必须按该段的末句处理：**按事实 blocked/skipped 并写明 code**，
  或由用户显式豁免并写明豁免文本。不得以「一致性缺口」淡化。
- **B1-T2 的 `claim_2_late_receipt_no_overwrite` 只是代码取证，不计真机通过**。
  原始记录 `B1-T2-result.json:39-40` 自己写明「按代码取证，未做真机写入」。
  closure 汇总时该项只能记为代码取证项。
- 一次真机运行撞了 3 次 session 窗口过期（约 60-82 分钟），每次需登出+重登。
  该缺陷尚未立项（无 Note、无 ADR）；`drafts/` 外的记录只有本段一行。

后续动作：

- **待补（三条腿，closure 前必结）**：
  - `B1-T2` 在 dmg-08 上重跑 —— 需用户逐步授权 sign-out。
  - `P0-5-T4` 在 dmg-08 上重跑 —— **先解 RD-6**（裸 fresh root 首启条件性失败），再走供给序列。
  - `P7-E1` 在 dmg-08 上重跑 —— 需一次登出+重登，取四条判据（收敛耗时、无「未能送达」
    文案、token 不入日志、重启 signed-out）。

### 本轮 gate 分项读数

三条命令，退出码即契约。原始输出在
`tmp/outputs/p0-6-turn-20261016/gate-logs/`。

| 命令 | mode | 结果 | objects | skip | failed | 归档文件 |
|---|---|---|---|---|---|---|
| `pnpm run gate` | quick | 34/34 通过 | 325 expected / 325 discovered / 325 checked | 0 | 0 | `gate-PASSED-load5.4-20261017.txt` |
| `pnpm run gate:full` | full | 34/34 通过 | 同上 | 0 | 0 | `gate-full-20261017.txt` |
| `pnpm run gate:strict` | full + strict=no-skip | 34/34 通过 | 同上 | 0 | 0 | `gate-strict-20261017.txt` |

三次退出码均为 0。

**同批还归档了两次失败读数，不隐去**：

| 归档文件 | 现象 | 归因 |
|---|---|---|
| `gate-FAILED-flake-load7.56.txt` | `desktop-experts-window.spec.ts:48/50` 判红 | 系统 load 7.56；单跑该 spec 通过 |
| 17:01 一次失败（未单独归档，见下说明） | `sage-shell-quality` 判红，load 30.75（mdworker_shared ×3） | Spotlight 重建索引期；负载回落后重跑 34/34 |

`desktop-experts-window.spec.ts` 对系统负载敏感：同一 spec 经
`pnpm --dir apps/sage-shell test test/desktop-experts-window.spec.ts` 单跑通过（2.10s），
在 load ≥7 的整轮运行里判红。这是该 spec 的已知形态，不是本轮改动引入的回归。
