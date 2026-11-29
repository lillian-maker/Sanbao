---
title: Sage 架构降熵治理计划、任务池与进度
doc_type: workflow
module: sage-shell
topic: architecture-entropy-governance
status: review
created: 2026-11-29
updated: 2026-11-29
owner: self
source: human+ai
---

# Sage 架构降熵治理计划、任务池与进度

本文件是本轮治理的唯一任务池与进度记录。决策理由在各批次的 ADR 与 Note 里，本文件只留链接。

- 工作位置：隔离 worktree，分支 `devin/arch-entropy-governance-20261129`，基线提交 `79f839a7`。
- 范围：`apps/sage-shell/src`（480 个源文件，136,607 行）与 `scripts/gates/`。不改 `vendor/` pin，不改产品行为，不改对外合同。
- 每批闭环：读数 → 迁移全部调用方 → 删除旧实现 → 门禁防回归 → ADR 与 Note → 独立提交。

## 1. 产品骨架与代码落点

来源：飞书 wiki《Sage.app harness》及其链接的 W48 周报、三份会议纪要、「Sage-2.0 待办规划清单」（51 条）与「Sage 产品进度」（237 行事项、31 条迭代、122 条台账），2026-11-29 读取。

主链路：用户 → 桌面壳（renderer）→ Application Service → Host 运行时 → 本地数据根。云端只有两个端点：Logto 管身份，Django 管账号与商务。

| 产品模块 | 用户可见能力 | 代码落点（`apps/sage-shell/src`） | 新能力的接入位 |
| --- | --- | --- | --- |
| 桌面主壳 | 导航、搜索、外观、快捷键、共享组件 | `product/app/desktop/` 的 `desktop-*`、`settings-*`、`styles*`、`search-*`；`product/theme-tokens.ts` | 新页面进 `product/app/desktop/`，只经 `/.sage/*` 合同取数 |
| 会话与任务 | 会话流、任务详情、收件箱、自动化 | renderer 的 `session-*`、`composer-*`、`inbox-*`、`automation-*`；main 的 `session-*`、`inbox-*`、`automation-*`、`matter-*`；`domain/business-matter*`；`persistence/business-matter-event-store.ts` | 执行器管线（待办 A02）、多岗位交接（A07）、独立复核（A08）接在 main 的会话通道与 `appservice` 准入之后 |
| 扩展生态 | 市场、插件、技能、连接器（MCP）、专家 | main 的 `market/`、`plugin-*`、`skill-*`、`mcp.ts`、`extensions.ts`、`expert-directory-store.ts`；`product/*.generated.ts` | 连接器（C01–C06）与知识库 MCP 走 `main/mcp.ts` 的保存期包装与 `host/` 桥；市场条目走 `scripts/plugin-market/` 生成链 |
| 账号与商业 | Logto 登录、用量与账单 | `security/oidc/`、main 的 `oidc-*`、`identity-*`、`billing-store.ts`；renderer 的 `billing-*`、`usage-*` | 云商务只经 main 的 provider；renderer 不直连云端 |
| 安全与数据归属 | 数据根守卫、沙箱、来源准入、审批 | `profile/paths.ts`、`profile/sage-seatbelt.ts`、`host/sage-sandbox.ts`、`appservice/*-admission.ts`、main 的 `approvals.ts`、`source-*` | 根归属守卫（BR-03）落在 `profile/` 与 main 启动序；新效应类别先进 `appservice` 准入族 |
| 发布与运行时 | 0.2.2-rc.5 基座、首启、签名、公证 | `profile/`、`apps/sage-shell/seed/`、`packaging-sage/` | pin 升级只改 seed 与壳 devDeps，并与行为改动分开提交 |
| 工程质量 | 门禁、预算、证据 | `scripts/gate.mjs`、`scripts/gates/` | 新架构规则进 `sage-architecture-rules`，不新开门禁 |

新增一条 `/.sage/*` 路由的固定触点：`appservice/contracts.ts`（DTO）→ `appservice/route-skeleton.ts`（路由）→ `appservice/composition.ts` 与 `main/app-service.ts`（provider）→ `route-authority-matrix.json` 与授权表（门禁 `sage-route-authority`、`sage-policy-grant-reconcile`）→ renderer 的 client。

## 2. 现状读数（2026-11-29，基线 `79f839a7`）

### 2.1 依赖图

