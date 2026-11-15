---
title: T7 SessionView 交互补差——思考流、版本切换视图、代码高亮、附件缩略图
doc_type: other
module: sage-shell
topic: session-view-parity
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

# T7 SessionView 交互补差（reasoning 透传 / 版本切换 / 代码高亮 / 附件缩略图）

- 对应 ADR：[ADR-0480](../../../adr/ADR-0480.md)。

## Problem

T6 对账（capability map §14）列出四个 SessionView 可见差距：内核已产
`reasoning-chunks` 但 `followLive` 只透传 `text-delta`，思考过程整条被丢；
编辑版本账本已支持保存/重发/核对，但多版本消息没有 `1/N` 切换视图；
`markdown.tsx` 无语法高亮；三条上传通路都有但 `MaterialsSection` 只渲
name/bytes/stage，图片附件无缩略图。四项都要求只改渲染与传输层，不动内核
语义与分支行为，不暴露机器路径，不可用状态保持具名。

## Decision

- **思考流独立透传**：`SessionChannel.followLive` 增加可选 `onReasoning(text,
  blockIndex)` 回调；`assistant-stream` 帧里 `chunk.chunk.type ===
  'reasoning-delta'` 走该回调，`text-delta`/旧 `data.text` 走原 `onDelta`，
  顶层 `index` 去重与 turn 复位对两路共用。SSE 帧分 `{"text":…}` 与
  `{"reasoning":…,"block":n}` 两个键；`consumeSessionStream` 按字段名分发，
  畸形帧跳过不猜。controller 把 reasoning 按 blockIndex 聚成
  `SessionStreamReasoningBlock[]`，回合结束与 `streamingText` 一起清空——
  仍是 presentation-only，durable fold 是唯一权威。UI 渲染 `ReasoningDisclosure`
  （chat-demo `ReasoningRow` 的简化版）：折叠态显示「思考过程」标签 + 首行摘要，
  展开显示全文，每个模型 block 一个独立 disclosure。
- **版本切换是纯投影视图**：`UserMessageItem` 增加 `viewPos` 本地态——0 是
  durable 原文（默认，保存后不自动跳，遵守「原消息保持不变」），k 显示账本第
  k 版。多版本时出现 ‹/› 箭头 + `原文|vK n/N` 徽标，两端禁用。重发/核对仍
  只作用于账本 activeVersion（aria-label 明示 `重发编辑版本 v{N}`），视图
  位置不改变任何效果，不引入内核分支语义。
- **语法高亮走 highlight.js core + 本地 rehype 插件**：`markdown.tsx` 仍是唯一
  渲染家；`rehype-highlight` 路径经 lowlight index 的 `all` re-export 会把
  全部 ~190 个语法包进内联 bundle（无 `sideEffects` 声明不可 tree-shake），
  撞上 desktop-bundle 5.4 MB 硬预算，故插件在 markdown.tsx 内实现：22 个
  主流语法按需 `registerLanguage`，`__emitter` 挂 HastEmitter 直接产 hast
  元素树（同 lowlight 形态，不过 HTML 字符串）；`detect` 关——无语言标记的
  fence 不会被虚构语言声明，未注册语言/坏语法降级为纯代码不抛错。
  `a`/`table`/`pre` 覆写原样保留，复制按钮仍取原始文本。token 颜色只消费
  `--sage-*` 语义变量，落在 styles-overhaul.ts 的 `md-code-block` 族。
  附带：`build-renderer.mjs` 在打包产物上把字面量 `<!--` 改写为等价的
  `\x3c!--`（字符串/正则内运行值不变），消除 hljs 语法里固有的 `<!--`
  触发内联 `<script>` 提前终止检查的问题——检查本身原样保留。
