---
title: 附件 adopt 协议——composer 拖拽/粘贴上传的受信字节通道
doc_type: other
module: sage-shell
topic: desktop-attachments
decision_status: accepted
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# 附件 adopt 协议

## Problem

Composer P2 的拖拽/粘贴上传无法复用 `POST /.sage/attachments/pick`：特权窗口 `sandbox: true` 且无 preload，`webUtils.getPathForFile` 不可用，拖入/粘贴的 File 只剩字节；所有 `/.sage/` 动作路由 body 上限 4 KB，文件字节过不了 JSON；候选密封合同要求 main 从真实路径 `statSync`/`sealFile`。需要一条把 renderer 字节安全送进 main 附件仓的通道，且不绕过 protected-effect 准入。

## Decision

新增 `POST /.sage/attachments/adopt`，open/chunk/abort 三段式，镜像 host 侧 `attachment/upload-chunk` 的形状：

- `open {name, bytes}`：main 校验名称（非空、≤255、无 NUL）与声明大小（0 < bytes ≤ 64 MB），在 `adoptTempDir`（`<data-root>/attachments/adopt`）下建 `<adoptId>.part` 临时文件，返回 `adoptId`。
- `chunk {adoptId, seq, data, final}`：严格顺序 seq；base64 解码后追加，累计字节不得超过声明值（超限即丢会话）；`final` 校验实收 == 声明后 `sealFile`（sha256 + 字节数），产出与 pick 完全相同的 `candidate` record，`adoptedTemp: true` 标记其 path 为 main 自有临时文件。
- `abort {adoptId}`：丢弃会话并删临时文件。

生命周期与 pick 对齐：adopted candidate 走既有 `upload`/`cancel`/`snapshot`/`storedFor`/`markSent` 零改动；`cancel` 与 `markSent` 删除 adoptedTemp 文件（用户 pick 的路径永不触碰）；store 构造时清扫 adoptTempDir 全部残留（记录 run-local，残留必为上次崩溃）。

信任边界：路由归 `protected-effect`（`attachment.adopt` 操作、active-session candidate、payload 只含 `action`——文件名与字节数是数据不是 intent），走 `admitSessionCorePrecheck`/`admitSessionCoreProtectedEffect` 与 upload/cancel 同级；路由级 body 上限单独放宽到 256 KB（128 KiB raw chunk 的 base64 ~171 KiB + JSON 余量），其余动作路由仍 4 KB；权威矩阵、denominator（79→80）、trial 模板、composition 端口清单同步登记。

Renderer 侧 `adoptDesktopAttachmentBlob` 负责分块（128 KiB/块）、base64、顺序 seq 与失败时 best-effort abort；composer 在 drop/paste 时逐文件 adopt 并立即 upload（drop 本身就是附加动作，不再要求第二次点击），drag-over 仅加 `composer-drop-hover` 描边高亮。

## Alternatives considered

- **preload + IPC（webUtils.getPathForFile）**：拒绝。特权窗口的安全模型是 renderer 只经 `/.sage/` 类型化路由触达 main；加 preload 开 IPC 是在治理体系旁开无审计通道，且 `SAGE_WINDOW_WEB_PREFERENCES` 是冻结合同。
- **renderer 直接给路径**：拒绝。sandboxed renderer 拿不到真实路径，且路径即权限，不符合「renderer 字节是数据不是权威」的模型。
- **复用 upload-chunk 协议**：host 侧 `fileUploads.uploadStream` 需要 session+begin 语义，adopt 发生在会话建立之前；分两层（adopt→candidate→upload）保持了 pick 的「选择只产候选」不变量。

## Consequences

- 信任边界扩张已显式登记：renderer 字节首次进入 main 附件仓，但每一跳都有界（名称 255、单文件 64 MB、单批 8、并发 adopt 会话 8、chunk ≤128 KiB、body ≤256 KB）。
- 失败语义诚实：open/chunk 任一阶段 refused 确定性拒绝；传输中断 best-effort abort 后报 `unknown`，临时文件由下次启动清扫兜底。
- Figma 会话页无拖拽落点设计，视觉仅沿用现有卡片描边语言，无新增装饰。
- 代价：约 10 文件跨 contracts/route-skeleton/composition/main store/index/app-service/product client/composer/矩阵与测试。