- 跨层 import 463 条；文件级值导入环 0 个。
- 反向依赖 2 条：`profile/bundled-profile.ts` → `main/trial-root-marker`；`profile/plugin-generation-inputs.ts` → `main/dsh-peer-compat`。
- main 经 `product/app/commerce-runtime-contracts` 值导入 renderer 目录下的 `desktop/expert-skill-bundles`、`desktop/overseas-commerce-engine`、`desktop/relay-hub-engine`。业务逻辑住在界面目录。
- `main/` 平铺 195 个文件，`product/app/desktop/` 平铺 199 个文件。模块边界只由文件名前缀表达。（G-11 后：顶层 137 与 104 个，见 [ADR-0557](../adr/ADR-0557.md)。）
- 6 个文件超过 2,500 行：`appservice/contracts.ts`（4,131）、`appservice/route-skeleton.ts`（3,829）、`persistence/business-matter-event-store.ts`（3,557）、`appservice/composition.ts`（2,968）、`security/compatibility.ts`（2,675）、`host/bridge-endpoints.ts`（2,652）。

### 2.2 重复实现

| 名字 | 定义数 | 语义变体 | 分布 |
| --- | --- | --- | --- |
| `isRecord` | 111 | 2（110 处排除数组；`protocol.ts` 1 处接受数组） | main 60、renderer 39、host 5、其余 7 |
| `isRecordValue` | 3 | 1（与 `isRecord` 相同） | main 2、profile 1 |
| `freezeDeep` | 14 | 6 | security 10、main 2、domain 1、renderer 1 |
| `exactRecord` / `exactString` / `exactArray` / `exactTimestamp` / `inspectPlainRecord` / `canonicalJson` / `compareCodeUnits` / `digest` | 6–12 | 待逐个比对 | security 的 9 个内核文件各带一份 |
| `asAnswer` | 12 | 4 | main |
| `bounded` / `boundedText` | 22 | 10 | main、host |
| `sha256` / `sha256Hex` / `hashUrn` | 14 | 待比对 | profile、main、security |
| `hasExactKeys` | 8 | 5（含 `protocol.ts` 不排序的 1 种） | renderer、main、`protocol.ts` |
| `readEnvelope` / `writeEnvelope` | 各 3 | 1 | main |
| `post`（renderer 请求） | 9 | 9 | renderer |
| `identityRefusal` | 7 | 3 | renderer |
| `timeoutSignal` | 3 | 1 | renderer |

### 2.3 状态所有权

- 手写 `tmp + rename` 原子写的文件 47 个；使用 `main/atomic-json-store.ts` 的文件 5 个。
- 同一数据文件名出现在多个模块：`flow-runs.json`（`graph-store`、`qoder-domain-stores`、`billing-store`）、`matters/outcomes.json`（`billing-store`、`qoder-domain-stores`）、`graph-entities.json`（`graph-store`、`memory-recall`）、`runs.json`（`graph-store`、`main-playbook-wiring`）、`bindings.json` 与 `schedule-bindings.json`（`index`、`main-session-satellites`、`main-domain-wiring`）、`listing-rework.json`（`commerce-session-bridge`、`qoder-domain-stores`）。
- 数据根路径的权威模块是 `profile/paths.ts`，但多数业务数据文件名在各 store 内自行拼接。

### 2.4 技术方案

- 本地持久化：JSON 文件（主体）、JSONL（3 处）、`node:sqlite`（`persistence/business-matter-event-store.ts`、`main/memory-recall.ts`）。
- renderer 状态：React hooks 加自写 controller，没有状态库；请求走 `fetch`，80 个调用点分布在 46 个文件。
- 环境变量：25 个名字，分布在 16 个文件，没有统一读取模块。
- 日志：`console.*` 18 处；没有统一日志接口。

### 2.5 规范偏离

- 基座版本字面量 `0.2.2-rc.5` 有两个导出常量（`profile/dsh-peer-compat.ts` 与 `product/plugin-market-registry.generated.ts` 的 `SAGE_DSH_PEER_VERSION`），另有 6 处用户可见文案硬编码同一版本。
- 干净检出不能直接通过 `pnpm run gate`：构建读取未跟踪的 `assets/fonts/`；`test/sage-seatbelt.spec.ts` 读取 `seed/node_modules`；Electron 二进制需要联网安装；`docs/notes/implemented/surface/2026-11-20-session-page-w1-redesign.md` 链接到未跟踪的 `drafts/design/session-directions-2026-11-20.html`。
- [ADR-0160](../adr/ADR-0160.md) D1 的约束写「不创建 worktree」。本轮按用户指令在隔离 worktree 执行。

