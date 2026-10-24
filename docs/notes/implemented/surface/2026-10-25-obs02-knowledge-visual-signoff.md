---
title: OBS02 知识中心三行视觉验收签字（owner，2026-10-25）
doc_type: workflow
module: sage-shell
topic: obs02-knowledge-visual-signoff
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human
---

# OBS02 知识中心三行视觉验收签字

- 证据包：[OBS02 知识中心三条行 EA+VA 证据包](2026-10-25-obs02-knowledge-visual-evidence.md)
- host 裁定：[OBS02 三条知识行 hostIntegration N/A 裁定](../architecture/2026-10-25-obs02-host-integration-ruling.md)
- 裁决依据：[ADR-0379](../../../adr/ADR-0379.md) D3（visualAcceptance 由 owner 逐行签字）

## Decision

**owner 于 2026-10-25 签字通过，覆盖 3 条 OBS02 知识中心行。**

owner 已阅读证据包的读数与边界，并接受以下限制：

1. 读数来自 dev 实例，不是打包版；截图 `@1x`（当前显示器 dpr=1）。
2. 创建知识库弹窗没有 Escape 关闭，也没有取消后的显式焦点返回；取消与关闭按钮可用。
   本签字接受该键盘/焦点缺口，不要求先修。
3. 重启后 signed-out 是 token vault 的内存语义；页面显示
   `知识库服务未接通（knowledge-store-unavailable）`，不是空态。重启前 `暂无知识库` 是
   本行的正常态读数。
4. 9 条工作区依赖行不在签字范围。dev 的
   `POST /.sage/workspace/adopt → workspace-authority-unavailable`，workspace store 为空。
5. 可访问性未做「缺 `aria-label` 假控件」的阴性对照。

## 签字范围

- `QDR.OBS02.knowledge.entry`
- `QDR.OBS02.knowledge.empty`
- `QDR.OBS02.knowledge.create.open`

## 后果

矩阵中上列 3 行的 `hostIntegration` 置 `not-applicable`（逐行理由见 host 裁定），
`electronAcceptance` 与 `visualAcceptance` 置 `verified`，`integrationStatus` 置
`integrated`。summary 由 `deriveSummary()` 重算。

其余 9 条 OBS02 行保持 pending，不继承本签字。
