---
title: Wave 1 宿主可靠性补齐、异源品牌清零与 Figma 主权威换锚记录
doc_type: architecture
module: sage-shell
topic: wave1-shell-reliability-figma-hygiene
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 1 宿主可靠性补齐、异源品牌清零与 Figma 主权威换锚

- 日期：2026-11-22
- 对应 ADR：[ADR-0519](../../../adr/ADR-0519.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 S01–S05](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

在进入 Figma 主稿（`8LZxd2KgLGVNfBwlmjCzMr`）深层对齐与 Agent 二期能力建设前，当前宿主与产品壳存在五项阻塞级基础隐患：

1. **Finder 启动丢失用户环境（S01）**：`runtime.ts` 直接拷贝父进程 `process.env`。从 macOS Finder/Dock 双击启动打包版 `Sage.app` 时，`PATH` 不含 `/opt/homebrew/bin`、`~/.local/bin` 等登录 Shell 路径，导致 stdio MCP 服务器与命令行工具报 `ENOENT`；且本机系统代理未桥接至 plain-Node Host 子进程。
2. **异源文案残留与技能卸载半截（S02）**：`monitor-and-search-pages.tsx` 仍展示 `「通过 Qoder 创建」`；`removeLocalItem` 仅删除渲染层内存 `sessionWindowBag`，未清理 `<harnessHome>/skills/<id>/` 下的实体技能包与 `$SAGE_ROOT/extensions/*.json` 声明回执；`figma-final-surface-contract.json` 仍钉在 2026-11-06 旧快照。
3. **设置面假持久化与未水合（S03）**：`settings-view.tsx` 安全页三个扫描开关只写内存 `sessionWindowBag`（重启丢失且无扫描后端）；窗口级外观偏好在冷启动时仅水合了 2 项 `data-*` 属性；`page.tsx` 向设置页注入了 Figma 不存在的 11 个旧观测叶（`桌面宠物`/`钩子`）。
4. **缺主窗崩溃恢复预算与非破坏性 Safe Mode（S04）**：主窗渲染进程异常退出或加载失败时无有界排空重试；本地 `cordis.local.patch.yml` 或插件物化异常导致连续启动失败时，无保留业务数据的安全模式回退入口。
5. **架构地图基座版本漂移（S05）**：`docs/architecture.md` 仍写 `0.2.0-rc.2`，与 `apps/sage-shell/seed/package.json` 的 `0.2.1-rc.5` 分叉（P-07）。

## Decision

1. **S01 登录 Shell `PATH` 与系统代理受控注入**：新增 `login-shell-env.ts`（非 Windows 下以 1500ms 硬超时与起止哨兵提取登录 Shell 绝对目录并去重合并，超时无感回退）与 `system-proxy.ts`（未显式设置代理变量时解析 `session.defaultSession.resolveProxy` PAC 字符串并注入 `HTTPS_PROXY`/`HTTP_PROXY`），经 `main-boot-resilience.ts` 注入 `resolveHostRuntime`。
2. **S02 异源词清零、Figma 主稿换锚与受控技能卸载**：将「通过 Qoder 创建」替换为「通过对话创建」并接线新任务引导草稿；在 `desktop-copy-voice.spec.ts` 与 `figma-final-surface-contract.json`（换锚至 `8LZxd2KgLGVNfBwlmjCzMr` `v2422863507779785953`）将 `Qoder` 列为禁止词；在既有 `/.sage/knowledge/bases` 写端口扩展封闭分支 `uninstall-extension`，原子删除 `<harnessHome>/skills/<id>/`（拒绝符号链接与非法 ID）及声明回执。
3. **S03 清零假开关与冷启动外观全量水合**：移除 `settings-view.tsx` 中无后端的 `securityScanLevels` 会话袋开关，恢复诚实 `未接线` 状态；`page.tsx` 首屏全量水合外观 `data-*` 属性并停止向在线设置页传入非 Figma 的 `settingsLeaves`（保留组件可选入参兼容单测）。
4. **S04 主窗恢复状态机与无损 Safe Mode**：新增 `window-recovery.ts`（忽略 `ERR_ABORTED` 与 `clean-exit`，5s 排空 + 5s 退避 × 最多 3 次重载，健康运行 20s 归零计数）与 `safe-mode.ts`（在 `<logsDir>/boot-health.json` 记录连续启动失败；达 2 次时在启动失败框提供安全模式按钮，将 `cordis.local.patch.yml` 重命名备份为 `.safe-mode-*.bak` 保持文件缺席以匹配出厂兼容矩阵摘要，并在存在合法 `remint-context` 时回退 `baseGeneration`，全过程零触碰业务存储）。
5. **S05 文档事实同源门禁**：修正 `AGENTS.md` 与 `docs/architecture.md` 权威指针与 `0.2.1-rc.5` 版本，并在 `sage-shell-pin.mjs` 增加 `architecture.md` 运行时版本对账断言。

## Alternatives considered

- **在安全模式中把 `cordis.local.patch.yml` 覆写为 `[]`**：否决。按 ADR-0518 D4，空数组字节同样进入 descriptor 摘要，与「文件缺席」不等价；重命名为 `.bak` 使其缺席既能回到出厂兼容矩阵覆盖面，又为用户保留了原始配置可找回。
- **为尚未实现的扫描器新增 `security` 设置持久化族**：否决。Wave 3（`A22`）前无扫描执行器，提前落盘只会制造第二个类似 `autoMemory` 的空转开关。
- **新增独立 `DELETE /.sage/extensions/skills` 路由**：否决。安装动作已在 `POST /.sage/knowledge/bases`（`install-extension`）受控承载，同端口扩展对称的 `uninstall-extension` 保持 91 条路由权威表零膨胀。

## Consequences

- 正面：打包态 Finder 双击启动可正常发现 Homebrew/本地 CLI 与系统代理；连续启动故障与渲染崩溃具备有界自愈和零数据损失救援路径；UI 文案与契约正式锚定 Figma 主稿 `8LZxd2KgLGVNfBwlmjCzMr`。
- 代价/边界：登录 Shell 探测在极端慢速 `.zshrc` 下最多增加一次性 1.5s 启动等待（超时即放弃并回退原 `PATH`）；`main/index.ts` 通过 `main-boot-resilience.ts` 卫星模块控制在 1666 行（低于 1680 上限）。
