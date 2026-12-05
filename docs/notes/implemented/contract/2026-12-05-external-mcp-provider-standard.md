---
title: 外部 MCP 接入标准的决策、实现证据与验证边界
doc_type: note
module: sage-shell
topic: external-mcp-provider-standard
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# 外部 MCP 接入标准的决策、实现证据与验证边界

- 日期：2026-12-05
- 状态：标准及后续三项最小兼容修复已获确认；修复验证见末节，外部服务实现和真实业务验收未执行。
- 决策：[ADR-0613](../../../adr/ADR-0613.md)。
- 规范：[接入标准](../../../specs/2026-12-05-external-mcp-provider-standard.md)。
- 操作：[SOP 与准入清单](../../../sop/external-mcp-provider-onboarding.md)。

## Problem

其他产品需要提供 Sage 可以直接消费的 MCP 服务。只说明协议或填写地址无法约束权限、重复退款、后台任务和敏感资料回传。为每个产品新增客户端适配器则违背最小改动目标。

首轮读取时 HEAD 为 `6a519dc3a`，工作区含未合并项。后续核对时 HEAD 为 `b25612117`，新版 MCP 文件已出现，冲突状态已由外部工作变化消除。本会话没有执行切换、合并、重置或清理。旧路径和旧功能缺口不能作为本标准的新基线。

## Decision

用户通过三轮讨论确认 Q1–Q13，并明确要求形成文档。裁决的机器可读事实保存在 ADR-0613；规范细节保存在接入标准。SOP 仅给出操作顺序、输入模板和验收方法。

复用现有连接、凭据、探测、受控重启和工具审批链。原产品保留业务系统责任。本次不改产品代码、不安装外部服务、不写真实凭据、不触发真实客户或资金操作。

## Alternatives considered

- 严格零改动：能降低短期范围，但可能迫使产品方永久回避客户端缺陷。选择先复用，再单独确认必要小修。
- 统一网关或每产品专用 Sage Adapter：增加部署、认证和治理边界，不适合当前团队接入。
- 首版同步建设浏览器 OAuth、自动安装和专用任务平台：并非当前闭环必要条件，不纳入。
- 只提供查询：不能覆盖用户明确选择的执行与长任务。
- 只做连接探测：无法证明真实写入、审批、防重和任务恢复，因此不作为业务准入。

## Consequences

服务方增加一层薄协议适配和可验证的业务合同，而不是重写业务后端。Sage 不承接外部订单、工单和质量事件主库。

本标准已经接受，但具体服务没有得到生产准入。源码、模拟服务测试、桌面实机、真实外部业务和发布是不同证据层。

## 初次标准阶段代码证据

基线为 `b25612117` 上的当时工作树，不是干净发布快照。目录中仍有其他任务的未提交修改。以下为修复前核对记录；后续三项修复及验证单列在本文末尾，不把旧缺口当当前结论。

| 事实 | 证据 |
| --- | --- |
| 配置经现有 store 保存；探测使用 `mcp/probe`；有重启标志 | [mcp.ts](../../../../apps/sage-shell/src/main/extensions/mcp.ts)：`prepareCandidate`、`saveImpl`、`probeImpl` |
| HTTP 敏感 Header 转凭据引用；参数有界校验 | [mcp-config-codec.ts](../../../../apps/sage-shell/src/main/extensions/mcp-config-codec.ts)：`normalizeHttpHeadersToRefs`、`buildMcpTransportConfig` |
| JSON 导入恢复 cwd、env、headers，但只取第一个服务 | [mcp-preset-templates.ts](../../../../apps/sage-shell/src/product/app/desktop/extensions/mcp-preset-templates.ts)：`parseMcpDraftJson` |
| V2 表单有连接测试、保存、重启确认与知识库登记开关 | [mcp-form-v2.tsx](../../../../apps/sage-shell/src/product/app/desktop/extensions/mcp-form-v2.tsx) 与 [mcp-form.tsx](../../../../apps/sage-shell/src/product/app/desktop/extensions/mcp-form.tsx) |
| 未知工具归入 write；分类依赖名称 | [mcp-tool-classifier.ts](../../../../apps/sage-shell/src/product/experts/mcp-tool-classifier.ts)：`classifyMcpToolClass` |
| 拒绝新建 connector/write 长期授权；仍兼容旧 all 与宽范围授权 | [approval-grants.ts](../../../../apps/sage-shell/src/main/authority/approval-grants.ts)：`coversMatch`、`register` |
| 配置仅允许两种传输；服务行上限为 16 | mcp.ts 的 `MAX_SERVERS` 与 mcp-config-codec.ts 的 `buildMcpTransportConfig` |
| 安装参照的 MCP 客户端为 `@deepseek-ai/dsh-mcp-client` `0.2.2-rc.5` | [seed/package.json](../../../../apps/sage-shell/seed/package.json)；同时核对本机该包 package.json 和 src |

