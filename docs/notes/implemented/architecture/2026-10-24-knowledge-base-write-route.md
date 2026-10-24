---
title: 知识库写入只加一条路由——读面早已存在，缺的是一个端口
doc_type: architecture
module: sage-shell
topic: knowledge-base-write-route
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# 知识库写入只加一条路由

对应决策：[ADR-0396](../../../adr/ADR-0396.md)。

## Problem

矩阵里 13 条 `QDR.OBS02.*` 行全部 `applicationService=blocked`、`routeRefs=[]`。
blocker 上写着「no knowledge/sites provider exists」。逐条查过之后，那句话对其中两条已经过期：

- 读面通着。`readKnowledgeBases(paths.root)` 经 `main/index.ts:1608` 的 `readout` provider
  进 `GET /.sage/state`，那条路由是 `compliant`。
- 写函数也早就写好：`writeKnowledgeBases` 是 fail-closed 的，整批先校验后落盘，
  0600 + temp+rename 原子写。

真正缺的是一件很小的事：**store 要一个数据根，而 `main/app-service.ts` 拿不到**。

查证过程（都是读数，不是推断）：

```
grep -c "paths" apps/sage-shell/src/main/app-service.ts          → 0
grep -c "readonly knowledge" apps/sage-shell/src/main/app-service.ts → 0
grep -rn "writeKnowledgeBases" apps/ --include=*.ts              → 只有测试
```

所以这不是「少一个功能」，是**少一个端口**。13 条行里真正需要新服务面的只有 1 条
（`knowledge.create.ready`），其余是记账或 UI。

## Decision

七条，见 ADR-0396。这里只记三处最容易被下一个人改回去的地方。

### read-modify-write 必须在 store 里，不能在调用方

调用方手里是**读投影**，每个条目带一个派生的 `path`。那个字段是读时才算出来的，
schema 里没有。把它写回去，下一次读会整份拒绝——一条本来无害的写会摧毁整个索引。

第二层：调用方早读一刻与晚读一刻之间，别处写进去的条目会静默丢失。这是经典的 TOCTOU，
但在本地单进程 store 里它同样成立，因为两次写可以来自两个窗口。

### 索引读不出 ≠ 索引为空

`readKnowledgeBaseRecords` 返回 `null` 时表示「文件在，但读不出」。此时追加会用一条记录
覆盖用户已有的全部。**读失败直接变成数据丢失**——与 ADR-0392 同族，只是方向相反：
那条讲读失败不得伪造事实，这条讲读失败不得据此销毁事实。

有一条否定对照钉住它：先写一条，把索引截断成坏 JSON，再创建，断言磁盘上**仍是那串坏字节**。

### receipt 不是投影

创建成功后关对话框，靠下一次 `/.sage/state` 读刷新列表。拿 receipt 当新列表画出来，
等于展示一条商店还没让任何人读回的记录。settings 的 controller 早就写明了这条纪律。

## Alternatives considered

**只记账，不加写路由。** 10 条读行确实可以靠记账推进，但 `knowledge.create.ready` 的
blocker 就是「provider 未建立」——只记账等于让它永久 pending。

**加读写两条路由。** 读面已有且 compliant，第二条读路由只是把门禁射程再放大一次，
没有任何新事实。

**让调用方传 baseId 换幂等。** 本仓没有 caller-keyed 幂等先例；先例是服务端铸 id。
传 id 会让两个窗口争同一磁盘目录，而 `writeKnowledgeBases` 的查重只能在单批内生效。

**在 route handler 里直接写 store。** 那会绕过 admission。`sage-route-authority` 的
逐路径源码契约就是为了钉住这件事——它要求每条 local-system 路径有一个专用函数断言
runner 的形状，缺函数直接红。

## Consequences

### 正面

- 打包版端到端读数：`POST` → `200 {state:'saved', baseId:'kb-96c09680-…'}`，
  随后 `/.sage/state` 读回一条，name/scope/path 全对，磁盘 0600/0700、schema 正确。
- 路由级 spec 18 条：405 / 415 / 无 provider / 未验证 caller(403) / 受污染 frame /
  parser 十种拒绝形状 / 索引读不出时原字节不动。
- Repo Wiki 的项目行第一次真的画出来。

### 代价

