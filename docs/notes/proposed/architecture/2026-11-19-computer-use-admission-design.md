---
title: A15 Computer Use 准入设计记录——动作白名单、逐步批准、截图证据与审计
doc_type: architecture
module: sage-shell
topic: computer-use-admission-design
status: draft
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A15 Computer Use 准入设计（ADR-0500）

- 日期：2026-11-19
- 状态：proposed（设计先行，未实现）
- 决策记录：[ADR-0500](../../../adr/ADR-0500.md)
- 来源：A15 票据（`docs/plans/agent-modules.json`），用户指令「做 A15」

## Problem

A15 要求先出「动作白名单、逐步批准、截图证据与审计」的设计，再实现。检索确认三组事实：

1. 本版没有任何可执行 Computer Use 面；上游参照系有完整实现（Swift helper 真执行 CGEvent/AX/截屏），但无随货 profile 挂载、Sage seed 未安装。
2. 产品边界已钉死本版不做：用户手册「不做清单」第 6 条、Figma 最终版无帧、矩阵行 design/not-applicable；Sage 唯一自有面是设置叶「电脑操控」（只读、未接线）。
3. 准入与证据的机器已存在：ACTION_AUTHORITY_TABLE 五维条目、approval relay（决策词 allowed-once/rejected、撤回 cancelled）、approval-grants（connector scope 可映射 cua）、A12 的 toolAudit 折叠、attachment-local 内容寻址截图。缺的是把它们串成一份契约。

## Decision

1. **封闭动作白名单**：只承认 upstream `cua` 的 19 个 method，分观察组（8）与输入组（10）；`launchApp`/`activate` 不在 Sage 白名单；未列出的 method 默认拒绝。
2. **每个输入动作一次批准**：观察组不逐次询问；输入组每次调用经 approval relay。等待无参数预览，因此 reason 必须携带动作摘要；standing grant 只允许 connector scope（cua）且默认 allowed-once。
3. **可中止但不可回滚**：撤回=cancelled；已送达输入不可撤销；拒绝后台投递后不得前台重试。
4. **截图证据窗口级、内容寻址**：provider 产出 image attachment，字节在 attachment-local（0600、≤4 MiB、2048²），日志只存引用；不新建 store；禁全屏捕获与 renderer getDisplayMedia。
5. **审计复用 A12**：动作、审批结论、失败文本、证据引用都在 A12 审计行；不建第二本账。
6. **实现前置条件单列且未授权**：实验包接入、TCC 两项权限、每轮人工授权、helper 签名、图像输入路由、新 actionScope 的 revision 登记。
7. **本版边界**：不新增 UI/设置项/技能条目/host 依赖；设置叶保持未接线。

## Alternatives considered

- **直接实现（挂载 provider + 麦克风式接线）**：票据只授权设计；且需要打包权限面、TCC 人工验收与实验包偏离裁决，均未授权。
- **新截图 store**：截图已由 provider 写入 attachment-local 并带 callId，新建仓库是第二事实家。
- **用 artifacts/attachments 名册当证据**：前者只由工具写入 clue 产生、无 callId；后者是内存态名册，重启即失。
- **新审计或审批账本**：A12 与 approval relay 已是唯一家；复制即 P-07。
- **把请求参数塞进审批卡**：relay 等待事实只有 toolName/callId/reason，无参数——声称能展示参数是假能力；替代是把摘要写进 reason。
- **deny-list（黑名单）**：上游新增 method 会自动获得能力；必须 allow-list。

## Consequences

- 本记录不产生用户可见变化；设置叶继续显示「未接线」。
- 实现被授权时的完整清单：表条目 + actionPolicies、seed 依赖与 provider 挂载、ask 钩子、A12 evidence 字段、打包权限与 helper 签名、真机 TCC 验收（人工）。
- 若实现偏离 Figma 最终版，需要用户显式裁决并按 ADR-0448/0474 先改设计权威。
- 风险：上游 experimental 包的 tarball 是否携带 arm64 helper、打包后 TCC 行为，均未核验，实现前需实测。