安装包源码检查还确认：客户端未接入 OAuth authProvider；默认工具预算为 60 秒；探测默认预算为 10 秒，至多 16 页、512 个工具名；要求原生 task 执行的工具会被拒绝。`structuredContent` 保留在结果值，但默认模型文本投影取 `content`。这些是安装参照源码事实，不证明所有打包版都使用同样字节。

同一包会处理工具变更通知和连接恢复。主运行链委托 SDK 获取工具列表，其完整分页必须通过实际执行链验收，不能只引用探测器分页通过。可选 resources 支持不构成本标准的必要依赖。MCP prompts 未见接线。

## 已知限制与必要小修候选

| ID | 当前实现事实 | 当前 SOP 的处理 | 后续边界 |
| --- | --- | --- | --- |
| L01 | 初次核对发现参数拼接再拆分丢失元素边界；后续已按 D14 修复 | 修复版逐项原样编辑；旧安装版仍须核对 | 工作树验证不等于安装包已更新 |
| L02 | HTTP 敏感 Header 自动转引用；STDIO env 不会全部自动转凭据 | 本地模板不含密钥；复用原产品安全凭据或先验证引用链 | 若缺安全录入路径，提出局部修复，不增加另一套秘密存储 |
| L03 | 可识别的 `Bearer ${credential:...}` 会在部分路径丢失前缀语义 | 模板不使用混合写法；Header 凭据存完整值，引用只用单一占位符 | 若要支持更多写法，增加完整导入到实际 HTTP 请求的回归 |
| L04 | 初次核对发现旧 all 和宽 scope 可覆盖 MCP write；后续已按 D16 在所有 scope 匹配前拒绝该覆盖 | 新旧及单次 grant 都不能代答 MCP write；当前人工允许仍保留 | 只保护进入 pending 的调用；执行前直接 allow、名称误分类及服务端权限仍需独立验证 |
| L05 | 通用导入默认开启自动登记知识库 | 普通客服执行服务手工关闭 | 不为了接入强制修改知识中心或专家结构 |
| L06 | 连接 probe 是独立连接；保存后才在下次宿主启动装载 | probe、保存、重启后真实调用分别验收 | 不把探测成功当作执行连接的持续可信证明 |
| L07 | V2 探测卡片没有展示返回的 `truncated` | 与完整工具清单逐项比对；维护者核对探测响应，无法证明完整时标未验 | 可单独补显示，不允许把没有警告当作未截断 |
| L08 | 初次核对发现编辑态丢 env；后续已按 D15 保留字段存在性，并在主进程从同一服务取旧值 | 修复版省略保留、对象替换、空对象清空；界面给出模式提示，不展示旧值 | 未提供通用 env 编辑器或自动秘密迁移；旧安装版仍须重新导入完整配置或阻断编辑保存 |

L01、L04、L08 已在后续修复片处理，证据见本文末尾。其他项不在该修复片范围。L03 仍为静态核对发现，未执行桌面缺陷重现。

## Verification

### 已运行：既有 MCP 测试

2026-12-05 执行：

```sh
(cd "$(git rev-parse --show-toplevel)/apps/sage-shell" && node scripts/test.mjs run test/mcp.spec.ts test/mcp-config-codec.spec.ts test/mcp-bridge-seatbelt.spec.ts test/mcp-approval-tiers.spec.ts test/mcp-kb-e2e.spec.ts test/product-app/desktop-mcp-form-v2.spec.tsx test/product-app/desktop-mcp-form.spec.tsx)
```

原始输出关键行：

```text
Test Files  7 passed (7)
     Tests  37 passed (37)
  Duration  3.75s
exit code: 0
```

范围包含 codec、store、凭据桥、Seatbelt、分层授权、DOM 表单，以及使用模拟 HTTP/STDIO 服务的组合测试。`mcp-kb-e2e.spec.ts` 的名称不表示它操作了真实客户系统或完整桌面窗口。37 项通过也不覆盖上表全部限制。

