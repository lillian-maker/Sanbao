---
title: Figma 审核域收口——matters/review-reports+findings 双 store、/.sage/reviews 路由、S023 会话审核卡
doc_type: architecture
module: sage-shell
topic: figma-review-domain
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Figma 审核域收口——matters/review-reports+findings 双 store、/.sage/reviews 路由、S023 会话审核卡

- 对应 ADR：[ADR-0473](../../../adr/ADR-0473.md)；前序 [ADR-0472](../../../adr/ADR-0472.md)。
- 用户批准：`questions.md` Q-A6 调研结论（审核=任务内多专家并行审核的结构化结果卡）与 `backend-plan.md` 审核域方案，approval.json 批准；「应用改写」走既有 artifact-recorded 流、不在设备路由伪造版本。
- 锁定版本：`2418744910092471861`（`.scratch/figma-sync/version-lock.json`）。

## Problem

1. Figma S023「内容审核结果卡」是任务内多专家并行审核的结构化结果：主责/协作/复核专家名单、逐条 finding（类别/严重度/原文/改写建议/依据）、进度与「应用改写/忽略」动作。它不是内容安全审核，也不是独立页面——`screens.csv` 将其映射到「新任务 → session-view」。
2. 审核结果需要持久化且可审计：报告与 finding 是不同生命周期实体（报告是一次审核的封装，finding 是可独立流转的决定项）。
3. 「应用改写」若直接改 artifact 会绕过 matter attempt 与 artifact 版本权威链；设备路由不能凭空铸造新版本。

## Decision

1. **存储**：`$SAGE_ROOT/matters/review-reports.json` + `matters/review-findings.json`，0600 原子写、损坏隔离；`RPT-`/`FND-` id 铸造；report 携带 matterId/artifactId/verdict/expertIds，finding 携带 reportId/category/severity/quote/suggestion/basis 与状态机字段。
2. **状态机**：finding `pending → applied | dismissed` 单向、终态拒绝重复流转与字段修改；`finding-apply`/`finding-dismiss` 只记录决定与时间戳，不产生 artifact。
3. **路由**：单路由 `GET/POST /.sage/reviews`，POST 按 `action` 分派 report-create/finding-create/finding-update/finding-apply/finding-dismiss；走 `admitLocalSystemRead/Write` 内核；identity-route-gate 豁免；无 provider 回落 `review-store-unavailable`；authority 矩阵 79→80 路径。
4. **S023 卡**：`review-reports-section.tsx` 挂载在 `session-view.tsx` 消息流内（DeliveryAcceptanceCard 之后、SideChatsSection 附近），只在 `matterRef` 存在时渲染并按 `report.matterId === matterRef` 过滤——未绑定会话不渲染，避免串数据。专家 id 经 `EXPERT_REGISTRY` 解析显示名。
5. **读走状态投影**：报告/发现不经独立 GET——`SageServiceState.reviews`（`ReviewStatus`）随 `/.sage/state` 轮询下发，composition 默认回落 `review-store-unavailable`，client.ts `parseReviews` 收窄为 `DesktopReviews`，经 `DesktopSessionView` props 传入卡片。独立 `/.sage/reviews` GET 保留给路由本身与调试，不再是渲染端读路径。
6. **写后重读**：卡片写操作 POST `/.sage/reviews` 成功后调 `onChanged` → `refreshNow()` 让状态轮询立即重取投影；写回执不冒充列表数据；unavailable 显示 code。
7. **应用改写边界**：finding-apply 记录决定后，真正的改写产物必须由编排层经既有 `recordArtifact`/artifact-recorded 流在活跃 running attempt 下产生；本域不实现该触发，避免在设备路由伪造 artifact 版本。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 审核结果存为 artifact 新版本 | 否 | 报告/发现是过程数据不是交付物；artifact 版本链有 attempt 前置条件，审核卡生命周期更短 |
| 单文件存报告+findings | 否 | finding 有独立状态机与高频更新；分文件让报告封装稳定、finding 可增量流转，损坏隔离粒度更细 |
| S023 做成独立页面/路由 | 否 | screens.csv 映射到 session-view；Figma 它是会话内卡片，独立页会多一条无设计依据的导航 |
| finding-apply 直接生成改写 artifact | 否 | 绕过 matter attempt 与 recordArtifact 权威链；批准方案明确改写归编排层 |
| 卡片独立 GET/定时轮询 | 否 | 审核数据并入既有 `/.sage/state` 投影（与 matterList/sideChats 同槽位），不新增 fetch 生命周期；写后经 refreshNow 触发一次即时重取 |

## Consequences

- 新增 `review-store.ts`（main 双 store）、`review-directory.ts`+`review-reports-section.tsx`（渲染端）、`/.sage/reviews` 路由族；authority 矩阵 79→80、local-system 记录 20→22。
- 测试：review-store 9 + review-routes 7 + desktop-review-reports 7 = 23 例全绿；desktop-session 生命周期回归修复后 product-app 545 例全绿；route-authority 73/73；theme-tokens 9/9。
- 证据：`evidence/S023.json` 四键齐全；preview（SAGE_TRIAL_MODE=1）实测 draft 链建 matter→workspace/adopt+matter/link+context/select 绑定会话→POST 报告/发现→`.review-section` 经状态投影渲染→UI「应用改写」「忽略」→状态重读 persisted（appliedAt/dismissedAt 落盘）。
- 遗留：「应用改写」的编排触发未接——finding 只记录 applied 决定；真实改写需运行中的 matter attempt 与 artifact-recorded 流，属编排域后续工作。审核报告当前由 API/编排写入方产生，UI 不提供手工创建入口（与 Figma 一致：审核由技能/收件/巡检触发）。
