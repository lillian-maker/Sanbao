---
title: renderer workspaceRoot 权限门禁设计（P1-T31）
doc_type: architecture
module: sage-shell
topic: renderer-path-authority-gate
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: human+ai
---

# renderer workspaceRoot 权限门禁设计（P1-T31）

## Problem

P1-T23 的红线风险节登记了三条 route 的 request 解析层接受 renderer 提交的 `workspaceRoot`，且下游 provider 存在把它当 trusted root / create cwd 的代码路径：

1. `/.sage/attachments/upload`：`route-skeleton.ts:1465-1468` 解析 body `workspaceRoot` → `main/attachments.ts:209` `ensureSession(input.matterRef, input.workspaceRoot)`。
2. `/.sage/session/edits` 的 resend：`route-skeleton.ts:1185-1190` 解析可选 `workspaceRoot` → `main/session-edits.ts:197-201` 直传 `deps.send`。
3. `/.sage/corrections`：`route-skeleton.ts:1695-1715` 解析 body `workspaceRoot` → `main/action-items.ts:212` 直传 `deps.send`。

**订正（2026-10-18，P1-T44）**：三条 route **当前是 admission-only 且恒 refused**（`composition.ts:1293→1300` upload、`:1226-1238` edits、`:1483-1489` corrections，三个函数体均不读 `request.workspaceRoot`），上述 provider 当前不被调用。危险的 body→cwd 代码是 **latent path**：今天没有 renderer 影响 cwd 的实际通道；route 一旦按 A 类补齐接线，latent 即变 live。本票的机制必须在接线之前立好——latent 路径不会自己变安全。

唯一已有的 trusted-root 守卫是 resume 一条：`scripts/gates/sage-route-authority.mjs:326-329` 断言 `resumeSession` 的 root 必须来自 `options.matterLinks`、不得出现 `workspaceRoot: request.workspaceRoot`。本票把同样约束变成对三条红线的机制。

## Decision

### D1 · 现状：三条 route 均为零覆盖

逐条核对 `apps/sage-shell/test/`，没有任何 spec 断言「route body 的 workspaceRoot 不得成为 cwd」：

- attachments：`test/attachments.spec.ts:137-140,211-213` 的测试注入 `ensureSession` 并断言 `ensured` 记录等于 `{ matterRef, workspaceRoot: '/work' }`——即**断言 renderer 值被透传**，方向与 trusted-root 相反。`test/attachment-uploads.spec.ts` 未涉及 cwd 来源。
- edits：`test/session-edits.spec.ts:44,98-227` 全部以 store 层为对象，`sends[0]` 断言同样透传 `/w`；`test/protected-session-effects.spec.ts:152` 只断言 `workspaceRoot` 不进入 admission intent（`protected-effect-unavailable`），不覆盖 post-admission dispatch 的 cwd 来源。
- corrections：`test/action-items.spec.ts:19,125-158` 与 attachments 同形，透传断言；`test/protected-session-effects.spec.ts:194` 同样只守 admission intent。
- 现有 gate 里与 workspaceRoot 相关的字符串约束只保护 admission intent 与 projection scope：`scripts/gates/sage-route-authority.mjs:389-391`（correction intent 不带 workspaceRoot）、`:431-433`（upload intent 同）、`:542-545`（file-reference resolver 绑 trusted scope）。**intent 干净 ≠ cwd 干净**：dispatch 后的 provider 路径没有任何断言。

结论：**三条 route 均零覆盖**；现有断言不仅不拦截，attachments/action-items 的测试还把透传固定成了预期行为。

### D2 · 判据：可静态实现的 body→cwd 污染检测

门禁目标：对 `route-skeleton.ts` 中每个把 `workspaceRoot` 解析出 body 的路径，断言它最终要么不流向任何 session-create/send cwd，要么经过 `matterLinks` 推导。

**静态判定可行**，依据是本仓两个既有先例已经用同形静态检查守住了同类约束：

- `sage-route-authority.mjs:326-329`：对 `extractMethodBlock(compositionText, 'resumeSession')` 的文本块做 `includes('options.matterLinks?.()')` 与 `!includes('workspaceRoot: request.workspaceRoot')` 两个正则/字符串断言。
- `sage-route-authority.mjs:389-391,431-433`：对 admission 调用切片做 `/\bworkspaceRoot\b/` 的否定断言。

