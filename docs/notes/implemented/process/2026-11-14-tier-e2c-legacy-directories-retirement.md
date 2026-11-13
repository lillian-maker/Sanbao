# Tier E-2c：legacy 目录退役——packages/packaging/release 边界/dsh-patches/brand/shared/vendor pins

- 日期：2026-11-14
- 类别：process（仓库剪枝）
- 前置：[E-2b legacy scripts 退役](2026-11-14-tier-e2b-legacy-scripts-retirement.md)

## Problem

Tier E 剪枝的最后一块实体目录：`packages/`（legacy 插件）、`packaging/`（legacy DMG 链）、
`dsh-patches/`、`brand/`、`shared/`、`vendor/dsh-worktable`、`vendor/worldpilot.pin`，
以及与它们配套的文档索引、SOP、死链。若只删代码不删文档面，仓库会留下声称这些目录
仍存在的「活文档」，违反「没有的功能和能力，进行匹配当前产品架构设计」的总原则。

## Decision

1. **删除（tracked）**：`brand/`（117）、`dsh-patches/`（125）、`packaging/`（98）、
   `shared/`（12）、`packages/` 旧包 tracked 文件（1496）、`docs/catalog/packages.md`、
   `docs/release-process.md`、`docs/release-gray-sop.md`、`docs/REFACTOR-MAINLINE.md`、
   `docs/panorama-code-diagnosis-report.md`、`docs/skill-center-optimization-plan.md`、
   `docs/install-notes/`（9 篇死安装说明）、`scripts/gates/service-consumption.json`
   （generic 登记表，Sage 消费 `sage-service-consumption.json`）、
   `vendor/dsh-worktable.pin`、`vendor/worldpilot.pin`。
2. **删除（untracked 磁盘残留）**：`packages/capabilities/`、`packages/platform/` 与
   5 个 `packages/surfaces/dsh-*-local/` 的 `lib/` 构建产物——tracked 源已删，
   仅剩编译输出与 staging 快照，共约 5000 文件。
3. **保留**：`packages/surfaces/dsh-task-board-local`（`apps/sage-shell/src/profile/layout.ts`
   的 `COMPOSED_PACKAGES` 唯一消费）、`release/`（legacy DMG sha256 清单，ADR-0057/0058
   的已发货制品完整性证据）、`docs/sop/dmg-release.md` 与 `profile-loadpoint-refill.md`
   （加「已退役」横幅保留为历史）、`docs/REFACTOR` 相关 ADR/Note（历史决策不改写）。
4. **文档面收口**：`README.md` 重写 Legacy 段（安装资料仅服务存量 DMG 持有者）；
   `docs/architecture.md` §0 表格逐行对齐现状（28 受管包→1 个组装包、206→237 状态、
   运行时来源改为 seed/npm、删出海技能创作源行）、§1/§2 加退役适用范围、§3 模块地图
   整节替换为活动面清单；`AGENTS.md` 常驻规则去掉已删文件引用、legacy 段落标注退役。
5. **死链处置**：docs-links 门禁判红的 15 处链接全部改为行内代码路径 + `（已删）` 标注
   ——历史文档保留事实指针，但不再伪装成可点活链接。
6. `docs/README.md` 删除 `release-process.md` 索引行；`docs/sop/profile-loadpoint-refill.md`
   索引行补「已退役」标注。

## Alternatives considered

- **保留 `docs/install-notes/` 与孤儿计划文档作历史**：否决——它们是「如何安装/实施」
  操作文档，安装对象已删后只剩误导性；历史由 git 与 ADR/Note 承载。
- **保留 `release/` 之外的 legacy 清单**：`release/` 保留是因为 ADR-0057/0058 把 sha256
  清单定义为已发货制品的完整性证据，与「未发货的源码」性质不同。
- **改写 ADR/Note 正文删除死链**：否决——ADR 是决策时点记录，不改写历史；
  只去链接壳、保留路径文本。

## Consequences

- `pnpm run gate` docs-link-integrity 红灯 → 修复后预期回到 59/59。
- 仓库顶层不再有 `packages/`（除 task-board）、`packaging/`、`dsh-patches/`、`brand/`、
  `shared/`、`doc/`；`vendor/` 仅剩 `dsh-desktop`、`sanbao-prototype` 及其 pin。
- `vendor/dsh-desktop` 去留与 `pin-consistency`/`sage-shell-pin` 依赖处理留给 Tier E-3。
- 已发货 legacy DMG 的安装说明随 `packaging/` 删除；存量持有者仍可从 DMG 内附文档与
  GitHub Releases 历史附件获取，README 已如实标注。