## 3. 任务池

状态词：未开始、进行中、已完成、阻塞、待确认。

| 编号 | 主题 | 要做 | 冲突面 | 状态 |
| --- | --- | --- | --- | --- |
| G-01 | 分层依赖方向 | 门禁执行层归属、方向、指名接缝与值导入环；消除 `profile → main` | 低：2 个文件迁移，11 处 import | 已完成：[ADR-0549](../adr/ADR-0549.md) |
| G-02 | `isRecord` 规范实现 | `base/record.ts` 单一定义；114 处定义改为 import；门禁禁止重复定义 | 中：113 个文件各改 2 处 | 已完成：[ADR-0550](../adr/ADR-0550.md) |
| G-03 | 密封账本读写 | 8 个信封 store 的读写归一到 `main/atomic-json-store.ts`；其余 39 个手写原子写并入 G-09 逐个比对 | 中：store 文件是活跃开发面 | 已完成：[ADR-0551](../adr/ADR-0551.md) |
| G-04 | security 内核编解码原语 | `freezeDeep` 14 处已归一到 `base/freeze.ts`。`exactRecord`（12 处、9 种变体）、`exactString`（10、9）、`exactArray`（7、6）、`exactTimestamp`（6、4）、`inspectPlainRecord`（9、8）、`canonicalJson`（8、6）、`hashUrn` / `digest`（9）未做：需要逐个比对报错文本与字段路径 | 低 | 部分完成：[ADR-0558](../adr/ADR-0558.md) |
| G-05 | 哈希原语 | `sha256`（profile 6 份，1 种写法）与 `sha256Hex`（5 份）归一；需要先定一个可依赖 `node:crypto` 的归属层 | 低 | 未开始 |
| G-06 | renderer 请求原语 | `post`、`timeoutSignal`、`identityRefusal` 归一为一个 client 原语模块 | 高：renderer 是会话改版的活跃面，包体预算余量小 | 未开始 |
| G-07 | 桥应答归一 | main 的 12 份 `asAnswer` 与 `callBridgeAnswer` 归一 | 中 | 未开始 |
| G-08 | 基座版本单一来源 | 一个常量源；文案插值；生成链与门禁对齐 | 中：触及生成文件与 `plugin-market-registry` 门禁 | 未开始 |
| G-09 | 数据文件路径与原子写单一来源 | 多模块共享的数据文件名收敛到一个路径模块，并登记每个文件的唯一写者；其余 39 个手写原子写逐个比对后并入 `writeAtomicJson0600` | 中 | 未开始 |
| G-10 | 业务逻辑迁出界面目录 | 9 个共用模块迁到 `product/experts/`、`commerce/`、`models/`；转发模块删除；main → renderer 接缝取消 | 高：大文件移动 | 已完成：[ADR-0556](../adr/ADR-0556.md) |
| G-11 | `main/` 与 `desktop/` 的同前缀模块族进子目录 | 成员不少于 4 个的 15 个族、143 个文件进同名子目录 | 高：路径改写面大 | 已完成：[ADR-0557](../adr/ADR-0557.md) |
| G-11b | 余下顶层文件的归类 | 第一步（归属表）已提交，见 §5a；第二步（迁移 205 个文件）等用户复核归属表 | 高 | 部分完成：归属表待复核 |
| G-12 | 环境变量与日志的统一入口 | 一个读取模块；一个日志接口 | 低 | 未开始 |
| G-13 | 干净检出可验证 | `assets/fonts/` 入库；Note 的草稿链接改为行内代码路径。`vendor/`、依赖安装与 Electron 二进制仍是本机步骤 | 低 | 已完成：[ADR-0554](../adr/ADR-0554.md) |
| G-14 | 码元序比较原语 | `compareCodeUnits` 与 `compareStrings` 共 15 份归一到 `base/ordering.ts` | 低 | 已完成：[ADR-0553](../adr/ADR-0553.md) |
| G-15 | store 的小原语 | `isIso`（7 份）归一到 `base/time.ts`；`mintId`（5 份）归一到 `main/atomic-json-store.ts`。`nullableString` 与 `adoptablePath`（`main/domain/` 各 3 份）未做 | 中 | 部分完成：[ADR-0552](../adr/ADR-0552.md) |

## 4. 进度

