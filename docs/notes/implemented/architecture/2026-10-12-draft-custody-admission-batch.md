---
title: L1-C 草案保管四命令收口：第三 admission 家族
doc_type: architecture
module: sage-shell
topic: draft-custody-admission-batch
status: stable
created: 2026-10-12
updated: 2026-10-14
owner: self
source: ai
---

# L1-C 草案保管四命令收口：第三 admission 家族

## Problem

draft create/update/cancel/reconcile 四路由直连（violation）；转换路属确认流水线（另案）。

## Decision

按 [ADR-0323](../../../adr/ADR-0323.md)：新 draft-custody 家族（五步面 + 四 detail kind）＋表四行＋真 dispatch 端口（含 reconcile 三态裁决与 commit/note 回写）＋四路由收口；convert 路留族外、commit/note 双职共用闭包；门禁翻转 16/10/19。

## Alternatives considered

见 ADR-0323 备选表（并入 matter 家族、convert 一并收口、reconcile 走错误码面——逐条否决）。

## Consequences

- 三家族并立；direct 违规 14→10；余量：C2 prepare-only 三路由、D2/E1 续波。

## Verification

真实运行（2026-10-12）：

- tsc 0 错；新增内核与 dispatch 双 spec 各 4 例；四处既有 spec 按新事实改写（表钉扩十八行；identity-default/convert-custody/draft-store 路由经真 dispatch 端口，convert 路双职闭包恢复）；全量 **2075 passed | 1 skipped**。
- route-authority：路径集 +4、判据 16/10/19、矩阵四行翻转、三族识别扩展；selftest 56/56；`pnpm run gate` 退出码见提交记录。

## Device draft scope 2026-10-14

### Problem

首个 BusinessMatter 创建前没有 active matter context。四个 draft custody route 如果继续要求 active context，首个设备草案无法创建。把 fake matter、fake workspace 或 fake active context 放进 renderer、测试或 production assembly 都会错误地产生 authority。

### Decision

四个 draft route 在没有 active matter 时使用显式 `device-draft` candidate。main-owned device scope 只保存 caller binding、identity session 和 frame generation。它不包含 matter、revision、workspace、actor scope 或 decision。`draft.create` 不接受 `draftId`。`draft.update`、`draft.cancel` 和 `draft.reconcile` 要求安全的 `draftId`，并要求 candidate 与 payload 精确相等。已有 draft 的 candidate 由 main-owned draft store 匹配。每个 operation 仍单独经过 caller、device context、candidate、identity/policy、frame 和 dispatch stages。reconcile 等待返回后重新检查 identity session、frame 和 operation grant，之后才允许 commit 或 note。active-session context 和 candidate path 继续保留。

### Alternatives considered

- 继续把 device draft 绑定到 active context：拒绝。空根会保持循环依赖。
- 用 fake matter、fake workspace 或 fake active context：拒绝。测试通过不能产生生产 authority。
- 在 device scope 中复用 matter、revision 或 workspace 字段：拒绝。设备草稿不是正式事项，也不是事项范围授权。

### Consequences

当前 production assembly 测试证明四个 device-local draft operation 在注入有效 identity、policy、caller 和 frame facts 时可进入真实 Sage-owned draft store。测试覆盖请求前缺少各项 fact、缺少 operation grant 或缺少 raw provider 时的拒绝。测试没有证明所有异步间隔都保持零副作用。下列竞态探针已推翻这一更强结论。该设备 scope 不产生 `matter.create` authority，也不提供 fresh-root organization policy。attempt CAS、`matter/link`、workspace adoption 和 session send 仍需各自收口。

### Verification

