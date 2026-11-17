---
title: A06——知识摄入流水线：pick 文件、分块、落 FTS
doc_type: architecture
module: sage-shell
topic: knowledge-ingest
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# A06：知识摄入流水线：pick 文件、分块、落 FTS（ADR-0493 D17）

- 日期：2026-11-18
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D17
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A06

## Problem

知识库只能一条一条手工写卡片：详情页的「沉淀卡片」对话框是唯一入口，没有文件摄入，没有分块。A05 的召回索引因此只能搜到人手打进去的几行字。

票据要求：pick 文件 → hash → 复用 append 写面写入 base；按标题/段落分块（256–1024 token，10–20% 重叠）落 FTS；详情页显示导入状态与失败原因；接入 A05 检索端口。

## Decision

1. **请求形状**：`KnowledgeBaseCreateRequest` 新增 `document-import`（`baseId`、`fileName`、`text`）。渲染层只负责挑选文件并读出文本；hash、分块、写盘都在 main。
2. **分块是纯函数**：新增 `src/main/knowledge-chunk.ts`。按 markdown 段落（`\n\n`）分块；目标 600 字符、上限 1200 字符、重叠 100 字符（约 17%）。超长段落先在最后一个句末/换行处切开，没有边界才硬切在窗口末。这里没有 tokenizer，所以票据的「token」用字符保守折算——中文一个字约一个 token。
3. **一次读改写**：`appendKnowledgeEntries(root, baseId, entries)` 承载批量写入；`appendKnowledgeEntry` 变成它的单条包装。导入 N 段只重写 notebook 一次，不是 N 次。
4. **一段一条 entry**：标题 `<文件名> · <序号>`，`sourceRef` 为 `file:<sha256 前 12 位>#<序号>`。hash 由 main 从收到的字节算，不采信渲染层。`documentCount` 仍等于 notebook 条目数，与 A05 索引行数一一对应。
5. **边界**：知识库路由的请求体上限单独放宽到 2 MiB（其余路由仍是 4 KiB）；`text` ≤ 300 000 字符；`fileName` ≤ 256 字符。`document-import` 的成员集合是封闭的，多一个键即 400。
6. **UI**：知识库详情页新增「导入文件」（`accept=".md,.markdown,.txt"`，隐藏 input + 可聚焦按钮）。成功写「已导入「文件名」。条目数已更新。」并重读该库详情；失败显示 `explainRefusal` 的具名原因，并写明没有写入任何内容。
7. **接入 A05**：无需额外接线。召回索引每次按源内容摘要重建，新条目在下一次发送时自动可搜。
8. **note-append 归位**：原先 `main-collaboration-knowledge-wiring.ts` 里单独实现了一份 note-append，与 store 的 `createKnowledgeBase` 重复。现在两者都在 store：wiring 只保留 install-extension 的特殊分支。

## Alternatives considered

- **主进程原生文件对话框**：否决。要新增 IPC 面与准入，而渲染层已有读文件的能力；main 仍然掌握 hash、分块与写盘。
- **一个文件一条 entry**：否决。整篇文档会作为一条召回行注入，挤爆上下文，也让 BM25 无法定位。
- **信任渲染层传来的 hash**：否决。来源标识必须由持有字节的一侧计算。
- **embedding 分块**：否决。A05 已明确第二阶段再做向量检索；本票不引入模型调用。
- **给每条 entry 加 chunk 字段与文件级记录**：否决。当前 notebook 只有 entry 一种行，新增一层文档模型要动读模型、投影与 UI 三处，收益不足。

## Consequences

- 导入一个 md 文件后，条目数按段增长；`documentCount` 与索引条数一致。
- 标题是机械的「文件名 · 序号」；想改可走既有编辑面（若未来提供），不影响检索。
- 知识库条目仍无总量上限（A05 Note 已登记该 shortcut）；导入会加速到达那个量级。
- 知识库路由的 2 MiB 体上限是单路由放宽，其余路由不变。
- 详情页的「沉淀卡片」按钮在详情页里仍打不开对话框（对话框只在列表分支渲染）——这是既有缺口，不在本票射程。

## 验证

- `node scripts/test.mjs run test/knowledge-chunk.spec.ts test/knowledge-store.spec.ts test/knowledge-bases-routes.spec.ts test/memory-recall.spec.ts`：57 项通过。
- 全量 `node scripts/test.mjs run`：322 文件 / 3657 项通过（1 项跳过）。
- 新增断言：空文本无分块、短文档单块、段落切分不超上限、重叠前缀、超长段落按句末切、CRLF 归一；导入后 `documentCount` 等于条目数且 `sourceRef` 带 `file:`；未知 base 拒绝且不写；路由接受合法导入、拒绝多余键/空文件名/空文本/非法 baseId；导入的文档能被 A05 召回命中。
- `pnpm run build`：bundle 1 696 823 bytes。
- UI 导入控件的浏览器级断言未加：成功/失败文案由 `explainRefusal` 与既有状态行渲染，本票只测到 store 与路由两段。
