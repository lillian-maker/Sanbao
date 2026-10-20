---
title: Sage P0 收口执行计划（新会话任务书）
doc_type: workflow
module: sage-shell
topic: p0-closure-execution
status: stable
created: 2026-10-15
updated: 2026-10-15
owner: self
source: human+ai
---

# Sage P0 收口执行计划

- 上游计划：[P0 执行计划](2026-10-14-sage-ai-session-and-rea-p0-plan.md)
- 上游 tickets：[P0 tickets](2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- 根因审计：[P0 首条 AI 会话审计](../notes/implemented/process/2026-10-14-sage-p0-first-vertical-audit.md)
- 主决策：[ADR-0347](../adr/ADR-0347.md)（P0 主线）、[ADR-0348](../adr/ADR-0348.md)（matter link + A2 idle send）、[ADR-0349](../adr/ADR-0349.md)（durable turn closure）
- 本计划的来源：2026-10-15 一次只读多智能体分区深读（7 个分析面 + 1 次综合），每条事实带 file:line。原始分析产物在会话 transcript，不入库。

## 0. 执行者必读

1. 开工前读：`AGENTS.md`、`docs/pitfalls-playbook.md`、`docs/architecture.md`、[本机活动仓基线](../notes/implemented/process/2026-09-27-local-active-repository-baseline.md)、ADR-0160。
2. 保持 `no stage / no commit / no push / no reset / no clean / no stash`，除非本票显式要求或用户授权。
   - 计划内的显式提交要求：**P0-8a-5**（acceptance JSON 复制入 `docs/notes/implemented/packaging/evidence/` **并 commit**——tracked 才能作矩阵证据）。
   - **（2026-10-17 更正）** 此处原写「见决策 5、P0-8a-4」，两处引用均错：决策 5（第 38 行）裁定的是 **dirty 打包**，即「不在产包前提交」——方向相反，不是提交例外；P0-8a-4（第 168 行）是 DMG `--replace`，不含提交要求。
   - **用户授权记录（2026-10-17）**：用户就本计划 §0.2 的提交范围作出裁定。
     - 用户原话（第三次确认，此前两次为「1. 确认；2. 同意建议；3. 同意建议」与「1. 授权；2. 连同 sage-3f 的 UI 一起出新包收口」）：
       **「1. 授权；2. 连同 sage-3f 的 UI 一起出新包收口」**
     - 授权范围 = `2af26c11..e85b4b6f` 的 **8 笔**（`git rev-list --count 2af26c11..e85b4b6f` 实测值）：
       `96e311a8`、`07f75fec`、`e8de8ee9`、`f4aed804`、`d11a68d3`、`d5a660d0`、`67792b5f`、`e85b4b6f`。
     - **（2026-10-17 补记，sage-71 巡检指出）** 上表只覆盖该区间；其后另有 5 笔已在 HEAD 上。二者基线不同，均需登记归属：
       - `4705d780`（pin）、`933b3933`（桌面 UI 装配）、`0f888b92`（ADR-0362）—— **sage-3f 提交**，由用户裁定「连同 sage-3f 的 UI 一起出新包收口」覆盖。
       - `53cec5d2`（P0-8a-5 验收证据入仓）、`d0692edb`（P0-8a-6 矩阵引用）—— **助手提交**，均为本计划**显式要求**：P0-8a-5 明写「复制入 evidence/ 并 commit」；P0-8a-6 是其下游。
     - 参考：`git status --short --branch` 的 `ahead 14`（`origin/main..HEAD`）= 本记录 8 笔 + 补记 5 笔 + `2af26c11` 本身（它不在 origin/main 上）。
     - **授权只含 commit**，不含 push / reset / clean / stash。
     - 记录人：助手。用户已就此项三次裁定；前两次落盘被 auto mode 拦截。
3. 绝不动 `vendor/`、`vendor/dsh-desktop.pin`、`deepseek-harness`、凭据或 `/Applications/Sage.app`。
4. 逐文件核对归属；编辑前备份到 `~/.claude/file-history/`。
5. 一切测试/门禁数字**以命令输出为准**，不写死进文档（CLAUDE.md）。
6. **不得把 fixture 正例、放宽断言、`accepted`、历史绿灯当作完成。**

## 1. 已批准的决策（2026-10-15，用户裁决）

| # | 决策 | 裁定 | 落地位置 |
|---|---|---|---|
| D1 | organization-policy 供给 | **(a)** 维持 [ADR-0188](../adr/ADR-0188.md) 原裁决：`$SAGE_ROOT/organization-policy.json` 为实例级权威，手动配置 + 文档样例；不新增产品决策。仅补 provision 样例与 sha256 记录 | P0-5-T3 |
| D2 | grant 表新增 | **(a)** 在 `ACTION_AUTHORITY_TABLE` 新增 `draft.prepare-confirm` 与 `draft.convert` 两行（四维齐全）；**(b)** convert 的 precheck **同时要求** `create-matter` grant（分层，不合并） | B2-T2、P0-5-T3 |
| D3 | ADR-0323 D3 修订 | **(a)** 把 prepare-confirm/convert 迁入 main-owned admission。**新开 ADR-0351** 记录修订（原计划预留 ADR-0350，该号最终归 P7-O1 登录收敛）。必须正面重答 [ADR-0323](../adr/ADR-0323.md) 备选表的旧否决理由，不得只改结论 | B2-T3 |
| D4 | 烧卡语义 | **(a) 分层**：precheck 拒绝（读草案/铸卡/consume **之前**）→ 零消耗、零 Attempt；claim 后运行期拒绝（policy/session/frame 漂移）→ 消耗卡 + attempt 记 failed | B2-T2、B2-T1 |
| D5 | 提交 vs dirty 打包 | **(b) dirty 打包**：不在产包前提交，evidence 诚实标注 `relevantTrackedWorktreeClean=false` + input byte digests。**仅对内测成立**，非可复现 | P0-8a-0、P0-8a-5 |

### D1 的硬约束（来自实机排障）

policy **必须在首启之后**写入新根。首启前预放 `organization-policy.json` 会拒装 bundled profile → 白屏。操作序列：新 root → 首启落 pristine → 再写 policy → 记录 sha256。

### D5 的反方记录（必须保留）

dirty 产物的唯一 provenance 是字节摘要，**别人无法从 commit 复现**。若将来要公开发布/公证，必须补一次基于 commit 的产包。本决策**不覆盖**公开发布场景。

## 2. 三处硬缺口（已 file:line 核实）

### 缺口 1 · A2 的 durable-end 依赖不存在的 API（最严重）

`sessionPersistence.readFrom` 在 **pinned runtime 0.2.0-rc.2 里不存在**（`staged lib/types/` 全树
`grep -rn readFrom` 计数 = 0）。该结论不受下方更正影响。

**精确 API 面**（dmg-08 staged 包实测，2026-10-17）：

| 面 | 成员 | 位置 |
|---|---|---|
| `SessionPersistence`（service，abstract class） | `create(header, options?)`、`open(id, access, options?)`、`flush()`、`stat(id, options?)`、`list(options?)`；另有 `identity: symbol` 与 `constructor(ctx)` | `lib/types/index.d.ts:99`；方法在 `:110` / `:124` / `:136` / `:151` / `:157` |
| `SessionHandle` | `read(offset?, length?, options?)`、`append(events, options?)`、`flush(options?)`、`close()`；另有 `id` / `header` / `inheritedEventCount` / `access` | `lib/types/handle.d.ts`；方法在 `:75` / `:88` / `:99` / `:105` |

**关键纠正**：`read` 的签名是 `read(offset?: number, length?: number, options?)`，
**支持定点范围读**，不是只能顺序读。原文「staged 包只有 `open`/`handle.read`」
容易被读成「无法定点读历史」，会误导后续修 RD-5/D4 的人。
同理，「handle 面只有 read」也不准确 —— handle 另有 `append` / `flush` / `close`。

更正依据见 RD-3（`docs/plans/2026-10-16-sage-p0-residual-defect-tickets.md`）。

- 假绿来源：focused test 用手写 `{readFrom}` provider 注入掩盖（`host-readonly-bridge.spec.ts:1420-1421`）；gate 只断言源码文本（`sage-route-authority.mjs:1079-1083`）；ADR-0349:29、Note:30、plan:85、audit:48 把 readFrom 记为「当前 pin API」。
- **推断**（待 A2-T1 实测）：真实 Host 的 closure 必答 `bridge-provider-unavailable`，attempt 无法收口。

### 缺口 2 · B2 的 precheck 缺失 + 三例假绿

- 无 main-owned precheck：`composition.ts:681` 先读草案、`:694` 先 consume 花卡；唯一 identity/policy 求值在 `runCommand` 内（`app-service.ts:343-375`），即**花卡之后**。生产 prepare 端口只做登录门（`index.ts:426`）。
- 三例 negative 是 fixture-positive：harness（`spec:175-199`）未接 `draftPrepareConversion`/`actionConfirmations`，route 在 provider 缺失短路处即返（`composition.ts:677-679`、`729-731`），**无法区分 precheck 有无**。

### 缺口 3 · 登录 UI 的 deadline 失配

`page.tsx:1222-1226` 用 **5s** abort，OIDC 是 **5min** 人工流（`oidc-config.ts:8`）。登录成功后 UI 永停「登录中」+「账号操作未能送达服务」。2026-10-15 dry-run 实测：`/.sage/bootstrap` 返 `auth: signed-in`（displayName PrayChow）、`/.sage/state` 返 `authenticated`，而渲染器仍显示登录中。

### 缺口 4 · 权威旁路（B2 射程外，收口后单开审计票）

`/.sage/actions` 与 `/.sage/actions/prepare` 通用路径可用 renderer 自报 intent 铸卡/执行含 `create-matter` 的命令（`route-skeleton.ts:220-250`、`:1601-1613`；`composition.ts:770-814`）。B2 收口后必须单开审计，不得声称全族已收口。

## 3. 关键路径

```text
P0-0-F1 → P0-0-F2 → P0-0-F3（归因 → 证据冻结 → 基线验证链）
  → B2-T1 → B2-T2（三例改真 Red + positive control → main-owned precheck 与 consume/claim 顺序）
  → A2-T1 → A2-T2 → A2-T3 → A2-T6（pinned 读面实证 → durable-end 重接 → closure 不变量 → 文档事实修正）
  → P7-O1（登录收敛：5s 失配修复 + 有界轮询 + 回执语义）
  → P0-5-T1 → B2-T3（route matrix/gate 声明串行收口；ADR-0323 修订落 **ADR-0351**）
  → P0-5-T3（fresh-root provisioning 样例，含新增 grants）
  → A2-T4（真实 Host 同连接 Inbox/page 读数；漂移则回 Phase 1 修补并重跑门禁，必须在打包冻结前）
  → P0-8a-0（源码冻结 + typecheck/build/test + 三 gate 分项登记）
  → P0-8a-1 → P0-8a-2 → P0-8a-3（用户：SecurityAgent×2）→ P0-8a-4（用户确认归档后用 --replace）
  → P0-8a-5（accept receipt passed=true + 证据入库 tracked）→ P0-8a-6（矩阵仅 electronAcceptance 引用）
  → P0-6 回合（同安装副本 + 同数据根，一次回合多腿）
  → P0-8b（同根第二进程读回）→ P0-closeout
```

## 4. 阶段与任务

### Phase 0 · 冻结、归因与单 writer 决界（P0-0）

**并行**：否。**singleWriter**：主链整合者一人；本阶段只读核对 + 证据写 `tmp/outputs/`，不碰业务文件。

- **P0-0-F1 · 归因清单**（offline）：逐文件核对 81 M + 17 ?? 的 owner 与任务 id（含 `src/main/matter-link-admission.ts`、`src/product/app/desktop/matter-selection.ts`、`test/draft-custody-production.spec.ts`、P0 计划/ADR-0347–0349/Note、v20 acceptance JSON）。产出提交/快照建议。不 reset/clean/stash。提交与否见 D5。
- **P0-0-F2 · 证据冻结**（offline）：冻结 branch/HEAD、dirty/untracked、source 与现有 bundle fingerprint、v19/v20 artifact sha256、官方根 policy 现状、数据根与 evidence root。v20 标注 dirty + pre-B2 仅作历史对照。
- **P0-0-F3 · 基线验证链**（offline，命令）：`git status`/`git diff --check`；focused canonical 集（计划 §5）；typecheck；build；全量 suite；`pnpm run gate`。exit code 与 failed/skipped 全量留档至 `tmp/outputs/tmp-p0-baseline-<date>/`。**数字以命令输出为准。**
- **P0-0-F4 · 单 writer 决界公布**（offline）：公布 writer 映射与 lane 划分（见 Phase 1）。旧探针与旧证据标为历史对照。

**退出判据**：归因清单无孤儿 P0 文件；冻结记录与基线命令输出落隔离证据目录；writer 映射公布；「三例 B2 negative 是假绿」以**基线重跑读数复核**（静态结论 → 实测确认）。

### Phase 1 · 离线主链修复（多 lane 并行，共享文件单 writer）

**并行**：是（lane 间并行、lane 内串行）。
**singleWriter**：
- **AS lane** = `composition.ts` / `contracts.ts` / `app-service.ts` / `index.ts`（`draft-store.ts` 在 B2-T2 与 B1-T3 之间串行）
- **SM lane** = `session-channel.ts` / `session-turn-close.ts` / `bridge-endpoints.ts`（其 `index.ts` 编辑与 AS lane 队列串行）
- **RT lane** = `route-authority-matrix.json` + `sage-route-authority.mjs`/`.test.mjs`（B2-T3 与 P0-5-T1 同一 writer 串行）
- **DT lane** = `page.tsx` / `settings-view.tsx` / `client.ts` / `model-selector.tsx` 单写
- test 文件级单写：`desktop-matter-admin.spec.tsx`（OFF-1+OFF-5 合并一人）、`app-service-wiring.spec.ts`（OFF-3）、`matter-link-admission.spec.ts`（OFF-2）、`workspace-adoption.spec.ts`（OFF-4）

**任务**：

- **B2-T1 · 三例 negative 改真 Red + positive control**（offline）
  - files：`test/draft-custody-production.spec.ts`、`test/support/draft-custody-ports.ts`
  - red：harness 接入真实 `draftPrepareConversion`/`actionConfirmations`（可 spy/卡计数）/`draftBeginAttempt`/`draftMarkDispatched`/`draftNoteAttempt`/`draftSettleAttempt` 后，三例在当前生产代码下必须失败，且失败源是**可观察副作用**（卡数/consume 再读/attempt 字段/custodian spy）。
  - green：三例只有在 precheck 先于「读草案/铸卡/consume/beginAttempt」具名拒绝时通过（响应含 code+stage；卡数不变；attempt 未建立；spy 零调用）。**新增 positive control**：补齐全套真实 grant 后同一 route 走到 custodian，排除「一律拒绝」冒充 Green。
  - verification：`pnpm --dir apps/sage-shell test test/draft-custody-production.spec.ts`；`pnpm --dir apps/sage-shell typecheck`
  - evidence：变更前真实 Red 输出（含每例副作用读数）；变更后退出 0；harness diff；「删掉 precheck 该三例必红」的对照说明。**禁止只保留 state 字符串断言。**
  - risk：medium

- **B2-T2 · prepare-confirm/convert main-owned precheck + 顺序裁定**（offline）
  - files：`appservice/composition.ts`、`appservice/draft-custody-admission.ts`、`appservice/contracts.ts`、`main/app-service.ts`、`main/index.ts`、`main/action-authority-table.ts`、`test/draft-convert-custody.spec.ts`、`test/draft-store.spec.ts`、`test/draft-confirmation.spec.ts`
  - dependsOn：B2-T1
  - red：缺 route caller / 登出 / frame 非 ready 或污染 / 缺精确 operation grant（按 D2 裁定集合，含 create-matter）/ 缺 authority 或对应端口时，两条 route 必须在读草案、铸卡、consume、beginAttempt **之前**具名拒绝，且零卡、零 attempt、零 custodian。
  - green：按 **D4 分层**——precheck 拒绝零消耗零 Attempt；claim 后运行期拒绝消耗卡 + attempt 记 failed。与 custody 家族同源准入。保持既有 prepare→card→consume→claim→runCommand→settle 正路径。
  - verification：focused 三 spec + `draft-custody-production.spec.ts`；typecheck
  - evidence：每类拒绝的具名 code+stage；正路径跑通 custodian；两个互斥 spec 按 D4 对齐的 diff
  - risk：high（触及共享 main 面 + 影响既有已接受行为）

- **B1-T3 · legacy settle 分支与 commitConversion 通道裁定**（offline）：只读盘点受支持数据根 attempt 记录（有无 `draftVersion`/`intentDigest`）。保留 = 补显式测试 + Note 标迁移态；移除 = Note/ADR 记录依据。**不得在无盘点下移除。**
- **B1-T4 · 固定版 lib 竞态反例仪器重建**（offline）：按新契约（`readAttemptCorrelation` + correlation 化 commit/note）改写探针，对固定版 lib 产出 no-stale-mutation 证据（记录 src+lib hash）。旧探针保留为历史对照。
- **A2-T1 · pinned runtime durable 读能力实证**（offline）：probe materialize profile 的 `sessionPersistence` 服务面；对物化 runtime 包内容/类型断言 provider 面。**若证伪「readFrom 缺失」立即改判并保留原始输出。**
- **A2-T2 · durable-end 改用 pinned 实存读面**（offline）：`open` read handle + `read(endSeq,1)` 取持久连续前缀，仅当恰 `endSeq` 的 `turn/end` 且 kind 匹配返回 `{persisted:true}`。不 flush、不泄漏内容/机器路径。负例（另一 session、seq 不符、kind 不符、provider 缺失）全拒绝。把 gate 的源码文本断言替换为合同测试。
- **A2-T3 · closure 不变量补测**（offline）：proof 不可得 → Attempt 保持 open；同 edge 可重试；无 false success。
- **A2-T6 · readFrom 相关文档事实修正**（offline）：ADR-0349:29、Note:30、plan:85、tickets、audit:48 对 readFrom 的「当前 pin API」陈述改为与 T1 实测一致。一份事实一个家。
- **P0-5-T1 · device-scope 机器事实入 gate/selftest/matrix**（offline）：先写对旧错误描述判红（`sage-route-authority.mjs:1694-1696`）的反向自测，再新增 device-draft 精确检查。计数变化以命令输出为准。
- **B2-T3 · convert/prepare-confirm 声明同步**（offline，在 P0-5-T1 之后同 writer）：matrix 两行改为与 source 探测一致的 admission 声明；gate 内嵌 note 移除「the convert route stays outside the family」旧句；**ADR-0351**（ADR-0323 D3 修订，按 D3）+ Note 四段 + tickets 状态行。
- **P0-5-T3 · fresh-root provisioning 记录**（offline + 需批准）：来源/有效期/撤销/测试边界写入 Note + ADR；provisioning 样例与 `ACTION_AUTHORITY_TABLE` 的关系按 [ADR-0352](../adr/ADR-0352.md) D2 为「**超集**」（58 条 = 31 条表内 + 8 条表外惰性 + 19 条读取 grant；2026-10-16 由 39 条修订，见 [ADR-0358](../adr/ADR-0358.md)；**2026-10-19 由 RD-1 订正为 31+8**，`session.resume`/`session.stop` 随 [ADR-0370](../adr/ADR-0370.md) 进表内），不是全等（含 `draft.custody×4`、`matter.link×4`、`workspace.adopt`、`matter.create`；新增 `draft.prepare-confirm`/`draft.convert` 按 D2 落）。
- **P7-O1 · 登录链路收敛**（offline）：4 个红用例（abort 后无假文案；pending→signed-in 自动收敛（有界轮询）；200-code 拒绝回执具名；pending 菜单/设置页重读入口）。登录请求去 5s 截断；signed-in 后触发一次 state 重读；logout 回归。附 Note + ADR（ADR-0015）。
- **P7-O3 · 侧栏与 composer chip 绑定真实 state**（**production**，重排首位）：侧栏 workspace 行去硬编码（`page.tsx:972`），composer 两 chip 补绑定断言。见 [ADR-0354](../adr/ADR-0354.md)。**2026-10-16 已落地**（[ADR-0356](../adr/ADR-0356.md)）。
- **P7-O2 · composer 首用具名 readiness**（**production**，重排次位）：executing/unknown/credential/policy/workspace 前置禁用与具名文案；当前 `sendBlocked`（`page.tsx:1160-1165`）只覆盖三态，`:1183` 的 `disabled` 不消费 executing。见 [ADR-0354](../adr/ADR-0354.md)。**2026-10-16 部分落地**（[ADR-0359](../adr/ADR-0359.md)）：用户裁定只修 `executing`；`credential` / `policy` 登记为受阻（前置工作是主进程侧投影，非 composer 小改）。
- **P7-O4 · composer 默认模型首屏**（**production**，已裁数据源）：首屏三态 label；附 ADR-0340 lazy 取舍说明。`catalogDefault` 在唯一调用点从不传入（`page.tsx:1383-1400`）。**数据源已裁定但落地受阻**（2026-10-16）：用户选「用既有的 state/bootstrap 投影」；实测该投影不携带默认模型名（见 [ADR-0360](../adr/ADR-0360.md)）。唯一真源 `catalog()` 是请求，挂载期取即违 ADR-0340 D4。阻塞点已从「缺裁定」变为「缺数据通路」；三条候选通路各需动 ADR 或公开契约。
- **P0-5-T2a · 四入口具名拒绝（契约层）**（**production**）：为 `context/select`、`matter/link`、`draft.create`、`session/send` 的公开契约补具名 code 通道，把 kernel 的 `policy-provider-unavailable` 传到 route 层。`draft.create` 需改 `DraftStatus` 契约（`contracts.ts:1682-1685` 无 `code` 字段）。见 [ADR-0353](../adr/ADR-0353.md)。**2026-10-16 已落地**（[ADR-0357](../adr/ADR-0357.md)），但**具名 code 对 `session/send` 不是无条件可达**：裸 fresh root 上活动上下文永不激活（生产激活路径只有 `selectActiveMatter` → `ActiveMatterContext.select`，`src` 内 `.activate(` / `.replace(` 零命中），send 先红在 precheck 的 **context 步**，落 `protected-effect-unavailable`。具名 code 需先有活动上下文。见 [ADR-0357](../adr/ADR-0357.md) 的 Consequences 段。
- **P0-5-T2b · send 路径准入前写盘（顺序层）**（**production**）：消除 `session/send` 在 policy 准入前建 sqlite 库（`composition.ts:872-884` → `session-prompt-prepare.ts:95` → `business-matter-event-store.ts:1310`）。两条候选路径（移 admission 之后 / 限定前三入口），需附 ADR-0290、ADR-0293 的迁移与回退方案。见 [ADR-0353](../adr/ADR-0353.md)。
- **OFF-1+OFF-5 · desktop-matter-admin.spec.tsx 负例**（offline，单 writer）。
- **OFF-2 · matter-link-admission 负例**（offline）：corrupt trail → unavailable 且 write=0；write 抛错 → `matter-link-outcome-unknown` 零重派；重复 link 不追加。
- **OFF-3 · link 组合装配正例**（offline）：经 `createSageAppServiceProviders` 在 inactive context 下走通 link/set-default/clear-default。
- **OFF-4 · workspace-adoption 负空间断言**（offline）：所有场景 `bridge.calls` 无 `directory/pick`。

**退出判据**：每 lane focused 全绿且 Red→Green 输出留档；typecheck 0；无共享文件双写；A2-T1 结论落档；B2 三例在「删掉 precheck 必红」对照下真 Red 且 positive control 绿；P7-O1 四红转绿；tickets/plan 状态行与 ADR/Note 登记；未运行项如实标注。

### Phase 2 · 打包前置：真机早腿与三 gate 终跑

**并行**：否。**singleWriter**：无源码 writer（冻结状态）；证据写隔离根。若 A2-T4/OS-1 引发修补，回 Phase 1 由原 lane writer 修改后重跑受影响门禁。

- **A2-T4 · 真实 Host 同连接 Inbox/page 读数与 rpcId 归因**（needs-real-machine，需真实登录）：定位同 request 的 user/message（`source.rpcId`）与 turn；另一 rpcId 不误配；日志脱敏。
- **OS-1 · native workspace picker Electron probe**（needs-real-machine）：仿 `electron-p0-1-roster` 模式。case1 取消 → cancelled、Host create 零调用；case2 选已存在目录 → adopted、`workspace/create` 恰一次、fresh follow 读回同一 workspaceId+canonical path。绿色腿需受治理 policy/grant（依赖 Phase 1 的 provisioning，否则按事实记 blocked）。
- **P0-1/P0-2 Electron 腿**（needs-real-machine）：完成 roster probe 的「选择后 state reread」半边（probe 头注释自标 TODO）。
- **P0-8a-0 · 源码冻结 + 预验收验证链**（offline，命令）：`git status`/`git diff --check` 干净登记；typecheck/build/test；`gate`、`gate:full`、`gate:strict` 三者**分别登记** exit/检查数/skip/failed。输出入 `tmp/outputs/p0-8a-<date>/`。

**退出判据**：真实 Host 读数证明 rpcId 归因（或修补后重跑至全绿）；dialog probe 两 case 落档或按事实 blocked；三 gate 退出码与计数分别登记；源码冻结记录完成且 writer 停写声明发布。

### Phase 3 · 新内测 DMG 与安装验收（P0-8a）+ 安装副本基线

**并行**：否。**singleWriter**：`packaging-sage` 隔离 staging root 唯一；`release/` 由用户在归档 v20 后确认替换；evidence 根唯一。

- **P0-8a-1 · produce inputs**（offline，命令）：`export PACKAGING_STAGING_ROOT=<new 绝对路径>`；`produce-inputs.sh --replace`；`producer-contract-test` PASS。
- **P0-8a-2 · assemble + sign plan**（offline，命令）：路径全部用 `$PACKAGING_STAGING_ROOT`；`assemble.sh` 后 `sign.sh --plan`（非变更）。
- **P0-8a-3 · sign-local --execute**（needs-user）：SecurityAgent ×2 人工批准（add/remove trust）。完成后核对 0 identities、无 `.local-signing.*` 残留。cleanup 未决即以非 0 退出并留恢复材料 → **直接停止**。
- **P0-8a-4 · DMG plan → execute --replace**（needs-user 确认）：先按 v19 先例归档 v20 DMG 到 `archive/snapshots/dmg-v20-release/`，再 `--replace`。记录新 sha256/treeSha。
- **P0-8a-5 · accept-dmg 新 evidence**（needs-real-machine）：前台、非沙箱、`env` 前缀执行；`passed=true`；acceptance JSON 复制入 `docs/notes/implemented/packaging/evidence/` 并 commit（tracked 才能作矩阵证据）。
  - **（2026-10-17 更正）`passed=true` 的证明范围窄于字面。** `accept-dmg.mjs:634` 只断言
    `assert.equal(existsSync(sageRoot), false, 'fresh SAGE_ROOT must not exist before first launch')`，
    **无并发写入者相位**（全文件 `grep writer|concurrent|.DS_Store|noise` 零命中）。
    实测 dmg-08 那次的 `sage-root` 目录 `birth 07:22:19`、其 `.DS_Store` `birth 14:05:26`/`14:08:21`
    —— 间隔 6 小时 43 分，即首启成功时 `.DS_Store` 尚未出现。
    故该判据只证明「**无并发写入者的首启**通过」。RD-6（`.DS_Store` 与 artifact 树不变扫描的竞态）
    因此不被此仪器覆盖：真机 27 秒间隔即失败，accept-dmg 却全绿。
    **closure 引用 accept-dmg 时必须带这个限定。**
- **P0-8a-6 · 矩阵行更新**（offline）：仅 `electronAcceptance` 维度引用新 tracked 证据；**不得升 integrated**。
- **P7-E2 / P7-E3 / P7-E4**（needs-real-machine）：baseline 相位（Escape/activeElement/320-660-1440 reflow/截图对钉）；首用面 AX 断言（`Accessibility.getFullAXTree`）；reduced motion computed 断言。

**退出判据**：`acceptance-result.json` `passed=true` 且已 tracked；v20 已归档；baseline/AX/motion 证据落档并对钉新 DMG/installed tree；矩阵 check 全绿。

### Phase 4 · 同安装副本真实回合（P0-6 回合：一回合多腿）

**并行**：否。**singleWriter**：回合操作者一人；`SAGE_ROOT` 唯一；证据目录唯一；**不写凭据进日志**。

- **准备**（needs-user）：新 root 先首启落 pristine → 之后写 `organization-policy.json` 并记录 sha256（**D1 约束**）；**凭据走应用内模型页实例 API Key 卡写入**（`/.sage/credentials`，ADR-0334；**`DEEPSEEK_API_KEY` 不得经 launch env 注入**——`packaging-sage/scripts/accept-dmg.mjs:264-269` 的 `buildLaunchEnvironment` 白名单不含它，按 env 注入的凭据不会到达应用）；真实 Logto 人工浏览器完成。
- **P7-E1 · 登录收敛记录**（needs-real-machine）：点击登录 → bootstrap pending → 浏览器完成 → 无人工动作收敛 signed-in；无「未能送达」文案；token 不进日志；重启 signed-out 为预期（内存 vault）。
- **P0-5-T4 · fresh-root 诚实不可用 → 供给后不重启重求值**（needs-real-machine）：未供给时 selection/link/draft/send 具名拒绝零写；写入 policy 后同一进程下一次请求即重新求值。
- **OS-2 · picker→adopt→state 读回→link→set-default→CAS select→composer 可见**（needs-real-machine）：取消零写；失败具名且不重跑 create-matter；回执 contextGeneration 递增。
- **B2-T4 · 有真实授权 draft→confirm→convert；缺授权零写**（needs-real-machine）：真实 custodian；converted + matterRef 读回；同卡二次使用被拒；双击/重放不产生第二条 Matter stream。
- **B1-T2 · 撤销授权零写、晚到回执不覆盖、signout 不 commit**（needs-real-machine）：隔离根 draft 目录前后逐文件 hash 一致。
- **A2-T5（=P0-6）· 一次 idle queue send 全链闭环**（needs-real-machine）：`source.rpcId` → turn start/end completed → durable assistant → attempt-succeeded 一一对应；request/header effective provider/model **独立读数**（与静态 executionSnapshot 不等时**保留不一致**）；unknown 不重发；失败时稳定脱敏 code。
- **P7-E5 · 真实数据下 320/660/1440 reflow**（needs-real-machine）。
- **P7-O2/O3/O4 行为真实 UI 复核**（needs-real-machine）。

**退出判据**：所有腿在同一 copy/root 上落档、证据脱敏（无 token/raw payload/机器路径）；四链对齐成立；任一不可用腿按事实 blocked/skipped 并写明 code。

> **（2026-10-17 补充）「同一 copy/root」已被满足，但那个 root 是升级根。**
> 六条腿的 `root` 实测全部是 `~/sage-p0-turn2-20261016` —— 该根由 dmg-07 创建，
> dmg-08 在其上就地升级了 profile（`bundled profile upgraded`，
> `profileManifestSha256` `4c8c1d94` → `3a26da40`）。
> 故本段判据成立的是**升级路径**；**全新安装路径（新用户拿到 DMG 后走的那条）未验证**，
> 被 RD-6 阻断。在解除 RD-6 并用新裸根重跑至少一条真实回合之前，
> 不得宣称「经真实回合验证的 DMG」。

### Phase 5 · 同根第二进程读回与 P0 收口

**并行**：否。**singleWriter**：收口 writer。

- **P0-8b · 同根第二进程读回**（needs-real-machine）：落定 harness 形态（**仓内受控 probe 登记 test manifest**，推荐——机制守代替纪律；或文档化手动 CDP）。同 `SAGE_ROOT` 读回同一 durable reply，内容哈希与第一进程一致。
- **P0-closeout · 收口**（offline，命令 + 文档）：在冻结源码上终跑 `gate:strict`（0 skip）+ 构建 + full suite；与 DMG acceptance、P0-6、P0-8b 结果分别记录；按 [audit](../notes/implemented/process/2026-10-14-sage-p0-first-vertical-audit.md) 关闭判据逐项对账；tickets/plan 状态行与 Note/ADR 编号登记；未运行项如实列「未运行」。

**退出判据**：第二进程读回证据 + 终跑输出 + 文档指针齐；closure checklist 逐项绿或有具名 blocked 与原因；无任何以 accepted/fixture/历史绿灯冒充完成的陈述。

## 5. 验证命令

```bash
cd "$(git rev-parse --show-toplevel)"
git status --short --branch
git diff --check
pnpm --dir apps/sage-shell typecheck
pnpm --dir apps/sage-shell build
pnpm --dir apps/sage-shell test
pnpm run gate
pnpm run gate:strict
pnpm run gate:full
```

测试必须经 `pnpm --dir apps/sage-shell test`（pinned Electron 43.3.0）。开发机直接 `pnpm exec vitest`（Node 22）结果**不作数**。

## 6. 风险

1. **A2 假绿与文档陈旧**（P-01/P-02/P-07 复发形态）：未按 A2-T1/T2/T6 收口前，任何「A2 已闭环」陈述都是未验证事实被钉进出货面。
2. **B2 三例 negative 假绿可能复活**：只改断言文本或复用该 harness 取 Green = 仪器假绿。必须以副作用读数 + positive control 为判据。
3. **未裁定冲突制造「一条事实多个家」**：ADR-0323 D3 与 ADR-0347 D8 直接冲突；不先裁定就同步声明会再造 P-07。→ **D3 已裁定，落 ADR-0351。**
4. **烧卡语义两 spec 互斥**：→ **D4 已裁定分层。**
5. **同包判据张力**：closure 要求同新安装副本；dev 腿只能标 interim。
6. **打包链外部门与资源风险**：SecurityAgent ×2、`release/` --replace、fresh root pristine、16GB 机器 jetsam 误伤（前台非沙箱执行）、签名清理失败即停。
7. **v20 身份与证据入库陷阱**：v20 = dirty + pre-B2；acceptance JSON 未跟踪，而矩阵证据要求 git-tracked。不得复用为 closure 证据；替换前必须归档。
8. **单 writer 互踩**：98 项 dirty 树上多文件多 lane 交叠；违反串行会造成丢改动与假冲突解决。
9. **权威旁路面残留**：`/.sage/actions` 通用路径（见缺口 4）；B2 收口后必须单开审计票。
10. **gate 三态与等价性未实证**：`gate:full` 从未有记录运行；必须三者分别运行登记。
11. **`.sage/state` 归因纠偏**：dry-run 的 `projection-read-unavailable` 更可能对应**未登录的 `initial-context` stage**，而非缺 policy（`main/app-service.ts:461`；失败 stage 只有 caller/initial-context/fresh-scope/read）。**该结论需带 stage 的复测后才可写入文档。**
12. **executionSnapshot 静态 requirement 与 request/header 实证必须并存**：禁止把静态字段升级为执行事实。
13. **206 行矩阵**：单维 verified 不得升 integrated。
14. **登录修复若只做 renderer 侧**：其他 login 消费者（login-probe 等）仍可能 abort/超时；P7-O1 需对全部 login 消费者一致处理。

## 7. 停止条件

1. 缺真实 policy/provider/grant/凭据：相关腿记 blocked/skipped；禁止 fixture/seed/Host ready 冒充；不得调用付费模型、不得记录凭据值。
2. 同请求 durable reply 不可证明（rpcId→turn→durable assistant→attempt 不能对齐）：停止 closure 宣称，Attempt 保持 open。
3. unknown 结果可能重复派发：禁止普通重发，只允许同请求查询。
4. 路径越界、renderer/回执自报 path 成为 trusted root、或 route 要求 renderer 提交 main-owned authority：停止该 route 推进。
5. 六项 device-draft 竞态未闭合（含安装副本复核）：停止 B1/B2 收口。
6. full gate 或签名清理失败：停止打包推进；`sign-local` cleanup 未决即以非 0 退出并留恢复材料。
7. 需要自动铸 owner grant、seed 代替产品配置、放宽断言、fixture 抬升或历史绿灯冒充完成：停止并改判。
8. 需要改 pinned vendor（`deepseek-harness` / `vendor/dsh-desktop` / pin）才能让 Host 通过：停止，单开决策；A2-T1 若证伪「readFrom 缺失」则立即改判分析结论。
9. 只能凭 turn/end、历史 completed、静态 requirement 或 UI streaming 宣称 reply 完成：停止。
10. 人工 SecurityAgent trust 未批准或签名/cleanup 缺失：停止 P0-8a。
11. 复制 REA/Qoder/Sanbao runtime 或用其页面充当 Sage 完成：停止。
12. **首启前预放 `organization-policy.json` 或任何非 pristine 文件进新根：停止并改操作序列。**
13. 未跑项必须如实写「未运行」；任何以口述、未跑命令或写死数字代替命令输出的验收无效。
14. 同包同根判据被分包/分根替代，或 dev 腿被当作最终 Green：停止 closure。

## 8. 待批准的子决策（执行中遇阻时上报）

- D2 的 grant 四维具体值（`actionScope`/`effectClass`/`requiresDecision`）需在执行时逐行确认。
- 决策 11（legacy settle 分支去留）：若盘点无 legacy 实例，移除需用户批准。
- 决策 12（验收样例 `expiresAt` 规范，建议 ≥1 年）与 `policy-not-active` 文案归属。

## References

- [P0 执行计划](2026-10-14-sage-ai-session-and-rea-p0-plan.md)
- [P0 tickets](2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- [P0 审计](../notes/implemented/process/2026-10-14-sage-p0-first-vertical-audit.md)
- [ADR-0347](../adr/ADR-0347.md)、[ADR-0348](../adr/ADR-0348.md)、[ADR-0349](../adr/ADR-0349.md)
- [ADR-0188](../adr/ADR-0188.md)（organization policy provider）
- [ADR-0323](../adr/ADR-0323.md)（draft custody family；D3 待修订）
- [打包 README](../../packaging-sage/README.md)
