---
title: Expert 源数据迁入 assets/experts（Tier E-1a）
doc_type: other
module: experts
topic: legacy-retirement
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

僵尸代码剪枝 Tier E（legacy DSH/LUTE 产品线退役）的第一步要求：expert 相关源数据必须先脱离 legacy 目录，Sage 生成器与门禁才能不依赖 `packages/capabilities/`、`scripts/role-presets/` 后续被删除。此前 `assets/experts/` 只装生成物（registry、bundles、pilot 配置），源数据仍散在 legacy 位置。

## Decision

把 9 组 expert 源输入 `git mv` 进 `assets/experts/` 作为唯一事实家：

- `role-assignments.json` / `role-records.json` / `skill-evidence-corpus.json`（原 `dsh-overseas-skills/manifest/`）
- `pilot-skills/`（23 个试点 SKILL.md，原 `dsh-overseas-skills/pilot-skills/`）
- `paper2skills.json` / `NOTICE-paper-to-skills.md`（原 `dsh-paper2skills/`）
- `skill-map.json` / `skill-map.overrides.json` / `skill-display-names.json`（原 `scripts/role-presets/`）

同步重指全部 Sage 活引用：`scripts/experts/build-skill-bundles.mjs`（6 个 DEFAULT_* 常量，SKILL.md 扫描根改为 `assets/experts/pilot-skills`）、`build-expert-registry.mjs`（roleRecordsPath）、`scripts/gates/expert-registry-bundles.mjs`（5 处默认路径）、`expert-registry-bundles.test.mjs`、两个 JEV 门禁的 corpus 路径。重新生成 `expert-skill-bundles.ts`（仅头部来源注释变化，251 标题与 bundle 内容逐字节不变）。

刻意不迁：`intake-provenance.json`、`runtime-deps.json` 只被 legacy 门禁消费，随 E-2 整体删除；`presetGenPath` 指向 `scripts/role-presets/generate.mjs` 的检查有 `existsSync` 守卫，E-2 删除后自然失效不报错。

## Alternatives considered

- 复制而非移动：会制造「一份事实两个家」，违反 ADR-0009。
- 把 SKILL.md 扫描根保留为 `packages/capabilities`：legacy 删除后扫描必然落空，标题回退到 ID——不可接受。

## Consequences

- `assets/experts/` 成为 expert 域唯一源数据家；legacy 目录删除不再阻塞 Sage。
- 剩余 legacy 引用（`scripts/role-presets/*` 工具、`packages/**` 内部脚本与测试、`packaging/`、`dsh-role-matrix-local`）只服务 legacy scope，归 E-1b/E-2 处理。
- 验证：`build-skill-bundles --check` 绿、registry `--check` 绿（53 席/12 字段/MGT 12/12）、`expert-registry-bundles` 门禁全绿、`expert-registry-bundles.test.mjs` 8/8、`gate --scope sage --mode quick` **59/59**。
