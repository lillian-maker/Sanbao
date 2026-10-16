---
title: Sage 首条 AI 会话与桌面首用 P0 tickets
doc_type: workflow
module: sage-shell
topic: ai-session-rea-p0-tickets
status: stable
created: 2026-10-14
updated: 2026-10-14
owner: self
source: human+ai
---

# Sage 首条 AI 会话与桌面首用 P0 tickets

- 依赖和完成判据：[P0 执行计划](2026-10-14-sage-ai-session-and-rea-p0-plan.md)
- 证据与根因：[P0 审计](../notes/implemented/process/2026-10-14-sage-p0-first-vertical-audit.md)
- 决策范围：[ADR-0347](../adr/ADR-0347.md)

## 执行规则

- 同一共享文件一次只有一个 writer。先核对 `git status`/diff/owner，编辑前备份到 `~/.claude/file-history/`。不 reset、clean、stash、stage、commit 或 push。
- 每票分别报告 Red、Green、typecheck、build、focused/full suite、gate、Electron 和未运行项。单元 Green 不等于 production route Green；安装包验证与真实模型回合另计。
- 不修改 vendor、pin、deepseek-harness、旧发布链、`.env`、凭据或 `/Applications/Sage.app`。缺组织 policy、grant、凭据和 provider 时 fail closed，不使用 seed/fixture/Host ready 冒充生产。
- 生效合同改动优先验证既有使用者的兼容要求。明确保留旧 active-session draft admission，且把旧 route fixture 与 device-local route 合同区分；不以放宽断言获得 Green。

## P0-0 · 当前 source、owner 和证据身份

**Owner**：主链整合者。**依赖**：无。**Allowed files**：本计划/审计、隔离 `tmp/outputs/` 证据；其他只读。  
**Red**：dirty source、旧 v19、新 bundle/DMG 或不同 root 被写成同一代；早前记录的「gate 额外失败无完整输出」在复跑中未复现（当前只为单一失败项），不得据此继续称其存在。  
**Green**：冻结 branch、HEAD、dirty/untracked、source/bundle fingerprint、policy/grant 来源、owner 和数据根；旧证据单列，新 DMG hash 留给 P0-8a。  
**验收**：只读核对，无业务 mutation。**停止条件**：来源、artifact 或输出根无法证明独立。

## P0-1 · Production Desktop session 与第 51 条事项

**Owner**：Desktop 名册 worker。**依赖**：P0-0。**Allowed files**：`apps/sage-shell/src/main/matter-list.ts`、`src/product/app/desktop/session.ts`、必要时 `client.ts`、对应名册/parser tests；不修改 Application Service。  
**Red**：同 partition 51 条、合法 active context 指向被截断的旧事项，`parseDesktopSession()` 返回 null；malformed list、signed-out、错 workspace/link 却形成可发送 candidate 也判红。  
**Green**：main-owned 名册保留 active row 或提供独立受信 active title；production `matter:null`、closed-world list、candidate 与 action authority 分离均保持。无裸 matterRef 标题 fallback。  
**Electron**：真实 active 旧事项可见、选择后 state reread；无 session 保留草稿且不发送。**停止条件**：必须由 renderer 自造 title、context 或 grant。

## P0-2 · 显式 CAS selection 与首用导航

**Owner**：Desktop worker。**依赖**：P0-1、P0-4。**Allowed files**：`src/product/app/desktop/matter-selection.ts`、`page.tsx` 的事项/搜索接线及对应 tests。  
**Red**：选择请求含 actor/session/revision/root/policy；generation 不递增却本地切换；默认 link 失效仍进入 composer。  
**Green**：仅 `{matterId, expectedContextGeneration}`；selected 严格递增，成功后只 GET state，失败具名、无自动重发。  
**Electron**：inactive/archived/current/旧事项逐项选择，focus 和 320px reflow。**停止条件**：route 要求 renderer 提交 main-owned authority。

## P0-B1 · DeviceDraftId、六项竞态与 CAS claim

