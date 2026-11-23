---
title: cordis 插件三件套 peer 解析矫正——host-entry 启动崩溃根因修复
doc_type: other
module: sage-shell
topic: host-boot-dependency-resolution
status: implemented
created: 2026-11-23
updated: 2026-11-23
owner: self
source: ai
---

## Problem

`test/host-entry.spec.ts` 的 `runShellHost lifecycle` 两个用例自 Wave 7 B01（`59b98894`，运行基座升至 `0.2.2-rc.5` + `cordis@4.1.0`）起稳定失败：

```
sage shell: startup failed: 1 required plugin did not activate
  include (required) — Package: cordis:include
  TypeError: Cannot read properties of null (reading 'entry')
    at Loader.ctx.on.global (cordis-plugin-loader/lib/index.js:606)
```

排查结论：

- 失败在 `boot()` → `mountRootInclude` → `include` 插件 fiber 的 `resolveConfig` → `internal/config` waterfall。
- cordis 4.1.0 的 `Fiber.resolveConfig` 以 `waterfall("internal/config", fiber, …)` 调用，`thisArg` 解析为 `null`；`cordis-plugin-loader@1.0.5` 的全局 `internal/config` 监听器仍按 cordis 4.0.x 约定读 `this.entry`，ESM 严格模式下 `this === null` 即抛错。
- `dsh-app-boot@0.2.2-rc.5` 的 peer 契约要求 `cordis-plugin-loader ~1.1.0`、`cordis-plugin-group ~1.1.0`、`cordis ~4.1.0`；lockfile 实际锁的是 `loader@1.0.5` + `group@1.0.4`——全仓唯一声明 `loader ~1.0.5` 的是 `group@1.0.4` 自身，形成自洽的错误闭环：group 1.0.4（peer 要求 cordis ~4.0.4，同样不满足）拖入 loader 1.0.5，`dedupe-peer-dependents` 再让所有 ~1.1.0 消费者共用它。
- **产品面不受影响**：打包 profile 由 `seed/package.json` 独立安装，pin 的是 `group/include 1.1.0`，peer 解析得到正确的 `loader@1.1.0`；`desktop-bundle.js` 不含 cordis/loader 代码，host 进程在运行时从 profile 的 node_modules 解析。仅 `apps/sage-shell` 开发/测试工作区的 peer 解析错误。

## Decision

在 `apps/sage-shell/package.json` 显式声明两个直接依赖，与 seed 及全部 `~1.1.0` peer 契约对齐：

- `@deepseek-ai/cordis-plugin-group: 1.1.0`
- `@deepseek-ai/cordis-plugin-loader: 1.1.0`

`pnpm add` 重装后 lockfile 全量重解析：`loader@1.1.0`（38 处引用）与 `group@1.1.0`（4 处）零残留旧版，`dsh-app-boot` 的 peer 快照指向正确组合。

## Alternatives considered

- **`pnpm install --force` / 删 lockfile 重装**：能解，但丢失 lockfile 的可审计 diff，且无法表达「这两个包必须是直接依赖」的契约意图——下次 peer 图再漂移还会复发。
- **`peerDependencyRules` / `overrides` 强压版本**：能解，但把「消费方声明自己真正用到的 peer」这一事实藏进配置，违反一份事实一个家。
- **不改、把 spec 移入 electron 段**：错误分类——electron 段同样解析同一 node_modules，且实测 `ELECTRON_RUN_AS_NODE=1` 下同样 2 红。

## Consequences

- `host-entry.spec.ts` 6/6 通过；`pnpm run gate` 的 `sage-shell-quality` 稳定红项减少 2 个。
- 开发/测试 host boot 与打包 profile 的依赖组合重新一致：同一 peer 契约、同一版本。
- `pnpm-lock.yaml` 净变化集中在 cordis 三件套 peer 后缀，无业务依赖漂移。
- 遗留：`.pnpm` 虚拟存储中 1.0.4/1.0.5 目录为无引用残留，下次 `pnpm install` 或 prune 自然清理；`group@1.0.4` 曾被解析的成因（pnpm dedupe 在 peer 冲突下的取舍）未完全定性，但显式直接依赖已消除歧义面。
