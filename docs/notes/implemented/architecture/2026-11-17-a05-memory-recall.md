---
title: A05——记忆检索与注入：本机 FTS5 索引与发送前召回
doc_type: architecture
module: sage-shell
topic: memory-recall
status: stable
created: 2026-11-17
updated: 2026-11-17
owner: self
source: human+ai
---

# A05：记忆检索与注入：本机 FTS5 索引与发送前召回（ADR-0493 D16）

- 日期：2026-11-17
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D16
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A05

## Problem

`memory-store.ts` 只提供整份读取与增删改：`items.json` 是扁平数组，没有查询接口。发送链从头到尾不读 memory。知识库条目同样只能整本读。票据 A05 要求：本地检索端口覆盖 memory 与 knowledge entries；发送前按 query 取 top-k 注入，带来源与时间；可一键关闭；命中可归因。

全仓没有 embedding / vector / rerank / BM25，也没有数据库依赖。中文没有词边界，FTS5 默认的 `unicode61` 分词器会把整段中文当一个 token，直接建索引等于不能用。

## Decision

1. **检索端口**：新增 `src/main/memory-recall.ts`。索引文件 `$SAGE_ROOT/memory/recall.sqlite`（0600，目录 0700），索引列覆盖 memory items 与知识库 notebook 条目。
   **覆盖边界**：只索引 `scope === 'user'` 的知识库。发送链没有 workspace 引用，工作区作用域的知识库在本票一律不召回——fail closed，宁可少召回也不跨工作区泄漏。
2. **零新依赖**：使用 Electron 43 自带 Node 24 的 `node:sqlite`。构建期实测 FTS5 在 Node 22.22（测试运行时）与 Electron 43 主运行时都可用，含 FTS5 虚拟表创建与 MATCH 查询。不引入 `better-sqlite3`（原生模块需按 Electron ABI 重建）。
3. **中文分词**：索引侧与查询侧都先把 CJK 连续段切成二元组、把 ASCII 切成 ≥2 字符的词，再交给 FTS5 默认分词器。`中文 -> 中文/文退/退货…`。二元组让「退货」这类两字查询也能命中。
4. **新鲜度用内容摘要**：每次召回读取 memory 与 knowledge 源内容，算 sha256；与 `recall_meta.digest` 不同才重建。不用 mtime，避免同一时间刻度的静默陈旧。索引损坏时删除重建一次，第二次仍失败才答 `unavailable`。
5. **注入点只有一个**：所有发送入口（会话发送、Playbook 步骤、卫星发送）都经 `resolveEffectiveContext`，召回行加在这里，四个调用点自动继承，不复制逻辑。
6. **注入内容**：`【记忆召回 N 条（本机索引 · 可在 设置 › 记忆 关闭）：关于我：…；运营手册：…】`。每条正文压到 160 字，避免挤占上下文。
   拼接前做两件事：把 `【】` 与换行压平，保证一条命中只占一行一个括号（否则存储里的 `】` 会提前闭合，后面的话会以用户口吻出现在提示里）；整行过 `redactOutboundSecrets`，让记忆里的密钥与手打密钥走同一道出站脱敏。
7. **归因**：命中写入 `sources` 为 `memory:<MEM-id>`（知识条目为 `ke-…`）。现有契约已经把 `sources` 与 `contextHash` 落到 `sessions/briefs.json` 的 `contextSources`，并由 `EffectiveContext` 指纹行渲染成会话可见的来源条。用户消息气泡新增「本次召回记忆 N 条」小标签。
8. **开关**：memory settings 增加 `recallEnabled`（默认开）。A05 之前写下的 settings 文件没有这个键，读取时按「开」解释，不回写、不判损坏。设置页「记忆」新增同名开关，写入走既有 `settings-update`。
9. **遗忘即删除**：索引是语料的一份明文副本。最后一条记忆被忘掉时，`recallMemory` 在返回前删除 `recall.sqlite`；关闭召回开关时，装配层同样删除该文件。索引文件不参与任何其他读路径。
10. **失败语义分两级**：settings 读不出来 → 本次静默跳过召回（设置页本来就报「本机记忆暂时读不出来」，不在每条消息里重复告警）；索引建不起来 → 注入 `【记忆召回失败：本机索引不可用…】` 并写 `memory:unavailable` 来源，不伪装成「没有相关记忆」。
11. **本票不做**：embedding / rerank 第二检索路；autoMemory 的「回合结束提候选→人工确认」闭环（属 A16 进化环）；跨工作区召回的 workspace 引用透传。

## Alternatives considered

- **`better-sqlite3`**：否决。原生模块要按 Electron ABI 重建，解锁签名链风险，违背「零新增依赖」。
- **纯 JS 倒排索引**：否决。要自己写 BM25 与持久化，代码量大于 FTS5，排序质量更差。
- **每次发送重建索引**：否决。每次写盘一次，且与召回读抢同一文件。
- **mtime 判断新鲜度**：否决。同一 mtime 刻度内的修改会被漏掉，且症状是静默的旧结果——正是仓库最忌的假绿。
- **在每个发送入口各加一次召回**：否决。四处重复，下一处新发送入口必然漏接。
- **把中文整段当一个 token**：否决。中文场景下等于检索不可用。
- **索引全部知识库（含工作区作用域）**：否决。发送链没有 workspace 引用，索引它们等于让 A 工作区的客户数据出现在 B 工作区的会话里。要召回工作区知识，先透传 workspace 引用再加白名单。

## Consequences

- 每次发送多两次文件读（memory items + 知识库 notebook）与一次 sha256；没有记忆与知识时直接返回，不建索引文件。
- `contextHash` 现在包含召回来源，同一句话在不同记忆状态下指纹不同——这是正确的：有效上下文确实变了。
- `node:sqlite` 在 Node 22 测试运行时打印一条 ExperimentalWarning；功能与断言不受影响，Electron 主运行时无该告警。
- 召回命中会出现在用户消息的上下文来源条里；不想被召回时可在设置页一键关闭。
- 知识条目正文按 160 字截断进入提示；完整正文仍在知识库里，索引与检索不受截断影响。
- `shortcut:` 内容摘要每次发送都读全部知识条目；条目总量到约 5k 时改为写时增量索引。

## 验证

- `node scripts/test.mjs run test/memory-recall.spec.ts test/memory-store.spec.ts test/memory-routes.spec.ts`：31 项通过。
- `node scripts/test.mjs run test/product-app`：58 文件 / 683 项通过。
- 召回用例覆盖：中文命中、无命中不返回全量、知识条目命中、编辑后立即可查、0600 权限、空库不建文件、损坏索引自愈、注入行含分类与关闭提示、发送链注入与关闭开关。
