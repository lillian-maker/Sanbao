---
title: Figma 记忆域收口——memory/items+settings 双 store、/.sage/memory 路由、设置记忆 pane、S070 屏
doc_type: architecture
module: sage-shell
topic: figma-memory-domain
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Figma 记忆域收口——memory/items+settings 双 store、/.sage/memory 路由、设置记忆 pane、S070 屏

- 对应 ADR：[ADR-0458](../../../adr/ADR-0458.md)；前序 [ADR-0457](../../../adr/ADR-0457.md)。
- 用户批准：`questions.md` Q-M3（记忆=会话记录管理，参照 Nowledge Mem.app）与 `backend-plan.md` 记忆域方案（items.json+settings.json+路由+settings-leaves 接线），approval.json 2026-11-10 批准。
- 锁定版本：`2418744910092471861`（`.scratch/figma-sync/version-lock.json`）。

## Problem

1. Figma S070「设置 · 记忆」要求个人记忆管理：自动记忆开关、提炼模型、按「关于我/近期项目/经验教训」分组的记忆条目、逐条修改/忘掉。
2. `settings-leaves.ts` 的 `memory` 叶是 `provider-not-wired` 占位，无任何持久化数据源；对话侧「记住/忘掉」也没有落点。
3. 记忆是个人隐私数据：必须 device-local、可整体遗忘（忘掉=物理删除），不能进任何共享或企业同步面。

## Decision

1. **存储**：`$SAGE_ROOT/memory/items.json` + `memory/settings.json`，0600 原子写、损坏文件改名隔离、`MEM-` id 铸造；settings 默认 `{autoMemory:true, distillModel:'sage-standard'}`。分组是条目字段 `category`（about-me/recent-projects/lessons），不是独立文件。
2. **路由**：单路由 `GET/POST /.sage/memory`，POST body `action` 四种：`item-create`/`item-update`/`item-remove`/`settings-update`；走 `admitLocalSystemRead/Write` 内核（caller→frame→写→新鲜度复查），identity-route-gate 豁免（device-local）；无 provider 时 composition 回落 `memory-store-unavailable`；route-authority 矩阵 78→79 路径。
3. **settings-leaves 接线**：memory 叶从占位改为读 `readMemoryStore` 的真实 facts——store 可用时叶状态为 read-backed，不可用时如实 unavailable，不再声称 provider-not-wired。
4. **S070 pane**：`settings-memory-pane.tsx` 挂载 GET 渲染三分组条目（来源 label+相对日期），修改走行内编辑、忘掉走 `item-remove`、自动记忆开关与提炼模型走 `settings-update`；所有写后重读路由，写回执不冒充列表数据；unavailable 时显示路由 code，不估算不造数。
5. **渲染端契约唯一家**：`memory-directory.ts` 归一化 wire 为 `MemoryReadResult` 判别联合（read/unavailable），pane 不接触裸 HTTP 形状。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 记忆并入 settings-leaves 单文件 | 否 | 条目是增长型集合（可增删改），叶是静态 facts 形状；分开后 items 可按条目操作，settings 只承载两个开关字段 |
| 记忆条目进知识库/工作区 store | 否 | 个人记忆与工作区知识语义不同：前者跨任务沉淀且可被「忘掉」物理删除，后者是用户显式管理的资料库 |
| 路由拆 GET/POST 两路径或按动作拆路径 | 否 | 沿用 experts/teams 单路径+action 分派的既有约定，authority 矩阵只增 1 条记录 |
| pane 内直接 fetch 并自解析 | 否 | 与 expert-directory.ts 同规：wire 归一化集中一处，pane 只消费判别联合 |
| 提炼模型做成下拉枚举 | 否 | Figma 为可编辑文本+保存；`distillModel` 是自由字符串（≤60 字符），pane 提供「Sage 标准」显示标签但允许自定义值 |

## Consequences

- 新增 `memory-store.ts`（main store）、`memory-directory.ts`+`settings-memory-pane.tsx`（渲染端）、`/.sage/memory` 路由族；authority 矩阵 78→79、local-system 记录 17→18；settings 导航 17→18 项。
- 测试：memory-store + memory-routes + desktop-memory-pane 新增 3 文件；settings-leaves/entries/r17 用例更新；6 文件 57 例全绿，product-app 全量 576+ 例通过。
- 证据：`evidence/S070.json` 四键齐全；preview 实测 POST 落 4 条 MEM- 记录→UI 开关两次写回→UI「忘掉」删 MEM-2A13AA3A→重读 3 条，截图与 DOM 一致。
- 遗留：「记住/忘掉」对话指令到 store 的写入方（distill pipeline）未接——当前条目由 API/设置页产生；企业可见性文案已写明「个人记忆只有本人可见」，企业策略面待企业域批次。
