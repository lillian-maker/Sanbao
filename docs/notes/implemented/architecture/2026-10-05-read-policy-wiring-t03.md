# T03 读策略接线（选择时读授权与投影读取策略）

- 日期：2026-10-05
- 决策：[ADR-0267](../../../adr/ADR-0267.md)
- 状态：已实施（授权范围内的接线与门禁注册事实扩展）；真实读取路径仍需登录会话与实例策略文件，属后续票前置。未提交、未推送。

## Problem

`/.sage/state` 等 13 条 read-only 路由在 T01/T02 后仍恒停 read-policy 阶段：`index.ts` 两个授权端口被钉死 `() => undefined`，且该钉死是 route-authority 门禁登记的生产护栏事实。T03 的策略模块、桌面消费与接入入口已备好，接线本身需要门禁注册事实变更的单独授权。

## Decision

1. `index.ts` 组装唯一 memoised `readPolicyFor()`（账本跨请求存活），两个钉点接为 policy 调用（ADR-0267 D1）。
2. 门禁 `projectionReadOwnerMatches` 由 unavailable-first 钉死事实改述为接线事实：policy 导入、`let readPolicy: ProjectionReadPolicy | null = null` 单例、`authorizeMatterRead/authorizeProjectionRead` 两条接线语句、旧钉死与每请求重建负向针；成功 note 与矩阵 `runtimeLevel`（state、context/select）同步改述（D3）。
3. 自测新增 4 条具名突变：unwire projection / unwire matter / drop import（指向不存在的模块）/ per-request rebuild 语义轮换——每条必须触发 `production read-policy wiring drifted` 具名失败（D4）。
4. 其余面不动：collection/opaque-object 读取、写面、local-system 面均保持既有 unavailable/denied 语义（D5）。

## Alternatives considered

- 保持钉死不接：读策略是 T04/T05/T06 的前置，接线与登录解耦可各自验收（ADR 备选表）。
- 每请求重建策略对象：绑定账本随对象销毁，选择与读取永远对不上——已列为门禁负向针。

## Consequences

- 接线后无法登录会话时对外表现不变（state 仍 `projection-read-unavailable`，现由 initial-context（无会话）先拒）；有会话+策略+绑定时 read-only 面可走到真实读取。
- 门禁持续以源码事实锁住接线形态；新的每请求重建或回退钉死都会具名红。
- T04/T05/T06 与登录链路仍按各自票据验收，本接线不宣称成功聊天链。

## 追加（2026-10-10）：edit-drafts/create 源读取边界收敛

### Problem

`/.sage/edit-drafts/create` 同时读取 file-reference 的源内容并创建本地 edit-draft。原 route parser 接受 renderer 自报的 `matterRef`，随后直接调用 create provider；这绕过了 T03 已建立的 file-reference candidate resolver，知道其他事项的 referenceId 就可能把跨 matter 或跨 workspace 的源内容带入草案。简单把 route 改成 read-only 会错误改变 route authority matrix 的 protected-effect 分类，因为本地草案创建仍是一个效果。

### Decision

- parser 只接受 `{ referenceId }`，renderer 自报 `matterRef` 在 intent 阶段返回 400。
- route 使用独立 operation `edit-drafts.create` 和 `{ kind: 'opaque', resource: 'file-reference', id: referenceId }` candidate。
- 源读取只能在 projection-read runner callback 内执行，`matterRef` 从 fresh `ProjectionReadScope` 注入；本地提交时序由下方 2026-10-13 追加收紧。
- production resolver 只在 reference 的 main-owned `matterRef` 与 `workspaceRoot` 同时匹配 fresh scope 时放行；unknown、cross-matter、cross-workspace 共享 unavailable 结果，raw provider 不被调用。
- `file-reference` 是当前唯一允许的 opaque resolver；artifact、current-artifact、edit-draft、search 继续 unavailable。
- route 仍标记 protected-effect，source-read admission 只证明源读取边界已收敛，不证明完整 command `runCommand` authority。

### Alternatives considered

- 继续把 renderer `matterRef` 作为 create request authority：拒绝，renderer 字段不能铸造事项边界。
- 将 create route 改为普通 read-only：拒绝，会抹掉本地 edit-draft creation effect 并改变 authority matrix 分类。
- 对所有 opaque resource 一并开放：拒绝，其他对象缺少等价 main-owned resolver 与独立 anti-oracle 合同。

### Consequences

