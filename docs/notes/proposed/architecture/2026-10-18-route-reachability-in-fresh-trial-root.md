---
title: 全新试用根下的 64 条 Sage 路由可达性地图
doc_type: architecture
module: sage-shell
topic: route-reachability-fresh-trial-root
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: human+ai
---

# 全新试用根下的 64 条 Sage 路由可达性地图

## Problem

路由在 product 源码中出现不等于全新数据根可得到真实回执。

P1-T13 / P1-T14 已证明：试用身份可以建立，但没有 formal matter 时，`/.sage/session/send`、`/.sage/session/stop` 与 `/.sage/session/resume` 仍到不了实际会话动作。本记录把 `route-authority-matrix.json` 的 64 条路由逐条映射到同一明确起点，避免把 fixture、测试注入、静态入口或“有 handler”误报为产品可达。

## Scope

### 固定起点

本表只讨论以下状态：

1. 全新隔离 `SAGE_ROOT`。
2. `SAGE_TRIAL_MODE=1`，trial vault 已 signed-in，trial policy 已 provision。
3. Host 已 ready。
4. 已通过 native picker adopt **一个** workspace。
5. 没有 formal `BusinessMatter`、default matter link、active matter context、model credential 或外部 provider。
6. 不注入 fixture、fake bridge、mock provider 或故障。

这是 API 可达性图，不是全部操作变体都已验收的宣称。

### 证据边界

- **[事实] 静态基线**：分析开始时的仓库 `HEAD=271d6f05`；只读 `route-authority-matrix.json`、route skeleton、composition、main assembly、trial policy 和各 provider。
- **[事实] 已有动态读数**：P1-T14 的 fresh trial-root probe 已证明 `bootstrap.auth=signed-in`，但在 `activeContext=inactive` 时 stop/resume 按 `no-active-matter` blocked。该读数只支持身份层与第一 blocker，不支持本表其余 61 条的动态成功宣称。
- **[推断] 本表**：逐条沿当前 production handler 的 fail-closed 分支推导。没有把 fixture、测试注入、mock provider 或“测试 spec 通过”计入可用。
- **未运行**：本票没有执行 API、test、build 或 gate；“可用”表示源码存在从固定起点可取得正常回执的路径，不表示该回执已在本轮真机获得。

- **可用**：该 route 至少有一个正常输入可取得真实数据或成功/已结算回执。
- **需要前置**：当前起点会具名拒绝，但补齐列出的产品事实、policy grant、用户输入或外部设置后，源码存在成功路径。
- **恒不可用**：当前 production source 没有任何产品事实能补齐成功路径。原因是未注册 operation、无 candidate resolver、永久未接线 executor/sink，或 composition 无 dispatch 分支。
- 混合 route 按可用操作判 route 级状态，并在“缺项 / 限制”列保留不可用 operation。不能把 route 级“可用”读成其所有 action 均可用。

### 证据缩写

| 缩写 | 文件 |
|---|---|
| RS | `apps/sage-shell/src/appservice/route-skeleton.ts` |
| CP | `apps/sage-shell/src/appservice/composition.ts` |
| AS | `apps/sage-shell/src/main/app-service.ts` |
| IX | `apps/sage-shell/src/main/index.ts` |
| TP | `apps/sage-shell/config/trial-organization-policy.template.json` |
| ACT | `apps/sage-shell/src/main/active-matter-selection.ts` |
| SCI | `apps/sage-shell/src/main/session-core-identity.ts` |
| AAT | `apps/sage-shell/src/main/action-authority-table.ts` |

`证据`列的 `缩写:行号` 都映射到上表的完整仓库路径。

## Decision

### 量化结果

| 类别 | 条数 | 含义 |
|---|---:|---|
| 可用 | 18 | 至少一个正常 operation 在固定起点能返回真实数据或真实回执。 |
| 需要前置 | 31 | 当前会具名阻断；补齐事实、grant、provider 或对象后存在源码成功路径。 |
| 恒不可用 | 15 | 当前 production source 缺少可由用户/配置补齐的成功路径。 |
| 合计 | 64 | 与 `route-authority-matrix.json:4` 的 denominator 一致。 |