推荐的门禁（新增 gate 或并入 `sage-route-authority`）分两层：

**第一层（route-skeleton 解析面清单，纯静态）**

1. 对 `route-skeleton.ts` 全文跑 `/\bworkspaceRoot\b/g`，得到解析函数清单（当前 **8** 个解析函数、8 个返回点）：

   | 解析函数（定义行） | 服务的 route | workspaceRoot 返回点 | 初判 disposition |
   |---|---|---|---|
   | `parseSessionControlRequest`（`:1077`，被 `:333` 调用） | stop / resume / queue / pending 四条共用 | `:1090-1091`（仅 `/resume` 分支解析） | 见下方单独注记 |
   | `parseSessionEditsRequest`（`:1169`） | `/.sage/session/edits` resend | `:1187-1190` | `cwd-provider`（红线 2） |
   | `parseSessionSendRequest`（`:1347`） | `/.sage/session/send` | `:1353-1361` | `unused-hint`，见下方判定 |
   | `parseArtifactRequest`（`:1411`） | `/.sage/artifacts/observe` | `:1435-1437` | `projection-scope-candidate` |
   | `parseAttachmentRequest`（`:1453`） | `/.sage/attachments/upload` | `:1466-1468` | `cwd-provider`（红线 1） |
   | `parseFileRequest`（`:1544`） | workspace files candidates / reference | `:1556-1557` | `projection-scope-candidate` |
   | `parseCorrectionRequest`（`:1696`） | `/.sage/corrections` | `:1702-1710` | `cwd-provider`（红线 3） |
   | `parseRunLogRequest`（`:1876`） | `/.sage/run-log` | `:1882-1889` | `projection-scope-candidate` |

2. **`parseSessionControlRequest` 单独注记**：一个解析函数服务四条路由，disposition 不能整函数判定，必须按分支。`/resume` 分支解析出 `workspaceRoot`（`:1088-1091`），但 resume 的 cwd 已由 gate 断言必须来自 `options.matterLinks`（`sage-route-authority.mjs:326-329`），body 值只是 transport hint——受保护，disposition 记 `main-owned-derivation`（第二层已覆盖）。`/stop` 分支不解析 workspaceRoot（`:1084-1086`），无消费点。`/queue`、`/pending` 分支只解析 `action/itemId/text`（`:1093-1102`），同样无 workspaceRoot 消费。因此该函数整体记 `main-owned-derivation`，但门禁清单必须按**函数 × 分支**登记，防止未来在 stop/queue/pending 分支新增 workspaceRoot 字段时静默漏网。
3. **`parseSessionSendRequest` 的 disposition 判定：`unused-hint`（body 值不成为 cwd）**。依据完整链路：
   - `composition.ts:940` 的 `sendSessionPrompt(request)` 接收 body 的 `workspaceRoot`，但预检（`:947-957`）的 intent payload 只带 `text`/`mode`（`:953`），admission intent 同样只带 `{ text, mode }`（`:987`）——body root 进不了 protected intent（这是 gate `:431-433` 同形的既有约束）。
   - 真正的 send cwd 在 dispatch 步由 main 推导：`app-service.ts:1175-1180` 的 `readWorkspaceRoot(matterRef)` 从 `options.matterLinks()` 的唯一 default link 取 `workspacePath`，`session-prompt-dispatch.ts:283-284` 用它取 root 并在缺失时答 `session-workspace-unavailable`。
   - 即 send 与 resume 同形：body 值是 renderer transport hint，cwd 由 main-owned default link 推导。**但门禁仍不能因此把它标成"已受保护"了事**：`unused-hint` 的合规前提是"解析出的值确实无消费者"，当前代码满足（`sendSessionPrompt` 的函数体内没有任何 `request.workspaceRoot` 的读取流向 provider），第二层应对 `sendSessionPrompt` 方法块加与 resume 同形的否定断言（块内不得出现 `workspaceRoot: request.workspaceRoot` 流向 provider 的模式），把这一判定从"本次人工结论"变成可变异的机制。若未来有人把该值接进 provider，门禁立即判红。
