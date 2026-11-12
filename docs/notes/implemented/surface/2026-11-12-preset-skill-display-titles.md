---
title: 预置技能卡片中文名——SKILL_DISPLAY_TITLES 生成链
doc_type: architecture
module: sage-shell
topic: preset-skill-display-titles
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: human+ai
---

# Note · 预置技能卡片中文名（Figma 最终版对齐 GAP-01）

## Problem

扩展 → 技能 280 张卡中 163 张显示英文 slug（`p2s-agent-error-budget` 等）。根因：`preset-skills.ts` 的 title 兜底为 `entry.id`，而 `SKILL_SOP_BRIEFS` 只覆盖 205 项带 SOP 的技能；p2s 系与一批海外/工作流技能无 brief，直接落到裸 id。Figma 最终版要求每张卡呈现中文名。穷尽对比（`.scratch/figma-diff-20261112/`）确认这是唯一 P0 差距。

## Decision

1. **`build-skill-bundles.mjs` 新增 `buildSkillDisplayTitles`**：对全部 bundle coreSkills 按序解析权威中文名——`dsh-paper2skills/manifest/paper2skills.json` 的 `title`（数组形）→ `dsh-overseas-skills/manifest/skill-evidence-corpus.json` 的 `title`（字典形）→ `packages/capabilities/**/SKILL.md` frontmatter `title`（父目录名 = skill id，单次遍历建索引，深度 12）。
2. **`extractCjkTitle` 确定性变换**：剥 `Skill:`/`Skill Card:` 前缀 → 按 `—` 分段取首个含 CJK 段 → 剥 `：描述` 尾 → 全角括号内 CJK 优先。无 CJK 段或长度 <2 一律不写表。
3. **生成 `SKILL_DISPLAY_TITLES`** 随 `expert-skill-bundles.ts` 输出（同一生成器、同一 gate 校验）；`preset-skills.ts` 解析序 `brief?.title ?? SKILL_DISPLAY_TITLES[id] ?? id`——SOP brief（策展文案）优先，新表只填无 brief 的空缺。
4. **诚实兜底不变**：无权威中文名的技能（14 项：tdd/research/implement 等 harness 内技能 + 2 个纯英文 p2s title）继续显示 id，不虚构译名。

## Alternatives considered

- 手工中文名映射表：第二个事实家，与 SKILL.md/manifest 漂移，否决。
- 扩充 `SKILL_SOP_BRIEFS`：brief 含 summary/sop 语义，p2s 无 SOP，硬塞语义不符，否决。
- 运行时解析 SKILL.md：渲染层不该做文件 I/O，且打包后路径不可靠，否决。

## Consequences

- 243 项 display titles 入库；163 张原英文卡中 155 张转中文，8 项保持 id 兜底（仓内无任何权威中文名：write-spec、shopify-store-ops、apify-mcp、build-deepseek-harness-plugin、dsh-desktop-diagnostics、dsh-dev-platform-diagnostics、p2s-ad-attribution-modeling、p2s-multi-armed-bandit）。
- gate `expert-registry-bundles` 自动覆盖新 export 一致性；`desktop-extensions.spec.tsx` 增断言「双向错误预算在、p2s-agent-error-budget 不在」。
- 若上游 manifest/SKILL.md title 变更，重跑 `node scripts/experts/build-skill-bundles.mjs --write` 即同步。
