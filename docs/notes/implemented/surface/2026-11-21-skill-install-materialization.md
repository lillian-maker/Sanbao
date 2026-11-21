---
title: "W9-B-2 技能安装链：技能根落位、文件物化与 roster 本体过滤"
date: 2026-11-21
status: implemented
adr: ["ADR-0517"]
---

## Problem

ADR-0517 裁定技能本体 = skill-filesystem 可发现的文件包，安装 = 物化进 Sage 技能根。落地前有三个未决事实：

1. 运行时技能发现根未与 Sage 数据根对齐——`customSkillDirs` 无显式配置，默认根取决于 `DSH_HOME`。
2. `install-extension` 写面只承载 `{category,id,displayName,version}`，没有技能文件载荷通道。
3. `buildLocalSkillsRoster` 把 `extensions/skills.json` 声明行一律标为 `userInvocable`——无技能体的回执也能进选择器发 `[/skill:name]`。

## Decision

1. **技能根 = `<harnessHome>/skills/`**。`runtime.ts` 把 `DSH_HOME` 固定为 `paths.harnessHome`（`<root>/harness`）；skill-filesystem 默认根含 `$DSH_HOME/skills`（user-dsh，`includeDefaultRoots` + `watch`）。无需 cordis 配置或 profile 补丁，安装目录天然被扫描。
2. **`install-extension` 扩展 `files` 载荷（仅 skills 类）**。parser 只在 `category==='skills'` 时接受 `files`，界内：≤16 文件、单文件 ≤65536 字符、总量 ≤262144 字符、路径禁 `..`/空段/越界。contracts 导出同值常量。
3. **物化先于回执**。`main/skill-install.ts` 把文件逐个 tmp+rename 写入 `<harnessHome>/skills/<id>/`（id 限 `[a-z0-9][a-z0-9-]{0,62}`，目录 0700、文件 0600）；成功后才写 `extensions/skills.json` 声明回执。具名拒绝：`skill-id-refused`/`skill-path-refused`/`skill-files-refused` 经写回执通道以 `{state:'rejected',code,message}` 返回；IO 失败归 `knowledge-store-unavailable`（retryable）。
4. **roster 按实体过滤**。`buildLocalSkillsRoster` 只保留 `skillBodyExists`（`<id>/SKILL.md` 存在）的用户声明行；无体回执留在已安装视图但不进选择器。preset bundle 行不受影响。
5. **市场「深入研究」携带真实载荷**。`DEEP_RESEARCH_SKILL_FILES` 即详情页已展示的 Decision Tree + Report Template，物化为 `SKILL.md`（frontmatter `name: deep-research` 与声明 id 一致，快照去重生效）。

## Alternatives considered

- **新增 `/.sage/extensions/skills` 独立路由**：语义更净但要动 state-matrix 与 authority 记录；`install-extension` 本就是扩展安装写面，files 载荷按类收窄已足够封闭。
- **写 `customSkillDirs` 指向 Sage 数据根**：多一层配置面且改变 harness 发现语义；`DSH_HOME/skills` 已是用户技能根，直接复用。
- **声明行继续标 invocable、靠 snapshot 去重兜底**：snapshot 只覆盖已挂载运行时；声明无体时选择器会发出不存在的技能名前缀——正是本切片要消除的说谎。

## Consequences

- 市场「获取」深入研究现在是真的安装：文件落盘 → 声明回执 → watch 快照发现 → 选择器可调用。
- 「添加本机技能」表单仍是纯回执路径（无文件入口）——写入成功但选择器不出现，已安装视图仍列回执。文件选择入口登记为后续项。
- 历史声明-only 行自动退出选择器（诚实收缩）；已安装视图不变。
- `KnowledgeWriteOutcome` 判定函数新增 rejected 支路；非技能写路径行为不变。

## Verification

- `test/skill-install.spec.ts` 8 用例：物化/幂等/拒绝码/不可用/接线/roster 过滤。
- `test/knowledge-bases-routes.spec.ts` 新增 parser 边界用例（skills 收、connectors/agents/plugins 拒、路径与体积越界拒）。
- `test/product-app/desktop-extensions.spec.tsx` 市集用例改断言 files 载荷上 wire 与新文案。
- `pnpm run gate`（quick）结果见提交说明。
