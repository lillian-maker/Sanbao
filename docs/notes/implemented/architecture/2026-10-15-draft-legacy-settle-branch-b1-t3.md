---
title: B1-T3 Legacy Settle 分支盘点记录
doc_type: architecture
module: appservice
topic: draft-legacy-settle-branch
status: stable
created: 2026-10-15
updated: 2026-10-16
owner: self
source: human+ai
---

决策记录：[ADR-0355](../../../adr/ADR-0355.md)

## Problem

`draft-store.ts` 的 `settleAttempt` 方法有两条执行路径：

1. **新路径**（`draftVersion` + `intentDigest` 均不为 `undefined`）：要求 `state === 'dispatching'` 且 `draftVersion === existing.contentRevision`。由 `beginAttempt(draftId, correlation, request)` 传入请求时写入，是 B2 之后所有新 attempt 的路径。

2. **legacy 路径**（两者均为 `undefined`）：接受 `state` 为 `pending`、`dispatching` 或 `unknown` 的三种状态，不校验内容版本。该分支兼容缺少绑定字段的记录形状；本机是否存在此类记录尚未证实。

## Decision

**保留 legacy 路径**。

盘点证据：B1-T3 本机数据根元数据命令与原始输出。

> 原文此处是指向 `tmp/outputs/p0-5-t2-20261015/b1-t3-sage-root-metadata-20261016.txt` 的相对链接。该目录受 `.gitignore` 的 `tmp/outputs` 规则忽略、从未入仓，本机清理后已不存在，链接因此不可达。路径与文件名保留如上，供重新取证时对齐；不要把这条当作可点击的证据。

- **已证实**：`apps/sage-shell/src/profile/paths.ts:149-150` 的默认路径为 `join(home, 'Library', 'Application Support', 'Sage')`。检查 shell 无 `SAGE_ROOT` override；默认根存在，`lstat` 返回 `root.entry=directory size=352 mode=0700`。
- **无法证实**：本 Note 原盘点声明为「用户数据根（`$SAGE_ROOT`）中存在由早期构建写入的 `DraftAttempt` 记录，其中 `draftVersion` 和 `intentDigest` 字段均缺失。」本轮对 `drafts/` 与 `data/business-matter/` 的元数据列举被自动权限审查拒绝；本轮没有记录条目读数。该声明既未证实，也未否证。
- **unknown**：是否存在 attempt、attempt 的状态和绑定字段。`apps/sage-shell/src/main/draft-store.ts:257` 从 `.draft` 文件执行 `parseRecord(sealer.open(readFileSync(path)))`；仅凭文件名称、大小、权限位不能判断 attempt 字段。本轮未读取、解密任何数据文件。
- **待核对**：`tmp/outputs/tmp-p0-baseline-20261015/phase1-lane-results.json:193` 称「本机受支持数据根不存在 legacy attempt 实例。」这与上述原盘点声明冲突。该报告提到解密，但本轮未采用其结论充当元数据盘点证据；本轮无法判定哪项声明正确。

## 代码定位

- `apps/sage-shell/src/main/draft-store.ts:367-379`：`settleAttempt` 双分支
- `apps/sage-shell/src/main/draft-store.ts:47-51`：`DraftAttempt.draftVersion?` / `intentDigest?` 字段注释（"Monotonic content revision for prepared claims; legacy attempts lack this binding."）
- `apps/sage-shell/src/main/index.ts:441-443`：两个端口同时暴露（`draftCommitConversion` + `draftSettleAttempt`）

## Test coverage（B1-T3 补充）

在 `test/draft-store.spec.ts` 补充一条显式测试：

- `beginAttempt(draftId, 'c-legacy')` 不传 request → attempt 无 `draftVersion`/`intentDigest`
- 确认 `settleAttempt` 在 `pending` 态可收口（legacy 路径）
- 确认收口后 `status === 'converted'` 且 `matterRef` 正确

测试名称：`'settles a legacy attempt that has neither draftVersion nor intentDigest (migration-state compatibility)'`

## 迁移态标注

legacy 路径不应扩大适用范围。后续若引入显式迁移（例如补写 `draftVersion`/`intentDigest`），可在那时移除 legacy 分支，届期需补一条迁移版本记录。本机 legacy attempt 实例数仍是 unknown。

## Alternatives considered

取舍的完整理由见 [ADR-0355](../../../adr/ADR-0355.md)，此处只记结论：

- **移除 legacy 路径**：否决。信息不足，且移除不可逆。
- **以「凡缺绑定字段即按 legacy 处理」放宽新路径**：否决。那会把「兼容历史」变成「接受残缺」。
- **采信 `phase1-lane-results.json:193`（称无此类记录）并据此移除**：否决。该条是 prose，无原始产物，且与本 Note 早期版本直接矛盾——**两条互相矛盾的报告不能互相作证**。
- **延后决策等真实盘点**：否决。保留是安全默认，且本决策的理由本身不依赖盘点结果。

## Consequences

- legacy attempt 保持可收口；历史数据不因本次动作被锁死。
- `settleAttempt` 的双分支形态保留。后续若要收敛，需先补一次**真实的**数据根盘点。
- 本机 legacy attempt 实例数仍是 **unknown**，如实登记，不因决策已定而消失。
- 两份矛盾 prose 的处理：本 Note 记录冲突并指明未采信任一方；`phase1-lane-results.json` 保持原样（历史证据不追改）。
- 后续若引入显式迁移（补写绑定字段），可在那时移除 legacy 分支，并需补一条迁移版本记录。

## Verification

- `pnpm --dir apps/sage-shell test test/draft-store.spec.ts`：24/24
- `pnpm --dir apps/sage-shell test`：249 files / 2411 passed / 1 skipped
