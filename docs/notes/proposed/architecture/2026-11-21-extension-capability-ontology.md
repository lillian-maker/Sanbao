---
title: 技能/连接器能力本体裁定（W9-B ontology）

doc_type: decision-record
module: sage-shell
topic: extension-capability-ontology
status: proposed
created: 2026-11-21
owner: self
---

# 技能/连接器能力本体裁定

对应 [ADR-0517](../../../adr/ADR-0517.md)。本篇记录本体侦察证据与裁定理由；治理链实现切片另出 implemented Note。

## Problem

市场「获取」对技能/连接器只写 `extensions/{skills,connectors}.json` 声明行（`install-extension` → `writeExtensionsCategoryLayer`）。声明行是 `{id,name,version}` metadata，不携带运行时本体：技能无 SKILL.md 正文，连接器无 MCP 服务器配置。UI 把声明行当已安装能力呈现，选择器可对无本体技能发出 `[/skill:name]` 前缀——声明与能力脱节。

## 侦察证据

1. **连接器已有治理写面**：`/.sage/extensions/mcp`（T6，`src/main/mcp.ts`）save/delete `mcp-client-<name>` 行 → `cordis.local.patch.yml`；`local-system-runners.ts:809` 有 live mount 观测；`plugin-install.ts` 预留 `mcp-client-` 前缀防冲突。
2. **技能有真实发现链**：harness `packages/skill/skill-filesystem` 扫描 project roots + `customSkillDirs` + user roots（`$DSH_AGENTS_HOME`/`~/.agents`）+ `bundledSkillDir`；技能 = 目录 bundle 或扁平 markdown + YAML frontmatter；`watch:true` 热发现；`ctx.skills.snapshot` 经 bridge 喂 `input-selections`（`src/main/input-selections.ts`）。
3. **声明层现状**：`src/main/extensions.ts` `readOptionalCategoryLayer`/`writeExtensionsCategoryLayer` 读写 `extensions/{skills,connectors,agents}.json`；`install-extension` 在 `main-collaboration-knowledge-wiring.ts` 把 skills/connectors/agents 写成声明行，plugins 拒绝。
4. **选择器合并点**：`buildLocalSkillsRoster`（`main-collaboration-knowledge-wiring.ts:247`）把 `extensions/skills.json` 声明 + preset bundle 名合入选择器，全部标 `userInvocable/modelInvocable: true`——无本体存在性检查。
5. **代际管线边界**：`plugin-install.ts` admission→materialize→attestation→active-generation→restart-required 是代码包治理；技能文件包与 MCP 配置行无重启语义。

## Decision

按 ADR-0517 D1–D5：连接器本体 = MCP 服务器行（走 `/.sage/extensions/mcp`）；技能本体 = skill-filesystem 可发现的文件包（物化进 Sage 技能根 + watch 热发现）；`install-extension` 声明写降级为回执/agents 登记；plugin-install 不扩展；市场条目必须带安装载荷才可「获取」。

## Alternatives considered

- 声明行即安装（现状）：根因即本缺口，否。
- plugin-install 扩到三类：代际链为代码包而生，技能/MCP 行无重启语义，否。
- 连接器自造平台 API 适配器：分裂「已连接服务」事实家，否。
- 技能只做声明：无正文的技能名是标签不是能力，否。

## Consequences

- 市场「获取」按本体重写；无载荷条目维持「市场服务未接通」。
- `buildLocalSkillsRoster` 需按本体存在性收敛声明行。
- MCP 凭据走 `credentials/*` write-only 面 + config 凭据引用。
- 实现前置核验：Sage 运行时 cordis 组合是否已把 `customSkillDirs` 指向 Sage 数据根；未指向则在用户 patch 层或 profile 配置补一条，不改 pin。

## 实现切片（后续）

1. **W9-B-1 连接器安装链**：市场连接器条目携带 MCP 配置模板；「获取」→ `/.sage/extensions/mcp` save；已安装视图读 `/.sage/extensions/mcp` GET（替换/并列声明层）。
2. **W9-B-2 技能安装链**：Sage 技能根落位（customSkillDirs 核验/配置）→ 技能文件物化 store → 「获取」写文件 + 声明回执 → roster 按本体过滤。
3. **W9-B-3 市场目录载荷化**：目录条目 schema 带 install payload；无载荷条目保持未接通。
