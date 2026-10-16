---
title: Sage P0 首条 AI 会话垂直闭环审计
doc_type: analysis
module: sage-shell
topic: p0-first-vertical-audit
status: stable
created: 2026-10-14
updated: 2026-10-14
owner: self
source: human+ai
---

# Sage P0 首条 AI 会话垂直闭环审计

- 决策：[ADR-0347](../../../adr/ADR-0347.md)
- 执行计划：[P0 执行计划](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-plan.md)
- Tickets：[P0 tickets](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-tickets.md)

## Problem

Sage 当前有多个已完成的局部面，但用户仍不能稳定完成“登录 → 工作区 → 事项 → 模型 → 发送 → 回复”。局部绿色证据没有组成一条真实业务路径。

当前问题有四个根因。

1. **产品目标被局部完成度替代。** 设置页面、模型目录、专家目录和门禁通过都不能证明真实 AI 回合完成。
2. **生产 projection 与 renderer 形状曾经断开。** production `state` 按 ADR-0184 返回 `matter: null`。旧 `parseDesktopSession()` 要求 live matter，因此丢弃了已有的 active context、workspace、matter link 和 session channel。
3. **冷启动、工作区、事项和权限存在顺序依赖。** CTX-01C 已打破“无 active matter 就不能读取设备聚合状态”的旧死锁。T03 已使四个 device-draft route 在独立 caller/identity/policy/frame 准入后可用，但 `prepare-confirm` 与 `convert` 尚未进入同一受控首用链。默认 React 首页也没有完整消费者。打包 overlay 禁用了 Host directory picker，`directory/pick` 返回 `bridge-provider-failed`。
4. **验收对象混代。** v9 曾有 completed 回合，v13/v19 有登录和设置证据，但当前 dirty source、v19 安装 bundle 和历史 completed 证据不是同一版本，不能互相替代。

### 证据冻结

