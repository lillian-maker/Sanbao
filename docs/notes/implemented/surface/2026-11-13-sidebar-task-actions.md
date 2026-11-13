# 侧栏任务行交互：matter 写 API 扩展与 S2-6/S2-7/S2-8 落地

日期：2026-11-13。范围：Figma 备注帧 24/25（侧栏工作区交互）的任务行部分。

## Problem

S2 侧栏批次的任务行交互（S2-6 悬停/单击/双击、S2-7 右键菜单、S2-8 置顶分区）此前整体缺失：
`MatterListItem` 无 pin/unread 字段，`/.sage/matter-admin` 的 batch 只接受 archive/restore。
侦察确认 rename/archive/restore/move（matter/link）写路径已存在，真缺口只有 **pin** 与
**unread** 两个事实及其写动词。

## Decision

1. **复用 batch 动词扩操作集**：`MatterBatchOperation` 扩为六值
   `archive|restore|pin|unpin|mark-read|mark-unread`。pin/read 与 archive/restore 同族——
   同一 admitted 路由、同一 per-target 行裁决、同一 ground 契约（archive 必填、其余禁填，
   路由解析器与 dispatch prepare 双层强制）。不为 presentation 事实新开路由。
2. **pin/read 是 admin store 的表现层事实**：与 archive entries 同文件持久化
   （`pinned[]`/`readAt{}` 键，schemaVersion 不变、旧文件双向兼容），不写 trail——
   trail 只记 administration acts。persistence 失败时与 archive 同规则全量回滚。
   工作区级批量（取消置顶/全部已读）复用同一 batch 路由多目标形态。
3. **unread 是派生读数，不是第二存储**：`unread = Date.parse(updatedAt) > Date.parse(readAt)`；
   `mark-unread` 写 epoch 哨兵（唯一诚实的「未读」写法，不虚构活动时间）；从未标记 = 已读；
   标记已读后有新活动自动翻回未读。draft（matterRef=null）永远 pinned:false/unread:false。
4. **侧栏只渲染有源的交互**：右键菜单五项——重命名 / 置顶·取消置顶 / 标为未读·标为已读 /
   移动到工作区› / 归档任务（ground 单选对话框）。「复制任务链接」无深链协议不渲染；
   「删除」按 Figma 明确不存在。归档对话框沿用 sg-dialog 形态，ground 必选其一。
5. **移动到工作区 = link + set-default**（quick-start 同一组合）：默认工作区即侧栏分组
   依据；旧关联保留不销毁。「未关联工作区」= unlink(当前默认) + set-default null。
   候选排除当前默认工作区（移回原处是无效操作）。
6. **置顶/全部是分区不是叠加**：pinned 任务进「置顶」区（跨工作区平铺 + 工作区标记），
   全部区的工作区组过滤 pinned——不重复出现。「全部」标签语义=未置顶全集。
7. **悬停换内容**：行悬停时状态点让位给真实 `updatedAt` 相对时间（formatRelativeTime，
   与全部任务页同一词汇）+ 归档钮；未读行加左侧 brand 竖条（`data-unread`），
   与 in-progress 状态点语义不混。
8. **单击已读**：unread 行单击先发 mark-read（不阻塞导航），投影刷新后如实翻回。

## Alternatives considered

- **为 pin/unread 单独开 action 动词**（如 `{action:'pin'}`）：否决——batch 已是
  per-target 语义最匹配的形状，扩 operation 枚举比新增 action 分支改动面小，
  且 ground 契约、行裁决、持久化回滚全部复用。
- **unread 用最近已读时间戳正向存储 + 打开时写**：采纳变体——读标记只在显式
  mark-read/mark-unread 时写；「打开即已读」由前端点击时补发 mark-read 实现，
  不在 main 侧隐式写（打开行为不该静默改状态，显式动词更诚实）。
- **归档任务默认 ground=completed**：否决——ground 是用户声明的归档依据，
  与 matter-admin-actions-view 的选择器同语义；侧栏用单选对话框保留选择。
- **置顶项同时保留在工作区组**：否决——重复行在树里是噪音，分区语义更干净。

## Consequences

- `/.sage/matter-admin` batch operation 六值；`MatterListItem` 新增必填
  `pinned`/`unread`（渲染端缺省解析为 false，旧 payload 兼容）。
- 新模块 `sidebar-matter-actions.ts` 承载页级写路径（page.tsx 800 行门禁内零增长）。
- `styles.ts` 798 行顶格 → sidebar-tree/sidebar-ws 规则迁入新 `styles-sidebar.ts`
  （沿用 lifecycle/overhaul 分片先例），styles.ts 现 774 行。
- 新图标 `archive`；侧栏文件 677 行。
- 「复制任务链接」「归档 5 秒撤销条」「悬停 600ms 全标题提示」未做：
  无深链协议 / 无撤销投影 / 原生 title 已有延迟提示——记入计划为 deviation 候选。
- 工作区「…」菜单补齐了有源子集：取消置顶（组内 pinned 非空时）与全部标为已读
  （组内 unread 非空时）走 `onMatterBatch` → matter-admin batch 多目标；
  「归档已完成任务」仍省略——完成态判定不在 matter 投影里，lifecycle 不能冒充。
