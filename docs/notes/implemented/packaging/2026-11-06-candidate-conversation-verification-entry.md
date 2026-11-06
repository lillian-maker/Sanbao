---
title: 候选包对话验证独立入口落地记录
doc_type: architecture
module: packaging-sage
topic: candidate-conversation-verification-entry
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 候选包对话验证独立入口落地记录

关联决策：[ADR-0434](../../../adr/ADR-0434.md) · 前置修复：[ADR-0433](../../../adr/ADR-0433.md)

## Problem

ADR-0433 的验收依赖两份落在 `tmp/` 的手写 CDP 探针。`tmp/` 不是仓内资产，探针不被任何门禁覆盖。

同一轮取证中，手写探针出了三次错：

1. **假绿**：用「已 idle 且 `lastTurnEnd` 非空」判定新回合。第 1 轮结束后的残余 idle 快照满足该条件，探针报 `turn2Succeeded: true`，实际 `clicks = 0`，transcript 里没有新的用户行。
2. **切片错误**：`transcript.slice(beforeLength)` 取新行。跨「恢复事项」时投影窗口不是追加式（发送前 `[assistant]`，发送后 `[user, assistant]`），新提问被切掉。
3. **空转**：点击门写成「`.composer-local-note` 文本必须为空」。恢复事项后输入栏常驻 `已恢复事项「…」会话上下文。`，循环一次都没点。

三次都是**仪器取样面窄于断言范围**，产品侧无缺陷。这类缺陷会在每个新候选上重演，因为探针本身不可复用。

## Decision

见 [ADR-0434](../../../adr/ADR-0434.md) D1-D4。落地要点：

### 新增文件

- `packaging-sage/scripts/verify-candidate.mjs`：独立入口，三阶段 `cold-start` / `refusal` / `real-turn`。
- `packaging-sage/scripts/verify-candidate.test.mjs`：12 条单测，三条防假绿判定各有「退回旧写法必红」的用例。

### 修改文件

| 文件 | 原因 |
| --- | --- |
| `packaging-sage/tests/test-manifest.mjs` | 登记第 17 条契约测试，`SAGE_PACKAGING_EXPECTED_TEST_COUNT` 16 → 17 |
| `scripts/gates/sage-packaging-contracts.test.mjs` | 自测里写死的 16 / `pure: 11` / 选中列表同步为 17 / `pure: 12` / 增一项；unregistered 用例改为从常量派生 |
| `package.json` | 新增 `verify:candidate` |

### 三条判定为何是这个形状

1. `isNewTurnEnd(before, after)` 比较 `lastTurnEndEdge`（`seq:kind`）**变化**。存在结束不是新回合的证据；边沿前进才是。
2. `newTranscriptRows(before, after)` 按 `role+text` 多重集做差。窗口形状无关，重复行按次消费而非整体擦除。
3. `shouldClickSend(present, disabled, draftPresent)` 只看按钮可点与草稿仍在。草稿清空是产品唯一提供的受理信号；输入栏的信息性提示不是门条件。

### 密钥处置

- 只从 `$SAGE_VERIFY_KEY` 读，永不从 argv（argv 在 `ps` 中可见）。
- 只键入产品自身的凭据输入框，本脚本不写、不记、不回显。
- 运行结束对证据目录与 `tmp/` 做 `findSecret` 扫描，命中即抛错失败。

## Alternatives considered

1. **并入 `accept-dmg.mjs` 作为第五阶段**：拒绝。会让安装验收在无有效密钥时不可跑，破坏现有四阶段的无凭据可跑性，并让两条独立证据共用一个退出码。
2. **保留 `tmp/probes/` 并在文档里记录路径**：拒绝。`tmp/` 不入库，探针仍不被门禁覆盖，缺陷可复现但不可预防。
3. **入口内置固定测试密钥**：拒绝。违反 ADR-0271「不内置发布者 Key」红线。

## Consequences

### 已验证

| 命令 | 结果 |
| --- | --- |
| `node --test packaging-sage/scripts/verify-candidate.test.mjs` | `12 pass / 0 fail`，退出码 0 |
| `node --test scripts/gates/sage-packaging-contracts.test.mjs` | `6 pass / 0 fail`，退出码 0 |
| `node packaging-sage/tests/run-contract-tests.mjs` | `PASS (12/17 executed)`，退出码 0 |
| `pnpm run gate` | `57/57 项通过`，退出码 0 |

### 端到端实跑（无供应商调用）

```text
node packaging-sage/scripts/verify-candidate.mjs \
  --dmg packaging-sage/staging/verify-4e412f91-candidate/Sage-0.1.0-internal-arm64.dmg \
  --evidence packaging-sage/staging/verify-4e412f91 \
  --phases cold-start,refusal \
  --expect-source-commit 4e412f915883def1fca5045b143367092da593ca
```

- 候选 `SHA-256 728706d682e03fa6cf6c83bd7f09e59b13842d0536e211e083f8252c3eff36cb`，包内 `source.commit = 4e412f91...`。
- 结果 `passed: true`，退出码 0，耗时 64 秒。
- 10 项具名断言全为 true：`freshRootPrecondition`、`readinessBarNamesMissingCredential`、`noFalseAvailabilityClaim`、`sendBlockedWithoutContext`、`addModelDefaultsToWritableProvider`、`addModelClosesCleanly`、`workspaceAdopted`、`matterCreatedAndSelected`、`missingCredentialVisibleInSession`、`missingCredentialVisibleOnWorkspace`。
- 实际观测：就绪栏文本 `模型凭据：未配置配置模型凭据接入工作区`；`addModel.provider = DeepSeek`、`keyReadOnly = false`；拒绝回合 `end = error`、`clicks = 5`；两处失败提示都含 `缺少凭证` 与 `前往模型设置`。

### 诚实边界

- `real-turn` 阶段在本入口内**尚未实跑**。该阶段的真实回合证据目前仍来自手写探针的一次授权运行（`completed`，回复 `就绪` / `继续`，边沿 `59:completed → 69:completed`）。
- 候选包为运行入口而复制到 `packaging-sage/staging/`，`packaging-sage/release/Sage-0.1.0-internal-arm64.dmg`（`f89db337...`）未覆盖。
- 未提交、未推送、未更新 current release manifest。
