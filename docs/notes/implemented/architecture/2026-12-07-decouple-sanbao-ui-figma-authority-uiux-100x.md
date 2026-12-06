---
title: 彻底解耦 sanbao_ui 原型、确立 Figma 唯一桌面视觉权威与全页面 UI/UX 升级
doc_type: architecture
module: sage-shell
topic: decouple-sanbao-ui-figma-authority-uiux-100x
status: implemented
created: 2026-12-07
updated: 2026-12-07
owner: self
source: human+ai
---

# 彻底解耦 `sanbao_ui` 原型、确立 Figma 唯一桌面视觉权威与全页面 UI/UX 升级（ADR-0631）

对应决议：[ADR-0631](../../../adr/ADR-0631.md)

## Problem

1. Sage 桌面端此前同时挂接两套参照：早期 `sanbao_ui` 原型（`sanbao-surface*`、`sanbao-host-preload.cts`、`vendor/sanbao-prototype.pin` 与旧状态矩阵门禁）与 Figma 设计稿，导致开发与验收口径割裂。
2. 实机 Electron 14 页截图排查暴露多项界面与接线短板：
   - 用量与账单页缺少 `routeMetrics` 接线，4 张细长空卡片并排、单价表单被截断、账期控件错位。
   - 模型配置页缺少顶置默认模型切换，单行缺少直接「测试连接 / 编辑」按钮，路由与用量以原始文本列表堆叠。
   - 外观与显示页外层 `<fieldset>` 边框过重、5 张风格卡 4+1 折行且缺实时微缩预览；安全/通知页使用原生粗陋复选框；Diagnostics/About 存在双层 `.settings-pane` 内边距；Profile 账号卡未横向排布。
   - 专家页搜索图标盖住首字、`新建专家` 按钮误用禁用灰、域筛选折行；知识中心 `全部工作区` 缺下拉框边框；扩展页 `市场`/`添加` 按钮风格割裂；Chat 顶栏状态标签被 `space-between` 推到中央悬空。
   - `feature-gate.ts` 与 `copy-catalog.ts` 暴露 `runs.jsonl`、`ADR-0586`、`Logto OIDC`、`命令行试用环境变量` 等内部术语与冗长副标题。
3. macOS `dirhelper` 清扫 `$TMPDIR/sage-default-install-cache-v1` 中普通文件时，仅检查 `.ready` 文件会导致复用残缺 `node_modules`，触发 Electron 启动失败。

## Decision

1. **移除全部 `sanbao_ui` 运行时与打包耦合**：
   - 删除 8 个退役文件（`sanbao-surface*.ts`、`sanbao-host-preload.cts`、关联 spec/probe、`vendor/sanbao-prototype.pin`）。
   - 清理 `main/index.ts`、`base/env-registry.ts`、`scripts/dev-debug.mjs`、`vitest.electron.config.ts`、`packaging-sage/`、`scripts/gates/sage-architecture-rules.mjs` 与 `.gitignore` 中的引用。
   - 更新 `docs/specs/2026-11-09-figma-final-surface-contract.json` 指向 Figma `dnmr3E1NLP19pX3X3ZSRxo`（`Sage App 设计`，`node-id=0-1`，20 分区 / 104 屏），并在 `scripts/gates/figma-surface-alignment.mjs` 增加 `runtimeDecoupling` 机械阻断检查；旧 `sage-sanbao-state-matrix` 与 `sage-progress-taxonomy` 从活动 Sage 门禁退役，历史文档留档不断链。
2. **完成 Figma 20 分区全量评估并按 `DESIGN.md` 升级全部页面与接线**：
   - 锁定左侧边栏既有产品导航分类不变，保持 `fashion-editorial` 为默认主题。
   - **用量与账单**：在 `page.tsx` 接通 `routeMetrics` 到 `UsageBillingPage`，重做 3 列 KPI 网格 + SVG 消耗柱图 + 6 列 `usage-table` 明细表 + 2 列限额/阈值卡片 + 可折叠估算单价；升级侧栏用量弹层排版。
   - **模型配置**：新增 `DefaultModelSection` 一键切换默认模型、抽取 `ModelRouteRow`（保持 `settings-models-pane.tsx` 低于 800 行上限）并提供行内快捷「测试连接 / 编辑」、将路由与模型指标升级为对齐表格。
   - **设置全子页**：无框 184px 侧栏、5 列带实时配色缩略图的风格卡片、统一 `.sg-toggle-input` 药丸开关、2 列快捷键栏、横向 Profile 卡、去除双层 `.settings-pane` 缩进。
   - **静态页与 Chat-UI/UX**：修复 `.session-header` 左对齐与审批/验收/审核卡结构化排版；修复专家页搜索图标重叠与主按钮配色；为知识中心 `全部工作区` 加边框与 CSS `::after` 指示符；统一扩展页 `.market-back`/`.market-add` 按钮样式与自动化流程操作行。
   - **克制文案**：清除 `feature-gate.ts` 与 `copy-catalog.ts` 中的内部工程词与冗长副标题，严格满足 `desktop-copy-voice.spec.ts` 与全部产品契约。
3. **加固 `materialize.ts` 默认安装缓存校验**：在复用 `$TMPDIR/sage-default-install-cache-v1` 前验证 12 小时 TTL 及 `node-pty/package.json`、`@deepseek-ai/cordis/package.json` 存在且为普通文件，否则自动驱逐重建。

## Alternatives considered

- 保留 `sanbao-surface` 作为调试开关：拒绝，用户要求彻底解耦并确立 Figma 为唯一桌面端参考基准。
- 新增后端路由承载用量趋势：拒绝，直接复用既有 `state.modelConfig.routeMetrics` 投影，保持 `EXPECTED_ROUTES = 99` 与主进程边界不变。
- 为美化文案放宽既有测试断言：拒绝，仅更新暴露内部文件名 `runs.jsonl` 的单条 `feature-gate.spec.tsx` 断言，其余 1,042 条产品单测原样通过。

## Consequences

- 桌面端设计与实现只认 Figma `dnmr3E1NLP19pX3X3ZSRxo` 与仓内 `2026-11-09-figma-final-surface-contract.json` 唯一权威，`sanbao_ui` 回归由门禁自动拦截。
- 全部静态页、设置页、用量页、模型配置页与 Chat 界面在真实 Electron 1440×900（浅色/深色时尚主题）及窄屏下完成对齐与交互闭环。
- 后续仍未接入云端服务的能力（云端额度、邮件投递、企业管理台等）继续通过 `FeatureGateNotice` 诚实呈现，不伪造读数。
