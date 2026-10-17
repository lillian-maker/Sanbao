---
title: Sage profile 装配仓内 surface 插件——产物契约与数据根归属双判据
doc_type: architecture
module: sage-shell
topic: composed-surface-package-assembly
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# Sage profile 装配仓内 surface 插件

对应决策：[ADR-0372](../../../adr/ADR-0372.md)。

## Problem

`apps/sage-shell/src/profile/layout.ts:58` 的 `COMPOSED_PACKAGES` 是 `[]`。仓库有 29 个带 `package.json` 的包，27 个声明 `dsh.bundle.patch`，Sage 装配 0 个仓内插件。copy plan、`composeProfileManifest` 与 `assertComposedArtifacts` 三处机制完整但从未执行。P3-T1 要求至少装配 1 个仓内 surface 包，并让装配契约可验证。

## Decision

1. `COMPOSED_PACKAGES` 只装 `@etony668/dsh-task-board`（`packages/surfaces/dsh-task-board-local`）。准入需要两条独立判据同时成立：
   - 产物契约：非空 `files`、条目全部被 copy plan 覆盖、`main` 与 `exports` 在 `lib/`、零运行时依赖、patch 只插入自身；
   - 数据根归属：host 半从 `DSH_HOME` 取数据根，不把旧 `~/.dsh` 当作 Sage 运行时数据根。
2. `dsh-my-quotes` 退出装配：产物契约通过，但 `lib/index.js` 第 16–17 行直接 `join(homedir(), '.dsh', ...)`，全文没有 `DSH_HOME` / `process.env` / `ctx.config` 入口。该包没有源码与构建脚本（`lib/index.js` 就是被 typecheck 的源文件），但改它属于该包的产品决策；本票不改它，也不新增环境变量旁路。`dsh-task-board` 使用 `process.env.DSH_HOME || join(homedir(), '.dsh')`，在 Sage 下走前者，合格。
3. `dsh-task-board-local` 在 P3-T1 被拒绝（无 `files`，`main`/`exports` 指向包根 `index.js`）。P3-T2 只改 `package.json`：补 `files`、把 `main` 与 `exports["."]` 移到 `lib/index.js`。根入口是 119 字节的 `export * from './lib/index.js'` 转发且无 default export，导出面不变；`lib/` 产物未改。
4. `layout.spec.ts` 与 `materialize.spec.ts` 的两条空数组断言改为正向契约断言；`layout.spec.ts` 额外逐条校验真实 `package.json` 的 `files` 均被 copy plan 覆盖，且 host 入口源码必须引用 `DSH_HOME`。
5. profile lock 在物化时由 seed lock 派生（`composeProfileLock`，importers / packages / snapshots 三处各补一条，幂等）。seed `package.json` 与 seed `pnpm-lock.yaml` 不改：seed 目录没有 `.composed/`，两种改法都会让 seed 的独立 frozen install 失败（见验证读数）。

## Alternatives considered

- `dsh-task-board-local`：P3-T1 因契约不满足被排除；P3-T2 修复 `package.json` 后准入。
- `dsh-my-quotes`：产物契约通过，P3-T3 复核发现数据根硬编码 `~/.dsh`，与独立数据根红线冲突，退出装配。
- `dsh-onboarding-carousel-local`：`files` 全覆盖，但有运行时依赖 `@deepseek-ai/schemastery`，frozen lockfile 无法解析。
- 扩展 copy plan 支持包根文件：扩大出货面，且制造「插件包含哪些文件」的第二事实源。
- 继续留空：机制永远不跑，契约不可验证。

## Consequences

- 装配链的 copy plan、manifest 合成与 lock 合成第一次被真实条目覆盖。
- `materialize.spec.ts` 的 stub shell root 现在镜像 composed package，测试保持 hermetic。
- 真实 materialize 已通过（临时根）：`Packages: +602`、`Lockfile is up to date, resolution step is skipped`、`✓ Lockfile passes supply-chain policies`、退出码 0。`node_modules/@etony668/dsh-task-board` 实装，`dsh-my-quotes` 不在其中；profile lock 三处 section 各含一条 composed 解析。
- P3-T3 真机 boot 的 Loader 审计：`sage shell: warning: 1 entry did not activate` / `task-board (@etony668/dsh-task-board): pending (waiting for service: webServer)`。当次仍装配的 `dsh-my-quotes` 不在 inactive 清单，host 半已 mount；但其数据根写死 `~/.dsh`，故退出装配。
- task-board host 半在 Sage 当前组合下不 mount：`sage-host/shell.cordis.patch.yml` 把 `webserver` 行设为 disabled。renderer client 半也未加载：Sage 窗口由 main 的 `serveDesktopDocument` 提供，官方浏览器面全部 disabled，`window.__ModuleLoader__` 不存在。
- 两个包都没有 `shadows-shipped-ui` slot 引用。
- `dsh-task-board-local` 的自测 `node --test test/*.spec.mjs`：10 passed。
- **禁止用 `pnpm install --lockfile-only` 重生成 seed lock**：实测重解析整棵树，产生 3011 行漂移，`cordis-plugin-loader` 1.0.5→1.0.6，多个 `@aws-sdk/*` 版本变动。那是改变出货依赖树。

## 验证读数

- `node scripts/test.mjs run test/layout.spec.ts test/materialize.spec.ts test/profile-reconcile.spec.ts test/bundled-profile.spec.ts`：`Test Files 4 passed (4)`、`Tests 44 passed (44)`。
- 上述读数在工作树取得；`layout.spec.ts` 与 `materialize.spec.ts` import 的 `src/profile/layout.ts` 与本次提交版本相同，故读数对 HEAD 成立。
- `node scripts/test.mjs run`（全量）：`Test Files 3 failed | 255 passed (258)`、`Tests 3 failed | 2498 passed | 1 skipped (2502)`。失败项是其他并行会话的 `desktop-entry` / `desktop-experts-window` / `route-authority-matrix`；profile 四 spec 全绿。
- `pnpm run typecheck`：`$ tsc --noEmit`，退出码 0。
- 共享 fixture `test/support/profile-fixtures.ts` 原先把 `apps/sage-shell` 当作 repoRoot；`COMPOSED_PACKAGES` 为空时无害，现在改为 `repoRootOf(realShellRoot)`，否则 `profile-reconcile` / `bundled-profile` 会因找不到 composed package 而失败。
- seed 目录 frozen install 实测（pnpm 11.8.0）：只补 lock 不改 manifest → `ERR_PNPM_OUTDATED_LOCKFILE`（1 dependencies were removed）；lock 与 manifest 都改、但 seed 无 `.composed/` → `[ENOENT] ... .composed/dsh-my-quotes`。故 seed 两侧均不改。
- 未运行：移除 `dsh-my-quotes` 之后的真机 boot（P3-T3 的 Loader 审计是在双包装配下跑的）；task-board 在真实对话回合中的 UI 行为。
