---
title: MECE 收敛第 3 批落地：删 4 项整页与接线 5 项能力
doc_type: note
module: sage-shell
topic: mece-cleanup-batch-3
status: implemented
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# MECE 收敛第 3 批落地

- 日期：2026-11-08
- 决策依据：[ADR-0442](../../../adr/ADR-0442.md) D1–D9
- 规格：[MECE 收敛规格](../../../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 票据：[第 3 批执行票据](../../../plans/2026-11-08-sage-mece-cleanup-batch-3-tickets.md)
- 前批：[第 2 批 Note](2026-11-08-mece-cleanup-batch-2.md)

## Problem

第 2 批之后仍有三类问题：

1. **工程坐标暴露给最终用户。** 普通会话里有「读取锚点」按钮、锚点预览浮层、`派生自 session:one（锚点 12）`。这些是 `runSeq` 的投影，用户无法据此做任何决定。
2. **两个整页无产品。** 「下载移动端」指向一个不存在的移动端客户端；知识中心的 Repo Wiki tab 只有「未生成」空态，无任何生成能力。
3. **五项能力数据面缺失。** 通知中心只列静态三条且无已读；自动化「执行记录」是占位文案、`automations/schedules.json` 里的 `cronExpr` 从未被任何调度器读取；诊断只有只读读数无法导出；产出物无版本 diff；审批授权只有 `allowed-once` 无一作用域。

## Decision

1. **B4-01 消息锚点移出普通会话。** 删锚点预览浮层、读取按钮、定位按钮；`派生自 {sessionId}（锚点 N）` 改为「派生自第 N 轮消息」/「派生自整段对话」。**路由 `/.sage/session/anchors` 与 `runSeq` 契约保留**给开发者模式，`anchors`/`onReadAnchors`/`onLocateAnchor` 三个 prop 保留定义并注明无普通会话 UI 消费者。
2. **B4-02 移动端删入口保留页面**（产品裁决 2026-11-08）。删顶栏按钮、`Page` 联合分支、设置 pane；`mobile-page.tsx` 文件保留但不挂载，未来接移动端时不用重写。
3. **B4-03 Repo Wiki 删 tab**（产品裁决 2026-11-08）。tab、`RepoWikiPane`、五个 wiki state 一并删除。组件本体删除是因为 `noUnusedLocals` 下保留未导出函数会判红。
4. **B4-04 扩展市场删假入口。** 删「刷新市场」与「添加{kind}」；保留已安装只读与连接器的 MCP 草稿入口。
5. **R10 通知：写路由 + state 读投影。** `POST /.sage/notifications` 三条 operation（mark-read / mark-all-read / record）→ sealed store `<root>/notifications/records.v1`（0600 原子 rename）。**unread 由 items 现算，文件不存计数**——两份计数会分叉。mark-read 未知 id 返回具名 refused。上限 500 条按 createdAt 淘汰最旧。
6. **R11 自动化：真调度骨架 + 诚实边界。** main 侧单一定时器按 minutes 触发，写 Run 台账，支持暂停/恢复。**暂停后不触发，恢复不补跑错过的 tick**（补跑会重复执行）。`enabled` 但 `playbookRef` 为空时具名拒绝 `no-playbook`，不显示「已调度」。到点写 `skipped / executor-not-wired`——**本批不调用模型、不执行 Playbook**，这是诚实边界不是缺陷。导出 `planAutomationTick(now, definitions, runId)` 纯函数让测试注入时间，不真实等待。
7. **R12 诊断导出安全护栏。** `GET /.sage/diagnostics/export` 只放版本、平台、检查项名称与三态；`/Users/` 与 `/home/` 前缀替换为 `~`；不含凭证、token、日志原文、会话正文、manifest 摘要。测试直接断言序列化结果不含 `/Users/`。
8. **R13 版本 diff 不新造存储。** 复用 `artifact-preview.ts` 既有版本观察；只有一个版本时 `versions` 返回一条、`diff` 返回空 hunks 带说明；未知版本返回 `artifact-version-unknown`。`size` 用 `number|null`，不用 0 造数。
9. **R14 授权作用域协议先行。** 只扩契约与解析，**不新增写路由、不改 dispatch**。任一非法条目丢弃整份列表，不半采纳；上限 16 条。
10. **UI 收口由主会话完成。** 三个代理各自留下 `page.tsx` / `settings-view.tsx` 的一行接线缺口（自动化槽、铃铛未读红点、诊断组件挂载）。这类「写了但没跑到」的缺口不补齐等于没做，故由主会话统一接通并从运行模式页移除临时挂载。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 删 tracked 矩阵的 Repo Wiki 行 | 否决 | 行被 PIN 三重摘要钉住；正确做法是只把 `delivery` 改 `not-applicable`（第 2 批已确立） |
| 保留 `repo-wiki-controls.spec.tsx` 并改成空断言 | 否决 | 它测的功能已不存在；留空断言等于假装还有覆盖 |
| 通知未读数存进 store 文件 | 否决 | 两份计数会分叉；items 是唯一事实家 |
| 恢复调度时补跑错过的 tick | 否决 | 会产生重复执行 |
| R11 直接调用模型执行 Playbook | 否决 | 票据明确只建调度骨架；接执行器是另一个 L 成本项 |
| R11 让 `AutomationPage` 自读 `/.sage/state` | 否决 | 破坏 `desktop-page.spec.tsx` T01「页面导航不得发起任何 fetch」的既有契约 |
| R12 导出包含日志原文 | 否决 | 会把会话内容与机器路径写进出货面 |
| R13 新建版本存储 | 否决 | 既有 artifact 观察已按 version 打开，复制会造第二事实家 |
| 把 `/.sage/diagnostics/export` 加进版本控制路由黑名单 | 否决 | 它读的是应用自身诊断、不碰源码字节、不产出交付物，不是 git/commit 那类动词 |

## Consequences

- 正面：普通会话不再出现工程序列号；移动端与 Repo Wiki 两个空壳页消失，手册少写两节。
- 正面：R10–R14 五段链各有真实回执或具名降级；通知未读、自动化 Run、诊断三态、版本 diff、授权作用域都是真实投影。
- 正面：新路由 5 条（notifications / automation / diagnostics-export / artifacts-versions / artifacts-diff），route-authority 分母 71→76，方法记录 72→77。
- 负面/代价：Repo Wiki 整页删除后，未来重建需重写 `RepoWikiPane`。
- 负面/代价：`repo-wiki-controls.spec.tsx` 整文件退役，`knowledge-read-chain` 与 `knowledge-sites` 各删若干用例；覆盖从「测已删功能」变成「不测」。
- 负面/代价：R11 只到调度骨架，`executor-not-wired` 会持续出现在 Run 台账，直到执行器接线。
- 未决：`sage-route-authority.mjs` 的 note 文案仍写「8 local-system route records」而实际为 14——这是本批之前就存在的同形漂移（上批 9 写 6），本批只是推高了分母，未修文案。
- 未决：`styles.ts` / `styles-overhaul.ts` 里 `.message-anchor-*`、`.anchor-popover`、`.mobile-page`、`.repo-wiki-*` 已成孤儿选择器，本批未删（非独占文件）。
- 已修：`edit-draft-surface.spec.ts` 的版本控制路由护栏用 `/export/` 正则误伤诊断导出路由，已改为具名豁免（git/commit/worktree/download 仍全禁）。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B4-D1","text":"消息锚点从普通会话移除：删预览浮层、读取与定位按钮，「派生自 sessionId（锚点 N）」改为「派生自第 N 轮消息」；路由与契约保留给开发者模式。","constraints":["不删 /.sage/session/anchors","prop 保留定义并注明无 UI 消费者"]},
    {"id":"B4-D2","text":"移动端删入口保留页面：删顶栏按钮、Page 联合分支与设置 pane，mobile-page.tsx 不挂载。","constraints":["文件保留供未来复用","不显示不存在的下载入口"]},
    {"id":"B4-D3","text":"Repo Wiki 删 tab 与 RepoWikiPane；tracked 矩阵只把 7 行 delivery 改 not-applicable，不删行。","constraints":["PIN 摘要不含 delivery","不恢复已删功能"]},
    {"id":"B4-D4","text":"扩展市场删「刷新市场」与「添加{kind}」假入口，保留已安装只读与 MCP 草稿入口。","constraints":["命令面板条目不在射程","不删真实入口"]},
    {"id":"R10-D1","text":"通知未读由 items 现算，store 文件不存计数；mark-read 未知 id 具名 refused；上限 500 按 createdAt 淘汰最旧。","constraints":["一份事实一个家","不造幽灵未读"]},
    {"id":"R11-D1","text":"自动化建真调度骨架：main 侧单一定时器、暂停不触发、恢复不补跑、到点写 skipped/executor-not-wired；不调用模型不执行 Playbook。","constraints":["enabled 但无 playbookRef 具名拒绝","不补跑错过 tick","纯函数 tick 可测"]},
    {"id":"R12-D1","text":"诊断导出只放版本、平台、检查项名称与三态；home 前缀替换为 ~；断言序列化结果不含 /Users/。","constraints":["不含凭证与日志原文","不含会话正文"]},
    {"id":"R13-D1","text":"版本与 diff 复用既有 artifact 版本观察，不新造存储；单版本时 diff 返回空 hunks 带说明；size 用 null 不用 0。","constraints":["未知版本具名 unavailable","不造内容"]},
    {"id":"R14-D1","text":"授权作用域协议先行：只扩契约与解析，不新增写路由、不改 dispatch；非法条目丢弃整份列表，上限 16。","constraints":["不半采纳","不影响 dispatch 行为"]}
  ]
}
```
