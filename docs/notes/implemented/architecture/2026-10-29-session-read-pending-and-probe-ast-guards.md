---
title: 会话不可用态保留待继续快照、探针 AST 顶层调用守卫与孤儿根进程取样闭合
doc_type: architecture
module: sage-shell
topic: session-read-pending-and-probe-ast-guards
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# 会话不可用态保留待继续快照、探针 AST 顶层调用守卫与孤儿根进程取样闭合

对应决策：[ADR-0412](../../../adr/ADR-0412.md)。

## Problem

1. **ADR-0392 遗留项：`sessionChannel.read(unavailable)` 仍伪造 `paused: false, pending: []`**（`apps/sage-shell/src/main/session-channel.ts:897-908`）：
   - `deps.pending` 存储在 `<root>/pending/`，按 `matterRef` 寻址，与 `sessions/bindings.json` 独立。
   - `sessionId === undefined` 分支（`:916-930`）已从 `deps.pending?.snapshot(input.matterRef)` 读取真实的 `paused` 与 `pending` 列表，但 `!binding.ok` 分支（`bindings.json` 损坏不可读）仍硬编码返回 `paused: false, pending: []`，把「绑定表不可读」伪造成「该事项未暂停且无待继续输入」。
2. **窗口探针泄漏票遗留项：`guardProbeStdio()` 接线测试仅用行正则**（`apps/sage-shell/test/probe-exit.spec.ts:471-487`）：
   - 原测试用 `/^\s*guardProbeStdio\s*\(/u` 逐行匹配，死函数体内或块注释 `/*\nguardProbeStdio()\n*/` 中的裸行均可骗过断言（`f64ed633` 提交说明点名未修）。
3. **desktop-send 间歇失败票遗留项：`orphanLines(root)` 漏检孤儿根进程**（`docs/plans/2026-10-20-desktop-send-flaky-ticket.md:146-153`）：
   - `test/desktop-send.spec.ts`、`test/desktop-first-run.spec.ts`、`test/session-control-real.spec.ts` 的 `spawn(process.execPath, [probe])` 仅通过环境变量传递 `root`，命令行只含 `Electron …/probe.mjs`，不含 `root` 路径（只有 Host 与 Chromium helper 子进程的 `--user-data-dir=` 含 `root`）。当探针在 bootstrap 阶段（尚未启动 Host）挂住或泄漏时，`orphanLines(root)` 匹配 0 行而假绿。

## Decision

1. **D1 · `sessionChannel.read` 在 `!binding.ok` 分支同样读取并投影 `deps.pending?.snapshot(input.matterRef)`**：
   - 当 `pendingState?.state === 'read'` 时，如实返回 `paused: pendingState.paused` 与 `pending` 条目列表，不再因 `bindings.json` 损坏而抹掉用户已暂存的待继续输入。
2. **D2 · `probe-exit.spec.ts` 改用 TypeScript AST 模块级作用域遍历校验 `guardProbeStdio()` 调用**：
   - `hasTopLevelGuardProbeStdioCall(source)` 解析 AST，只在模块顶层语句及顶层控制流块（不进入任何 `FunctionLike` 节点）中查找 `guardProbeStdio(...)` 调用，并配块注释与死函数两条反向 fixture。
3. **D3 · 三个实机窗口探针在 `spawn` 参数显式附带 `--sage-probe-root=${root}`**：
   - 根 Electron 探针进程的 `ps -axo pid=,command=` 命令行直接包含 `root` 路径，使 `orphanLines(root)` 覆盖 bootstrap 阶段尚未产生子进程的根探针。

## Alternatives considered

- **在 `!binding.ok` 时连 `pending` 一起忽略**：否决。`pending` 的持久化与 `bindings.json` 完全独立，隐藏用户已输入的待继续队列违反 ADR-0392「读取失败不得伪造事实」。
- **在 `orphanLines` 中按探针脚本文件名过滤 `ps`**：否决。按脚本名过滤会把并行运行的另一个测试的合法探针误判为当前 `root` 的孤儿；在 `argv` 附上 `--sage-probe-root=${root}` 既精确绑定当前测试实例的 `root`，又不改变探针运行时行为。

## Consequences

- `ADR-0392` 的 `read(unavailable)` 待继续状态伪造缺口闭合。
- `2026-10-20-window-probe-process-leak-ticket.md` 与 `2026-10-20-desktop-send-flaky-ticket.md` 的仪器盲区（AST 顶层调用守卫 + 孤儿根进程 argv 标记）闭合。