### 文档验证

已执行一次性校验，复用仓内 `checkDocsLinkIntegrity`、`checkAdrIndex`、`checkAdrNoteLinks` 和 `checkAdrAgentRecords`，并断言模板与清单形状：

```text
PASS: links in 6 changed Markdown files; 613 ADR index entries; ADR/Note backlink and four headings
PASS: 2 single-server secret-free JSON templates; 2 fenced JSON blocks; 13 decisions; 26 unique acceptance checks
PASS: 2 templates parsed by the current renderer import function after placeholder substitution; no network or service launch
```

模板验证直接调用当前 `parseMcpDraftJson`，没有使用旧 lib 产物。它只证明导入解析，不证明保存、认证、启动或业务调用。ADR 账本生成前后另做等值断言，证明原有条目未被改写，仅新增 ADR-0613。

独立运行 ADR CLI 时，其 HEAD 基线读取返回空，因此输出了跳过历史豁免检查的提示。随后通过 `git show HEAD:docs/adr/decisions.json` 显式读取基线并传入同一个校验函数，得到 `613` 篇 ADR、`2383` 条决策、HEAD 与当前均 `121` 篇豁免的通过结果；没有把跳过当作通过。

校验器自测命令：

```sh
node --test scripts/gates/docs-links.test.mjs scripts/gates/adr-agent-records.test.mjs
```

```text
tests 31
pass 31
fail 0
skipped 0
exit code: 0
```

独立只读审查发现的两项操作说明问题已补入 SOP 和 L07/L08。对应产品代码未修改。

最终全局复验时，其他任务新增了 ADR-0614，文件数变为 614，但索引当时仍为 613 条，因此 ADR 全局索引校验失败。上文 613 条通过记录属于新增前的实测快照，不能代表最终全仓通过。本轮不修改该任务文档、不代填其索引，也不重新生成包含其未完成内容的账本。本轮 ADR-0613 与对应 Note、规范、SOP 和模板另做定向校验。

### 未运行（初次文档阶段）

- 实际 Sage 桌面窗口中的完整添加、审批和调用验收。
- 已安装 Sage.app 与当前源码的字节一致性核对。
- 客服、售后、质量事件真实产品服务和业务沙箱联调。
- 真实发送消息、退款、补发、长任务与费用验证。
- Windows/Linux 或其他机器验证。
- 全量 `pnpm run gate`、构建、发布、公网部署。

没有提供具体外部产品仓、真实 MCP 地址、测试成员或沙箱业务对象。因此初次文档阶段只完成接入标准与交付资料，不能写成某个业务 MCP 服务已接入。

## 后续三项最小修复：D14–D16

用户确认上一轮三个推荐选项后，本次实施仅涉及五个生产文件与五个测试文件。没有改 pin、依赖、协议请求字段或持久化格式。没有提交、推送或操作真实 MCP 业务。

| 项目 | 实现 | 兼容与边界 |
| --- | --- | --- |
| 参数保真 | `mcp-form-v2.tsx` 以稳定行标识编辑数组，每个字段对应一个参数；不 trim 或拆分值 | 旧 JSON/存盘数组不变；空字符串、首尾空格、引号、反斜杠、变量字面量和换行保持 |
| env 保全 | `mcp-preset-templates.ts` 与 `mcp-actions.ts` 保留省略/替换意图；mcp.ts 的 `prepareCandidate` 对同一 id/serverName/stdio 读取已有 env | 新建省略为空；明确对象替换，明确 `{}` 清空；probe/save 共用处理，旧密钥不回传；非法 map 拒绝而非清空 |
| 审批账本 | `approval-grants.ts` 在所有 scope 匹配之前拒绝 MCP write/未知工具；禁止登记任何新的 connector/write grant | 旧账本仍能读取，拦截不消费、不写盘；人工当前请求 allowed-once 保留；其他工具类别与非 MCP 保留 |

### TDD 与回归

参数/env Red 命令：

```sh
(cd "$(git rev-parse --show-toplevel)/apps/sage-shell" && node scripts/test.mjs run test/mcp.spec.ts test/product-app/desktop-mcp-form-v2.spec.tsx)
```

