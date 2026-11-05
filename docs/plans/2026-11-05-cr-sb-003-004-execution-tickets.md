---
title: 53 席专家体系变更单执行票据（CR-SB-001 ～ CR-SB-005 & Track B）
doc_type: workflow
module: sage-shell
topic: cr-sb-001-to-005-tickets
status: stable
created: 2026-11-05
updated: 2026-11-06
owner: self
source: human+ai
---

# 53 席专家体系变更单执行票据（CR-SB-001 ～ CR-SB-005 & Track B）

关联决策：[ADR-0431](../adr/ADR-0431.md)、[ADR-0432](../adr/ADR-0432.md) · 实现记录：[CR-SB-003/004 Note](../notes/implemented/architecture/2026-11-05-cr-sb-003-004-expert-registry-and-skill-bundles.md)、[CR-SB-001/002/005 & Track B Note](../notes/implemented/architecture/2026-11-06-cr-sb-001-002-005-and-pilot-skills.md)

## 1. 范围与前置事实

- 源仓快照：`AI组织变革` HEAD `b54ff262724bea796f98d05c7a99199dce730c75`（`role-catalog.json` sha256 `098288071d5419a9008ecedc510eb0c8b25824118d8b40c3b8d23a883ad0cc8b`，`management-catalog.json` sha256 `ed2f2d5006b30e687df3b718744e168db868a5dd68a46f784814a0a848ee82c7`）。
- 基座版本：`@deepseek-ai/dsh = 0.2.0-rc.2`（`apps/sage-shell/seed/package.json`）。
- 运行态真实状态（禁止虚报）：运行实例 `0`、已安装技能 `0`（`~/.dsh/skills` 不存在）、本机活动 profile 挂载 `0`。

## 2. 票据明细与验收状态

| 票据 | 目标 | 触点文件 | 验收命令 | 状态 |
| --- | --- | --- | --- | --- |
| **CR-SB-003-A** | 从 `skill-map.json` 重建 `role-assignments.json` 的 `source=skill-map` 部分（`supply ∩ RA = 251/251`），158 条非 supply 陈旧挂载与 33 条配额收窄旧挂载写 `dropped`，重编译 `lib/role-map.js` 并开放 `source=add-on` | `packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json`、`packages/capabilities/dsh-overseas-skills/lib/role-map.js`、`packages/capabilities/dsh-overseas-skills/test/role-map.spec.mjs`、`packages/capabilities/dsh-overseas-skills/README.md` | `python3 packages/capabilities/dsh-overseas-skills/scripts/validate_assignments.py && python3 packages/capabilities/dsh-overseas-skills/scripts/build_role_map.py --check` | completed |
| **CR-SB-003-B** | 新增纯函数生成器 `build-skill-bundles.mjs`（只读 `skill-map.json` 与 `role-assignments.json`），重生成 `expert-skill-bundles.ts`（159/280 归零，15 条悬空归零，MGT `coreSkills` 为空），同步接入 `buildLocalSkillsRoster` | `scripts/experts/build-skill-bundles.mjs`、`scripts/role-presets/build-skill-bundles.mjs`、`apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts`、`apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts` | `node scripts/experts/build-skill-bundles.mjs --check` | completed |
| **CR-SB-004** | 恢复 `expert-registry.json` 与 `expert-registry.generated.ts` 的 12 处手改语义字段为 `AI组织变革` 原文，改写移入 `display_*` 字段且隔离于 persona/prompt 之外，修复 MGT 12/12 `sourceRefs` 至 `04-organization/management`，补齐 `source_snapshot` | `scripts/experts/build-expert-registry.mjs`、`assets/experts/expert-registry.json`、`apps/sage-shell/src/product/app/desktop/expert-registry.generated.ts`、`apps/sage-shell/test/expert-assets.spec.ts`、`apps/sage-shell/test/product-app/desktop-experts.spec.tsx` | `node scripts/experts/build-expert-registry.mjs --check && node scripts/experts/renderer-assets.mjs --check` | completed |
| **CR-SB-001** | `scripts/role-presets/generate.mjs` 0.2.0-rc.2 声明行发射器迁移（`emitter.mjs`、缩进感知 `rowBlockRange`、`SOURCE_DSH_VERSION = '0.2.0-rc.2'`、`app-resources.mjs` 探测 `Sage.app`、`dsh-skill-subset` 支持 `DSH_HOME`） | `scripts/role-presets/emitter.mjs`、`scripts/role-presets/emitter.test.mjs`、`scripts/role-presets/generate.mjs`、`scripts/lib/app-resources.mjs`、`packages/contract/dsh-skill-subset/lib/index.js` | `node --test scripts/role-presets/emitter.test.mjs scripts/lib/app-resources.test.mjs packages/contract/dsh-skill-subset/test/subset.test.js` | completed |
| **CR-SB-005** | 只读强制下沉到模型工具层（移除 `tool-bash`/`tool-pwsh`/`tool-web`/`tool-fs`/`delegation`，注入 `sandbox-policy: read-only` 与 `evaluateReadonlyToolExecution` 策略核）并落地 9 类负向测试 | `scripts/role-presets/emitter.mjs`、`scripts/role-presets/emitter.test.mjs` | `node --test scripts/role-presets/emitter.test.mjs` | completed |
| **CR-SB-002** | `session/create` 绑定 `agentPreset` 参数透传，具名拒绝 `mgt-*`（`bridge-agent-preset-not-session-allowed`）与未知 preset（`bridge-agent-preset-unknown`） | `apps/sage-shell/src/host/bridge-endpoints.ts`、`apps/sage-shell/src/main/session-channel.ts`、`apps/sage-shell/src/product/app/desktop/experts.tsx`、`apps/sage-shell/test/host-bridge-endpoints.spec.ts`、`apps/sage-shell/test/session-channel.spec.ts`、`apps/sage-shell/test/product-app/desktop-experts.spec.tsx` | `cd apps/sage-shell && node scripts/test.mjs run test/host-bridge-endpoints.spec.ts test/session-channel.spec.ts test/product-app/desktop-experts.spec.tsx` | completed |
| **Track B** | 从 Career 恢复 4 个定版技能并编写 `conflict-of-interest-check` 落盘至 `staging/intake/` 与 `pilot-skills/`，通过 `role-assignments.json` `source=add-on` 挂载至 `AGT-005` 并更新 `expert-skill-bundles.ts`（AGT refs 300） | `packages/capabilities/dsh-overseas-skills/pilot-skills/*`、`packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json`、`packages/capabilities/dsh-overseas-skills/lib/role-map.js`、`apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts` | `node scripts/gates/expert-registry-bundles.mjs` | completed |
| **CR-SB-GATE** | 将全部校验器与反向变异自测接入 `scripts/gate.mjs` 的 `SAGE_CHECK_NAMES`（CI 必跑） | `scripts/gates/expert-registry-bundles.mjs`、`scripts/gates/expert-registry-bundles.test.mjs`、`scripts/gate.mjs`、`scripts/gate-scope.test.mjs`、`package.json`、`docs/architecture.md` | `pnpm run gate` | completed |