- **附件缩略图走 main 持有字节的 admitted read**：新路由
  `GET /.sage/attachments/thumbnail?itemId=`（local-system 家族），
  `attachments.thumbnail()` 重读文件并复核 pick/adopt 时封印的 sha256——
  与 upload 预检同一条规则，只放行封印版本；魔数嗅探 PNG/JPEG/GIF/WebP/
  AVIF/BMP/ICO/SVG，上限 2 MiB，拒绝项具名（`attachment-unknown`/
  `-not-image`/`-too-large`/`-source-changed`/`-unreadable`）。DTO 只含
  itemId/name/mime/base64，机器路径不出 main。renderer 客户端把
  admission 的 `attachment-thumbnail-unavailable` 映成 `unavailable`，
  store 拒绝映成 `refused(code)`，畸形响应映成 `unknown`；`MaterialThumb`
  每行懒取，`attachment-not-image` 不渲任何预览（非图片保持元数据行），
  其余拒绝/unavailable 显示具名「预览不可用」。

## Alternatives considered

- **reasoning 拼进 text 流**：把思考增量当普通 delta 发给 onDelta 成本最低，
  但会把思考混入正文 Markdown，回合末 durable fold 又没有它——同一行先出现
  后消失，违背「live 只是预览」。否决，采用分字段传输。
- **版本切换直接改 activeVersion**：在视图层改「哪个版本是 active」等于发明
  内核分支/重发新语义，超出渲染层范围。否决；视图位置与账本事实严格分离。
- **renderer 用 FileReader 读本地路径或按文件名猜 MIME**：renderer 拿不到
  机器路径（投影本就不含），按扩展名猜会把改名文件渲成假图。否决；MIME 一律
  main 侧魔数判定，digest 复核在路由层而非 UI 层。
- **缩略图走后端 attachment bytes 接口**：host 的 content-addressed store 只在
  upload 提交后才有副本；candidate 阶段的预览必须读 main 本地封印文件。local-system
  read 是现成的 device-local 准入内核，与 diagnostics export 同一模板，采用。
- **KaTeX / Mermaid 同批**：T6 判定二者另行排期，本批只做 highlight，不引入
  重型依赖。
- **rehype-highlight 直连**：维护良好的现成插件，但其 `import {common} from
  'lowlight'` 连带 `all` re-export 约 190 个语法（~1.5 MB 输入）且无
  `sideEffects` 可摇；deep import `lowlight/lib/index.js` 被 exports 图封死，
  pnpm patch 加 `sideEffects` 在本仓无先例且只能保住 common 全量。否决，
  改为在唯一渲染家内实现同形插件，只注册所需语法。

## Consequences

- 路由权威矩阵 89→90 路径、100→101 方法记录；`/.sage/attachments/thumbnail`
  登记为 GET-only local-system，`LocalSystemUnavailableCode` 新增
  `attachment-thumbnail-unavailable`；gate 期望数同步为 90 路由 / local-system 38。
- `followLive` / `consumeSessionStream` 的 reasoning 参数均为可选，旧调用方
  （无 reasoning 消费的 SSE 消费者、无 onReasoning 的 followLive 调用）行为不变。
- 新增依赖 `highlight.js@11.11.2`、`hast-util-to-text`、`unist-util-visit` 与
  dev `@types/hast`（`apps/sage-shell`），lockfile 同步；无语言 fence 与
  inline code 的视觉不变；desktop-bundle.js 现为 ~5.35 MB（预算 < 5.4 MB）。
- 测试覆盖：followLive reasoning 分路/去重/复位/静默 4 例（session-channel.spec），
  SSE reasoning 端到端 1 例（desktop-session.spec），视图折叠块 + 版本切换 3 例
  （desktop-session-view.spec），markdown 高亮 + 链接/复制回归 4 例
  （desktop-markdown.spec），store thumbnail 4 例（attachments.spec），
  MaterialsSection + 客户端分类 4 例（desktop-attachments.spec）。
- 遗留：KaTeX/Mermaid、附件放大预览、reasoning 的持久化展示（durable 记录里有
  reasoning-chunks，但渲染仍只走 live，是否回放需独立立项）。