| 日期 | 批次 | 结果 | 证据 |
| --- | --- | --- | --- |
| 2026-11-29 | 基线 | worktree 首次 `pnpm run gate`：62/63；失败项为 `sage-shell-quality` 的 `test:electron` 段 1 个用例（`result.fatal` 非空）。`test/desktop-first-run.spec.ts` 与 `test/desktop-send.spec.ts` 单独运行各 1/1 通过。失败与机器负载相关，原因未确认 | 运行时负载读数 10.85/14.58/14.71（8 核） |
| 2026-11-29 | G-01 | `profile → main` 反向依赖 2 → 0；门禁 `sage-architecture-rules` 上线；`pnpm run gate` 65/65，退出码 0 | [ADR-0549](../adr/ADR-0549.md)、[Note](../notes/implemented/architecture/2026-11-29-sage-shell-layer-rules.md) |
| 2026-11-29 | G-02 | 记录守卫定义 114 → 1；renderer bundle 减少 2,783 字节；首次 gate 64/65（Host 运行时清单缺 `base/record.js`，`session-control-real` 失败），补清单并新增 Host 运行时闭包规则后 `pnpm run gate` 65/65，退出码 0 | [ADR-0550](../adr/ADR-0550.md)、[Note](../notes/implemented/architecture/2026-11-29-canonical-record-guard.md) |
| 2026-11-29 | G-03 | 信封读写实现 8 → 1；9 个文件净减 182 行；`pnpm run gate` 65/65，退出码 0 | [ADR-0551](../adr/ADR-0551.md)、[Note](../notes/implemented/architecture/2026-11-29-sealed-envelope-store.md) |
| 2026-11-29 | G-14 | 已回退，未提交。迁移后 3 项单测失败：`compatibility.spec.ts`、`compatibility-v2.spec.ts`、`external-capability.spec.ts` 断言 security 内核文件的 import 列表逐项相等，新增 `../base/ordering.js` 即判红。该断言是既有合同，本轮不改 | 失败读数：`expected [ 'node:crypto', 'node:util', …(2) ] to deeply equal [ 'node:crypto', 'node:util', …(1) ]` |
| 2026-11-29 | G-02 补充 | 门禁新增「已退役同义名」规则：`isRecordValue` 再次定义时判红 | `scripts/gates/sage-architecture-rules.mjs` 的 `RETIRED_SYNONYMS` |
| 2026-11-29 | G-15 | `isIso` 7 → 1，`mintId` 5 → 1。第一次 `pnpm run gate` 64/65：单测段 `bundled-profile.spec.ts` 1 项失败（负载 24.68/12.84/11.12）；该 spec 单独运行 11/11 通过，原因未确认。负载回落后重跑 65/65，退出码 0 | [ADR-0552](../adr/ADR-0552.md)、[Note](../notes/implemented/architecture/2026-11-29-canonical-store-primitives.md) |
| 2026-11-29 | 合入活跃分支 | 合入 `1a3c6bb1` 后 `pnpm run gate` 64/65：`adr-note-links` 判红，原因是该提交的 ADR-0548 指向的 Note `2026-11-28-sanbao1-approval-persist-design-gap.md` 正文未回引 ADR-0548。该文件不属于本轮改动，本轮不修。其余 64 项通过 | 失败读数：`正文未引用 ADR-0548（由 docs/adr/ADR-0548.md 指向）` |
| 2026-11-29 | G-14 | 用户放开 security 内核对 `base/` 的 import 后重做：比较函数定义 15 → 1；单测 4111 项通过；`pnpm run gate` 64/65，唯一失败项是合入 `1a3c6bb1` 带来的 `adr-note-links`（同上一行） | [ADR-0553](../adr/ADR-0553.md)、[Note](../notes/implemented/architecture/2026-11-29-canonical-code-unit-ordering.md) |
| 2026-11-29 | G-13 | `assets/fonts/` 4 个文件入库；Note 的草稿链接改为行内代码。删除 worktree 里的草稿副本后 `docs-link-integrity` 通过；`pnpm run gate` 64/65，唯一失败项仍是 `1a3c6bb1` 带来的 `adr-note-links` | [ADR-0554](../adr/ADR-0554.md)、[Note](../notes/implemented/process/2026-11-29-clean-checkout-build-inputs.md) |
| 2026-11-29 | Sanbao#1（用户指令接管） | 合入活跃分支的暂停点 `61b5a1d4`，完成 ADR-0548 S1–S2：审批应答在父 attempt 活跃时可落盘；路由级复现由 `protected-effect-unavailable` 转为 `recorded`；`pnpm run gate` 65/65，退出码 0。S3 待用户签认；实机验证与 `gate:full` 未运行 | [ADR-0555](../adr/ADR-0555.md)、[实施记录](../notes/implemented/architecture/2026-11-29-session-op-recorded-implementation.md) |
| 2026-11-29 | 合入 | 治理分支在 `2a2cf347` fast-forward 合入活跃分支 `docs/billing-accounts-reuse-tickets-20261126`。此后每批在隔离 worktree 验证通过后再 fast-forward | `git merge --ff-only` |
| 2026-11-29 | G-10 | 9 个共用模块迁出界面目录，转发模块删除，main → renderer 的 import 为 0。`pnpm run gate` 两次均 64/65：`sage-shell-quality` 在负载 23.88 与 34.15 时各有不同 spec 失败；负载回落后 `test`（4124 项）与 `test:electron`（47 项）单独执行通过 | [ADR-0556](../adr/ADR-0556.md)、[Note](../notes/implemented/architecture/2026-11-29-shared-product-logic-out-of-ui.md) |
| 2026-11-29 | G-11 | 15 个模块族、143 个文件进子目录；12 处顶层枚举改为递归。`pnpm run gate` 64/65：单测段 1 项在负载 19 时失败，其余（含 `test:electron`）通过；该 spec 单独执行与整段 `pnpm run test` 重跑均通过（4124 项） | [ADR-0557](../adr/ADR-0557.md)、[Note](../notes/implemented/architecture/2026-11-29-module-family-subdirectories.md) |
| 2026-11-29 | G-10、G-11 复验 | 在 `754a44ef` 上重跑 `pnpm run gate`：65/65，objects 1283/1283，退出码 0。随后 fast-forward 活跃分支 | `ok 65/65 项通过（mode=quick…failed=0）` |
| 2026-11-29 | G-04（第一片） | `freezeDeep` 定义 14 → 1；`pnpm run gate` 65/65，退出码 0 | [ADR-0558](../adr/ADR-0558.md)、[Note](../notes/implemented/architecture/2026-11-29-canonical-deep-freeze.md) |
| 2026-11-29 | Sanbao#1 S3 | 用户签认后逐项核实：dispatch 步只能执行 9 个操作，其作用域全部已声明；S3 点名的操作不经 persist 步。S3 关闭，不执行；不变量写成用例 | [ADR-0559](../adr/ADR-0559.md) |
| 2026-11-29 | G-11 补漏 | 三个 publication 脚本的 9 处 `lib('main/…')` 路径随迁移修正；新增用例核对 `scripts/*.mjs` 引用的构建产物都有源文件 | `test/scripts-lib-imports.spec.ts` |
| 2026-11-29 | Sanbao#1 实机验证 | 真实回合里审批 pending 时应答返回 `recorded`，被批准的命令执行完成；事项事件流为 `attempt-started` → `session-op-recorded` → `attempt-succeeded` | [实施记录](../notes/implemented/architecture/2026-11-29-session-op-recorded-implementation.md) |

