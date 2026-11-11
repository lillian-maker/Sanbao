---
title: 共享组件规格收口——Figma 实测值对齐（icon-button/send-button/chip/input/welcome-prompts）
doc_type: architecture
module: sage-shell
topic: figma-shared-component-specs
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · 共享组件规格收口（第 2 批，ADR-0465）

## Problem

第 1 批从 styles.csv 提取了组件规格清单，但代码侧仍保留若干与锁定 Figma 不一致的共享组件值：icon-button 36×36/r9、send-button 38px 胶囊、composer chip 胶囊+描边、表单控件 r8、welcome-prompts 40px/r8。figma.json 全量节点实测显示这些值与 Figma 主导规格系统性偏离，逐屏 diff 会把同一偏差重复计入约 100 屏。

## Decision

以 figma.json（锁定版本 `2418744910092471861`）全文件实测分布为准绳，修正常用共享组件：

| 组件 | Figma 实测 | 原代码 | 修正后 |
|---|---|---|---|
| icon-button | 28×28 r6（206 例，断档领先） | 36×36 r9 | 28×28 r6 |
| send-button | 36×36 r10 #396397（7 例全一致） | 38px r999 胶囊 | 36×36 r10 |
| composer chip | h26 r6 #edf2f8 无描边（94 例） | r999 胶囊+1px 描边 | r6 无描边 |
| 表单控件 input/select/textarea | r6（h32–34 主导） | r8 | r6（26 条规则） |
| welcome-prompts | 356×44 r10 描边卡 | 40px r8 | 44px r10 |

连带修正：`.send-button` 的三个文字型误用（开始执行/创建/存为 Playbook）改挂 `.primary-button`（Figma 主按钮规格 32px r6 #396397 pad14 13/500，含 hover/active/disabled 全态）；`.mcp-form-footer .send-button` 覆盖规则随之成为死代码删除。

## Alternatives considered

- **send-button 保留胶囊、文字用法另加类**：否决——`.send-button` 语义就是发送图标钮，Figma 规格唯一；文字按钮本就该是 primary-button。
- **icon-button 维持 36px 触控面积**：否决——锁定设计主导值 28×28 r6，触控目标让位于设计保真；`.sidebar-top`/`.sidebar-label` 原有 28px 覆盖与新基值一致。
- **表单控件逐屏裁决**：否决——r6 在 124 个实测样本中断档领先，逐屏裁决只会产生噪声；参数拖拽字段 `.parameter-field` 除外（非文本控件）。

## Consequences

- 26 条表单控件规则圆角 8→6；四个组件类规格对齐 Figma 主导值。
- composer 工具栏结构差异保留：Figma 为三个带文字按钮（资料/专家/技能 66×32 r6），代码为 icon-button+ContextMenu 菜单——功能等价、视觉不同，留待逐屏裁决。
- product-app 584/584 绿；tsc + renderer build 通过（bundle 1,588,638 bytes）。
- 视觉差收敛需重采 shots 后由 diff.csv 复核确认，不在本批断言。
