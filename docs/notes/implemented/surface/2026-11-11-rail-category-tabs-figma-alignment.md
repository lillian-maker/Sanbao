---
title: 右栏 tab 对齐 Figma 类别命名并新增资料/编排入口
doc_type: architecture
module: sage-shell
topic: session-rail-category-tabs
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · Figma 帧 05/13 右栏 tab 对齐：进度/成果改名 + 资料 + 编排入口

对应决策：[ADR-0459](../../../adr/ADR-0459.md)。

## Problem

ADR-0458 把侧聊/终端/档案归位右栏后，右栏 tab 为「任务脉络 / 产出 / 侧聊 / 终端 / 档案」。Figma 最终版比对（file `dnmr3E1NLP19pX3X3ZSRxo`，帧 05 `633:2`、08 `714:2`、13 `683:2`、21 `658:2` node-tree 取证）：

- 帧 05/08 右栏 tab = **进度 / 成果 N / 资料 N**（带计数徽标）；帧 13 = **进度 / 成果 / 资料 / 预览 / 编排 / 侧聊** + 「已打开」条，脚注「最多同时打开 6 个标签」。
- 资料数据已存在：`state.attachments` → `parseDesktopAttachmentStatus` → `DesktopAttachmentStatus`，composer chips 已消费同一投影。
- 编排在 Figma 是 rail tab + 整页视图（帧 21：授权卡/验收条件/依赖/运行日志）；当前产品编排是整页路由「编排视图」，入口在会话头部按钮。
- 预览是 main 持有的原生 `WebContentsView` + `preview-open` 布局，不是 DOM 面板。

差距：命名不一致（任务脉络/产出 vs 进度/成果）、资料无 tab、编排无 rail 入口。用户批准范围：改名 + 资料 + 编排入口卡；预览不做；接受 7 个固定 tab 并记录差异；进度面板内容加深与「已打开」条不做。

## Decision

1. **改名**：`RAIL_TABS` → 进度/成果；`aside`/`tablist` aria-label → 会话侧栏/会话侧栏视图。tab id、panel id、键盘导航不变。
2. **资料 tab**（`MaterialsSection`，常驻）：`attachments === undefined` →「附件列表尚未读取」；`state !== 'read'` →「附件列表不可用」；read 空 →「本会话暂无附件」；read 列表 → 名称 + 字节数 + stage 中文（candidate 候选 / uploading 上传中 / stored 已存储 / sent 已发送 / failed 失败 / source-changed 源已变更 / cancelled 已取消）+ 失败/变更项带 `（code）`。只读，无操作控件；数据由 `page.tsx` 从 `state.attachments` 注入 `DesktopSessionView.attachments`，会话级隔离。
3. **编排 tab**（`OrchestrationSection`，常驻）：说明文案「编排视图是独立页面：查看运行中的编排、授权请求、验收条件与运行日志。」+「打开编排视图」按钮 → `onOpenOrchestration`（page.tsx 已接 `navigate('编排视图')`）。无回调时只出说明。
4. **上限**：`ARTIFACT_RAIL_TAB_LIMIT` 6→7。Figma 的「最多同时打开 6 个标签」约束其「已打开」多面板条——Sage 无此模型；我们的 tab 是固定互斥类别集，cap 取固定集大小。最终固定顺序：进度 / 成果 / 资料 / 编排 / [侧聊] / [终端] / 档案。
5. **预览**：不加 tab。原生 `WebContentsView` 预览架构保留；做 DOM 假预览违背诚实原则，重做原生预览属独立大改。

## Alternatives considered

- **资料并入成果 tab**：否决——Figma 明确分栏（成果=产出物卡片，资料=输入附件名册），语义不同源。
- **编排 tab 内嵌执行面板**：否决——`orchestration-page.tsx` 自述域运行时无多专家编排/Playbook 事实，rail 内再嵌一层只会双重不可用态；入口卡是唯一诚实形态。
- **预览做 DOM tab（状态卡+打开/全屏/独立窗口操作）**：否决——内容仍是原生视图，DOM 包装层徒增割裂；要对齐须重做预览渲染，超出本批批准范围。
- **砍 tab 凑 6（如并档案入资料）**：否决——终端（票 043）与档案（票 009 + 用户已批准）是已验收能力；7 个短中文标签在 2 列网格下仍可用。
- **进度面板内容加深（步骤/专家/耗时）**：否决——`turnProcess` 数据是否够渲染 Figma 步骤列表需另查，属内容任务非本批命名对齐范围。

## Consequences

- tab 条变为「进度 / 成果 / 资料 / 编排 / [侧聊] / [终端] / 档案」；全部沿用既有 tab 键盘导航与 `hidden` 面板语义（切 tab 不卸载，内部状态保留）。
- 资料面板无 mount 触发的网络读；附件状态完全来自 state 投影，会话级隔离不变；并行会话各自渲染各自的 `attachments` prop，无全局可变状态。
- `.artifact-rail-tabs` 的 2 列网格不变：7 tab = 4 行（末行 1 个），与此前 5 tab 的排布规则一致。
- 已知偏离（ADR-0459 记录）：无「已打开」多面板条；进度面板内容深度未对齐（仍只有标题+更新时间）；无预览 tab。
- 测试：`desktop-session-view.spec.tsx` 更新三处 tab 序断言 + 新增资料三态/条目渲染/编排入口与无回调分支；`desktop-p2-gaps.spec.tsx` 更新上限 7 与 aria-label。
