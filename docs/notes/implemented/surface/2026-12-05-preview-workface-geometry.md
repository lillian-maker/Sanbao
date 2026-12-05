---
title: 原生预览共同几何与会话返回契约实施记录
doc_type: architecture
module: sage-shell
topic: preview-workface-geometry
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# 原生预览共同几何与会话返回契约

- 决策：[ADR-0614](../../../adr/ADR-0614.md)。
- 规范：[Chat 规格 §3.2.3](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#323-preview-01-f-共同几何与返回契约2026-12-05)。
- 状态：修复、原生专项与外围回归已完成。本轮后续标准gate通过，原收口阻塞已解除。历史失败与后续通过分列记录。

## Problem

PREVIEW-01-E 使用生产 store 与原生容器取得共同坐标证据。1101px、预览与右栏同时打开时主列 33×0。窄窗和 200% 页面缩放下，部分页面控件的窗口级点击被原生面接收。旧展开退出同样受遮挡。

E 原始证据：[摘要](../../../../tmp/outputs/preview-e-20261205-135600-201922/evidence-summary.json)。纯 renderer 采集不能代替这类原生承载证据。

## Decision

- renderer 生成实际预览 slot。主进程读取该 slot，以页面 zoom 与内容区边界定位同一原生视图。
- 并排需容纳既有 512 CSS px 预览、打开时 300px 右栏与至少 360px 主列。导航位于被测区域之外，不按窗口宽度硬切换。
- 空间不足或展开时仅显示预览工作面。正文、右栏与输入舱不卸载；预览控制区位于 slot 外。
- toolbar 承接预览控制时不自动改变底层 Tab。进入单一工作面与返回进行局部焦点交接，不创建全局焦点陷阱。
- 主进程有限采样菜单/程序缩放。测量失效隐藏原生面；关闭主窗口或容器时停止 timer、移除监听器并清理本容器资源。

## Alternatives considered

见 [ADR](../../../adr/ADR-0614.md#alternatives-considered)。不维护平行决策正文。

## Consequences

- 单一工作面期间底层正文与侧聊不可操作，返回后恢复现有状态。
- 草稿仍受现有 view 生命周期约束，不承诺重启恢复。
- 未改变成果版本与独立窗口复用语义。未修改左侧导航、审批、侧聊服务 API、主题、字体、头像、并行 `page.tsx` 或预算。

## Verification

### 基线与 Red

- 冲突恢复至原任务分支 `docs/billing-accounts-reuse-tickets-20261126`，HEAD `b2561211789af9466484b25f1a08f379a310f44f`。恢复核对 31 个已跟踪和 12 个未跟踪文件逐字节相同，索引树相同，未合并项为 0。保留 stash、main 与备份。
- 修复前 6 文件、89 项基线通过。
- 新工作面回归在旧实现上失败：缺 `data-preview-mode="single"`。
- 原生几何 2 项在旧实现失败：缺 `previewBoundsFromSlot`。
- 独立复核后补回归：原 Tab 关闭后回落进度、单一工作面不交接焦点，2 项在修正前失败。

### 定向 Green 与构建

包根执行：

```sh
node scripts/test.mjs run test/preview-container-layout.spec.ts test/product-app/preview-workface.spec.tsx test/artifact-window.spec.ts test/artifact-preview.spec.ts test/product-app/desktop-session.spec.tsx test/product-app/styles-session.spec.ts test/product-app/side-chat-lifecycle.spec.tsx test/product-app/session-rail-and-sidechat.spec.tsx
pnpm run typecheck
pnpm run build
```

- 原生生命周期检查发现旧 950px 断点在预览期间关闭右栏。新增回归先失败，再限制预览期间的自动关闭；非预览行为保持不变。
- 最后定向测试：8 文件、97 项通过，退出码 0。原始输出见[测试与构建日志](../../../../tmp/outputs/preview-f-20261205-160425-096145/targeted-final-tests-build.log)。
- typecheck 通过。一次 `previous` 可空类型错误已修正；失败后构建未执行。
- 最后生产构建：`desktop-bundle.js` 文件 3,273,074 B，低于 3,600,000 B。原生验收使用该构建。
- 新容器测试覆盖菜单缩放没有 `zoom-changed`、slot 消失、主窗口关闭清理与晚到测量隔离。

### 原生验收

- 最终原生矩阵：9 种窗口宽度 × 右栏开闭共 18 组合，另加 1280/1920 窗口的真实 200% 页面缩放，共 20 组。14 组采用单一工作面，6 组采用并排工作面。全部通过实际视口、slot×zoom、原生 bounds 与不侵入导航/控制区的断言。
- 28 个矩阵动作验证窗口级可信点击由目标 renderer 控件接收，原生面未拦截。展开、退出、关闭、重开与独立窗口开关均验证实际状态；独立窗口复用未增加 bridge 读取。
- 侧聊草稿跨 1101/1100/1440 的 100% 和 1280/1920 的 200% 共 5 组保留；返回后抽屉与草稿保留。失败→重试 ready、opening→ready 及 18 组关闭态通过，关闭后无原生子视图。
- [独立证据校验](../../../../tmp/outputs/preview-f-20261205-160425-096145/native-validation.json)链接最终矩阵与生命周期原始报告。宿主状态和内容源受控，不等同真实业务验收。
- 早期跨 Space 的视口漂移、隐藏 Tab 和错点会话标题均不计通过。另一次侧聊草稿缺失是产品断点回归，已补 Red/Green；不归为仪器故障。
- 原预览入口在 1280/1920 窗口的真实 200% 缩放下分别通过窗口级命中与 ready 状态检查；[原入口报告](../../../../tmp/outputs/preview-f-20261205-160425-096145/native-v7/original-entry-zoom2/report.json)。未以另一入口替代这项检查。
- 最终外围采集：14 组侧聊几何全部通过，阻塞为空；93 次呈现检查、56 个分层组合、7 类状态、2 个真实缩放场景通过。console error 与 failed load 均为 0；[完整报告](../../../../tmp/outputs/preview-f-20261205-160425-096145/chat-regression-v2/report.json)。该 renderer fixture 不含原生面，原生可操作结论只由前述独立专项证明。
- 外围第一次运行在窄窗呈现矩阵缺 L1 覆盖，因为该场景仍打开预览并进入 single。修正仪器状态为关闭预览后保留原必需断言重跑；旧失败报告保留。
- 本次原生实例 PID 64749 已退出，[回收记录](../../../../tmp/outputs/preview-f-20261205-160425-096145/native-v7/cleanup.json)确认原生子视图为 0。

### 标准 gate

当前收口：用户已确认MCP／审批由并行同事修改。本轮后续标准gate通过，已解除原`blocked-standard-gate`；通过范围、原始日志和退出码由[GUI-06-B/GUI-07-S实施记录](2026-12-05-chat-followup-return-control-settling.md#标准-gate)唯一维护。预览、会话owner与状态机源码未在本次收口修改；历史原生报告不回写。

以下是此前失败时点，保留为历史证据，不代表当前状态：

- 首轮 [standard-gate.log](../../../../tmp/outputs/preview-f-20261205-160425-096145/standard-gate.log) 汇总为 66/66，但外层脚本使用 zsh 只读变量 `status`，任务退出 1。该轮不作为标准门禁退出码通过证据。
- 重跑使用 `gate_rc` 保存真实退出码：[standard-gate-verified.log](../../../../tmp/outputs/preview-f-20261205-160425-096145/standard-gate-verified.log) 为 65/66；`expected/discovered=1407`、`checked=1406`、`failed=1`、`skipped=0`。[退出码](../../../../tmp/outputs/preview-f-20261205-160425-096145/standard-gate-exit.txt)为 1；失败项为 `sage-shell-quality` 的 test 与 test:electron。
- 门禁后检测到 9 个非本片 MCP/审批源码及测试文件变化；已联系的 pray-78 确认未参与，writer 未确认。预览 8 个源码/测试文件与门禁前哈希相同，HEAD 未变，未合并项为 0。[归属阻塞记录](../../../../tmp/outputs/preview-f-20261205-160425-096145/gate-blocker-ownership.json)。不覆盖、回退或放宽这些文件的判据。
- 定向复验 `test/mcp.spec.ts` 与 `test/product-app/desktop-mcp-form-v2.spec.tsx`：28 项中 23 通过、5 失败，退出码 1。失败涉及保存/探测保留已有 env、拒绝覆盖不可读 env，以及 omitted/empty/explicit env 和空白字符保真；[原始输出](../../../../tmp/outputs/preview-f-20261205-160425-096145/mcp-failure-targeted.log)。不能把已复现断言失败统称为负载假红；test:electron 的完整失败原因尚未取证。
- 门禁前文档校验：10 份、300 条链接、51 个锚点通过。门禁后仅更新本 Note 与票据阻塞状态；不声明重跑整套门禁。未知 writer 的修改归属确认前，停止本片继续写产品代码。

### 边界

- 原生验收复用生产 store/container，但宿主状态与内容源受控，不证明真实业务或安装包。
- 未运行 `gate:full`、安装包、真实宿主侧聊与完整新 Figma 主题验收。
- 未提交、推送或打包。
- 复核代理因启动参数误带 isolation 创建了临时 worktree。代理未修改它，工具完成后自动清理；活动工作树仍保持原任务分支。