- 当前分支：`main`。
- 当前工作树包含 T03–T06 的未提交改动和本轮 Desktop session 改动。
- 当前工作树未提交、未构建成新的 DMG。
- v19 DMG 的 DMG-06 证据证明 fresh root、same-root restart、设置写链、模型目录和专家目录。
- v19 没有 `turn/end: completed` 与 `attempt-succeeded` 的真实模型回合证据。
- 当前官方根的实机记录是 `login → state.read → context/select → session/send accepted ×3 → turn/end error`。
- 当前 206 行 tracked 矩阵是 `0 integrated / 203 pending / 3 N/A`。`ui`、`applicationService`、`electronAcceptance` 各有 19 行单维 verified，但 `hostIntegration` 和 `visualAcceptance` 各有 206 行 pending。单维 verified 不代表整行 integrated。
- 当前 composer 的 ModelSelector 通过 `setDefault` 修改全局默认模型，作用于下一次请求。没有证据证明它是事项内独立选模。设计票 019 仍需找到受支持的事项级接点。
- 当前默认 React 首页没有草稿 prepare/confirm/convert 到首个 BusinessMatter 的完整消费者。T04 的耐用事项 custody 已存在，但不能借 seed 事项或旧 renderer 证明默认首页首用路径。
- `action-authority-table` 已有 `create-matter`、四个 `draft.*` 和四个 `matter.link.*` 条目。设备草案四命令已有 device scope；production 竞态测试 31/31 通过，但不证明 prepare-confirm/convert 全链已闭合。当前空根仍缺受治理的 organization policy/grant 来源；link 已改走独立 main-owned admission，React 首用关联/默认/选择流通过 fixture 测试，真实安装验收仍未完成（见 [ADR-0348](../../../adr/ADR-0348.md)）。
- `session.stop`、`session.resume` 的 effectClass、requiresDecision、running attempt 单活和 publication 语义尚待裁定，不能当作首条 AI 回合的前置完成事实。
- 当前无法把三次 error 归因到稳定的 provider error code，因为尚未对本轮有效凭据和本轮构建做同版本复验。
- 当前仓内没有可证明为“REA 新版 Sage renderer”的独立交付。REA 6.4.0 是逆向工具版本。可复用输入是 Qoder/Accio 观察、Qoder 视觉资产和 Sage-owned React 页面。
- 当前 v19 安装 bundle SHA-256 与 dirty 工作树生成的 bundle 不同。当前 dirty tree 不能冒充 v19 产物。
- 六项 device-draft 竞态的正式断言已落 `draft-custody-production.spec.ts`。最初 5 项 Red 是测试夹具未满足当前 `beginAttempt()` 的完整字段前置条件；补完整字段后 31/31 通过。旧隔离探针只作历史复现证据，不能替代产品级 Host/GUI 验收。细节见 [draft custody Note](../architecture/2026-10-12-draft-custody-admission-batch.md#reproduced-blockers)。
- 当前 Shell 全量测试：248 files / 2372 passed / 1 skipped，退出码 0。仓根 `gate:strict`：32/32、0 skipped、323/323 objects，退出码 0。`workspace-adoption` 的三项历史 Red 已关闭；原额外 quality 失败复跑未复现。原有单项 skip 与 Host 加载的三条历史警告仍需按测试/运行合同单列。
- A1 已对齐当前 pin 的 Inbox、`source.rpcId`、`throughSeq:-1` 与 `beforeSeq`。A2 核对同请求 turn 与回复，并使用 `sessionPersistence.open(id,'read')` + `handle.read(endSeq,1)` 的物理前缀 proof 阻止 live-only turn end 冒充持久化。（A2-T1/T2 实测：pin 0.2.0-rc.2 不存在 `readFrom`；本次可用的读路径是 `open` → `handle.read`（→ `handle.close`）。）该源码与假 Host 测试不是同版本安装副本的真实模型回合证据（见 [ADR-0349](../../../adr/ADR-0349.md)）。
- 同 partition 第 51 条 active matter 已有名册和 parser 的定向覆盖；标题不可从裸 matterRef 伪造。生产 state 聚合的全局数据分类仍待另票审查。

## Decision

本轮只以首条真实 AI 会话垂直闭环为主线。所有并行工作必须服务于这条路径，或为这条路径提供可复验的阻断证据。

主链定义为：

```text
fresh Sage.app
  → signed-in identity
  → production state read
  → workspace read and binding
  → explicit matter selection or first matter creation
  → model selection with configured credential state
  → fresh authorized session/send
  → durable turn/end completed
  → renderer reply projection
  → same-root restart can read the result
  → new Sage internal DMG acceptance
```

已完成的 production `matter: null` parser 修复是主链前置实现。该修复只产生 renderer send candidate。最终授权仍由 Electron main 的 protected-effect admission 重新执行。它不产生 fixture fallback，也不把 `accepted` 转成 completed。

“REA 新版”按以下边界处理：

- REA/Qoder/Accio 观察是设计输入和视觉验收输入。
- Sage-owned React 页面、token、状态映射和 Application Service 是运行时事实之家。
- 不把邻仓、REA 输出、Qoder app、Accio app 或 Sanbao 原型作为 Sage runtime dependency。
- 不把 Qoder/Accio 逆向证据写成 Sage 功能已完成。
- 视觉验收继续使用 Qoder 同条件截图和 Sage 截图。当前 206 行 `visualAcceptance` 仍不能因静态资产或门禁结果而伪闭合。

P0 的最小顺序如下。

1. **P0-0 证据冻结。** 固定源码、bundle、DMG、data root、provider、model、credential configured 状态和回合证据的版本关系。
2. **P0-1 production session projection。** 保留 `matter: null` 生产合同。验证 parser、登录后 state convergence 和明确的 renderer candidate 语义。
3. **P0-2 explicit matter selection。** 通过 main-owned CAS route 选择事项，选择后重新读取 authoritative state。
4. **P0-3 native workspace picker and binding。** 取消无副作用。选择目录只进入 main-owned workspace adoption/link 链。
5. **P0-4 first matter creation。** 四个设备草稿命令已接入；下一步先堵住六项竞态和非法 ID，再让 prepare/confirm/convert 消费受控 claim。正式事项创建仍需真实 grant 与 domain custody。
6. **P0-5 authority closure。** 明确 fresh-root policy 来源与受控 `matter/link`；同步 device scope matrix/gate 的机器事实。`session.stop`、`session.resume` 的 effectClass、requiresDecision、running attempt 单活、批次语义及 publication 文本仍待裁定，不在首条 idle queue 的前置完成范围。
7. **P0-6 real model turn。** 只在 P0-8a 新安装副本和有效凭据上执行一次 idle queue send。必须把同一 request 的 DSH `source.rpcId`、turn/end、durable assistant message 和 Sage `attempt-succeeded` 对齐；缺少任何一环不能写 completed。
8. **P0-7 REA-informed UI assembly。** 把已验证的页面结构和状态接入 Sage-owned renderer。UI 只消费 main-owned ViewState。动作只提交 exact ActionIntent。
9. **P0-8 new internal DMG。** P0-8a 以新 source、new bundle 和独立输出根产包并执行安装验收；P0-6 在同包完成真实回合；P0-8b 再执行 same-root 读回与主链汇合。

### P0 关闭判据

P0 只有在以下事实同时成立时关闭：

- 新 DMG 的 acceptance receipt `passed=true`。
- acceptance 记录本轮 DMG hash、installed tree hash、bundle fingerprint 和独立 `SAGE_ROOT`。
- 登录、state read、workspace、matter、model、send 和 reply 都有同一安装副本的证据。
- 真实回合有同一 request 的 `source.rpcId`、`turn/end: completed`、durable assistant message 和 `attempt-succeeded`，并证明第二进程仍能读回。
- renderer 展示的回复来自 durable projection。
- same-root restart 仍能读回会话和回合状态。
- 日志、renderer、evidence 和导出不含凭证、token、raw subject、raw provider payload 或不受控机器路径。
- `pnpm run gate:strict`、构建、focused tests、full tests 和 DMG acceptance 的结果分别记录。

## Alternatives considered

### 继续扩展设置、专家目录和视觉截图

否决。它们可以提高局部 UI 覆盖，但不能证明 AI 主链。EP-1 已经证明了“页面存在”与“真实动作接通”是两个不同状态。

### 直接复制 REA 或邻仓 renderer

否决。当前证据不能证明存在独立的 REA Sage renderer。复制会制造第二个 UI owner，并绕开 Sage 的 Application Service、Identity/Policy 和 main-owned ViewState 边界。

### 用 fixture projection 或 placeholder 填充 production matter

否决。ADR-0184 要求 production `matter: null`。fixture 只能显式启用。placeholder 会把不可用伪装成可用，并重新制造 projection read 假绿。

### 先照搬 DSH renderer recovery

暂缓。当前没有同版本、同安装副本的 renderer crash、main-frame load failure 或 blank surface 复现证据。先完成主链和边界取证。只有真实失败出现后，才新增 main-owned recovery state machine。

### 用 `accepted` 或历史 v9 completed 关闭模型主链

否决。`accepted` 只表示请求进入收件箱。v9 不是当前 v19。只有当前构建、当前凭据、当前 data root 的 completed 回合才可关闭 P0-6。

## Consequences

- 近期工作会暂停与首条 AI 会话无关的 EP/VF 扩张，直到 P0-6 和 P0-8 有证据。
- P0 会保留当前 parser、selection 和 login convergence 改动，但必须重新运行完整验证，不能沿用改动前的 gate 结果。
- 工作区和事项创建缺少真实 provider 或 grant 时必须显示具名 unavailable/refused，不得伪造成功。
- P0-7 不会把“REA”作为运行时依赖。来源和版本只进入设计证据记录。
- P0-8 使用 `packaging-sage/`，不使用 legacy packaging，不覆盖 `/Applications/Sage.app`，不把本机自签内测 DMG 当作公证或公开发布证据。
- renderer recovery、专家真实对话、知识库、插件安装、完整 206 行视觉闭合和公开发布继续作为后续票，不阻塞文档中的主链定义，除非它们直接阻断首条会话。

## Verification

本审计最初基于 dirty tree、v19 evidence、REA/Qoder/Accio 取证和并行交接。当前验证以稳定后的命令输出为准：Sage Shell 全量 248 files / 2372 passed / 1 skipped；typecheck/build 退出 0；仓根 `gate:strict` 32/32、0 skipped、323/323 objects；pure packaging contracts 10/15 执行通过（其余非 pure 层未运行）。旧 31/32、workspace 三项 Red 和“quality 另有一项失败”是已被后续复跑替代的历史读数。真实模型回合、系统 picker 的取消/选目录、`gate:full`、新 DMG 和第二进程回复读回**未运行**。源码全绿不替代同包验收。

## References

- [ADR-0184](../../../adr/ADR-0184.md)
- [ADR-0324](../../../adr/ADR-0324.md)
- [ADR-0340](../../../adr/ADR-0340.md)
- [ADR-0344](../../../adr/ADR-0344.md)
- [ADR-0346](../../../adr/ADR-0346.md)
- [P0 执行计划](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-plan.md)
- [P0 tickets](../../../plans/2026-10-14-sage-ai-session-and-rea-p0-tickets.md)
- [v19 DMG-06 evidence](../packaging/evidence/2026-10-13-dmg06-v19-acceptance-result.json)
- [v19 model/UI evidence](../packaging/evidence/2026-10-13-sage-v19-model-live-verify.json)
- [VF-3 pipeline probe](../surface/2026-10-13-vf3-pipeline-probe.md)
