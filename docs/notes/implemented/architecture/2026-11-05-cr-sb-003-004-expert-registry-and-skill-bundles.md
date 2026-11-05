---
title: 53 席专家注册表语义字段还原与技能包纯函数派生实现记录（CR-SB-003 / CR-SB-004）
doc_type: architecture
module: sage-shell
topic: cr-sb-003-004-expert-registry-and-skill-bundles
status: stable
created: 2026-11-05
updated: 2026-11-05
owner: self
source: human+ai
---

# 53 席专家注册表语义字段还原与技能包纯函数派生（CR-SB-003 / CR-SB-004）

对应决策：[ADR-0431](../../../adr/ADR-0431.md) · 执行票据：[2026-11-05-cr-sb-003-004-execution-tickets.md](../../../plans/2026-11-05-cr-sb-003-004-execution-tickets.md)

## Problem

1. **CR-SB-004**：`assets/experts/expert-registry.json` 与 `apps/sage-shell/src/product/app/desktop/expert-registry.generated.ts` 存在 12 处被 `Sage-2.0-main` UI kit 样张覆盖的手改字段（分布在 `MGT-001~003` 与 `AGT-001~005`），导致 `node scripts/experts/build-expert-registry.mjs --check` 失败（exit 1）；同时 `MGT-001~003` 的 12 条 `sourceRefs` 指向不存在的 `docs/05-agents/...` 路径，缺少 `source_snapshot` 哈希锚定，且未接入日常门禁。
2. **CR-SB-003**：
   - `scripts/role-presets/skill-map.json` 的 251 个唯一 supply 技能与 `packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json` 交集仅为 `101 / 251`，且 `role-assignments.json` 残留 158 条引用非 supply 技能的陈旧挂载及 33 条配额收窄后的旧 `source=skill-map` 挂载。
   - `apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts` 无生成器，280 条 AGT 引用中有 159 条不在该席 `skill-map` 期望集内（`159 / 280`），15 条引用不在 `skill-map ∪ role-assignments` 内，且 `MGT-001..003` 的 `coreSkills` 非空（12 条展示名）。

## Decision

按 [ADR-0431](../../../adr/ADR-0431.md) D1–D3 执行：

1. **升级 `scripts/experts/build-expert-registry.mjs` 并重生成注册表与渲染器投影（CR-SB-004）**：
   - 恢复 `MGT-001~003` 与 `AGT-001~005` 的 12 处语义字段为 `AI组织变革`（commit `b54ff262724bea796f98d05c7a99199dce730c75`）原文。
   - 将 8 席的 12 处 UI kit 改写文案移入 `display_alias` / `display_title` / `display_mission` / `display_personality`，并在校验器中锁定 `display_*` 不得泄漏进 `expert-registry.generated.ts` 或 `scripts/role-presets/generate.mjs`。
   - 修复 `MGT-001~003` 的 12 条 `sourceRefs` 至 `docs/04-organization/management/{roles,souls,playbooks,preset-blueprints}/MGT-00X.*`。
   - 在 `expert-registry.json` 顶层写入 `source_snapshot`（含 `source_repo: "AI组织变革"`、`source_revision` 与 215 个源文件的相对路径 sha256）。
2. **重建 `role-assignments.json` 的 `source=skill-map` 挂载并留痕 `dropped`（CR-SB-003 Part A）**：
   - 补齐 150 个缺失的 supply 技能，使 `supply ∩ RA = 251 / 251`（250 个 AGT supply 技能覆盖 50/50 AGT 席位共 299 对 `source="skill-map"` 挂载，`weighted-scoring` 标记为 `OUT_OF_SCOPE`）。
   - 将 158 条非 supply 陈旧挂载与 33 条配额收窄后的旧 `source="skill-map"` 挂载转入 `dropped[]` 并附理由，重跑 `build_role_map.py` 更新 `lib/role-map.js`，通过 `validate_assignments.py` J1–J6（0 findings，exit 0）。
3. **新增 `scripts/experts/build-skill-bundles.mjs` 并接入 Sage 门禁（CR-SB-003 Part B）**：
   - 生成器仅读取 `skill-map.json` 与 `role-assignments.json`（及未来 `source="add-on"` 扩展项），生成 `expert-skill-bundles.ts`（53 席：AGT 299 条引用、错配 `0 / 299`、悬空 `0`；MGT `coreSkills: []`）。
   - 新增门禁 `scripts/gates/expert-registry-bundles.mjs` 与 `scripts/gates/expert-registry-bundles.test.mjs`（6 项正反例测试），注册入 `scripts/gate.mjs` 的 `SAGE_CHECK_NAMES`。

## Alternatives considered

1. **保留 `MGT-001.alias = "天时"` 在语义字段中**：拒绝。违反 CR-SB-004「语义字段恢复为 AI组织变革 原文，改写移到 display 字段」及同文件 `soulDigest`（`我是"天時"`）内部一致性。
2. **在 `expert-skill-bundles.ts` 保留 MGT 的 12 条展示技能名**：拒绝。违反 C-387（MGT 为决策权规则包，`session_allowed=false`）与 CR-SB-003 验收判据（`MGT coreSkills 为空`、15 条不在 `skill-map ∪ RA` 的引用清零）。

## Consequences

- **可复算验证结果**：
  - `skill-map supply ∩ role-assignments`：`101 / 251` → **`251 / 251`**
  - `bundle 引用不在该席 skill-map 期望集`：`159 / 280` → **`0 / 299`**
  - `bundle 引用不在 skill-map ∪ RA`：`15` → **`0`**
  - `MGT coreSkills`：`12` → **`0`（全部为空 `[]`）**
  - `validate_assignments.py`：`exit 0`（J1–J6 0 findings，挂载 318 条，断言 954 条）
  - `build-expert-registry.mjs --check`：`exit 0`（12 处语义字段与源一致，MGT `sourceRefs` 12/12 存在，`display_*` 隔离）
  - `build-skill-bundles.mjs --check`：`exit 0`（逐字节一致）
- **真实运行态声明（零伪造）**：当前 53 席仍处于 `design_only` 状态，运行实例为 **0**，已安装技能为 **0**（`~/.dsh/skills` 不存在），0.2.0 声明行挂载为 **0**，试点生效前置为 **0/7**。
