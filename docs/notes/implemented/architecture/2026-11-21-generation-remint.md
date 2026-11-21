---
title: 本地 patch 代际 remint 实现——packaged 血统 descriptor 漂移补救

doc_type: note
lifecycle: implemented
class: architecture
module: sage-shell
topic: generation-remint
dstatus: implemented
created: 2026-11-21
updated: 2026-11-21
owner: self
source: human+ai
adr: ADR-0518
---

# 本地 patch 代际 remint 实现

挂 [ADR-0518](../../../adr/ADR-0518.md) D1–D5。DMG-06 实机走查证实的 packaged 死锁：`/.sage/extensions/mcp` 写 `cordis.local.patch.yml` 后 descriptor 漂移，shipped matrix 只答 `matrix-pair-not-found`，会话发送永久拒绝且 packaged 无任何补救路径。

## 落地面

- `src/main/generation-remint.ts`：prepare（clone+mint+reseal，不动活态）→ commit（rename+pointer）两段式；`inspectGenerationPairing`/`ensureGenerationPairing` 启动侧判定与自愈；`applyLocalPatchRemint` 写路径端口（预测→调用方写→激活）。
- `src/main/mcp.ts`：save/remove 全部变更经 remint 端口；同字节幂等不写；删最后一行时**删文件而非写 `[]`**；save/remove promise 队列串行化。
- `src/main/index.ts`：packaged 启动先 `inspectGenerationPairing`——remint 代际且 `baseGeneration` 未前移时跳过 `installBundledProfileTemplate`；模板前移照常 upgrade；随后 `ensureGenerationPairing` 双血统兜底。
- `src/profile/materialize.ts`：`PROFILE_MANIFEST_SCHEMA_VERSION` 改为 export（remint 重封存共用同一 schema 事实，P-07）。

## 关键实现事实

- 重封存**不做全树重走**：源 receipt 行逐字携带，仅替换 overlay/context/manifest 三个自有行。原因：代际合法携带 receipt 外的 post-seal 条目（实测 packaged 代际有 2 个 pnpm `.bin/dsoffice` symlink），全树清单会把 symlink 列入 receipt，激活时 `assertRegularFile` 拒绝。
- minter 在 stage 上运行，`readFileBytes` 只对 `join(paths.root, LOCAL_PATCH_FILE)` 注入新字节——mint 期间活 patch 保持旧字节，预测不落盘。
- 确定性代际名 `remint-<sha256(activeGen+patchDigest)[:40]>`；同名占用者必须自证 context（receipt+sha 双层校验），否则 `remint-generation-conflict`。
- `covered-by-shipped` 丢弃 stage 直接写 patch；其他 skip → `remint-<code>` 具名拒绝且 patch 不写。
- receipt seal 被破坏的代际在 `readActiveProfile` 层就拒绝（逐行 sha 复验），remint 不会在不可验证字节上另起炉灶。

## 验证

- `test/generation-remint.spec.ts` 12 用例 + `test/mcp.spec.ts` 新增 6 用例：25 用例全绿。
- 覆盖：minted 全链（clone→overlay→context→reseal→activate→in-sync）、covered 直写、skip 具名拒绝不写 patch、writePatch 失败清 stage、ensure 自愈 plain+drift、链式 remint 继承 baseGeneration、patch 删除回 in-sync、seal 破坏 fail-closed、无 profile/无 attestation 具名拒绝、同名冲突拒绝、context 读 none/read/broken 三态。
- `tsc --noEmit` 干净。

## 诚实边界

- packaged 实机验证（保存 MCP → 重启 → 会话发送恢复）属下一次 DMG 构建验收项，本 Note 不构成实机证据。
- `covered-by-shipped` 与 patch 同存时每次 boot 会重跑一次预测（clone+mint 判定），现实中近乎不可能（patch 字节必改 descriptor digest），ADR-0518 后果节已记录。
- 代际增长沿用既有 GC（reconcile keep-1 + staging 清理），无新增回收面。