## 5. 待确认

当前没有待用户决定的事项。

### 已决定（用户，2026-11-29）

- security 内核允许 import `../base/*.js`。G-04 与 G-14 继续（[ADR-0553](../adr/ADR-0553.md)）。
- G-10、G-11 等并行会话任务执行完成后再做。
- 治理分支等并行会话执行完成后再合入活跃分支。在那之前不推送、不合入。
- 并行会话已暂停，全权移交（同日稍后）：接管并完成 Sanbao#1；治理分支合入活跃分支；合入后立即执行 G-10 与 G-11。
- `assets/fonts/` 入库；指向未跟踪草稿的 Note 链接由本轮按推荐方案处置（G-13）。

### 合入时的固定动作

- ADR 编号：本轮最初用 ADR-0548–0551。活跃分支在 `1a3c6bb1` 占用了 ADR-0548，本轮已顺延并合入该提交。活跃分支再新增 ADR 时，合并前需要再次顺延本轮的 ADR；涉及文件为各篇 ADR 与 Note、`docs/adr/README.md`、`docs/architecture.md`、`ADR-0477` 的指针、`scripts/gate.mjs`、`scripts/gates/sage-architecture-rules.mjs`、`src/base/*.ts` 的注释，`decisions.json` 用脚本重新生成。
- [ADR-0160](../adr/ADR-0160.md) D1 的约束写「不创建 worktree」。本轮按用户指令在隔离 worktree 执行；该约束是否仅限 BASE 重建批次，未确认。

