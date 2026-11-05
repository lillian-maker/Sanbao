---
title: 53 席专家体系第一批变更单执行票据（CR-SB-003 / CR-SB-004）
doc_type: workflow
module: sage-shell
topic: cr-sb-003-004-tickets
status: stable
created: 2026-11-05
updated: 2026-11-05
owner: self
source: human+ai
---

# 53 席专家体系第一批变更单执行票据（CR-SB-003 / CR-SB-004）

关联决策：[ADR-0431](../adr/ADR-0431.md) · 实现记录：[Note](../notes/implemented/architecture/2026-11-05-cr-sb-003-004-expert-registry-and-skill-bundles.md)

## 1. 范围与前置事实

- 源仓快照：`AI组织变革` HEAD `b54ff262724bea796f98d05c7a99199dce730c75`（`role-catalog.json` sha256 `098288071d5419a9008ecedc510eb0c8b25824118d8b40c3b8d23a883ad0cc8b`，`management-catalog.json` sha256 `ed2f2d5006b30e687df3b718744e168db868a5dd68a46f784814a0a848ee82c7`）。
- 基座版本：`@deepseek-ai/dsh = 0.2.0-rc.2`（`apps/sage-shell/seed/package.json`）。
- 运行态真实状态（禁止虚报）：运行实例 `0`、已安装技能 `0`（`~/.dsh/skills` 不存在）、preset 声明行挂载 `0`、试点生效前置 `0/7`。

## 2. 票据明细与验收状态

| 票据 | 目标 | 触点文件 | 验收命令 | 状态 |
| --- | --- | --- | --- | --- |
| **CR-SB-003-A** | 从 `skill-map.json` 重建 `role-assignments.json` 的 `source=skill-map` 部分（`supply ∩ RA = 251/251`），158 条非 supply 陈旧挂载与 33 条配额收窄旧挂载写 `dropped`，重编译 `lib/role-map.js` 并开放 `source=add-on` | `packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json`、`packages/capabilities/dsh-overseas-skills/lib/role-map.js`、`packages/capabilities/dsh-overseas-skills/test/role-map.spec.mjs`、`packages/capabilities/dsh-overseas-skills/README.md` | `python3 packages/capabilities/dsh-overseas-skills/scripts/validate_assignments.py && python3 packages/capabilities/dsh-overseas-skills/scripts/build_role_map.py --check` | completed |
| **CR-SB-003-B** | 新增纯函数生成器 `build-skill-bundles.mjs`（只读 `skill-map.json` 与 `role-assignments.json`），重生成 `expert-skill-bundles.ts`（159/280 归零为 0/299，15 条悬空归零，MGT `coreSkills` 为空），同步接入 `buildLocalSkillsRoster` | `scripts/experts/build-skill-bundles.mjs`、`scripts/role-presets/build-skill-bundles.mjs`、`apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts`、`apps/sage-shell/src/main/main-collaboration-knowledge-wiring.ts` | `node scripts/experts/build-skill-bundles.mjs --check` | completed |
| **CR-SB-004** | 恢复 `expert-registry.json` 与 `expert-registry.generated.ts` 的 12 处手改语义字段为 `AI组织变革` 原文，改写移入 `display_*` 字段且隔离于 persona/prompt 之外，修复 MGT 12/12 `sourceRefs` 至 `04-organization/management`，补齐 `source_snapshot` | `scripts/experts/build-expert-registry.mjs`、`assets/experts/expert-registry.json`、`apps/sage-shell/src/product/app/desktop/expert-registry.generated.ts`、`apps/sage-shell/test/expert-assets.spec.ts`、`apps/sage-shell/test/product-app/desktop-experts.spec.tsx` | `node scripts/experts/build-expert-registry.mjs --check && node scripts/experts/renderer-assets.mjs --check` | completed |
| **CR-SB-GATE** | 将 `CR-SB-003` 与 `CR-SB-004` 校验器及 6 项反向变异自测接入 `scripts/gate.mjs` 的 `SAGE_CHECK_NAMES`（CI 必跑） | `scripts/gates/expert-registry-bundles.mjs`、`scripts/gates/expert-registry-bundles.test.mjs`、`scripts/gate.mjs`、`scripts/gate-scope.test.mjs`、`package.json`、`docs/architecture.md` | `pnpm run gate` | completed |

## 3. 后续批次（依赖排期，不在本批伪称完成）

- **CR-SB-001**：`scripts/role-presets/generate.mjs` 0.2.0-rc.2 声明行发射器迁移（状态：`unverified` / 待实施）。
- **CR-SB-002**：`session/create` 绑定 `agentPreset` 参数透传（状态：`unverified` / 待实施，依赖 CR-SB-001）。
- **CR-SB-005**：只读强制下沉到模型工具层与 9 类负向测试（状态：`unverified` / 待实施，依赖 CR-SB-001）。
