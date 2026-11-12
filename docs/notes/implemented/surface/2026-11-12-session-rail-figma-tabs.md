---
title: 右栏 S1——Figma 六标签契约落地（进度/成果n/资料n/参与者n+预览 tab）
doc_type: other
module: sage-shell
topic: desktop-session-rail
decision_status: accepted
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# 右栏 S1 标签集对齐 Figma

## Problem

真机对照（`.scratch/figma-session-20261112/`）确认右栏标签集与 Figma 帧 05/13/备注·13 不一致：

- Figma：固定上下文标签 `进度 / 成果 n / 资料 n / 参与者·n` + 已打开 artifact 预览标签，整条不超过 6 个。
- Sage 实测：7 个固定标签 `进度 / 成果 / 资料 / 编排 / 侧聊 n / 终端 / 档案`，无参与者、无 artifact 预览标签，计数只在部分标签出现且无 CSS 呈现（`data-count` 是死属性）。

Sage 自有的四个面板（编排跳转卡、侧聊、集成终端、会话档案）是真实能力，不能删除；但它们是「会话工具」不是「会话上下文」，Figma 的标签条只为上下文类别服务。

## Decision

**标签集 = Figma 契约**：`RAIL_TABS` 固定为 `进度 / 成果 / 资料`；`参与者` 仅在调用方提供非空 `participants` 投影时出现（无源不渲染）；artifact 预览在 `preview.state` 为 `opening|ready` 时追加 `preview-{artifactId}` 标签（label=artifact 名）。`ARTIFACT_RAIL_TAB_LIMIT = 6` 恢复为 Figma 上限语义（Sage 单预览模型下实际最多 5 个）。

**计数进标签文本**：`成果 n`/`资料 n`/`参与者 n` 只在对应投影 `state==='read'`（或参与者列表非空）时显示数字；未读不显示计数——读不出与读到 0 是两个事实。删除无消费者的 `data-count` 属性。

**Sage 自有面板迁入进度**：`extraTabs` 契约改为 `threadSections`，四个面板（侧聊/终端/档案/编排）渲染为进度面板内的 `<details class="rail-thread-tool">` 折叠区，summary 沿用原标签文案（含侧聊计数）。进度页从「标题+更新时间」的近空页变成会话活动枢纽；A1 装配层落地轨迹视图后可再重排。

**预览标签化**：原先嵌在成果面板内的 opening/ready 状态块迁入独立预览面板；`failed` 仍留在成果面板（预览标签只在 opening/ready 出现）。预览内容本体仍是 main 持有的 WebContentsView（`client.ts` 注释明示），rail 标签是它的右栏代表——不虚构内嵌文档渲染。「关闭预览」= 现有 `onArtifactClose`。

**参与者槽位**：`ArtifactRailParticipant {id,name,role}` + `session-view` 透传 `participants` prop；当前无会话级参与者投影，page 不供数 → 标签不渲染。Figma 的「管理」按钮与角色行（主责/协作/负责人/参与者）待真实投影族（A2 或协作后端）落地，本批只立槽位不虚构。

## Alternatives considered

- **保留 7 固定标签 + 补参与者/预览（选项 B）**：违背用户「对齐 Figma 6 标签」的裁决，且把上下文与工具混在同一标签条，信息架构更差。否决。
- **参与者 tab 本批接假数据（主责=当前专家绑定）**：composer 绑定是草稿态不是会话记录参与者，拿它充数是半真半假。否决——槽位先立、数据后至。
- **自有面板进「工具」页或会话头菜单**：Figma 无对应面，新发明 UI 超出克制原则；进度折叠区是现有容器内最小改动。否决。
- **预览内容搬进 rail 内嵌渲染**：预览本体是 main 的 WebContentsView，搬进 rail 需要新渲染面，远超 S1 范围。rail 标签只做状态代表，内容仍在预览窗。否决（记为已知形态差异）。

## Consequences

- 右栏标签条与 Figma 05/13 同构：`进度 / 成果 n / 资料 n [/ 参与者 n] [/ 预览名]`，上限 6。
- 侧聊/终端/档案/编排不再占标签，全部可达性保留在进度折叠区；侧聊计数保留在 summary 文案。
- `session-view` 新增可选 `participants` prop（当前无人供数）；`ArtifactRail` 的 `extraTabs` 契约删除，由 `materialsContent/materialsCount/participants/threadSections` 替代。
- 待办：会话级参与者投影（A2 或协作面）落地后接 `participants`；预览多开（>1）时标签自然扩展，仍受 6 上限约束；「管理」参与者入口待协作后端。
- `/Applications/Sage.app` 仍为 0.1.3，不含本批；源码层待下次出包。