## 5a. G-11b 第一步：余下顶层文件的模块归属（提案，待用户复核）

用户决定（2026-11-29）：先定每个文件的模块归属，再迁移。逐文件的归属表是 [模块归属表](../specs/2026-11-29-sage-shell-module-ownership-map.json)；本节只写每个目标目录的规则与文件数。归属表覆盖 `src/main/` 的 135 个与 `desktop/` 的 104 个顶层源文件，每个文件恰好出现一次（由生成脚本断言）。

**`src/main/`**

| 目标 | 文件数 | 归属规则 |
| --- | --- | --- |
| （顶层） | 19 | 组合根、接线、进程入口与共用存储原语；留在顶层 |
| `shell/` | 20 | 窗口、启动序、进程环境、Sanbao surface |
| `runtime/` | 15 | Host 运行时、代际、兼容 publication；打包脚本按固定路径加载其中 8 个文件，迁移时同一提交改打包输入 |
| `authority/` | 16 | 身份、授权、组织策略、OIDC、trial |
| `session/` | 19 | 并入既有 `session/`：会话旁的 store 与 handler |
| `matter/` | 12 | 并入既有 `matter/`：活跃事项、草稿托管、验收、产物、复核 |
| `extensions/` | 8 | 插件、技能、MCP、专家目录；既有 `market/` 不动 |
| `knowledge/` | 6 | 知识库、图谱、进化提案、Playbook；既有 `memory/` 不动 |
| `commerce/` | 5 | 电商算子、计费、领域数据 |
| `domain/` | 2 | 并入既有 `domain/`（自动化来源与引擎） |
| `settings/` | 9 | 设备设置、模型配置、读数、诊断 |
| `observability/` | 4 | 运行日志、监控、遥测、路由指标 |

**`src/product/app/desktop/`**

| 目标 | 文件数 | 归属规则 |
| --- | --- | --- |
| （顶层） | 14 | 入口、页面壳、样式表与跨模块动作；留在顶层 |
| `ui/` | 9 | 跨模块的界面原语与文案工具 |
| `composer/` | 12 | 并入既有 `composer/` |
| `session/` | 18 | 并入既有 `session/`：任务、计划、运行记录、产物与验收 |
| `matter/` | 6 | 并入既有 `matter/` |
| `settings/` | 17 | 并入既有 `settings/`：设备偏好、模型路由、用量与计费、引导 |
| `extensions/` | 9 | 扩展目录、插件、MCP、预设技能；既有 `market/` 不动 |
| `experts/` | 8 | 专家、团队、编排 |
| `knowledge/` | 8 | 协作、知识、图谱、搜索、监测 |
| `automation/` | 2 | 自动化表单与运行面板 |
| `inbox/` | 1 | 并入既有 `inbox/` |

判断依据有三条，按先后使用：文件名里的业务名词；与既有子目录之间的 import 边数；治理计划 §1 的产品模块。

归属把握较低、需要你指认的 9 个文件：

- `main/`：`mobile-approval-bridge.ts`（提案 `session/`，也可归 `authority/`）、`instance-credential.ts`（提案 `authority/`，也可归 `settings/`）、`search.ts`（提案 `settings/`）、`csv.ts`（提案 `commerce/`，打包脚本按固定路径加载）、`qoder-domain-stores.ts`（提案 `commerce/`）、`trajectory-export.ts`（提案 `session/`）。
- `desktop/`：`governance.ts`（提案 `session/`）、`lifecycle-actions.ts`（提案留顶层；18 个文件引用它）、`monitor-and-search-pages.tsx` 与 `observed-pages.tsx`（提案 `knowledge/`）。

迁移未开始。迁移时沿用 [ADR-0557](../adr/ADR-0557.md) 的脚本与三步核对，并处理 `runtime/` 涉及的打包输入脚本。

## 6. 执行环境说明

隔离 worktree 需要的本机输入均未入库，且不随提交：`vendor/dsh-desktop`、`vendor/sanbao-prototype`（符号链接到主检出）、`assets/fonts/`、`drafts/design/session-directions-2026-11-20.html`、`apps/sage-shell/node_modules`、`apps/sage-shell/seed/node_modules`、Electron 二进制。
