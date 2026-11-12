---
title: Composer P2——斜杠说明、计数徽标与拖拽/粘贴上传的边界核查
doc_type: other
module: sage-shell
topic: desktop-composer
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# Composer P2（手感层收尾）

## Problem

Composer v2（[对齐记录](2026-11-12-composer-v2-figma-alignment.md)）落地后剩三项 P2：斜杠菜单只显示命令名与参数、看不到 20 条命令各自做什么；`资料` 入口不显示已选附件数；会话队列深度在 composer 完全不可见。另外排期内的拖拽/粘贴上传在侦察后发现无法走「现有 pick→upload 链路」，需要裁决。

## Decision

落地三项纯增量，拖拽/粘贴如实挂起并记录边界：

- **斜杠菜单显示说明**：选项改为两行结构——`composer-slash-head`（命令名 + `syntax` 派生的参数占位，如 `/margin 售价USD 成本CNY 头程CNY`）+ `composer-slash-summary`（`SLASH_COMMAND_REGISTRY[].summary`，此前字段存在但从未渲染）。分类不再逐项显示，仍保留在 `/help` 完整清单里。无参命令不渲染参数段。
- **资料徽标**：`ComposerMaterialsEntry` 新增 `badgeCount`，渲染 `.composer-entry-badge`（右上角计数，>99 显示 `99+`）。计数 = `visibleAttachments.length`（local + 投影合并、滤掉 `cancelled`/`sent` 终态）。0 或无投影不渲染——徽标只数真实在局附件。
- **队列徽标**：`Composer` 新增 `queue?: DesktopQueue` prop，`page.tsx` 透传 `session.queue`。仅 `state === 'read' && occurrences.length > 0` 时在工具行渲染 `.composer-queue-badge`（`队列 n`）。`no-session`/`unavailable` 不渲染——不可用绝不显示成「队列 0」。
- **拖拽/粘贴上传：挂起**。侦察结论：特权窗口 `SAGE_WINDOW_WEB_PREFERENCES` 为 `sandbox: true` 且无 preload（window.ts:17-24），renderer 拿不到 `webUtils.getPathForFile`，File 对象只剩字节；所有 `/.sage/` 动作路由 body 上限 `MAX_SAGE_ACTION_BYTES = 4KB`（errors.ts:3），文件字节过不了 JSON body；候选密封合同要求 main 从真实路径 `statSync`/`sealFile`（main/attachments.ts:104-114,150-199），renderer 供字节会扩大信任边界。实现需新增 protected-effect 面（preload+IPC 或分块 adopt 协议+临时文件生命周期），属新功能而非 P2 打磨，且 Figma 会话页输入区无拖拽落点设计，按「以 Figma 最终版为主 + 极度克制」暂不立项。

## Alternatives considered

- **分块 adopt 路由**（`/.sage/attachments/adopt/init|chunk` + 临时文件 + 权威矩阵新行）：可行但要动 protected-effect 面与 4KB body 上限的路由级例外，安全姿态变化需单独 ADR；收益（拖拽/粘贴）在 Figma 无对应设计。
- **preload + `webUtils.getPathForFile`**：特权窗口 webPreferences 是冻结合同（window.ts 头注释 + ADR-0178），加 preload 等于改安全边界，代价更大。
- **粘贴路径文本进草稿**：Finder 复制给的是文件 URL，且无 adopt-paths 路由，产出是无引用的空 affordance，违反诚实原则，否决。
- **徽标计数含 `sent` 终态**：否决——`sent` 已随消息发出，不是「在局」附件；`visibleAttachments` 的既有过滤即正确口径。

## Consequences

- 斜杠菜单纵向列表替代原 chip 式平铺（`.composer-slash-menu` 改 flex-column，选项自带 hover/aria-selected 态）；键盘 ↑↓/Enter 行为不变。
- 队列徽标让「执行中还有排队」在 composer 内可见，详情仍在会话尾部队列列表（可编辑/可移除，不重复造第二处事实）。
- 拖拽/粘贴进入已知缺口清单：若未来立项，先答两个问题——信任边界放开到什么程度（renderer 字节进 main）、临时文件谁负责回收。
