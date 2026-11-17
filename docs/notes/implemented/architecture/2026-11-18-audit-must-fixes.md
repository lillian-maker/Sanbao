---
title: 审计 must 三项修复——Playbook 数据保全、运行授权与打包溯源
doc_type: architecture
module: sage-shell
topic: audit-must-fixes
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# 审计 must 三项修复（ADR-0494）

- 日期：2026-11-18
- 状态：implemented
- 决策记录：[ADR-0494](../../../adr/ADR-0494.md)
- 来源：2026-11-18 全仓审计的 must 级发现（用户指令「修 must 三项」）

## Problem

三项缺陷各自独立，后果都是「界面说成功，事实不是」：

1. **Playbook 覆盖**：`loadArray` 解析失败返回空数组，`list()` 仍报 `state:'read'`。用户看到「还没有保存过 Playbook」，保存一条新记录就把整个文件覆盖，旧的没有备份。
2. **运行未授权**：`runPlaybook` 把 `admitSessionCorePrecheck` 包在「有活跃事项」的条件里。未选事项时检查整段跳过，每一步指令经 `sessionChannel.send` 派发，cwd 取工作区列表第一项。
3. **溯源失真**：`assemble.sh` 用装配时刻的 HEAD 写 `source.commit`；生产端 stamp 的 `headCommit` 从不与仓库比较，stamp 缺失时连自检也跳过。`accept-dmg` 默认比对同一个 HEAD，`promote-evidence` 只查祖先关系，全链一致地给出错误答案。

## Decision

1. **Playbook 读取 fail closed**：`loadArray` 返回 `{ state: 'ok', items }` 或 `{ state: 'corrupt' }`。整文件解析失败、顶层不是数组、任一记录解析失败，都判 `corrupt`。`list()` 报 `unavailable` 且 `reason: 'playbook-store-corrupt'`；`save()` 与 `run()` 返回 `refused` 并带同一原因码；文件保持原样，不隔离、不裁剪、不重写。
2. **运行无条件授权**：`runPlaybook` 与 `sendSessionPrompt` 同形，`admitSessionCorePrecheck` 每次调用，端口缺省为空对象；无活跃事项时由 context 步给出具名拒绝。`savePlaybook` 保持设备本地，保存不授予执行权。
3. **打包以生产端 stamp 为准**：
   - `validate-inputs.mjs` 的 runtime 检查强制要求 `input-build-stamp.json`，缺失即失败，不再 `if (existsSync)`。
   - `produce-inputs.mjs` 把 stamp 的写入移到 runtime 验证之前，stamp 与它所描述的字节在同一次验证里被核对。
   - `assemble.sh` 在复制任何文件之前读取 stamp，要求 `headCommit` 等于当前 HEAD，否则 `die`。

## Alternatives considered

- **隔离损坏文件后按空列表继续**：否决。用户仍会看到「你没有 Playbook」，备份藏在他不知道的路径里；下一次保存照旧覆盖。
- **只拦整文件损坏，单条坏记录静默丢弃**：否决。下一次保存把那一条永久删除，后果相同。
- **给 `validate-inputs` 加可选开关**：否决。默认路径就是装配走的路径，开关只保护少数手动调用。
- **运行前按事项推导工作区引用，放行无事项运行**：否决。无事项是要拒绝的状态，不是要绕过的状态。

## Consequences

- 损坏的 `playbooks.json` 让编排页显示「读不出来」并拒绝保存，直到文件被修复。与知识库索引的既有语义一致。
- 未选事项时「立即运行」被具名拒绝——这是产品行为变更。
- 下一次出包必须重跑 `produce-inputs.sh`：当前 `staging/input/input-build-stamp.json` 记录 `6e8ebbb0`，HEAD 已前进，装配按设计拒绝。
- `runs.json` 的同类损坏不在本次射程，仍按空列表读取。

## 验证

- `test/playbook-store.spec.ts` 新增两例：损坏文件判 `unavailable` 且 `save`/`run` 被拒、文件字节不变；单条坏记录同样判 `corrupt`。
- `test/playbook-route-admission.spec.ts` 新增三例：无活跃事项时 `run` 被拒且执行函数未被调用；完整授权下 `run` 照常；`save` 不要求活跃事项。
- `node scripts/test.mjs run`：321 文件 / 3647 项通过（另 1 项跳过）。
- `bash -n packaging-sage/assemble.sh`、`node --check` 两个脚本通过。
- 用真实 staging 数据验证守卫：`stamp=6e8ebbb0… head=feea97b4… → 拒绝`。
- `node packaging-sage/scripts/validate-inputs.mjs runtime packaging-sage/staging/input/app-runtime` 仍通过（420 文件，stamp 存在且与 bundle 摘要一致）。
- `pnpm run gate`：见提交时的门禁读数。
