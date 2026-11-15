---
title: Office 成果预览接入 officeToPdf（Wave A）
doc_type: contract
module: sage-shell
topic: office-artifact-preview
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: human+ai
---

# Office 成果预览接入 officeToPdf（Wave A）

对应决策：[ADR-0476](../../../adr/ADR-0476.md)。

## Problem

DeepSeek 能力地图 Wave A（P0 文档面）要求 artifacts 面板支持 docx/xlsx/pptx 预览与缺字体提示。`kind === 'office'` 的成果卡此前固定返回 `artifact-format-deferred`（「原格式预览尚未接通」）。同时 `apps/sage-shell/seed` 新装的 `@deepseek-ai/libreoffice-kit@0.1.3` 只完成了 CLI 冒烟，未进入任何产品路径。

## Decision

复用 pin 版本 `dsh-web-app` bundle 已激活的 `dsh-office-to-pdf` 服务（`ctx.officeToPdf`），不在 main 进程自建转换：

1. `src/protocol.ts`：`BRIDGE_ENDPOINTS` 新增 `'officeToPdf/render': 'read'`。
2. `src/host/bridge-endpoints.ts`：分发经 `resolveFileScope` 取活会话 scope，调 `office.render(scope, path, 'foreground', signal)`；`RenderedDocumentBytes.data`（Uint8Array）重排为 base64 应答 `{data, bytes, version, missingFonts}`。
3. `src/main/host-process.ts`：该端点超时对齐 `attachment/upload-commit`（120s），LibreOffice 转换不是 10s 文件读。
4. `src/main/artifact-preview.ts`：office 分支走 stat 版本校验 → `officeToPdf/render` → `{kind:'pdf'}` 载荷；`missingFonts` 随 ready 状态上抛。
5. `src/appservice/contracts.ts` + `client.ts` + `client-readout-parsers.ts` + `session-artifact-rail.tsx`：ready 态可选 `missingFonts` 一路投影到渲染端；成果卡撤下「原格式预览尚未接通」，预览页签在有缺字体时显示「缺失字体：…——预览可能与原排版有差异」。

agent 侧文件工具封装（convert/recalculate 的模型可见面）不在本次射程：上游 `dsh-skill-office` 依赖 packaged runtime 前置（`DSH_PRIMARY_RUNTIME`），Sage 组合未满足，另立迭代。

## Alternatives considered

- **main 直引 libreoffice-kit**：绕开 host 授权 scope 与有界队列/缓存；seed 依赖不等于 app 依赖，且原生二进制不宜进 Electron main 包。否决。
- **启用 `dsh-skill-office`**：其 cordis 行 gated 在 `DSH_PRIMARY_RUNTIME ?? DSH_BUNDLED_PRIMARY_RUNTIME` 与 `office-skills` assetRoot（packaged carrier 布局），开发/物化 profile 无此布局；未验证前置不启用（P-01/P-02）。否决。
- **agent 侧自写 cordis 工具插件**：需先决策插件包载体（seed `file:` 依赖 vs 物化链），属独立架构选择，推迟到插件盘点迭代一并裁决。

## Consequences

- office 成果卡「打开」从具名拒绝变为真实 PDF 预览；`artifact-format-deferred` 不再由 office 触发（binary 仍 `artifact-format-unsupported`）。
- 缺字体是引擎实测报告（`missingFonts`），非启发式；服务缺席回 `bridge-provider-unavailable` 可重试失败态，不伪造。
- `officeToPdf/render` 走 `resolveFileScope`：无活会话绑定该 workspaceRoot 时回 `bridge-file-scope-unavailable`，与 `workspaceFiles/*` 同一事实。
- 测试：`artifact-preview.spec.ts` 改写 office 用例（render 成功 → pdf 载荷 + missingFonts；binary 仍拒绝）；`desktop-session.spec.tsx` 卡面断言同步。
- 遗留：agent 文件工具面、`dsoffice recalculate` 的模型可见封装、Wave B Source 四件套均未动。