- 门禁射程扩一条：分母 66 → 67、local-system 5 → 6，并新增一个逐路径源码契约函数。
- `main/index.ts` 与 `app-service` options 形状各加一处。**这两处都在计划的停点条件内**，
  本次由 owner 显式授权后才动。

### 我在这一批里自己犯的三个错

记下来是因为前两个属于同一类——**提交射程比我以为的窄**：

1. **`git add apps/sage-shell/src` 漏掉 `scripts/gates/`。** 提交 `379a3721` 单独检出时
   门禁会红：源码 67 条路径，门禁仍钉 66。`git add <目录>` 是路径射程，不是「我改过的
   全部」。跨目录改动要提完核对 `git status`。已由 `572b2ef4` 补上。
2. **一个未跟踪的缓存文件被连带提交。** `graphify-out/cache/stat-index.json` 全轮都是
   未跟踪状态，被同一个 `git add apps/sage-shell/src` 扫进去。已 `git rm --cached` 并
   amend（未推送）。
3. **第一次端到端验证打到了旧产物。** 我用的是新提交**之前**构建的 DMG 安装副本，
   POST 返回非 JSON。那不是路由坏了，是产物旧了——重建后才拿到真实读数。

### 未覆盖（登记，不是完成）

同批补的读链证据见下一节；本节先记「写」这一批当时留下的缺口。

1. `repo-wiki.generated.empty` 的 `ui` 仍是 pending（13 行里唯一 `countsAsVerification=false`）。
2. `knowledge.create.ready` 的 EA 与 VA 仍 pending，所以该行 `integrated` 未变。
3. 全 13 行的 `hostIntegration` / `electronAcceptance` / `visualAcceptance` 仍 pending，
   所以这一批**没有把任何一行推到 `integrated`**。

## 同批后续：读链证据（2026-10-24 晚）

`knowledge-read-chain.spec.tsx` 把三环接起来跑：真实 `handleSageServiceRequest` 发
`GET /.sage/state` → `classifyDesktopState` → 渲染 `KnowledgePage`。六条断言。

**为什么值得单独写一条 spec。** 这三环各自早有测试，但「读面通了」与「用户看得见」是两件事，
只有链式测试能把它们分开。记账时因此有同一份证据支撑，而不是七条行各补一条。

变异验证：三环逐个断开都会转红——路由准入、`parseReadoutKnowledge`、页面渲染。
没有一次「改坏了还绿」。

**记账范围（7 行，不是 13 行）。** 逐行核过主体：

| 行 | 依据 |
|---|---|
| `knowledge.entry` / `knowledge.empty` | 列表行来自读面；空态与读失败两条短语各有断言 |
| `knowledge.create.open` / `knowledge.create.workspace` | 弹窗的工作区菜单来自同一次读 |
| `workspace-filter.open` | 菜单选项来自同一次读（筛选语义另说，见下） |
| `repo-wiki.default` / `repo-wiki.generated.empty` | 项目行来自读面；已生成空态用自己的短语 |

**未记账的 5 行，原因是它们的主体不是读。** 五个开关全是惰性的：

- `repo-wiki.list`：`layout` 只改自己的 `aria-pressed`，没有列表布局。
- `repo-wiki.setup`：项目行是纯文本，不是链接，进不去配置页。
- `repo-wiki.search.empty`：`wikiQuery` 被写进 state，但没有任何读取方——不筛行，也没有无匹配短语。
- `repo-wiki.knowledge-cards`：`section` 只改文案与禁用态，右侧配置列不变。
- `repo-wiki.knowledge-cards.wide`：`wide` 只改 `aria-pressed`，右侧配置列不隐藏。

这一条与上一批的 blocker 文案冲突：那两行写的是「data area stays the named not-wired note」，
而项目行现在真的从读面画出来了。**旧文案已作废并改写**——留着一句过期事实，比没有这句话更坏。

### 我在这一节里自己犯的错

1. **以为 `fixtureProjection` 能喂出可读状态。** 不能：`classifyDesktopState` 在
   `client.ts:442` 明确拒绝 `projectionSource !== 'live'`。改走真实 runtime 槽 + `readout`。
2. **`runProjectionRead` 只有生产装配才接。** `createUnavailableFirstService` 接受它但不自动装。
   用现成的 `withProjectionReadTestAdmission`，没有为此新开一个测试专用接缝。
3. **筛选按钮没有 `aria-label`。** 第一次按 label 查找拿到 null；它们只有文本，改用文本查找。

