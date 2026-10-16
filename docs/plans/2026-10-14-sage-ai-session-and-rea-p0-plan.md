---
title: Sage 首条 AI 会话与桌面首用 P0 执行计划
doc_type: workflow
module: sage-shell
topic: ai-session-rea-p0
status: stable
created: 2026-10-14
updated: 2026-10-16
owner: self
source: human+ai
---

# Sage 首条 AI 会话与桌面首用 P0 执行计划

- 根因与证据：[首条 AI 会话审计](../notes/implemented/process/2026-10-14-sage-p0-first-vertical-audit.md)
- 范围决策：[ADR-0347](../adr/ADR-0347.md)
- 可分派工作：[P0 tickets](2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- 目标：同一新版 Sage.app 安装副本完成登录、工作区、事项、模型、首条 idle queue 消息、durable 回复和同根重启读回。

## 1. 当前基线与证据等级

- T03 已接通四个 `draft.create|update|cancel|reconcile` 的 device-draft admission。定向测试数字**以 `node scripts/test.mjs run` 输出为准**（本处快照随时间变动，不写死）；typecheck 与 `git diff --check` 通过。并发安全已有正式断言（`draft-custody-production.spec.ts`），其通过状态随主链实时变动。这仍**不覆盖** `prepare-confirm`、`convert`。[ADR-0323 的 Note](../notes/implemented/architecture/2026-10-12-draft-custody-admission-batch.md#device-draft-scope-2026-10-14) 是唯一明细记录。
- T03 的旧隔离探针曾复现六项设备草案竞态。当前正式 `draft-custody-production.spec.ts` 31/31 通过；其中五项早期 Red 是测试夹具缺完整字段导致 `beginAttempt()` 无法建立 Attempt。旧探针仍是历史风险证据，不是当前失败声明。`prepare-confirm`/`convert` 的真实 caller、policy、frame 链仍需安装验收。
- `workspace-adoption.spec.ts` 已强化重写并通过；真实 native OS dialog 的取消和选目录尚未取得 settle 证据。全量 Shell 现为 248 files / 2372 passed / 1 skipped，退出码 0。单测中 picker 注入不等于安装副本真实选择。
- 仓根 `pnpm run gate:strict` 32/32、0 skipped、323/323 objects，退出码 0。早期 31/32 与额外 quality 失败是旧源码读数。`test:packaging-sage` 纯合同 10/15 执行通过。旧 v9/v19、当前 dirty source 与未来新 DMG 分开保管；accepted 不是 completed。
- P0-A1/A2 和首次 Matter link 的源码/fixture 链已接：当前 pin Inbox/page、同请求 reply、物理持久 end proof、link 独立授权与显式 CAS UI。证据和局限见 [ADR-0348](../adr/ADR-0348.md)、[ADR-0349](../adr/ADR-0349.md)。真实 Host 日志、有效模型凭据、实际 request/header 和同根第二进程回读仍未验收。

## 2. 完成判据与明确边界

1. `matter:null` production envelope 与合法 active context 可形成 Desktop candidate；事项名册截断不使合法 active matter 消失。renderer candidate 不是 action authority。
2. 已签入 caller、真实组织 policy/grant、ready 未污染 frame 才能写 device draft；`prepare-confirm`、`convert`、`matter/link` 各走独立受控准入。无 authority 时零领域写入，界面显示具名拒绝。
3. 系统 directory picker 由 Electron main 拥有。目录经 realpath、目录/权限校验，工作区从 fresh `workspace/follow` 回读；取消零写、重复同目录幂等。正式 matter 创建后才受控 link/default，再显式 CAS select。
4. P0-A 只验证 **idle 时的一条 queue send**。executing 不产生新 Attempt 或 dispatch；steer、多消息合并、stop/resume 和中断后的普通重发均不计入本轮 Green。改动旧执行行为前先核对兼容要求并保留已批准路径。
5. 同一请求的服务签发 identity、DSH `source.rpcId`、turn start/end、durable assistant message 和 Sage Attempt closure 一一关联。仅 `turn/end:completed` 不足以证明有回复；`attempt-succeeded` 只在同请求回复持久可读后产生。unknown 禁止自动重发。
6. 同一新 DMG、同一安装副本及数据根完成 login → state read → workspace → first matter/select → model default → send accepted → durable completed reply → second-process readback。新 DMG receipt `passed=true`、签名清理、source/bundle/DMG/installed tree 摘要和脱敏证据齐全。

**保护边界**：Electron main 是唯一 `/.sage/*` owner；renderer、Host、模型、插件不提交 actor、policy、root、compatibility outcome、matrix、digest 或 completed。`deepseek-harness`、`vendor/dsh-desktop` 和 pin 只读。组织 policy 不由首用流程自动生成 owner grant。Sage 内测 DMG 仍是本机自签且未公证。

## 3. 依赖与单 writer 顺序

```text
P0-0 交接与证据冻结
  ├─ P0-1 Desktop projection、名册 51 条边界 ── P0-2 显式事项 CAS selection
  ├─ P0-B1 device draft 竞态、ID 与 conversion claim ── P0-B2 prepare/convert + 首个事项
  ├─ P0-3 native workspace picker ──────────────── P0-4 matter/link + default + select
  └─ P0-A1 current-pin Inbox/page adapter ──────── P0-A2 idle send durable ledger/closure
P0-2 + P0-B2 + P0-4 + P0-A2 + P0-5 authority/source
  └─ P0-7 Sage-owned React 首用装配
       └─ focused/full/typecheck/build/gate:strict
            └─ P0-8a 新 DMG 与安装验收
                 └─ P0-6 同安装副本真实模型回合
                      └─ P0-8b 同根第二进程读回
```

同一共享文件一次只允许一个 writer。Desktop 名册切片可与 Application Service 受控切片并行；`main/index.ts`、`main/app-service.ts`、`appservice/composition.ts`、route matrix 由主链 writer 串行修改。T03 已停止共享树写入；交接 diff 不 reset、stash、clean，不把别人的 edit-draft diff 算进 P0 的完成量。

## 4. 任务闭环

### P0-0 · 基线和验收身份

冻结 branch、HEAD、dirty/untracked、source 和现有 bundle fingerprint、既有 v19 artifact、policy/grant 来源、数据根、owner 清单与当前 gate Red。独立 evidence root 放在 `tmp/outputs/` 或 `packaging-sage/staging/` 的受控输出区。不能把未来 DMG hash 当本阶段前置；由 P0-8a 回填。

### P0-1/2 · Desktop projection 与显式 selection

保留已实现的 production `matter:null` parser、完整 matterList closed-world 验证、login 成功后仅 GET state、`matterId + expectedContextGeneration` CAS。构造同 partition 51 条事项且 active 指向被截掉的旧条目 Red；由 main-owned roster 显式保留 active row，或提供独立受信 active title projection。不能以裸 matterRef、未验证原始列表或 fixture 填标题。selection 后重新读权威状态，stale/refused 不本地激活。

### P0-B1/B2 · 设备草案与首个正式事项

先将 T03 六项竞态转成正式 Red：同一 draft A/B correlation、policy await 后登出、create/update/cancel grant 撤销、缺 frame/identity/policy/store 零调用。统一 `DeviceDraftId` 与磁盘 containment。`prepare-confirm`、`convert` 进入受控 device-local → `matter.create` workflow；保留独立 operation grant、确认绑定 caller/session、draft version、canonical intent、policy 和所选环境。`beginAttempt` 返回可判定的 CAS claim，只有 started 才进入 command pipeline；pending/dispatching/unknown 冻结内容，已转化不能再进 custody。late receipt 与 reconcile 只允许原 correlation、原 claim 改写记录。缺组织 policy/grant 时不可创建正式事项；不要用 seed、手写测试 policy 或 fixture 冒充产品首用。

### P0-3/4 · 工作区与受控关联

复用 `createWorkspaceAdoption` 的 owner 和 `readWorkspaceList`。main-only Electron picker 只接受用户选中的已存在目录；对 realpath、directory、permission 和回执路径精确核对，fresh follow 中唯一同 path/workspaceId 才报告 adopted；同目录已有一条则返回既有结果，有冲突则拒绝。改正当前“选择目录即写、创建按钮只改文案”的 UI 语义。`/.sage/matter/link` 为 local-write protected workflow，可在 context/select 前处理已正式创建的 matter；对 matter access、workspace fold、Identity/Policy、frame 与 dispatch 前 freshness 重新求值。`clear-default` 写 `default-cleared`，坏 trail 为 unavailable，不能折成 `read + empty`。link/default 成功后 CAS select，不自动从最近草案推断 active matter。

当前进度：`/.sage/matter/link` 已实现独立 read/write admission；`checkMatterRead()` 不重铸 ActiveContext actor scope；回执按本次 Matter 裁剪。React link→default→CAS 流经过 fixture 测试。详见 [ADR-0348](../adr/ADR-0348.md)。Native picker 的系统弹窗尚无 settle 证据，真实事项关联仍须同包验收。

### P0-5 · 策略来源与一致性门禁

`ACTION_AUTHORITY_TABLE` 已有四个 `draft.*` 和 `create-matter` 条目；它们只让动作可求值，不是 runtime grant。为 fresh root 明确由受治理 owner 提供的 `organization-policy.json` 来源与有效期、撤销、测试边界；未配置时持续 fail closed。同步 ADR-0323 D6 与 route matrix/gate 的 device scope 事实，先写会对旧错误描述判红的反向自测，再更新声明。stop/resume 的 effectClass、requiresDecision、running attempt 单活及 publication 仍是单独未裁定票，不作为首条 idle 会话前置。

### P0-A1/A2 · 当前 pin 的发送与回复事实

先用 current pin 的 Inbox `value.projections[sessionId].values.inbox[*].source.rpcId` 和 `session/page` 的 `throughSeq:-1`、`beforeSeq` 建立 Red，修正 Sage adapter 与 bridge 窄转发；不改 vendor/pin。记录 idle send 的持久 request/rpc/turn/assistant 关联；执行中发送前置拒绝，pending/deferred 在 Attempt 创建前分流。post-persistence deterministic refusal/not-dispatched 同步失败收口；dispatch throw 标 unknown 并只允许同请求查询。observer 以 durable cursor 对账，不先推进内存 seen 再关闭；仅当同请求的 terminal turn 与 durable assistant message 匹配才记 attempt-succeeded。`interrupted/forked`、历史无 baseline、stream 断线都保持具名待核对。provider/model 取实际 effective request/header，不取静态 requirement 冒充执行快照。

当前进度：A1 pin 形状、A2 idle/queue 门和同请求核对已有 focused/Host 测试；`sessionPersistence.open(id, 'read')` + `handle.read(endSeq, 1)` 的只读持久前缀证明使 live-only turn-end 不能关闭 Attempt（A2-T1/T2 实测：pin 0.2.0-rc.2 本次可用的读路径是 `open` → `handle.read`（→ `handle.close`）；不存在 `readFrom`）。Observer 失败仍可重试 closure，artifact edge 独立去重（[ADR-0349](../adr/ADR-0349.md)）。`attempt-started.executionSnapshot` 仍来自静态 requirement；当次 effective provider/model 只能用 `request/header` 真实读数对账，不得把静态字段升级为执行事实。P0-6/P0-8 安装副本未验收。

### P0-7 · 首用 UI 与可访问性

Sage-owned React 首页显示登录、工作区、事项、默认模型、idle composer 和 durable reply 的完整状态；unknown/executing/credential/policy/workspace 缺失显示具名 readiness。模型 `setDefault` 仍是本机默认、只影响下一次请求。AX/focus/Escape、约 320 CSS px reflow、reduced motion 和真实 Electron 截图逐项验收。REA/Qoder/Sanbao 仅作设计证据，不进入 runtime。

### P0-8a → P0-6 → P0-8b · 新内测 DMG 和同包回合

代码与 `gate:strict` 通过后，用新隔离输出根执行 Sage 专属 producer、producer contract、assemble、sign plan/sign-local、DMG plan/execute、`accept-dmg.mjs`。P0-6 只在该新安装副本、真实授权/grant 和有效凭据齐全时发出首条真实请求；记录脱敏 provider/model、`source.rpcId`、turn start/end、durable assistant、Attempt outcome。P0-8b 在同一数据根启动第二进程并回读该回复。缺凭据、policy、签名人工授权或清理失败时按事实写 blocked/skipped，不使用旧包或历史 completed 代替。

## 5. 验证命令与停止条件

```bash
cd "$(git rev-parse --show-toplevel)"
git status --short --branch
git diff --check
pnpm --dir apps/sage-shell test test/draft-custody-admission.spec.ts test/draft-custody-dispatch.spec.ts test/draft-custody-production.spec.ts test/draft-store.spec.ts test/draft-convert-custody.spec.ts test/workspace-adoption.spec.ts
pnpm --dir apps/sage-shell typecheck
pnpm --dir apps/sage-shell build
pnpm --dir apps/sage-shell test
pnpm run gate
pnpm run gate:strict
pnpm run gate:full
```

失败的 Red 先定位并补 Green，再运行依赖它的命令。测试必须经 `pnpm --dir apps/sage-shell test` 使用仓库 pinned Electron；开发机直接 `pnpm exec vitest` 的 Node 22 失败不能替代当前 pin 结果。`gate`、`gate:strict`、`gate:full` 和安装验收分别登记退出码、检查数、skip、failed。新包命令以 `packaging-sage/README.md` 为准；输出根必须唯一，不覆盖 `/Applications/Sage.app`。

任一条件出现即停止扩范围：没有真实 policy/provider/grant、同请求的 durable reply 不可证明、未知结果可能重复派发、路径越界、六项竞态未闭合、full gate 或签名清理失败。未跑的模型/GUI/DMG 步骤明确记为「未运行」。
