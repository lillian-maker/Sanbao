---
title: TRT-4 试用根认领前置与侧聊存储 UTF-8 往返完整性
doc_type: architecture
module: security
topic: trt4-and-side-chats-utf8-integrity
status: stable
created: 2026-10-29
updated: 2026-10-29
owner: self
source: human+ai
---

# TRT-4 试用根认领前置与侧聊存储 UTF-8 往返完整性

对应决策：[ADR-0410](../../../adr/ADR-0410.md)。

## Problem

1. **TRT-4（`docs/plans/2026-10-19-trial-root-review-tickets.md` #2/#3/#5/#8）**：
   - `prepareTrialRoot`（`apps/sage-shell/src/main/trial-mode.ts`）此前仅在 `organizationPolicyFile` 与 `trialOrganizationPolicyFile` 同时存在时拦截，对单独存在的 `trialOrganizationPolicyFile` 不做身份或有效期校验，先写入 `trial-root.json`，随后 `provisionTrialPolicy` 才因外来或过期策略拒绝——一次被拒的启动会将原本无标记的根永久写上 `trial-root.json`。
   - `prepareTrialRoot` 先执行 `renameSync(organizationPolicyFile, trialOrganizationPolicyFile)`、再写 `trial-root.json`；若进程在两者之间被中断，根上有 `trial-organization-policy.json` 而无 `trial-root.json`。
   - `bootstrap()` 中 `installBundledProfileTemplate` 与 `main()` 中 `host.start()` 均早于 `prepareTrialRoot` / `provisionTrialPolicy`；在 profile 安装中途被杀的打包版试用启动会留下有 profile、无 marker 的根，下次试用启动误判为 `production-root-detected`。
2. **ADR-0392 遗留的侧聊持久化完整性缺口（`apps/sage-shell/src/main/side-chats.ts`）**：
   - `readPersisted` 使用 `readFileSync(deps.file, 'utf8')`，会将非法 UTF-8 字节静默替换为 `U+FFFD` 后通过 `JSON.parse`，下一笔 `create()` 写回时永久覆盖磁盘原字节。
   - `load()` 在 `records.length > 0` 时直接返回 `true`，若磁盘文件在首次加载后损坏，后续 `create()` 仍会用内存记录整表覆盖损坏文件。
   - `persist()` 直接 `writeFileSync(deps.file, ...)` 原地截断写入，未使用 `wx` 临时文件 + `renameSync` 原子替换。

## Decision

1. **D1 · `prepareTrialRoot` 先校验双路径策略再写 `trial-root.json`，且先写 marker 再 `renameSync`**：
   - 抽出 `validateExistingTrialPolicy(path, template, now)`，对 `trialOrganizationPolicyFile` 或 `organizationPolicyFile` 执行 `O_NOFOLLOW` 读取、JSON 解析、`policy.identity` 比对与 `expiresAt` 窗口校验。
   - 任一路径存在外来或已过期策略时，在写 `trial-root.json` 之前返回 `{ state: 'refused', reason: 'foreign-policy-present' | 'trial-policy-expired' }`，保证拒绝路径零写入。
   - 校验通过后先写 `trial-root.json`，再对旧路径执行 `renameSync`。
2. **D2 · `claimAndProvisionTrialRootSync` 前置到 `installBundledProfileTemplate` 与 `host.start()` 之前**：
   - `bootstrap()` 在 `assertBundledProfileAdmissibleSync(paths)` 之后、`installBundledProfileTemplate` 之前调用 `claimAndProvisionTrialRootSync`。
   - `assertBundledProfileAdmissibleSync(paths)` 在根已携带合法 `trial-root.json` 时容忍根级普通文件 `trial-root.json` 与 `trial-organization-policy.json`，使安装中途中断后的下一次试用启动可完成重装，而生产启动在进入 admission 前已被 `decideTrialRoot` 拒绝。
   - `main()` 在 `host.start()` 之前调用 `claimAndProvisionTrialRootSync`。
3. **D3 · `side-chats.ts` 实施三态读取、UTF-8 往返校验与原子写入**：
   - `readPersisted` 读取原始 `Buffer`，验证 `Buffer.from(decoded, 'utf8').equals(bytes)`；不满足或形状非法一律返回 `state: 'unreadable'`。
   - `load()` 与 `persist()` 每次均核查磁盘状态，`unreadable` 时 fail closed 拒绝写入并保留原文件字节；写入经 `${deps.file}.${randomUUID()}.tmp`（`flag: 'wx'`, `0o600`）+ `renameSync` 原子落盘。

## Alternatives considered

- **仅在 `provisionTrialPolicy` 拒绝后删除刚写的 `trial-root.json`**：否决。先写再删在进程中断窗口内仍会留下孤立 marker，且无法区分「本次刚写」与「此前已认领的合法试用根」。先校验后写入从根源消除窗口。
- **`side-chats.ts` 保持 `records.length > 0` 缓存短路**：否决。首次读取成功不代表后续写入时刻磁盘文件仍完好，写前不重检会重现 ADR-0392 的数据覆盖问题。

## Consequences

- `docs/plans/2026-10-19-trial-root-review-tickets.md` 的六张票（`TRT-1`～`TRT-6`）全部收口。
- `side-chats.ts` 与 `session-bindings.ts` 对齐同一套 UTF-8 往返校验与原子写入边界。
- 验证：`test/trial-mode.spec.ts`、`test/bundled-profile.spec.ts`、`test/desktop-entry.spec.ts`（74 passed）与 `test/side-chats.spec.ts`（13 passed）全部通过。