4. 每处登记三元组 `{ parser, branch, routes, disposition }`，disposition 只允许四种：
   - `projection-scope-candidate`：值只进 `runProjectionRead` 的 candidate（observe/files/run-log），由 `app-service.ts:638-647` 与 fresh scope 的 `trustedWorkspaceRoot` 严格相等后使用——合规。
   - `unused-hint`：解析后未流向 provider 的 transport hint——合规，但第二层须对对应 provider 方法块持否定透传断言（send 即此类）。
   - `main-owned-derivation`：值名义上解析，但 cwd 实际由 `options.matterLinks` 推导（resume；send 判定后也可归此类，取其一并冻结）。
   - `cwd-provider`：值流向 `ensureSession` / `deps.send` 的 cwd 形参——**默认违规**，除非第二层证明来源已换成 main-owned 推导（当前三条红线即此类）。
5. 门禁断言清单本身冻结（与 `route-authority-matrix.json` 同法：清单缺行/多行都判红，防新增解析函数或新增分支静默漏网）。

**第二层（cwd 来源证明，静态文本断言，先例同形）**

**订正（2026-10-18，P1-T44）**：初版要求每个 `cwd-provider` route 的 **composition 方法块**出现 `options.matterLinks?.()`、唯一 default link 推导与具名拒绝——落点错层。这三条 composition 是 admission-only 且恒 refused（见 Problem 订正），cwd 由 **dispatch seam** 推导：`session-prompt-dispatch.ts:283-284` 用 `options.readWorkspaceRoot(context.matterRef)` 取 root、缺失时答 `session-workspace-unavailable`，而该 closure 在 `app-service.ts:1175-1180` 从 `options.matterLinks?.()` 的唯一 default link 推导。按初版写法会**误红正确实现**，或诱导写一段不被消费的 `matterLinks` 文本骗绿。

修正后的断言落点（保留第一层 8 函数清单不变）：

1. **composition 侧（每条 `cwd-provider` route 的方法块，负向断言）**：块内不得出现把 body/`request.workspaceRoot` 传入 provider cwd 的模式（`workspaceRoot: request.workspaceRoot`、`workspaceRoot: parsed.workspaceRoot` 等，正则与 `:328-329` 同形）。admission-only 的今天它们天然满足；接线后由门禁钉住不回退。
2. **dispatch / handler 侧（正向断言，cwd 来源必须是 main-owned）**：对承载这些操作的 dispatch 路径，断言 root 来自 main-owned 推导——文本上存在 `readWorkspaceRoot` 经 `options.matterLinks?.()` 唯一 default link 取 `workspacePath`（锚定 `app-service.ts:1175-1180` 的现有 closure），且缺失链时答具名 `session-workspace-unavailable`（锚定 `session-prompt-dispatch.ts:283-284`）。每接一个新 operation，其 handler 必须登记进该断言的覆盖清单（清单冻结，缺登记判红）。
3. **resume 先例为何不能直接移植**：`composition.ts:1052-1068` 的 `resumeSession` 走的是 front-authority 闸门 + main 注入端口，composition **自己**从 `matterLinks` 推导 root 再传给端口——所以在 composition 块内断言 `options.matterLinks?.()` 成立。三条红线的 composition 是 admission-only、自身不推导 root，推导发生在 dispatch seam 的 `readWorkspaceRoot` closure；把 resume 的断言原样搬到这三个块里，断言的是一段不存在的文本。落点必须跟着真实的推导位置走：composition 断「不透传」，dispatch 断「来源 main-owned」。
4. 可选的第三层（运行时反证）保持原设计：provider 注入的 `ensureSession`/`send` 记录到的 root 必须等于注入的 main-owned 值而非 body 值；三条 store 层 spec 的透传断言反转为污染断言。

**为什么不需要 AST / 运行时**：被检对象是固定命名的方法块与固定形参名，两个既有 gate 已用文本切片把同类判定做到可变异测试（`sage-route-authority.test.mjs:184` 的 rootLeak 变异判红先例）。AST 只在形参名可变时才必要，本仓契约是 exact-key body + exact-shape provider，正则足够；若未来引入动态分发，再升级 AST，不预先做。