Red 为 `9 failed / 19 passed`，Green 为 `28 passed`。失败直接覆盖 args 拆分、空参数丢失、env 省略误清空、显式空 map 被省略、空字符串/空白值改变和畸形 env 被忽略。

审批代理在修改前后执行：

```sh
(cd "$(git rev-parse --show-toplevel)/apps/sage-shell" && node scripts/test.mjs run test/approval-grants.spec.ts test/mcp-approval-tiers.spec.ts test/approvals.spec.ts)
```

代理报告 Red 为 `31 failed / 40 passed`。主代理复跑 Green 为 `71 passed`。用例验证旧密封字节不变、各 scope/单次/长期/legacy all 不代答 write、仍通知以及人工本次批准不授予下一次写操作。

最终统一复跑：

```sh
(cd "$(git rev-parse --show-toplevel)/apps/sage-shell" && node scripts/test.mjs run test/mcp.spec.ts test/mcp-config-codec.spec.ts test/mcp-bridge-seatbelt.spec.ts test/mcp-kb-e2e.spec.ts test/knowledge-mcp-bindings.spec.ts test/product-app/desktop-mcp-form-v2.spec.tsx test/product-app/desktop-mcp-form.spec.tsx test/approval-grants.spec.ts test/mcp-approval-tiers.spec.ts test/approvals.spec.ts && pnpm run typecheck)
```

```text
Test Files  10 passed (10)
     Tests  116 passed (116)
exit code: 0
tsc --noEmit: exit code 0
```

构建命令：

```sh
(cd "$(git rev-parse --show-toplevel)/apps/sage-shell" && pnpm run build)
```

执行 `tsc && node scripts/build-renderer.mjs`，退出码 0；当次 `desktop-bundle.js` 为 `3,274,413` bytes。这是含并行任务改动的工作树构建，不是本修复独立发布物。

### 浏览器与审查

1. 启动仅监听回环地址的临时开发服务器，直接 bundle 当前真实 `McpFormV2`、输入转换与样式；probe/save 端口使用不写用户数据的测试替身。
2. 在内置浏览器实际导入包含中文空格、空参数、首尾空格和 `$HOME` 字面量的配置，点击探测及保存；读取提交结果并断言数组元素与 env 值一致。
3. 实际载入已有连接，仅修改显示名后保存；断言请求省略 env，旧参数原样保留。主进程保留及实际落盘由 store 测试覆盖，不把浏览器替身当真实宿主。
4. 首次浏览器断言把 JSON 对象键序当成值差异而失败；回读确认只是返回序列化顺序不同。改为逐键值比较后通过，参数数组仍按顺序严格比较。
5. 继续验证显式清空时，浏览器因 `NATIVE_BROWSER_VIEWPORT_UNAVAILABLE` 报错，面板 `visibilityState=hidden`。没有绕过可见性要求。显式清空已过 DOM/store 测试，浏览器该项和最终截图仍待补验。
6. 独立静态代码审查未发现阻塞项。主代理核对代理实际 diff，并复跑审批测试。

### 审批保证的准确范围

当前保证仅为：进入 pending 后，分类为 write 的 MCP 工具不能被授权账本代答。

安装的 `dsh-tools` `0.2.2-rc.5` 在 `src/pipeline.ts` 的 `prepare` 中，pre-execute waterfall 兜底为 allow，只有 ask 才调用审批服务。安装的 `dsh-base/cordis.patch.yml` 配置 approval policy ask，并不能单独证明每个 MCP 工具都产生 ask；`dsh-user-approval` 的 ask/never 决定收到审批请求之后如何处理，不是给所有工具无条件加审批。

本轮检索摘要对“所有 MCP 必经 pending”存在矛盾，不能用管理模块注释或某个默认值取代执行链证据。没有在真实 Host 中验证所有 MCP 工具、模式和 hook 组合都必经 ask。因此不承诺全路径逐次人工确认，也没有修改 Host 执行前策略。需要更强保证时，另行定位并获批该范围。

### 仍未验收

- 完整 Sage 桌面窗口中的新增、宿主重启、真实 MCP 调用与审批执行链。
- 浏览器显式清空 env 的点击验证及最终截图；等待可见 Browser 面板。
- 实际安装包、其他机器、生产业务和完整全仓门禁。

独立交付资料包是原始标准的导出快照，本修复不自动覆盖或重新打包该仓外快照。对外转交前应依据接收方实际 Sage 构建更新兼容说明。
