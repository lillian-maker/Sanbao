# 试用模式下的工作区接入路径分析（P1-T15）

- 日期：2026-10-18
- 状态：analysis only；未改任何 src/test/config
- 范围：只读分析；唯一写入为本文件

## Problem

P1-T13 真机探针证明：`SAGE_TRIAL_MODE=1` 下身份已通（`auth=signed-in`），但全新根
`activeContext=inactive`、无工作区、无 default link，send 从未发出，blocker=`no-active-matter`。
要让试用闭环可用，必须先有一个真实可用的 workspace。

现状约束：

- `workspace-adoption.ts:52` 调 `ports.pickDirectory()`；`index.ts:921-924` 的实现是
  `dialog.showOpenDialog`（原生对话框，CDP 不能驱动）。
- `workspace-adoption.ts:57` 对 picker 返回值做 `isAbsolute` / `\u0000` / 长度 ≤4096 / trim 校验；
  随后 `realpath`、目录检查、`access`、Host 写入（`workspace-adoption.ts:95` 的
  `callBridge('workspace/create', [{ path: canonical }])`）。
- `route-skeleton.ts:267-270` 的 `/.sage/workspace/adopt` 不读 body，只调
  `deps.providers.adoptWorkspace()`。
- `trial-mode.ts` 零 workspace 相关代码；其文档明确“只替换两件事：谁登录、读哪份组织策略，
  不扩 route authority”。

红线原文：`docs/plans/2026-10-15-sage-p0-closure-execution-plan.md:283`——
“路径越界、renderer/回执自报 path 成为 trusted root、或 route 要求 renderer 提交 main-owned
authority：停止该 route 推进。” 同义约束见 `ADR-0252:11/16/27`：`workspaceRoot` 不是 authority，
trusted root 只能由 main 从受信来源重算。

## 路径逐条分析

### 路径 1 · 试用模式注入固定工作区（main 侧，绕过 picker）

- 改什么：`src/main/index.ts` 的 trial 分支 + `trial-mode.ts`（例如在 `SAGE_ROOT` 下建
  `<root>/trial-workspace`）。启动时由 main 直接走与 adopt 相同的校验与 Host `workspace/create`。
- 红线判定：**不命中** renderer 自报 path——路径由 main 选择，renderer 无法影响。但它把
  trial 的替换范围从“身份/策略”扩到“工作区根选择”，必须修订 ADR-0371；且 picker 的用户同意
  环节被跳过，只能存在于非生产试用模式。
- 验证方式：现有 P1-T13 探针可直接验证（`workspaces.entries` 出现、`activeContext` 可激活、
  send 可发出）。
- 代价/不可逆：代码量小；但每次试用启动会向 Host registry 自动写入一个应用自有工作区，属
  持久副作用；回退需删 root。**中**。

### 路径 2 · adopt 路由接受可选 body path（renderer/探针自报路径）

- 改什么：`route-skeleton.ts` 的 adopt 解析 + `workspace-adoption.ts` 接受外部 path。
- 红线判定：**直接命中，红**。renderer（或被攻破的 renderer）提交的路径成了 trusted root；
  `isAbsolute`/NUL/长度/trim 只是形状校验，不是 authority。即便限定 trial 模式，也会让
  “adopt 无 body”的负向契约变成双模式，且 `/`、`~/.ssh` 等路径可达。
- 验证方式：可被探针验证“能用”，但这是把红线行为做通，不能作为产品路径。
- 代价/不可逆：**禁止实施**。

### 路径 3 · 环境变量提供 workspace 路径，trial 下 pickDirectory 返回它

- 改什么：`index.ts` 的 `pickDirectory`（trial scope 且 env 存在时返回该值）+
  `trial-mode.ts` 读取/校验 env + ADR-0371 修订。保持 `workspace-adoption.ts` 后续全部校验不变。
- 红线判定：**不命中**。路径由启动操作者通过进程环境提供，属 OS 级输入，不是 renderer/回执
  自报；main 仍是唯一把它变成 trusted root 的一方，renderer 无注入面。
- 与 `workspace-adoption.ts:57` 共存：override 值仍走同一 `isAbsolute`/NUL/长度/trim、
  `realpath`、`stat().isDirectory()`、`access()`；建议额外拒绝与 `SAGE_ROOT` 相同或包含
  Sage 数据根自身的路径，避免把数据根当业务工作区。
- 验证方式：P1-T13 探针设置 env 后重跑即可；无需新路由。
- 代价/不可逆：改动小、可回退（env 不设即恢复 picker）；需要 ADR 修订与文档写明
  “仅 unpackaged / TRIAL_BUILD”；不得记录路径到日志或证据面。**低**。

### 路径 4 · trial 下放宽 authorizeWorkspaceAdoption 的 binding

- 改什么：`index.ts:899-916` 的授权 binding。
- 红线判定：不直接命中 renderer path，但**违背 trial-mode 的“不扩 route authority”**，且
  完全不解决 picker 不能被 CDP 驱动的问题；P1-T13 读数显示 trial 身份与策略已 signed-in，
  没有证据表明 adopt 卡在授权。
- 验证方式：无法解锁 CDP；无收益。
- 代价/不可逆：治理面扩大、收益为零。**不做**。

### 路径 5 · 零代码、仅探针侧的临时解锁

两条子路径：

1. **人工一次性 adopt 的模板根**：在一台机器上由人用真实 UI 完成一次 adopt（原生 picker），
   把该运行根（含 Host workspace registry）作为模板；探针每次复制模板到全新 0700 目录后启动。
   不改代码；路径由人工在 OS 对话框中选择，不是 renderer 自报。代价：模板含 Host 状态，需
   明确“非全新根”的读数限定；探针结果只能证明“有工作区时的 send”，不能证明“全新根首启”。
2. **OS 级 UI 自动化驱动原生对话框**（AppleScript/System Events）：不改代码，但不是 CDP，
   依赖辅助功能权限，脆弱且与“真实输入”证据等级不同；不建议作为长期证据。
- 红线判定：子路径 1 不命中（人工选择 + 模板复制）；子路径 2 也不命中，但证据质量差。
- 验证方式：直接重跑 P1-T13。
- 代价/不可逆：零代码；模板制备是一次性人工步骤。**低**，但证据射程受限。

## 推荐

1. **产品 seam 选路径 3**：trial 专用的 env 覆盖 `pickDirectory`，保留全部路径校验与 main
   唯一 owner；修订 ADR-0371 写明“第三项替换：工作区根来自启动环境，仅非生产试用”，并补
   一条负向测试证明 renderer 无法提供该路径。
2. **立即解锁取证选路径 5.1**：先做一个人工 adopt 的模板根，重跑 send 探针拿到真实回执，
   把“send 通了”与“全新根首启仍缺工作区”两个事实分开记录。
3. 明确禁止路径 2；路径 4 无收益且扩权；路径 1 可作为路径 3 被否决时的备选，但副作用更大。

## Consequences

- 在路径 3 或 5.1 落地前，全新根的 send、stop/resume 探针只能给出 `no-active-matter` 的
  具名 blocker。
- 任何让 renderer/探针 body 提供路径的实现都触碰 plan:283 红线，不能以“只是试用”豁免。
- 本 Note 不改代码；所有实现都需另立票与 ADR 修订。