**补充一条便宜的运行时反证（可选，非门禁必需）**：在 `test/attachments.spec.ts`、`test/session-edits.spec.ts`、`test/action-items.spec.ts` 各加一个反例——provider 注入的 `ensureSession`/`send` 记录到的 root 必须等于注入的 main-owned 值而不是 body 值。这把现有「透传断言」反转为「污染断言」，防止第一/第二层清单被人删掉后测试仍绿。该条属于 spec 变更，不在本只读票内执行。

### D3 · 静态 / 运行时判定

**静态可实现**。理由：

1. 判据的全部输入是两个固定文件（`route-skeleton.ts` 解析函数、`composition.ts` provider 方法块）的文本形状，与 `sage-route-authority.mjs:300-329,389-391,431-433` 已验证的同形检查完全一致。
2. 判据可以变异测试自证：把 `composition.ts` 的 resume 改回 `workspaceRoot: request.workspaceRoot`，第一层不动、第二层必红（`sage-route-authority.test.mjs:181-185` 已是该变异的现存版本）。
3. 运行时检查（真机 probe 看 Host session cwd）只作为补充证据，不作为门禁：它依赖 trial/登录前置，无法进 `pnpm run gate` 的快速路径。

### D4 · 优先级：先于「补齐 15 条恒不可用」，但只先做门禁本身

明确排序：**本门禁（第一层清单 + 第二层三条 route 的约束）先做；15 条恒不可用的补齐随后**。理由：

1. **方向不可逆 vs 范围有限**：三条红线是 authority 方向错误——每补齐 A 类一条（edits、corrections、attachments 正好在其中），若 trusted-root 未收敛，等于把错误方向接入完整 dispatch，之后每条都要返工。先立门禁，补齐工作一落地就被拦住错向实现。
2. **成本不对称**：门禁复用两个已验证先例的同形静态检查，改动集中在 `scripts/gates/sage-route-authority.mjs`（或新 gate 文件）加其自测；15 条补齐里仅 A 类就涉及 publication 三件套 + dispatch seam + grant，是数十倍工作量。先用小成本锁边界，是大改前置。清单以本次修正的 8 函数 × 分支表为准（`parseSessionControlRequest` 按 stop/resume/queue/pending 四分支登记），提交前已逐条对源码复核。
3. **gate 基建已就绪**：`route-authority.mjs` 已有 resume 的 trusted-root 断言与三条 route 的 admission-intent 断言挂点（`:117,119,326-329,389-391,431-433`），本门禁是同文件扩展，不引入新机制。
4. 但**不得**以门禁为由提前改三条红线的源码：upload/corrections/edits 都在「补齐 15 条」的 A 类票内，源码修复必须与各自的 publication/dispatch/grant 工作同票落地；门禁先行的意义是让那次落地从第一行代码就在正确方向上。

一句话：门禁是 15 条补齐的**前置护栏**，不是替代品。

## Alternatives considered

- **AST 解析 `route-skeleton.ts`**：拒绝作为首版。判定对象是 exact-key parser 与 exact-shape provider 的固定文本形状，两个先例 gate 已证明正则/字符串切片 + 变异自测足够；AST 的维护成本先花在不需要它的地方。
- **只做运行时 probe（真机观察 Host cwd）**：拒绝作为门禁。依赖登录/trial 前置，进不了快速 gate，且无法防「清单漂移」——新增解析函数不会被运行时 probe 发现。
- **只改三条 spec 的反例断言、不做静态门禁**：拒绝。spec 只覆盖 store 层注入路径，route→composition 的接线漂移（例如未来新增第四条 cwd-provider route）没有分母守卫；静态清单 + 冻结分母才是「漏归类判红」的形态（与 `route-authority-matrix.spec.ts` 三组并集断言同构）。

## Consequences

- 门禁落地后：三条红线在源码修复前会被第二层判红（预期），修复后转绿且不可回退（变异自测保证）；新增任何接受 `workspaceRoot` 的解析路径若未登记 disposition，第一层判红。
- 15 条补齐工作获得硬边界：A 类三条的落地必须携带 trusted-root 收敛，否则过不了 gate。
- 局限：静态检查看文本形状，不执行代码；它防「接线漂移」，不防「运行时注入」——后者仍靠 admission 的 fail-closed 与既有 protected-effect 测试网。