**Owner**：主链 Application Service writer。**依赖**：P0-0；复用已实施的 [device scope](../notes/implemented/architecture/2026-10-12-draft-custody-admission-batch.md#device-draft-scope-2026-10-14)。**Allowed files**：`src/main/draft-store.ts`、`draft-custody-dispatch.ts`、`app-service.ts`、`src/appservice/draft-custody-admission.ts`、对应 tests；与其他票串行修改共享文件。  
**Red**：A reconcile 等待时 cancel A/begin B，A settled 清 B、A failed 标 B failed；policy recheck await 期间 signout 仍 commit；create/update/cancel 在 grant 撤销后仍写入。非法 `draftId` 包含 `/`、`..`、NUL、过长值仍到达 store。pending/unknown 更新或取消覆盖原 correlation。  
**Green**：统一安全 ID 与物理 containment；claim 精确绑定 correlation、intent digest、draft version 和阶段；pending/dispatching/unknown 不被下一请求覆盖；settle/note/commit 只认原 correlation；最后同步写之前重新核验 session/frame/operation policy，失败时 raw store/domain event/provider 调用为 0。已有 active-session admission 单元回归继续通过。  
**当前状态（2026-10-14）**：pin-shaped unit/integration 和 production draft custody 31/31 Green。旧 5 项 Red 来自不完整测试夹具无法 beginAttempt，修正后不再成立；晚到 A、policy/session/frame drift 和 grant 撤销的正式用例已进入全量。仍需在安装副本核对真实组织授权与 conversion 结果，不能把 fixture 当生产验收。  
**Electron**：隔离根真实 encrypted store、晚到回执/撤销授权均零错误写；旧探针须保持作为历史对照。**停止条件**：只靠 UI 禁用按钮、`allowed:true`、fixture 或请求重放获得 Green。

## P0-B2 · Device draft 的 prepare、confirm、convert

**Owner**：同一 Application Service writer。**依赖**：P0-B1、P0-5。**Allowed files**：`src/appservice/composition.ts`、`route-skeleton.ts`、`contracts.ts`、`src/main/app-service.ts`、`index.ts`、`draft-store.ts`、现有 confirmation/convert/custody tests。  
**Red**：空根可调用 prepare/convert 绕过 device scope；`beginAttempt` 被拒后仍调用 `runCommand()`；双击或迟到回执产生第二条 Matter stream；缺 policy/grant/provider 有任何领域事件；converted 再次 custody。  
**Green**：prepare 只产生绑定当前 session/actor/policy、draft version 与 canonical intent 的确认；convert 消费已确认的单次 CAS claim，只有 started 才经独立 `matter.create` grant 和既有真实 custodian；unknown 仅核对同一 correlation，绝不自动重派；同完整 payload 重试幂等，冲突具名拒绝。  
**Electron**：有真实授权时空根可完成 draft→confirm→convert；缺授权时具名 unavailable 且零领域写。**停止条件**：自动铸 owner grant 或从 renderer 写正式 matter。

## P0-3 · Electron native picker 与可信 workspace adoption

**Owner**：主链 writer（B2 后串行）。**依赖**：P0-0。**Allowed files**：`src/main/workspace-adoption.ts`、`index.ts`、workspace list adapter、Desktop workspace 页、`test/workspace-adoption.spec.ts` 与 Electron probe。  
**Red**：早前记录的「相对 path、缺 canonical path、漂移 path 被 adopted 三项失败」**已被该 spec 的强化重写取代**（现为主权 picker、取消零写、重复目录幂等、重复 path 拒绝）。仍须守住：取消后 create 非零；重复同目录写两条；Host `directory/pick` 仍被调用。  
**Green**：main-owned `dialog.showOpenDialog(openDirectory)`；取消零写；realpath、目录/权限验证；Host workspace registry 仅为窄 adapter；创建前后 fresh `workspace/follow` 唯一匹配 path 与 ID；重复目录幂等、冲突/无 provider 具名拒绝。Desktop “选择目录”和“接入工作区”语义与真实写入时机一致。  
**Electron**：真实系统 picker 打开/取消；选已有目录后从 state 读回。**停止条件**：回执/renderer 自报 path 成为 trusted root、悄悄创建目录或启用 vendor picker。

## P0-4 · Matter link、default、clear-default 与选择

**Owner**：主链 writer。**依赖**：P0-B2、P0-3、P0-5。**Allowed files**：`src/main/matter-workspace-links.ts`、`index.ts`、`src/appservice/composition.ts`、`route-skeleton.ts`、`contracts.ts`、route matrix/gates、link/selection tests。  
**Red**：signed-out、无 matter access/action grant 仍可 append；工作区不在 fresh fold 仍返回 read；`set-default` 缺 workspaceRef 写入 `default-set(workspaceRef:'')` 导致 trail 全空；坏 trail 被投影成 `read+empty`；首个事项因无 active context 不能 link。  
**Green**：可在 select 前对**正式 Matter**执行 main-owned local-write admission；current revision、identity/read+action policy、workspace fold、frame、actor scope 与 dispatch freshness 绑定。真实 `default-cleared` 记录；损坏 trail 为 unavailable；重复操作不追加重复副作用。成功 link/default 后再 CAS select。  
**当前状态（2026-10-14）**：Matter link raw bypass 已关闭；独立 `matter.read` check 不再重铸 active actor scope。坏 trail、幂等、跨 Matter 回执裁剪与 UI link→default→CAS 顺序在源码/fixture tests Green（[ADR-0348](../adr/ADR-0348.md)）。Native picker 与当前正式 Matter 的真实写入仍待同包验收。  
**Electron**：新 matter link、default、selection 后 composer 可见；失败不重跑 create-matter。**停止条件**：复用 active-context-only family 造成首用死锁，或 `session:anonymous` 写 trail。

## P0-5 · Fresh-root policy 与 route/matrix 门禁

**Owner**：主链 policy/route writer。**依赖**：P0-0；与 P0-B2/P0-4 合同同步。**Allowed files**：`src/main/organization-policy.ts` 现有受信入口的最小接线、action authority table（仅批准后的精确条目）、route matrix/gate/selftests、ADR/Note 记录；**T2a/T2b 追加需要**：`src/appservice/contracts.ts`（`DraftStatus` 与 `ActiveMatterSelectionOutcome` 的 code 承载）、`src/appservice/composition.ts`（具名 code 传播与准入顺序）、`src/main/*` 的 policy 读取接线。不修改测试凭据或资料根。  
**Red**：fresh root 无 `organization-policy.json` 时任何 protected write 仍执行；仅因 action table 有 row 就视为 grant；D6 device scope 的 matrix/gate 声明与真实行为不符且 gate 不判红。  
**Green**：受治理的实例级 policy 来源、有效期与撤销语义明确；缺 policy/grant 具名拒绝零写。route matrix/selftest 对 device scope 旧描述突变判红，新描述与生产 route 一致。`create-matter` row 已存在，不重复登记。  
**当前状态（2026-10-15）**：**本票已重定级为 production 并拆票**（[ADR-0353](../adr/ADR-0353.md)、[Note](../notes/implemented/security/2026-10-15-p0-5-t2-requirement-reclassification.md)）。2026-10-15 实测（`tmp/outputs/p0-5-t2-20261015/red-run-current-20261015.log`）证明四入口无一返回 `policy-provider-unavailable`，且 `draft.create` 的公开 `DraftStatus`（`contracts.ts:1682-1685`）没有 `code` 字段——写测试无法闭合。

- **P0-5-T2a · 契约层具名 code**：四入口公开契约补具名 code 通道。
- **P0-5-T2b · 顺序层零写**：`session/send` 在 policy 准入前建 sqlite 库（`composition.ts:872-884` → `session-prompt-prepare.ts:95` → `business-matter-event-store.ts:1310`），「零写」不成立。

交付 spec `apps/sage-shell/test/fresh-root-policy-absent.spec.ts`。**2026-10-16 已达成退出条件**：T2a/T2b 落地（[ADR-0357](../adr/ADR-0357.md)），`SAGE_POLICY_ABSENT_SPEC` env-gate 已撤除，spec 进默认 suite 并转绿（5 例）。

**Electron**：fresh root 未配置时诚实不可用；有真实组织 policy 时才重新求值。**停止条件**：自动生成宽泛 owner grant、seed 代替产品配置。

## P0-A1 · DSH pin Inbox 与 session/page adapter

**Owner**：会话主链 writer。**依赖**：P0-0；不碰 vendor/pin。**Allowed files**：`src/main/session-channel.ts`、Host bridge 的 session 窄端口、对应 pin-shaped tests。  
**Red**：当前 pin 的 Inbox 位于 `value.projections[sessionId].values.inbox`，`source.rpcId` 被忽略；`throughSeq:-1` 或 `beforeSeq` 被 bridge 拒绝/丢弃；fixture 形状通过却在真实 pin 无法关联回复。  
**Green**：exact current-pin parse、完整有界分页、rpcId 随原请求保存；旧已批准 transport 合同按验证后的兼容要求处理，不让伪 top-level rpcId 替代受信来源。  
**当前状态（2026-10-14）**：Inbox 和 page current-pin 解析已通过 Host/adapter tests。`user/message.source.rpcId`、`beforeSeq` 与 packed chunk run 的源码形状已有负例。真实 Host 与第二进程的核对仍未验收（[ADR-0349](../adr/ADR-0349.md)）。  
**Electron/Host**：同执行连接的真实 Inbox/page 读数能找到对应 rpcId；无 raw message 泄漏。**停止条件**：要求改 pinned vendor 或凭 fixture 宣称 Host 通过。

## P0-A2 · 一次 idle queue send 与 durable reply closure

**Owner**：会话主链 writer。**依赖**：P0-A1、P0-B2、P0-4、P0-5。**Allowed files**：`src/main/session-prompt-persistence.ts`、`session-prompt-dispatch.ts`、`session-turn-close.ts`、Attempt store/observer、`src/appservice/protected-effect-admission.ts`、对应 tests。  
**Red**：executing queue/steer 启动新 Attempt；post-persistence deterministic refusal/not-dispatched 留 open；deferred 已写 Attempt；throw 后普通重发；observer 先推进内存 seen 导致失败不可恢复；新 turn edge/零消息 completed/其他 rpcId 误记 succeeded；interrupted/forked 永久占 active 且无具名待核对。  
**Green**：P0 只允许 idle queue 第一条消息；pre-dispatch failure 零 Attempt；deferred 先进入 pending；deterministic refusal/not-dispatched 以同 Attempt failed 收口；throw 记录 unknown marker，重启后仍禁止普通重发；同 requestId→rpcId→turn→durable assistant 内容匹配后才成功收口，observer cursor durable 且失败可重试；实际 effective model/provider 来自当次 request/header。  
**当前状态（2026-10-14）**：源码支持 idle/queue 门、同 rpcId→turn→非空 assistant 匹配、物理持久 end proof 与零重派 unknown；false closure 可复核同一 edge，artifact 观测另按 edge 去重。A2/Host/authority focused、全量及 gate:strict 已通过（[ADR-0349](../adr/ADR-0349.md)）。`attempt-started.executionSnapshot` 仍取静态 requirement；本票的实际 request/header 对账及 installed Electron 同根读回未完成。  
**Electron**：同安装副本能观察 accepted→turn/end completed→assistant message→attempt-succeeded；同根第二进程读回。**停止条件**：只能凭 `turn/end`、历史 completed、静态 requirement 或 UI streaming 宣称 reply 完成。

## P0-6 · 同新安装副本真实模型回合

**Owner**：产品验收者。**依赖**：P0-8a、P0-A2、P0-7。**Allowed files**：新 `tmp/outputs/` 或 `packaging-sage/staging/` 脱敏 evidence、必要的 stable error code tests；不写凭据。  
**Red**：旧 v9/v19 或 dirty build 的 accepted/error 冒充新包 completed；无凭据时调用付费模型；raw provider payload、token、机器路径进入日志。  
**Green**：同包、同根、有真实授权和有效凭据时一次 idle queue send 的 `source.rpcId`、effective model/provider、turn、assistant、attempt closure 一一对应。  
**Electron**：真实页面显示 durable reply；失败时稳定脱敏 code 与 no automatic retry。**停止条件**：缺凭据/authority/provider、unknown 结果或无法建立同请求归因，标 skipped/blocked。

## P0-7 · Sage-owned React 首用装配

**Owner**：Desktop UI worker。**依赖**：P0-1/2、P0-B2、P0-3/4、P0-A2 的公开合同。**Allowed files**：`src/product/app/desktop/` 页面/组件/样式及对应 tests；不写 Application Service authority。  
**Red**：选目录时页面先写却声称只是选择；model default 假称事项选模；executing/unknown/credential/policy/workspace 不可用只在点击后拒绝；accepted 显示已完成；约 320px 横溢/焦点丢失。  
**Green**：login→workspace→matter→model default→idle composer→durable reply 一条 ViewState 流；具名 readiness 与错误语义；AX/focus/Escape/reflow/reduced motion 真实证据。  
**当前状态（2026-10-15）**：**P7-O2/O3/O4 已重定级为三张 production 票并重排**（[ADR-0354](../adr/ADR-0354.md)、[Note](../notes/implemented/surface/2026-10-15-p7-o2-o3-o4-split-and-resequence.md)）。三者都不是「只缺测试」：

- **P7-O3**（首位）：侧栏 workspace 行仍硬编码「工作区待接入」（`page.tsx:972`）；composer 两 chip（`:1187-1188`）已接线但 `test/` 零断言。
- **P7-O2**（次位）：`sendBlocked`（`page.tsx:1160-1165`）只覆盖 executing/uncertain/busy；`:1183` 的 `disabled` 不消费 executing/credential/policy/workspace；`data-send-readiness` 零断言。
- **P7-O4**（末位，被产品语义阻塞）：`catalogDefault` 声明于 `:1136/:1151`、消费于 `:1178`，但唯一 Composer 调用点（`:1383-1400`）从不传入——首屏恒为裸「默认模型」。实现前须先裁数据源（ADR-0340 禁挂载期请求与「首屏三态」冲突）。

**Electron**：真实 app 下逐页交互与截图对钉 build/root。**停止条件**：复制 REA/Qoder/Sanbao runtime 或用 fixture 抬升生产完成状态。

## P0-8a / P0-8b · 新内测 DMG 与同根读回

**Owner**：Sage packaging/acceptance worker。**依赖**：P0-0～P0-5、P0-A2、P0-7，源码/门禁收口。P0-8a 产包，P0-6 实测，P0-8b 汇合。**Allowed files**：`packaging-sage/` 本次隔离输出根、脱敏 evidence、必要的安装验收脚本/测试。  
**Red**：残留 input、错误 bundle、DMG hash/receipt 不匹配、fresh/same root 不一致、清理不完整、模型回合与安装副本不同代。  
**Green**：`gate:strict`、build、producer contract、assemble/sign/DMG、`accept-dmg.mjs` 有真实退出码；内测 receipt `passed=true`；同安装副本的 P0-6 回合及 same-root second-process durable reply 读回。  
**当前状态（2026-10-14）**：Sage Shell 248 files / 2372 passed / 1 skipped；root `gate:strict` 32/32、0 skipped、323/323 objects；packaging pure contracts 10/15 passed。真正的 producer/assemble/sign/DMG/DMG-06 与真实模型回合未运行。签名需要 SecurityAgent 对添加和移除 code-signing trust 的人工批准，不得用自动化假通过。  
**Electron**：installed app login/workspace/matter/model/send/reply/restart 全链；截图和脱敏事件对钉新 source/DMG/installed tree。**停止条件**：人工 SecurityAgent trust、authority、凭据、签名或 cleanup 缺失；本机自签未公证不得宣称公开发布。

## 不进入首条 idle 主验收的独立票

- `session.stop`/`resume`：effectClass、requiresDecision、running attempt 单活、publication 文本待裁定；不得在本票假设可执行。
- executing queue/steer、多消息合并和长期自动化：先完成单次 idle 的 request→turn→reply 证据链。
- 全 206 行视觉一致性、专家真实创建/会话、知识库、插件市场和公开发布：各自沿现有矩阵推进，不由 P0 通过自动提升。
