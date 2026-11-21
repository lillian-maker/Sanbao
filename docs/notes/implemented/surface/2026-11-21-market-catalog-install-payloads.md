---
title: "W9-B-3 市场目录载荷化：条目 schema 带 install payload、无载荷条目维持未接通"
date: 2026-11-21
status: implemented
adr: ["ADR-0517"]
---

## Problem

W9-B-1/W9-B-2 落地了两条真实安装链（GitHub→MCP 行、深入研究→技能文件），但市场目录仍是 `[name, summary]` 元组加按 detail id 硬编码的安装分支。安装知识散在 JSX 里，「哪些条目能装」不是数据事实——新增条目默认无载荷却没有任何结构保证它保持未接通。

## Decision

1. **新模块 `market-catalog.ts` 承载类型化目录**。`MarketEntry = {name, summary, detail?, install?}`；`MarketInstallPayload` 为闭联合：`skill-files`（id/displayName/version/files → `install-extension`）与 `mcp-save`（`DesktopMcpWriteRequest` → `/.sage/extensions/mcp`）。
2. **payload 缺席 = 未接通，由 schema 保证**。全部 14 个观测快照条目中仅深入研究与 GitHub 声明 `install`；其余条目无 `detail` 也无 `install`，卡片不出「查看详情」「获取」任何安装入口。页面级「市场服务未接通」横幅不变。
3. **详情视图数据驱动**。`MarketDetailView` 接收整个 `MarketEntry`，安装按钮统一走 `runMarketInstall(entry.install)`：`skill-files` → `onInstallExtension`（复用 W9-B-2 files 通道），`mcp-save` → `writeDesktopMcp`；payload 缺席时按钮如实回答「该条目未提供安装载荷——安装通道未接通」。删除 `detailForEntry` 硬编码映射与两处内联 payload 字面量。
4. **文案与 wire 行为不变**：两个既有详情页的可见文案逐字保留，spec 断言的 POST 载荷不变。

## Alternatives considered

- **把观测快照迁到 registry/服务端目录**：目录仍是观测快照（页面横幅已声明市场服务未接通），迁移属 W9-B 之后的市场服务接入，不在本切片。
- **为无载荷条目生成详情页**：详情页需要真实内容才能不说谎；无载荷条目保持卡片级未接通更诚实。

## Consequences

- 新增市场条目 = 在 catalog 加一条 `MarketEntry`；有真实安装路径才填 `install`，schema 与 spec（`market-catalog.spec.ts`）双重保证无载荷不出假入口。
- `MarketDetailId` 联合仍封闭两值；未来新增 detail 需同步渲染分支，缺省分支给出具名未接通页而非空白。
- session bag、knowledge 写面、MCP 写面均无契约变化。

## Verification

- `test/market-catalog.spec.ts` 4 用例：detail⇒install、payload 字段完备、无载荷条目存在且无 detail、全目录恰好两个治理安装。
- `desktop-extensions.spec.tsx` 新增 2 用例：无载荷技能卡无详情/获取入口、Context7 未接通而 GitHub 保留治理详情；原 24 用例全绿。
- `pnpm run gate`（quick）结果见提交说明。
