---
name: o04-rename-and-session-drawers
description: O04 事项重命名本机托管裁决回读闭环与主会话页次级抽屉折叠收纳记录。当复核 QDR.O04.admin.rename、drafts.renameConvertedMatter 或会话页底部抽屉折叠时使用。
---

# O04 事项重命名闭环与会话页次级抽屉折叠收纳（2026-10-28）

- 决策：[ADR-0408](../../../adr/ADR-0408.md)
- 证据包：[读数](evidence/2026-10-28-o04-rename-readings.json)、[截图](evidence/2026-10-28-o04-rename.png)
- 代码：`apps/sage-shell/src/main/draft-store.ts`、`apps/sage-shell/src/main/index.ts`、`apps/sage-shell/src/product/app/desktop/session-view.tsx`、`apps/sage-shell/src/product/app/desktop/styles.ts`

## Problem

1. **`QDR.O04.admin.rename` 是最后 1 条 `blocked` 叶**：`matterAdmin` 的 `renameMatter` 端口在 `index.ts:817` 未接线，导致重命名请求恒返回 `matter-rename-unavailable`。而本机事项列表的标题权威实际来自密封的已转换草案（`draft.fields.goal`）。
2. **主会话页（`DesktopSessionView`）在无数据时摊开 3 张空状态卡片**：新会话尚未产生侧聊、终端或历史档案读取时，`侧聊（0）`、`集成终端`、`会话档案` 默认全部展开，占去半屏高度。

## Decision

1. **接通本机托管存储的 `renameConvertedMatter` 裁决与磁盘回读**：
   - 在 `draft-store.ts` 新增 `renameConvertedMatter(matterRef, title, allowed)`：校验登录态与标题长度（1–200 字），定位对应已转换草案，密封写入新标题后**立即从磁盘重新解密回读**（`open(target.draftId)`），仅将磁盘回读出的 `readBack.fields.goal` 作为 `effectiveTitle` 返回，严格遵守 ADR-0227 D2「`effective` 只取回读值，请求字符串绝不冒充生效」。
   - 在 `src/main/index.ts` 将 `renameMatter` 接入 `drafts.renameConvertedMatter(matterRef, title, signedIn())`。
2. **主会话页次级抽屉默认按数据存在性折叠（`session-drawer`）**：
   - `SideChatsSection`、`TerminalSection`、`SessionArchiveSection` 内部使用 `<details className="session-drawer" open={hasData}>` 包裹正文，无数据时默认收起为单行标题栏（右侧显示 `展开`），有数据或用户点击时展开，保留全部 DOM 节点与可访问性标签。

## Alternatives considered

- 直接在内存 Map 中覆盖标题而不写回密封 `.draft` 文件：重启后标题丢失，且违反「回读值来自持久化权威存储」的要求，否决。
- 在无数据时直接卸载会话页底部三个 section：破坏现有组件契约测试对诚实状态句子的断言，否决。

## Consequences

- 真机验证通过：`POST /.sage/matter-admin` `{ action: 'rename', matterRef, title: '  季度经营复盘（已重命名）  ' }` 返回 `200` + `state: 'renamed'`，`requested` 与 `effective` 均为 `'季度经营复盘（已重命名）'`，`matterList.items[0].title` 同步更新。
- `QDR.O04.admin.rename` 解除阻塞并完成真机取证，全矩阵 `blocked` 清零（`1 -> 0`）。

## owner 签字

owner 于 2026-10-28 确认真机截图与读数证据（「1. 签字通过 O04；」），`QDR.O04.admin.rename` 转 `integrated`（`172 / 172`）。