- matching file-reference 可在真实 production assembly 中进入 create provider，provider 收到的 matterRef 只能来自 fresh scope。
- unknown、跨事项、跨 workspace reference 在 candidate-match 阶段被稳定拒绝，避免 stat/read 和存在性泄漏。
- `edit-drafts/create` 仍需 T05/完整 protected command authority 的后续工作，T03 不因此标记为完整 live acceptance。

### Verification

证据（2026-10-10）：门禁自测 `node --test scripts/gates/sage-route-authority.test.mjs` 36/36（新增 `edit-drafts/create source-read admission cannot drift from its scope-bound resolver facts`，五条具名红：缺 `sourceReadAdmission`、operation 漂移、`scope.matterRef` 漂移、workspaceRoot 绑定漂移、parser 键数漂移）；`apps/sage-shell` typecheck 0；聚焦 13 个改动 spec 186/186；全量套件 199 文件 / 1820 通过 / 1 skip（exit 0）；`pnpm run gate` 32/32（objects 313/313，0 skip，退出码 0）。未运行：`gate:full`（推送前契约）与实机探针——该边界由 production assembly 级 spec 覆盖，真实会话探针属登录链路 T04/T05 前置。附带修复 `scripts/test.mjs`：原从 `node:util` 导入 `convertProcessSignalToExitCode`（本机 Node 22.22 无此导出，runner 启动即崩溃），改为 `node:os` 常量本地换算。

## Verification

证据：门禁自测 `node --test scripts/gates/sage-route-authority.test.mjs` 32/32（含新 T03 用例 4 突变具名红）；`pnpm run gate` 27/27（objects 85/85）；`apps/sage-shell` typecheck 0；全量套件 193 文件全部通过（读数见回报）；实机探针（隔离根、无登录）确认 state 读仍诚实 unavailable、writes=0、0 异常，证据目录 `.birdview/evidence/sanbao-desktop-t03-2026-10-05/`。

## 追加（2026-10-05 晚）：T03/A 设备聚合读授权（ADR-0268）

用户对 A/B/C 选择 A。`createProjectionReadRunner` 的 candidate-match 放行 `collection:'state'`（candidateRef `collection:state`）；search 与其他 opaque 读维持 unavailable。既有准入链前提不变。门禁新增放行事实（`return candidate.collection === 'state'`，旧全封禁语句不得回）与两条具名突变；`projection-read-production.spec.ts` 护栏由批-4 的「所有 collection 一律 unavailable」拆分为 state 放行（raw 恰一次）与 search 维持封锁两条，取代关系在 ADR-0268 记录。集成 spec 新增 `/state` 放行（activeContext/workspaces/matterLinks 真投影）与 search 维持拒绝两组断言。设备级槽位随该授权对已签入会话可见（A 的已知暴露面，用户已接受）；B 的窄化如需要另开票。

## 追加（2026-10-05 晚）：T03-D 搜索页接线

桌面搜索页消费真实 `/.sage/search`：`src/product/app/desktop/search.ts` 本地守卫（trim 空或超 500 字→`invalid-search-request`，不发请求）、POST 单键 `{query}`、传输码映射（400/403/405/413/415）、响应形状不符→固定 `search-result-unrecognised`（绝不渲染任何命中）；`page.tsx` SearchPage 标题逐字「搜索」、composition 期间 Enter 不提交、refused/unknown 不渲染结果行、重提交先清旧结果。本次未登录实机验证仅证明搜索请求遭拒，未记录具体准入拒绝阶段；不能据此声称请求到达 candidate-match。源码另确认 ADR-0268 仍封锁 `collection:'search'`，因此登录就绪也不足以开放搜索。页面显示不可用提示且无结果行；这不等于真实空命中态已验收。

验证：`test/product-app/desktop-search.spec.tsx` 8/8；聚焦 85/85；全量 195 文件/1780 通过/1 skip；tsc 0；gate 27/27；实机探针（隔离 dev 根，新证据目录 `.birdview/evidence/sanbao-desktop-t03-search-2026-10-05/`）exit 0——搜索阶段恰 1 次 POST `/.sage/search`（唯一写形请求）、拒答文案逐字、0 结果行、0 异常、1440/660/320 无横向回流。矩阵 `QDR.P02.search.empty`→implementing；真实搜索结果/空命中态需登录＋search 对象 resolver，保持未完成。

## 追加（2026-10-13）：源读取拒绝后不得残留草稿

### Problem

源读取 callback 曾直接执行 `records.push()`；读取期间 context 漂移后，post-read freshness 虽然拒绝返回结果，store 仍留下一份草稿。admission 返回与调用方恢复执行之间还存在微任务间隙，单独把 push 移到 `await admitProjectionRead()` 后仍不能封住最后一次漂移。