- `pnpm --dir apps/sage-shell test test/draft-custody-admission.spec.ts test/draft-custody-dispatch.spec.ts test/draft-custody-production.spec.ts`：3 files / 41 tests passed。
- `pnpm --dir apps/sage-shell test test/draft-custody-admission.spec.ts test/draft-custody-dispatch.spec.ts test/draft-custody-production.spec.ts test/draft-store.spec.ts test/draft-confirmation.spec.ts test/draft-identity-default.spec.ts test/draft-convert-custody.spec.ts`：7 files / 72 tests passed。
- `pnpm --dir apps/sage-shell run typecheck`：通过。
- `git diff --check`：通过。
- 上述定向 tests、typecheck 与 `git diff --check` 的退出码均为 0。测试入口 `pnpm --dir apps/sage-shell test` 使用 pinned Electron 43.3.0 / Node 24.18.1。此前直接执行 `pnpm --dir apps/sage-shell exec vitest run` 使用了开发机 Node 22.22.0，T04 的 5 个失败来自 runtime pin；不能据此认定 custody 缺失。
- `pnpm run gate`：退出码 1，31/32 通过。typecheck 与 build 已由该门禁依次通过。`sage-shell-quality` 的末尾摘要显示 4 个测试失败，但只保存了最后一个失败的尾部，额外一例无法归因。
- `pnpm --dir apps/sage-shell test test/workspace-adoption.spec.ts`：退出码 1，9 passed / 3 failed。三个失败分别是 picker 相对路径、custodian 缺 canonical path、custodian path 与选择目录不一致时仍返回 adopted。这些测试已存在于共享 dirty 工作树；本切片未修改 workspace adoption。
- `pnpm --dir apps/sage-shell test` 完整复跑：退出码 1，247 files / 2294 passed / 1 skipped / 3 failed。三例均为上述 workspace-adoption 测试。日志保存在 ignored `tmp/outputs/tmp-test-sage-shell-20261014-device-draft-XXXXXX.log`。首轮 gate 的额外一例未复现，不能声明已修复。

> 以上 65–67 行为 2026-10-12 当时的运行记录，保留原样。当前真值（2026-10-14 盘点）：`workspace-adoption.spec.ts` 已强化重写并通过，「三项失败」不再是当前状态；测试数字**以 `node scripts/test.mjs run` 输出为准**，本处不写死。
- 本轮未运行 gate:full、gate:strict、当前 source 的产品交互窗口验收、DMG、签名、公证或真实模型回合。全量测试中的 Electron 探针不等于本切片的产品验收。

### Reproduced blockers

共享 production 冻结后执行临时探针。探针消费本次 gate 已构建的 `lib`，不改源码、不接真实登录、不使用业务资料。以下命令的退出码 0 表示**缺陷被复现**，不表示安全验收通过：

```bash
repo_root=$(git rev-parse --show-toplevel)
ELECTRON_RUN_AS_NODE=1 \
  "$repo_root/apps/sage-shell/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" \
  "$repo_root/tmp/scratch/tmp-draft-custody-race-probe-20261014.mjs"
```

| 场景 | 脱敏输出 | 限制与待修复边界 |
| --- | --- | --- |
| A reconcile 等待期间 cancel A，再 begin B，随后 A settled | `staleMutationObserved=true; status=converted; attempt=null` | 真实 dispatch 与 encrypted store；adapter 模拟 production correlation 传递；旧 A 清除 B。 |
| 同一时序，A 返回 failed | `staleMutationObserved=true; status=editing; attempt=failed` | B 的 correlation 保留，但被 A 标为 failed；note 在 await 后重读了 B。 |
| policy recheck 等待期间登出 | `sessionPresent=false; commitCount=1` | 真实 dispatch、deferred policy port、计数 commit port；缺少最后一次同步 live facts 检查。 |
| `draft.create` 的 identity-policy 通过后撤销 grant | `grantsAtWrite=0; rawMutationCalls=1; responseState=unlocked` | 真实 route/main assembly、临时 policy 文件、计数 writer；frame port 第二次读取时撤销 grant。 |
| `draft.update` 的同一撤销时序 | `grantsAtWrite=0; rawMutationCalls=1; responseState=unlocked` | 同上。 |
| `draft.cancel` 的同一撤销时序 | `grantsAtWrite=0; rawMutationCalls=1; responseState=unlocked` | 同上。 |

探针输出 `outcome=reproduced-unsafe-behavior`。脱敏 evidence 位于 ignored `tmp/outputs/tmp-draft-custody-races-20261014-P92o0L/race-evidence.json`，包含 HEAD、dirty 标记、运行时版本和目标 source/lib 的 SHA-256。临时脚本与 evidence 不是跨机器的正式回归测试；修复时须把对应场景纳入正式 tests。

迟到 attempt 回写在 HEAD 中已存在；device scope 使它在没有 active matter 时也可达。policy recheck await 后未再检查 live facts 是本次复核代码新增的窗口。前三项写入缺少最终 policy freshness barrier 已在真实 main assembly 的受控 grant 撤销场景复现。三类问题全部保持未修复。当前 72/72 不证明这些时序安全，当前切片不声明合并就绪。
