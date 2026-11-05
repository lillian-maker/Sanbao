---
title: 0.2.0-rc.2 声明行发射器、只读工具层下沉、会话 agentPreset 绑定与四席试点技能闭合实现记录
doc_type: architecture
module: sage-shell
topic: cr-sb-001-002-005-and-pilot-skills
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 0.2.0-rc.2 声明行发射器、只读工具层下沉、会话 agentPreset 绑定与四席试点技能闭合

对应决策：[ADR-0432](../../../adr/ADR-0432.md) · 关联前序：[ADR-0431](../../../adr/ADR-0431.md) · 执行票据：[2026-11-05-cr-sb-003-004-execution-tickets.md](../../../plans/2026-11-05-cr-sb-003-004-execution-tickets.md)

## Problem

1. **CR-SB-001**：`scripts/role-presets/generate.mjs` 指向 0.2.0 已移除的 `dsh-agent-presets`、`SOURCE_DSH_VERSION` 仍为 `2.0.5`、`rowBlockRange` 仅支持列 0、缺少 0.2.0 `@deepseek-ai/dsh-agent-preset` 声明行发射器，`scripts/lib/app-resources.mjs` 未探测 `Sage.app`，`dsh-skill-subset` 未支持 `DSH_HOME`。
2. **CR-SB-005**：只读试点缺少 preset 层危险工具裁剪、显式 `sandbox-policy: read-only` 与覆盖 9 类越权场景的 fail-closed 服务端策略核。
3. **CR-SB-002**：`bridge-endpoints.ts` 的 `session/create` 不接受 `agentPreset`，`session-channel.ts` 不透传 `agentPreset`，未具名拒绝 `MGT-*` 或未知 preset。
4. **Track B**：四席试点的 4 个定版技能未恢复，`AGT-005` 缺核心技能 `conflict-of-interest-check`。

## Decision

按 [ADR-0432](../../../adr/ADR-0432.md) D1–D4 实施：

1. **CR-SB-001**：新增 `scripts/role-presets/emitter.mjs`，升级 `scripts/role-presets/generate.mjs`、`scripts/lib/app-resources.mjs` 与 `packages/contract/dsh-skill-subset/lib/index.js`。
2. **CR-SB-005**：在 `emitter.mjs` 实现 `readonlyMode` 危险插件裁剪、`sandbox-policy: read-only` 注入及 `evaluateReadonlyToolExecution` 10 步 fail-closed 决策核，在 `scripts/role-presets/emitter.test.mjs` 落地 9 类负向测试与正向控制。
3. **CR-SB-002**：升级 `apps/sage-shell/src/host/bridge-endpoints.ts`、`apps/sage-shell/src/main/session-channel.ts` 与 `apps/sage-shell/src/product/app/desktop/experts.tsx`，并在 `host-bridge-endpoints.spec.ts`、`session-channel.spec.ts`、`desktop-experts.spec.tsx` 补齐单测。
4. **Track B**：恢复 4 个定版技能并编写 `conflict-of-interest-check` 落盘至 `packages/capabilities/dsh-overseas-skills/staging/intake/` 与 `packages/capabilities/dsh-overseas-skills/pilot-skills/`，通过 `role-assignments.json` `source="add-on"` 挂载到 `AGT-005` 并重生成 `lib/role-map.js`（444 条）与 `expert-skill-bundles.ts`（AGT refs 300）。

## Alternatives considered

1. **修改 `apps/sage-shell/config/shell.cordis.patch.yml` 设置全局只读沙箱**：拒绝。会破坏 `reobs-runtime-inventory.json` 的 `overlayPolicyDigest` 录制哈希；在 preset 声明行内设置 `sandbox-policy: read-only` 不污染宿主录制快照。
2. **对未知 `agentPreset` 回退到默认 `standard` 会话**：拒绝。违反 `CR-SB-002`「选不到 → 具名拒绝，不静默回落到 standard」的要求。

## Consequences

- 5 张 Sanbao 变更单（`CR-SB-001` ～ `CR-SB-005`）与 Track B 试点技能闭合全部完成代码落地与门禁覆盖。
- 5 个试点技能文件与 sha256：
  - `market-scenario-modeler`: `235eaea6224113b7ab216283364cc2bee3cdb135475287718cd9ae4e0618b64d`
  - `ab-test-setup`: `c85fd88b1ea486b0f9038ab244975182297474e538d2b6432da3666fd4921e71`（移除断引用后）
  - `product-launch-planner`: `5269395d8fb539ff0b666d85a6f3d42038939337bdbe5143572ef9808a9e6741`（修正 `disable-model-invocation: true` 后）
  - `multichannel-inventory-sync`: `b769dabcb0931d892229300bd6c28e845161e1865f7dd43c982aed02b596eaa0`
  - `conflict-of-interest-check`: 自建 `native-v1` 治理技能（`disable-model-invocation: true`）。
- 真实运行态声明：当前运行实例仍为 `0`，`~/.dsh/skills` 未安装，试点生效前置需待外部源仓 tag 与具名人类 owner 签核后激活。