### Decision

- `prepareCreate()` 完成受限 stat/read、version/eof 验证后，仅返回 main-only preparation；源文本与未提交 record 不进入草稿列表或 response。
- production 只接 `editDraftPrepareCreate: editDrafts.prepareCreate`。runner 仅在 `edit-drafts.create` 接受 preparation；inactive state 聚合、fixture 与其他 read operation 只接受普通 Response。
- admission 成功后，runner 同步复核原 `ProjectionReadScope`；unavailable/stale 继续返回 typed post-read-freshness failure。复核与 commit 间不得出现 await；同一 preparation 只能消费一次。
- renderer 校验 create/update response 的状态与基本 draft 形状；成功清除旧提示，拒绝提示在轮询后保留。未知拒绝码只显示固定文案，映射只接受自有属性；不自动重试，create 请求仍只提交 referenceId。
- 决策归属 [ADR-0268 D6](../../../adr/ADR-0268.md#机器可读决策)，复发机制归属 [P-71](../../../pitfalls-playbook.md#p-71--丢弃异步读取结果不等于撤销-callback-已产生的状态)。

### Alternatives considered

- 拒绝后从列表移除草稿：不能证明草稿从未可见，也可能干扰并发请求；不采用补偿回滚。
- 仅等待 admission 成功后直接提交：无法覆盖最后一次异步返回的微任务间隙；增加提交前同步 scope 复核。
- 将 route 改为 read-only 或让 renderer 决定是否提交：前者错误抹掉本地写入，后者形成平行 authority；均不采用。

### Consequences

`edit-drafts/create` 仍是 protected-effect；矩阵保留 `runCommand.actual=false` 与 `currentAuthority.status=violation`。本次只修正 source-read 与本地提交时序，不提供独立 POST 间的 durable idempotency，也不宣称完整 command authority、真实身份/Host 链或 T04–T06 验收完成。

### Verification

2026-10-13：旧实现的 Red 证明 post-read 拒绝后 store 含 `draft:production-1`；修复后 7 个定向 spec 共 135/135 通过，覆盖 source read 期间失效、post-read 返回微任务内失效、失效后重新激活到新 generation 的 stale、零残留与恢复后的单次创建，以及 state.read 三态拒绝 preparation。`pnpm --dir apps/sage-shell run typecheck` exit 0；`pnpm --dir apps/sage-shell run build` exit 0；renderer 定向 21/21、route-authority 自测 60/60。

真实 Electron 43.3.0 窗口 probe exit 0：拒绝提示经过实际 2 秒轮询后仍可见，合法 created 清除提示，未知码只显示固定文案，3 次 create POST body 均只有 referenceId。临时脚本与 JSON evidence 位于 `tmp/scratch/edit-draft-renderer-window-{probe,evidence}-20261013.{mjs,json}`，使用 synthetic state/route、脚本设置 selection 与 DOM `.click()`；该证据只覆盖真实 renderer/CSP/DOM/轮询，不证明真实用户输入路径、OIDC、Host、默认 desktop 或安装包验收。

`pnpm --dir apps/sage-shell test`：246 文件通过，2250 passed / 1 skipped；跳过项为需显式 `SAGE_REAL_GENERATION=1` 启用的真实 active generation 扫描。`pnpm run test:gate`：272/272；`pnpm run gate`：32/32，objects 323/323、0 skipped；ADR ledger check：346 篇 ADR、1139 条决策、121 篇既有豁免（未增加）；`git diff --check` exit 0。`pnpm run gate:strict` 首次 exit 1：31/32，唯一失败为 `sage-shell-quality` 内 `desktop-experts-window.spec.ts:50` 的 `result.fatal` 非空，原因被门禁末 8 行输出裁剪；定向调查未复现，未修改 probe 或放宽断言。23:42 在稳定工作区以现有 `SAGE_EXPERTS_PROBE_EVIDENCE` 保存完整证据后重跑：exit 0、32/32、objects 323/323、0 skipped；逐文件 SHA 见证确认运行期间源码无变化，EP-1 `fatal:null`。完整日志、探针 JSON/截图与见证在 `tmp/debug/tmp-debug-ep1-gate-20261013-234202/`；该次门禁另包含并行会话已稳定的 session parser 三文件修改，其归属不计入本次修复。首次间歇失败的根因仍未定位，不将本次通过声明为根除。未运行：真实登录/Host 业务验收、Sage.app 打包与 DMG fresh-root/same-root 验收。