这不是“产品完成度 18/64”。18 是 API 起点可达数。只有 **63/64** 条 path 在 `apps/sage-shell/src/product/` 有 literal 引用；`/.sage/actions/prepare` 没有 product caller，见 [D1](#d1--actionsprepare-是-api-可用但-frontend-不可达的保留入口)。

### 64 行可达性表

| # | Route | Matrix `currentAuthority.mode` | 固定起点状态 | 缺项 / 限制 | 证据 |
|---:|---|---|---|---|---|
| 1 | `/.sage/state` | projection-read-admission-unavailable-first | **可用** | inactive device aggregate 可读；返回真实 auth/workspace/matter-list 聚合。 | RS:187-200; AS:460-511; CP:606-688 |
| 2 | `/.sage/bootstrap` | local-system-admission-unavailable-first | **可用** | 返回 runtime、trial signed-in、display。 | RS:203-206; AS:703-749 |
| 3 | `/.sage/device-preferences` | local-system-admission-unavailable-first | **可用** | 返回 sealed preference 默认值或已存值。 | RS:208-211; AS:754-800 |
| 4 | `/.sage/context/select` | active-context-selection-unavailable-first | **需要前置** | formal matter + current revision + default link + fresh workspace fold。 | RS:213-224; ACT:262-336; IX:1231-1285 |
| 5 | `/.sage/actions` | runCommand | **可用** | `create-matter` 需由 #6 卡片给 confirmation；其他 action 仍可能需要现存 matter。 | RS:226-240; CP:894-931; TP:15-20 |
| 6 | `/.sage/actions/prepare` | prepare-only-bypass | **可用（API-only）** | 可铸 run-local confirmation；product 无 caller，见 D1。 | RS:242-256; CP:932-939; IX:933-938 |
| 7 | `/.sage/login` | auth-special-bypass | **需要前置** | trial 已 signed-in；要先 logout，且需要真实 OIDC / Logto。 | RS:258-261; CP:1668-1670; IX:1133-1164 |
| 8 | `/.sage/logout` | auth-special-bypass | **可用** | 真实 sign-out receipt；无需 matter。 | RS:262-265; AS:1481-1499 |
| 9 | `/.sage/workspace/adopt` | direct-provider-bypass | **可用** | native picker 需用户选择目录；可返回 adopted/cancelled/refused。 | RS:267-270; IX:900-931; TP:36-42 |
| 10 | `/.sage/workspace/mutate` | direct-provider-bypass | **可用** | 已 adopt workspace 足够；rename/delete/reorder 走 live registry。 | RS:272-283; CP:716-729; IX:1431-1440 |
| 11 | `/.sage/workspace/files/candidates` | projection-read-admission-unavailable-first | **需要前置** | active matter + trusted root + root-bound Host session。 | RS:859-877; AS:524-533,638-642; IX:1011-1020 |
| 12 | `/.sage/workspace/files/reference` | projection-read-admission-unavailable-first | **需要前置** | 同 #11；再给 workspace-relative path。 | RS:879-888; AS:524-533; IX:1011-1020 |
| 13 | `/.sage/workspace/files/use` | projection-read-admission-unavailable-first | **需要前置** | 同 #11 + 本进程已创建且同 scope 的 file reference。 | RS:889-896; AS:648-657; IX:1011-1020 |
| 14 | `/.sage/draft/create` | protected-effect-admission-unavailable-first | **可用** | trial grant 已含 `draft.create`；无需 matter/link/model。 | RS:844-857; CP:753-761; TP:45-50 |
| 15 | `/.sage/draft/update` | protected-effect-admission-unavailable-first | **需要前置** | #14 创建的 device draft id。 | RS:844-857; CP:762-775; AS:1043-1057 |
| 16 | `/.sage/draft/convert` | runCommand | **需要前置** | 完整 draft（goal/deliverable/responsibility）+ #19 card。 | RS:844-857; CP:776-840; TP:65-70 |
| 17 | `/.sage/draft/reconcile` | protected-effect-admission-unavailable-first | **需要前置** | open/unknown conversion attempt + `draft.reconcile` grant（trial template 缺）。 | RS:829-842; CP:874-884; TP:14-232 |
| 18 | `/.sage/draft/cancel` | protected-effect-admission-unavailable-first | **需要前置** | existing draft + `draft.cancel` grant（trial template 缺）。 | RS:829-842; CP:885-893; TP:14-232 |
| 19 | `/.sage/draft/prepare-confirm` | prepare-only-bypass | **需要前置** | 完整 draft。 | RS:829-842; CP:841-873; TP:58-63 |
| 20 | `/.sage/matter/link` | protected-effect-admission-unavailable-first | **需要前置** | #16 生成的 formal matter；adopted workspace 已可提供 fresh fold。 | RS:816-827; CP:1664-1667; IX:939-1004 |
| 21 | `/.sage/session/send` | protected-effect-admission-unavailable-first | **需要前置** | active context（matter + default link + select）；真实 turn 另需 default model/credential。 | RS:538-549; CP:940-1006; AS:932-991 |
| 22 | `/.sage/session/stop` | session-control-front-authority-admission | **需要前置** | active context + `session.stop` grant（trial template 缺）。 | RS:327-341; CP:398-444,1041-1051; TP:14-232 |
| 23 | `/.sage/session/resume` | session-control-front-authority-admission | **需要前置** | active context + one default link + `session.resume` grant（trial template 缺）。 | RS:327-341; CP:1052-1074; TP:14-232 |
| 24 | `/.sage/session/pending` | protected-effect-admission-unavailable-first | **需要前置** | active context + pending item + `session.pending.*` grants（trial template 缺）。 | RS:327-341; CP:1076-1094; IX:857-867 |
| 25 | `/.sage/session/queue` | protected-effect-admission-unavailable-first | **恒不可用** | grant/context/item 不足；handler 在 protected dispatch 中调用 projection-only `scopedMatterRef()`，必 throw。 | RS:327-341; CP:1266-1284; IX:511-515,868-873 |
| 26 | `/.sage/session/history` | projection-read-admission-unavailable-first | **需要前置** | active context。 | RS:343-369; AS:524-546; TP:129-142 |
| 27 | `/.sage/session/stream` | projection-read-admission-unavailable-first | **需要前置** | active context；无 session 时只会空/closed stream。 | RS:371-382; CP:1109-1114; IX:1315-1342 |
| 28 | `/.sage/session/attempt-status` | projection-read-admission-unavailable-first | **需要前置** | active context；有后可真实读 `active:null`。 | RS:384-400; CP:1102-1108; TP:164-170 |
| 29 | `/.sage/session/clarification-answer` | protected-effect-admission-unavailable-first | **恒不可用** | operation 未注册，composition 恒 refused。 | RS:525-536; CP:1122-1134; SCI:77 |
| 30 | `/.sage/session/anchors` | projection-read-admission-unavailable-first | **需要前置** | active context。 | RS:431-457; CP:1252-1265; TP:143-156 |
| 31 | `/.sage/session/edits` | protected-effect-admission-unavailable-first | **恒不可用** | save/resend/verify 均未注册，composition 恒 refused。 | RS:416-429; CP:1213-1251; AAT:18-264 |
| 32 | `/.sage/session/selections` | local-main-with-partial-caller-binding | **需要前置** | active context；select 另需 Host catalog 中的 ref。 | RS:402-414; CP:1135-1148; IX:836-847 |
| 33 | `/.sage/session/plan-mode` | protected-effect-admission-unavailable-first | **恒不可用** | operation 未注册，main 只接 read，write 无 dispatch。 | RS:512-523; CP:1200-1212; IX:850 |
| 34 | `/.sage/session/approval-answer` | protected-effect-admission-unavailable-first | **需要前置** | active context + grant + real approval wait requestId。 | RS:492-510; CP:1170-1185; IX:853 |
| 35 | `/.sage/session/approval-withdraw` | protected-effect-admission-unavailable-first | **需要前置** | active context + grant + real approval wait requestId。 | RS:492-510; CP:1186-1199; IX:854 |
| 36 | `/.sage/session/terminal-read` | projection-read-admission-unavailable-first | **需要前置** | active context + live session + listed terminal。 | RS:473-490; CP:1163-1169; TP:157-163 |
| 37 | `/.sage/feedback` | named-unavailable | **恒不可用** | production feedback sink 未接线；verify 只能 not-found。 | RS:459-470; IX:626-630; CP:1149-1161 |
| 38 | `/.sage/preferences` | local-main-with-partial-caller-binding | **可用** | trial identity + valid preference patch；写 sealed local record。 | RS:314-325; IX:482-490; CP:1007-1013 |
| 39 | `/.sage/credentials` | direct-provider-bypass | **可用** | trial identity + Host credentials service；`describe` 可读 configured=false。 | RS:301-311; IX:1458-1462; TP:14-232 |
| 40 | `/.sage/model-config` | direct-provider-bypass | **可用** | trial identity + Host settings；list/catalog 可真实返回 zero routes。连接测试仍需 credential。 | RS:288-299; IX:1464; TP:14-232 |
| 41 | `/.sage/attachments/pick` | direct-provider-bypass | **可用** | native file dialog；取消也是真实 receipt。 | RS:551-561; IX:523-534,719-724 |
| 42 | `/.sage/attachments/upload` | protected-effect-admission-unavailable-first | **恒不可用** | `session.attachment.upload` 未注册，identity step 恒 unavailable。 | RS:551-563; CP:1292-1303; SCI:77 |
| 43 | `/.sage/attachments/cancel` | protected-effect-admission-unavailable-first | **恒不可用** | `session.attachment.cancel` 未注册。 | RS:551-565; CP:1305-1316; SCI:77 |
| 44 | `/.sage/search` | projection-read-admission-unavailable-first | **恒不可用** | collection `search` 没有 main-owned candidate resolver。 | RS:584-600; AS:628-633,658-659 |
| 45 | `/.sage/side-chats` | direct-provider-bypass | **需要前置** | formal matter + default link；send/read/return 另需 sideChatId。 | RS:568-582; IX:656-682; SC:637-648 |
| 46 | `/.sage/artifacts/observe` | projection-read-admission-unavailable-first | **需要前置** | formal matter + default link + active context。 | RS:615-623; AS:524-533,643-647; IX:770-783 |
| 47 | `/.sage/artifacts/open` | projection-read-admission-unavailable-first | **恒不可用** | opaque artifact id 没有 candidate resolver。 | RS:625-633; AS:648-659; IX:773-777 |
| 48 | `/.sage/artifacts/close` | local-main-with-partial-caller-binding | **可用** | idempotent close；即使无 preview 也回 closed。 | RS:635; CP:1332-1337; `artifact-preview.ts`:275-287 |
| 49 | `/.sage/artifacts/retry` | projection-read-admission-unavailable-first | **恒不可用** | opaque current-artifact resolver 缺失，且不可形成 failed preview。 | RS:642-648; AS:658-659; `artifact-preview.ts`:289-293 |
| 50 | `/.sage/artifacts/fullscreen` | local-main-with-partial-caller-binding | **恒不可用** | 必须 ready preview；#47 永远不能打开 preview。 | RS:635-640; CP:1346-1351; `artifact-preview.ts`:294-299 |
| 51 | `/.sage/artifacts/window` | local-main-with-partial-caller-binding | **恒不可用** | 必须 ready preview / open window；#47 阻断其来源。 | RS:637-640; CP:1353-1365; `artifact-preview.ts`:301-337 |
| 52 | `/.sage/external-link` | direct-provider-bypass | **可用** | valid http(s) URL；调用 system browser。 | RS:651-662; IX:793-800; `external-links.ts`:56-70 |
| 53 | `/.sage/edit-drafts/create` | protected-effect-source-read-admitted | **需要前置** | active context + matching file reference。 | RS:664-689; AS:524-533; IX:1011-1038 |
| 54 | `/.sage/edit-drafts/update` | direct-provider-bypass | **需要前置** | #53 创建的 in-process edit draft。 | RS:690; CP:1417-1422; `edit-drafts.ts`:268-280 |
| 55 | `/.sage/edit-drafts/diff` | projection-read-admission-unavailable-first | **恒不可用** | opaque edit-draft candidate resolver 缺失。 | RS:691-699; AS:648-659; `edit-drafts.ts`:282-284 |
| 56 | `/.sage/edit-drafts/prepare-writeback` | prepare-only-bypass | **需要前置** | changed edit draft；#53/#54 先完成。 | RS:701; CP:1431-1436; `edit-drafts.ts`:311-345 |
| 57 | `/.sage/edit-drafts/writeback` | named-unavailable | **恒不可用** | production executor 未接线。 | RS:702; CP:1438-1443; IX:1022-1039 |
| 58 | `/.sage/action-items` | direct-provider-bypass | **可用** | 可直接 create；但当前 store 不校验 matter 存在，成功不代表 formal matter 已绑定。 | RS:705-719; CP:1445-1471; IX:1041-1055 |
| 59 | `/.sage/corrections` | protected-effect-admission-unavailable-first | **恒不可用** | composition 从不调用已注入 `correctionCreate`，恒 serializes refused。 | RS:721-732; CP:1473-1488 |
| 60 | `/.sage/projects` | direct-provider-bypass | **可用** | create 可直接成功；assign/unassign 另需 projectRef。 | RS:734-747; CP:1490-1509; IX:1056,1119-1122 |
| 61 | `/.sage/matter-admin` | protected-effect-admission-unavailable-first | **需要前置** | formal matter + default link + active context + `matter.admin.*` grant（trial template 缺）；rename 另永久未接线。 | RS:749-763; CP:1511-1574; TP:14-232 |
| 62 | `/.sage/matter-groups` | protected-effect-admission-unavailable-first | **需要前置** | active context + `matter.groups.*` grant（trial template 缺）。 | RS:765-779; CP:1575-1633; TP:14-232 |
| 63 | `/.sage/run-log` | projection-read-admission-unavailable-first | **需要前置** | active context + matching trusted root。 | RS:797-813; AS:524-546,638-642; TP:220-225 |
| 64 | `/.sage/plans` | direct-provider-bypass | **可用** | create/accept/prepare-step 可用；execute-step 恒 `plans-unavailable`。 | RS:781-795; CP:1642-1662; IX:1063-1082 |

## D1 · `/.sage/actions/prepare` 是 API 可用但 frontend 不可达的保留入口

`/.sage/actions/prepare` 接受 `SageActionIntentV2`，由 `prepareActionConfirmation()` 把 exact intent 写入 in-process `ActionConfirmationStore`，生成一个 single-use confirmation card；它本身不执行业务 effect（RS:242-256；CP:932-939；`action-confirmations.ts`:94-115）。`/.sage/actions` 的 command dispatch 消费该 card（CP:894-931）。

检索结果：

```text
rg -nF '/.sage/actions/prepare' apps/sage-shell/src/product
# 无输出
```

它在 route skeleton、matrix、测试和 composition 中有引用，但没有任何 product 字面调用。故它不是“完全死的后端 route”，而是**未接 product frontend 的 future/service-only entry**。这就是 63/64 的唯一缺口。直接 POST 能得到真实 card；用户无法通过当前 product surface 完成该操作。

## Consequences

### 恒不可用清单（15 条）

| Route | 根因 |
|---|---|
| `/.sage/session/queue` | protected dispatch 下错误调用 projection-only `scopedMatterRef()`。 |
| `/.sage/session/clarification-answer` | operation 未注册，composition 无 receipt mapping。 |
| `/.sage/session/edits` | 三个 operation 未注册，composition 无 dispatch mapping。 |
| `/.sage/session/plan-mode` | operation 未注册，main 只接 read。 |
| `/.sage/feedback` | production feedback sink 未接线。 |
| `/.sage/attachments/upload` | upload operation 未注册。 |
| `/.sage/attachments/cancel` | cancel operation 未注册。 |
| `/.sage/search` | `search` collection 没有 candidate resolver。 |
| `/.sage/artifacts/open` | artifact opaque candidate resolver 缺失。 |
| `/.sage/artifacts/retry` | current-artifact resolver 缺失。 |
| `/.sage/artifacts/fullscreen` | ready preview 的唯一来源被 #47 阻断。 |
| `/.sage/artifacts/window` | ready preview/open window 的唯一来源被 #47 阻断。 |
| `/.sage/edit-drafts/diff` | edit-draft opaque candidate resolver 缺失。 |
| `/.sage/edit-drafts/writeback` | production write executor 未接线。 |
| `/.sage/corrections` | composition 恒拒绝且从不调用 `correctionCreate`。 |

### 最该先补的三条前置

1. **正式 matter → default link → explicit selection 链**。先让 #14–#20 形成 formal matter 并把它关联到已 adopt workspace，再调用 `/.sage/context/select`。这一个链条解除 20+ 条 route 的共同 `no-active-matter` 阻断。
2. **试用 policy 的 grant 覆盖**。补 `session.stop`、`session.resume`、`session.pending.*`、`session.approval.*`、`matter.admin.*`、`matter.groups.*`、`draft.cancel`、`draft.reconcile`。否则 context 已存在时，下一层仍是 identity-policy denied。
3. **真实 model credential + default model route**。它不能替代 context，但会把 `/.sage/session/send` 从“可通过 admission”推进到真实 turn；随后才可能产生 session history、terminal、approval、clarification、artifact 与 queue 的真实事实。

优先级外但不能忽略：为 `/.sage/actions/prepare` 连接 product caller；修复上表 15 条恒不可用 source seam。否则“64 条 path 被引用”仍不是完整前后端装配。
## P1-T23 · 15 条恒不可用路由的根因与补齐代价

本节只分析上表的 15 条恒不可用 route。分类按**首个不可由产品事实补齐的 source seam**，而不是按 URL 家族；例如 artifact fullscreen/window 的直接拒绝来自 preview state，但根因归到 artifact candidate resolver 缺失，因为它阻断了唯一的 ready-preview 生产者。

### 分类计数

| 类别 | 条数 | 路由 |
|---|---:|---|
| A. session operation registry / dispatch 缺口 | 7 | queue、clarification-answer、edits、plan-mode、attachments/upload、attachments/cancel、corrections |
| B. projection-read opaque candidate resolver 缺口 | 4 | search、artifacts/open、artifacts/retry、edit-drafts/diff |
| C. artifact 预览依赖级联 | 2 | artifacts/fullscreen、artifacts/window |
| D. production executor / sink 未接线 | 2 | feedback、edit-drafts/writeback |
| **合计** | **15** | 与上表恒不可用清单一致。 |

### A · session operation registry / dispatch 缺口（7）

共同事实需要拆开：

1. **未注册 operation**：identity port 在 `ACTION_AUTHORITY_TABLE` 查不到 operation 时，在 policy 读取前返回 `unavailable`（`apps/sage-shell/src/main/session-core-identity.ts:74-78`）。补 trial grant 不能跨过这一步。
2. **完整 dispatch 三件套**：新 operation 即使已经加表项，仍必须同步扩写 target requirement、compatibility matrix、capability registry（`main/publication-bundle.ts:34-39,85-159`；`main/session-prompt-target.ts:32-43`；`main/session-prompt-registry.ts:62-84`；`main/session-prompt-compatibility.ts:79-106`）。否则完整 chain 停在 target / registry / compatibility 的 unavailable。
3. **dispatch seam**：`session-prompt-dispatch.ts:134-179` 的 `prepareDispatch` 只识别 send、approval、pending、queue；未知 operation 在 `:231-238` 变成 `not-dispatched`。`app-service.ts:1181-1184` 也只注入 approval/pending/queue handler，receipt union 只允许现有 detail（`appservice/protected-effect-admission.ts:130-152,341-355`）。

| Route | 当前根因 | fixScope / 补齐需要什么 | fixFiles | 红线 / 外部依赖 | 试用模式内可补？ |
|---|---|---|---|---|---|
| `/.sage/session/queue` | operation、publication、queue dispatch 都已存在；但 handler `IX:868-873` 在 protected dispatch 中调用 projection-only `scopedMatterRef()`，它抛出的异常被 dispatch 捕获为 `protected-effect-outcome-unknown` / dispatch-unknown marker，不是主进程 crash。 | **main handler context propagation**：把 admission `context.matterRef` 显式传给 queue handler；保留 close/unknown 语义。另需遵守下方治理锁：trial policy 故意不授 queue external-write grant。 | `main/index.ts:868-873`; `main/session-prompt-dispatch.ts:388-409`; `main/app-service.ts:1156-1185` | 触及 Application Service / active-context authority；真回执依赖 live Host queue。 | **部分**。可修 source seam；不可擅自加 trial grant。 |
| `/.sage/session/clarification-answer` | operation 无表项；CP handler 没有 dispatched receipt mapping。 | **table + publication + dispatch mapping + trial grant**：注册 operation，扩三 publication JSON，扩 `prepareDispatch`/handler injection/detail union，route 映射 `clarifications.answer` 的 provider-owned receipt。 | `main/action-authority-table.ts`; `publications/session-prompt.requirement-snapshot.json`; `publications/session-prompt.compatibility-matrix-bundle.json`; `publications/session-prompt.capability-registry.json`; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1122-1134`; `main/index.ts:829-831`; `config/trial-organization-policy.template.json` | Compatibility/Registry publication；依赖真实 Host clarification wait。 | **否，完整补齐需 wait/provider。** |
| `/.sage/session/edits` | save/resend/verify 无表项；CP 三 handler 永远 refused。 | **table + publication + dispatch mapping + trial grant**：为三 action 建 table/publication/detail/handler；save 可在完整授权后先试用，resend/verify 仍需 transcript/session。 | `main/action-authority-table.ts`; 三 publication JSON; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1213-1251`; `main/index.ts:553-562,881`; `config/trial-organization-policy.template.json` | session identity/registry/dispatch；resend 还存在 workspaceRoot 红线，见下节。 | **部分**，但先补 grant 与完整 seam。 |
| `/.sage/session/plan-mode` | switch 无表项，main 只 wire read。 | **table + publication + dispatch mapping + trial grant**：接 `planMode.switch` 的 Host write handler 与 receipt detail。 | `main/action-authority-table.ts`; 三 publication JSON; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1200-1212`; `main/index.ts:586-593,848-850`; `config/trial-organization-policy.template.json` | session policy/publication；依赖 Host plan-mode endpoint。 | **否，完整补齐需 Host provider。** |
| `/.sage/attachments/upload` | `session.attachment.upload` 无表项；CP 恒 refused。 | **table + publication + dispatch mapping + trial grant**：同时补 opaque item resolver、artifact provenance、Host upload commit receipt；不能只加 table。 | `main/action-authority-table.ts`; 三 publication JSON; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1292-1303`; `main/index.ts:520-532,719-724`; `config/trial-organization-policy.template.json` | attachment I/O deny-before-provider、secret/path redaction；renderer workspaceRoot 红线，见下节；依赖 Host file I/O。 | **否。** |
| `/.sage/attachments/cancel` | `session.attachment.cancel` 无表项；CP 恒 refused。 | **table + publication + dispatch mapping + trial grant**：接 attachment-store mutation 的 determinate receipt；不是仅 local 方法调用。 | `main/action-authority-table.ts`; 三 publication JSON; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1305-1316`; `main/index.ts:719-724`; `config/trial-organization-policy.template.json` | protected effect；需保持 attachment ownership。 | **部分**，完整正式契约仍需发布与 grant。 |
| `/.sage/corrections` | `session.correction.submit` 无表项，且 `correctionCreate` 已在 IX wiring（`IX:1112-1122`）却从不被 CP handler 调用（`CP:1473-1488`）。 | **table + publication + dispatch mapping + trial grant**：在 dispatch 内调用 correctionCreate，返回新的 validated detail，再由 composition 映射；不能等待“不存在的 dispatched result”后才调用 handler。 | `main/action-authority-table.ts`; 三 publication JSON; `main/session-prompt-dispatch.ts`; `main/app-service.ts`; `appservice/protected-effect-admission.ts`; `appservice/composition.ts:1473-1488`; `main/index.ts:1041-1055,1112-1122`; `config/trial-organization-policy.template.json` | correction durable dispatch / session send；renderer workspaceRoot 红线，见下节；未知结果不得重放。 | **部分**，正式 correction 仍依赖 Host session/model。 |

### 红线风险 · renderer 的 `workspaceRoot` 不能升级为 trusted root

以下三条 route 的 **request 解析层**接受 renderer/body 给出的 `workspaceRoot`，且其下游 provider 存在把该值当 session create cwd / send cwd 的代码路径。它不是可通过“加 table / 加 grant”解决的普通缺口；补齐时必须像 resume 先例一样，从 main-owned `matterLinks` 的唯一 default link 推导 trusted workspace path，再拒绝缺失/歧义链。

**订正（2026-10-18，P1-T44）**：这三条 route **当前是 admission-only 且恒 refused**——`composition.ts:1293`（upload）的 admission 不过就 `:1300` 返回 refused，edits（`:1226-1238`）与 corrections（`:1483-1489`）同形，三个 composition 函数体都不读 `request.workspaceRoot`。危险的 body→cwd 代码在 `attachments.ts:209`、`session-edits.ts:197-201`、`action-items.ts:212`，但那些 provider **当前不被调用**。因此这是 **latent path，不是 live**：今天没有 renderer 可影响 cwd 的实际通道；一旦对应 route 按 A 类补齐接线，latent 路径立即变 live。latent 不会自己变安全——它只是把风险推迟到接线那天，且接线者往往不知道这段代码在等他。本节不因此降级；恰因恒 refused 时无人审视，接线时的回归风险更高。

| Route | 潜伏直传链（接线后生效） | 风险（接线后） | 修复方向 |
|---|---|---|---|
| `/.sage/attachments/upload` | `RS:1465-1468` 接受 body `workspaceRoot` → provider `attachments.upload`；`main/attachments.ts:209` 用 `ensureSession(input.matterRef, input.workspaceRoot)`。 | 接线后 renderer 可影响 session create cwd。 | main 从 active matter/default link 取 root；route body 不作为 authority。 |
| `/.sage/session/edits` 的 resend | `RS:1185-1190` 接受可选 `workspaceRoot` → provider `main/session-edits.ts:197-201` 直传 `deps.send`。 | 接线后 renderer 可影响 resend session cwd。 | 从 edit 所属 matter 的 default link 推导；body 仅作非 authority hint或删除该键。 |
| `/.sage/corrections` | `RS:1695-1715` 接受 body `workspaceRoot` → provider `main/action-items.ts:205-212` 直传 `deps.send`。 | 接线后 renderer 可影响 correction send cwd。 | admission context / default link 生成 trusted root；拒绝无唯一 default link。 |

这三项触及 Application Service 与 Host/file-I/O 红线。trusted-root 收敛必须作为接线工作的一部分先行落地；收敛前接线即违反红线。

### 治理锁 · queue grant 不能为了探针临时加入 trial policy

`config/trial-organization-policy.template.json` 由 `provisionTrialPolicy()` 每次活跃 trial 启动重写（`main/trial-mode.ts:165-191`）。而 `test/trial-mode.spec.ts:313-317` 锁定 template 的 external-write 只有 `create-matter` 与 `session.send`；`:319-330` 明确断言 `session.queue.edit` / `session.queue.remove` 必须不在 policy。因此 queue 的 source seam 修复后，trial 模式仍应按 policy denied，除非另一个受治理决策显式改变模板、spec 与 policy 边界。不得为了“让 probe 绿”加 grant。

### B · projection-read opaque candidate resolver 缺口（4）

共同事实：production projection matcher 只处理 collection `state`、active-matter、workspace、matter-workspace、file-reference；其他 opaque resource 一律 `unavailable`（`apps/sage-shell/src/main/app-service.ts:624-659`）。因此 provider 是否已经 wire 不重要，read callback 到不了。

| Route | 当前根因 | 补齐需要什么 | 关键文件 | 红线 / 外部依赖 | 试用模式内可补？ |
|---|---|---|---|---|---|
| `/.sage/search` | `collection:'search'` 没有 collection resolver；matcher 只允许 state。 | 定义 main-owned search collection authorization/resolver，限定 matter visibility 与 query scope；不能把一个 active matter grant 扩成全局 search。 | `main/app-service.ts:624-659`; `route-skeleton.ts:584-600`; `main/index.ts:630-652` | 触及 read-authorization 分权和跨 matter 可见性。 | **部分**。本地 matter search 可试用；Host session search 需 provider。 |
| `/.sage/artifacts/open` | opaque `artifact` 无 resolver，provider `artifactPreview.open` 永不到达。 | main-owned artifact record resolver：校验 artifact 属于 fresh matter/workspace scope，再将 exact record 交给 preview。 | `main/app-service.ts:648-659`; `route-skeleton.ts:625-633`; `main/index.ts:770-783` | 触及 matter→artifact ownership、路径/版本隔离、preview window privilege boundary。 | **部分**。本地 artifact card 可试用；内容读取仍需 Host file provider。 |
| `/.sage/artifacts/retry` | opaque `current-artifact` 无 resolver，且必须有一次失败的 open 才有 `lastFailed`。 | **独立的 current-artifact resolver**（**已由 [ADR-0422](../../../adr/ADR-0422.md) 落地**）：`artifactPreview.failedScope()` 从私有 `lastFailed` 暴露 `{ artifactId, matterRef, workspaceRoot }`，`app-service.ts` 绑定 `scope.matterRef` 与 `scope.trustedWorkspaceRoot` 合取校验并维持同版本重试（no-version-advance）。 | `main/app-service.ts`; `route-skeleton.ts`; `main/artifact-preview.ts` | 依赖 #47，但不是 #47 自动释放；必须维持 no-version-advance。 | **已补齐**（[ADR-0403](../../../adr/ADR-0403.md) + [ADR-0422](../../../adr/ADR-0422.md)）。 |
| `/.sage/edit-drafts/diff` | opaque `edit-draft` 无 resolver，虽有 local draft store 但不可被 read admission 绑定。 | main-owned edit-draft resolver：确认 draftId 属于 fresh matter/root scope；然后运行 diff。 | `main/app-service.ts:648-659`; `route-skeleton.ts:691-699`; `main/edit-drafts.ts:282-308` | 触及 file reference / edit-draft scope ownership。 | **是**，依赖已有 local store + Host stat/read。 |

### C · artifact 预览依赖级联（2）

| Route | 当前根因 | 补齐需要什么 | 关键文件 | 红线 / 外部依赖 | 试用模式内可补？ |
|---|---|---|---|---|---|
| `/.sage/artifacts/fullscreen` | `setExpanded` 只有 preview `ready` 才返回 ok；ready 唯一生产者是被 #47 阻断的 open。 | 先补 artifact resolver/open；不需要单独 provider。 | `main/artifact-preview.ts:294-299`; `main/index.ts:773-783` | 依赖 #47；不可绕过 preview state 直接设 expanded。 | **是，随 #47。** |
| `/.sage/artifacts/window` | open/close 都要求 ready preview；ready 来源同 #47。 | 先补 artifact resolver/open；保留 window 只能加载 exact prepared document 的规则。 | `main/artifact-preview.ts:301-341`; `main/index.ts:734-740,781-782` | 依赖 #47；触及独立非 privileged Electron window boundary。 | **是，随 #47。** |

### D · production executor / sink 未接线（2）

| Route | 当前根因 | 补齐需要什么 | 关键文件 | 红线 / 外部依赖 | 试用模式内可补？ |
|---|---|---|---|---|---|
| `/.sage/feedback` | `createFeedback` 不接 `sink`，submit 直接 `feedback-sink-unavailable`。 | 产品拥有的 feedback destination adapter、receipt/verify contract、retention 和隐私审查。 | `main/index.ts:623-630`; `main/feedback.ts:35-45,77-80` | 强外部 sink、PII / retention / export 风险。 | **否，应等正式 destination governance。** |
| `/.sage/edit-drafts/writeback` | `createEditDrafts` 未给 `executeWriteback`；模块明确 production 无 base write verb。 | 受控 writeback executor，带 file version CAS、confirmation consume、receipt/unknown 和 sandbox/Host write protocol。 | `main/index.ts:1022-1039`; `main/edit-drafts.ts:68-71,378-418` | 强 file I/O 红线；当前 Host 无 write verb。 | **否，应等 Host/provider 能力与单独批准。** |

### 最该先补的三条

1. **Artifact `artifact` candidate resolver + `/.sage/artifacts/open`**。这会释放 open，以及以 ready preview 为唯一前置的 fullscreen/window 三条；retry 仍需独立 `current-artifact` resolver 和真实 failed preview，不能把它算成自动收益。先实现 record ownership/version resolver，不得绕过 preview state。
2. **`/.sage/session/queue` 的 `scopedMatterRef()` 错位**。这是已注册/已发布 operation 的 main context 接线缺陷。把 context.matterRef 传入 handler 可消除被捕获的 throw / `protected-effect-outcome-unknown`；但 trial policy 的 queue external-write grant 被治理锁禁止，修复不能用临时 grant 冒充真回执。
3. **`/.sage/edit-drafts/diff` 的 opaque resolver**。provider 与 local edit-draft store 已在场，缺 main-owned fresh matter/root binding；补齐后可闭合 create → update → diff 审阅链，风险和外部依赖低于 writeback。

### 不应优先“补绿”的项

- feedback 和 writeback 不是“加一个 callback”就可以补：前者没有经过治理的外部 destination，后者没有 Host write verb。先接线会违反 fail-closed / file-I/O 红线。
- clarification/session edits/plan-mode/corrections/attachments 不是只加 table entry：都还需要 publication 三件套、dispatch seam、receipt detail 和对应 trial grant；其中三条 workspaceRoot 直传必须先收敛 trusted root。
- approval answer/withdraw **不在恒不可用 15 条**：它们已有 table、publication、dispatch detail 与 handler；当前只是 trial policy 缺 grant 且没有真实 wait requestId，属于“需要前置”。

