---
title: A09（第一部分）——发送前校验专家运行身份
doc_type: architecture
module: sage-shell
topic: expert-runtime-identity
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# A09（第一部分）：发送前校验专家运行身份（ADR-0493 D19）

- 日期：2026-11-18
- 状态：implemented（第一部分；物化 `agt-*` preset 与可运行标记未做）
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D19
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A09

## Problem

发送链只用一个正则从文本里推断 preset（`session-channel.ts`），从不与 live roster 比对。用户选一位专家、或 Playbook 步骤带上 `[@preset:agt-001]`，这个名字会原样交给 host。host 若不认识它，会话要么以不具体的错误失败，要么在无人知晓的情况下退回默认 preset——两种结果都会被用户读成「专家跑了」。

票据 A09 要求：发送前用 `runtimeEffective` roster 校验 expertRef，未知/broken 具名拒绝。

## Decision

1. **发送前校验**：`SessionChannelDeps` 新增可选 `readRuntimeEffective`。发送时若推出了 preset 名，且 roster 处于 `observed`，则在该 roster 里查这一行：没有 → `refused/expert-preset-unknown`；有 `broken` → `refused/expert-preset-broken`。两种都在创建会话之前返回，host 不会被要求启动一个注定失败的会话。
2. **roster 未观测到时不拒绝**：与域引擎的 dispatch 同一取舍——观测不到不等于「不存在」。ROSTER 不可用时保持原行为，不凭空造一个拒绝。
3. **拒绝文案**：`reason-copy` 增加 `expert-preset` 家族，用户看到「这位专家的运行身份还没有就绪，暂时不能发起会话」，机器码进诊断日志。
4. **本票不做（第二部分）**：把 53 个 `agt-*` preset 物化进 profile generation，并在专家页标出「可运行 / 仅目录」。

## 为什么第二部分单独做

侦察结论：扩展点确实存在且不需要改 pin——Sage 的 patch 层可以 `insert` `@deepseek-ai/dsh-agent-preset` 行（形状见 `seed/node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml`）。但它是一次 **generation 变更**：

- 需要新的生成器产出 53 条 preset 行（每条要选 persona 文案与插件清单，不能凭猜）；
- 生成物要进 materialize 的复制面、再进 launcher 的 overlay 链；
- 改 `shell.cordis.patch.yml` 或其同层文件会改变 generation 身份与 receipt；
- 验收必须真机启动一次并读 roster，单测证明不了 boot 没坏。

把它塞进一次提交的尾部风险太高，因此拆开：先把「未知专家不再静默」这一半落地，物化与 UI 标记作为下一票，带真机 boot 验收。

## Alternatives considered

- **先物化再校验**：否决。物化是 generation 变更，需要 boot 验收；校验是独立的一小块，先落地能立刻消除静默退化。
- **roster 不可用也拒绝**：否决。那会把「观测失败」变成「专家不可用」，而两者不是同一个事实。
- **在渲染层校验**：否决。渲染层没有 roster，也不该持有授权判断。

## Consequences

- 选中一个未物化的专家，现在得到具名拒绝而不是一次含义不明的失败或静默退回默认。
- 物化完成前，53 位 AGT 专家都无法真正以自身身份运行——这一条必须在下一票收口，否则专家网络仍然只是目录。
- Playbook 步骤带 `[@preset:...]` 时同样受此校验：未知 preset 的步骤会以 `expert-preset-unknown` 失败，而不是悄悄用默认 preset 跑完。

## 验证

- `test/session-channel.spec.ts` 新增三项：未知 preset 在创建会话前被拒且没有 `session/create` 调用；broken preset 具名拒绝；已知 preset 通过该校验。
- 全量 `node scripts/test.mjs run`：323 文件 / 3675 项通过（1 项跳过）。
- `pnpm run typecheck` 通过；`main/index.ts` 1676 行，仍在 <1680 上限内。
