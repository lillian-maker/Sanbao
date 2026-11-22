---
title: Wave 3 扩展市场一站连接、跨境确定性算子与产物预检、内容审核一键改写及成果五类资产库记录
doc_type: architecture
module: sage-shell
topic: wave3-market-auth-operators-review-deliverables
status: stable
created: 2026-11-22
updated: 2026-11-22
owner: self
source: human+ai
---

# Wave 3 扩展市场一站连接、跨境确定性算子与产物预检、内容审核一键改写及成果五类资产库

- 日期：2026-11-22
- 对应 ADR：[ADR-0521](../../../adr/ADR-0521.md)
- 关联规格与票据：[架构规格](../../../specs/2026-11-22-agent-architecture-uiux-baseline-upgrade-spec.md)、[执行票据 A21/F06/A22/F03/F07](../../../plans/2026-11-22-agent-architecture-uiux-execution-tickets.md)

## Problem

在完成宿主加固（Wave 1）与主稿壳层/知识召回闭环（Wave 2）后，工具扩展、产物校验与交付验收链路仍存在五处核心断点：

1. **连接器安装与认证割裂，专家共享无差别工具面且审批无风险摘要（A21）**：在市场点击 GitHub 连接器「获取」后仍需跳去「添加自定义 MCP」同名重填请求头；53 位专家缺少按职责最小权限声明的工具边界；会话审批卡只展示裸 `toolName`，看不见风险等级与动作范围。
2. **市场技能载荷稀疏（1/12），Context7 无安装载荷（F06）**：`market-catalog.ts` 中 12 个精选/最新技能仅「深入研究」携带 `SKILL.md` 载荷，其余 11 个及 `Context7` 连接器均无法安装。
3. **跨境财务算子仅驻留前端，交付产物缺编码与结构预检（A22）**：毛利、材积重、1688 起订量与站点违禁词核查缺少主进程确定性算子服务；工作区产物直接上屏，空文件、UTF-8 乱码、CSV 列数错位或未闭合代码块无法提前预警。
4. **内容审核卡缺帧 23「应用全部改写 → 生成 → 核对 → 单条撤销」闭环（F03）**：`review-reports-section.tsx` 只能逐条改状态字面量，不能合成改写后版本并对照修订或单条回退。
5. **侧栏「成果」页缺帧 54–56 五类资产库与无损版本恢复（F07）**：`artifact-versions.ts` 仅保留单一当前版本，不支持历史快照逐行对比，也不支持「恢复到 v1 非破坏性铸造 v3」。

## Decision

1. **A21 角色级最小工具策略、审批风险摘要与帧 46 一站式凭据绑定**：新增 `expert-tool-policy.ts`，按只读顾问、跨境核算、内容生成、全栈工程四档为专家注入最小权限工具指令，并提供 `summarizeApprovalRisk` 在 `ApprovalPendingCard` 标注高/中/低风险徽标与目标摘要；`extensions-market.tsx` 详情页内联密码框，一步将 Bearer 访问密钥写入 `0600` MCP 配置并立即清空内存输入。
2. **F06 补齐 12 项精选技能与 Context7 受控载荷**：`market-catalog.ts` 为全部 12 项精选技能补齐合法 `SKILL.md` 载荷，为 `Context7` 补齐 `streamable-http` MCP 载荷，同时保留显式「即将开放」无载荷项继续锚定 `ADR-0517 D5` 诚实负控。
3. **A22 主进程确定性跨境算子与产物预检探针**：新增 `commerce-operator-service.ts`（分位精度核算净利/ROAS、材积重、1688 到仓价与美欧日合规违禁词）并接入 `commerce-session-bridge.ts`；新增 `artifact-preflight.ts` 在 `artifacts.ts` 观测确认阶段同步检测空文件、无效 UTF-8、CSV 列错位、JSON 语法错误与未闭合 Markdown 围栏，透传 `preflight` 徽标。
4. **F03 帧 23 内容审核四态改写闭环**：`/.sage/reviews` 扩展 `report-apply-all` 与 `finding-revert`（同步更新 `route-authority-matrix.json` 与 `sage-route-authority.mjs`）；`review-store.ts` 自动合成 `rewrittenText`，`ReviewReportsSection` 完整呈现「应用全部改写 → 正在生成改写版本… → 改写版本已生成 → 改写版本核对（`<del>`/`<ins>` 对照修订与单条撤销）」。
5. **F07 帧 54–56 五类成果资产库与非破坏性版本恢复**：`artifacts.ts` 保存最多 16 个历史文本快照并提供 `restoreVersion`（从 `v1` 恢复时原子写回文件并铸造新版本 `v3`，保留 `v1`/`v2` 完整可查）；`artifact-versions.ts` 支持多版本列表与逐行差异对比；新增 `deliverables-asset-library.tsx`（`全部 / 报告 / 表格 / 简报 / 其他` 五分类 + 搜索 + 来源任务追溯 + 预检徽标 + 内联版本恢复）嵌入 `成果` 页。

## Alternatives considered

- **「恢复到 v1」直接覆盖删除 v2 历史记录**：否决。违反主稿帧 56（`682:2`）非破坏性恢复规范及审计可追溯原则；铸造 `v3` 让用户随时仍能对比或切回 `v2`。
- **将全部未来规划条目一并伪造空壳 `SKILL.md` 载荷**：否决。保留显式无载荷条目不渲染详情与获取钮，继续由单测强制守护「无载荷不装假按钮」契约。
- **为产物版本恢复新增第 92 条顶层路由**：否决。复用既有本地写准入端口 `/.sage/knowledge/bases` 的 `artifact-restore-version` 分支，保持 91 条路由权威分母稳定。

## Consequences

- 正面：连接器实现详情页内一步绑密钥保存；跨境金额计算与产物格式质量由主进程确定性守门；审核改写与成果多版本无损恢复形成完整闭环。
- 边界：`main/index.ts` 保持 1667 行（`< 1680`），`page.tsx` 保持 797 行（`< 800`），`desktop/` 全目录零超限文件。
