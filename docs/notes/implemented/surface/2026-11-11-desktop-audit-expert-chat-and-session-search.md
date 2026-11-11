---
title: 桌面审计：与专家对话开新事项；search.query 无事项时走 session-scoped 准入
doc_type: architecture
module: sage-shell
topic: desktop-audit-expert-chat-session-search
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# 桌面审计：与专家对话开新事项；search.query 无事项时走 session-scoped 准入

- 对应 ADR：[ADR-0456](../../../adr/ADR-0456.md)；前序 [ADR-0455](../../../adr/ADR-0455.md)。
- 用户 2026-11-11 两项裁决均选 A：F-013「与 X 对话」新开事项/会话；F-021 无活动事项时允许搜索（session-scoped）。

## Problem

1. F-013（P2）：专家目录卡与资料页的「与 X 对话」把用户带到「新任务」页，但 `onStartChat` 显式 `setComposeNew(false)`，任务面渲染的是**当前活动事项的会话**——含既往失败回合。用户要的是与该专家新开对话，不是落进别人的会话。
2. F-021 遗留（P2）：全新启动、无活动事项时搜索页只能显示类型化拒绝（ADR-0455 已把内部码修成 `projection-read-unavailable`）。根因是 `search.query` 与所有读取一样走 matter-bound 准入链：`resolveInitialContext` 需要 `snapshot.sessionRef/matterId`，无事项时必然 `unavailable`。但搜索的两个数据源都不绑定事项——事项命中来自本地 converted drafts（全量），会话命中走 base 的 `session/search`（visible-only 语料）——matter 链对它只能拒绝。
3. F-011（P2）：审计视觉清单报「新建专家卡底部 chip 行被容器裁切」。截图名解析后实为**专家目录卡**（天時 CEO 卡），非向导页。
4. F-015（P2）：受控断网两次尝试——首轮 Wi-Fi 被恢复（回合正常完成「ok」），次轮确认 `deepseek_http=000` 真断网但用户指示「不要再断网」中止。离线失败文案无法与凭据缺失区分，保持待确认。

## Decision

1. F-013：`page.tsx` `onStartChat` 由 `setComposeNew(false)` 改 `setComposeNew(true)`。任务面渲染 HomeContent（新任务表面），草稿已含专家交办 prompt；发送走 ADR-0449 quick-start 链 `prepareQuickStart → confirm → startQuickMatter`，新建事项与会话。专家技能 chip 的 `selectDesktopInput` 是「下一次发送携带」的本地选择，不绑定事项，保持原样。
2. F-021：`createProjectionReadRunner` 把 `search.query` 与 `state.read` 并列：仅当 `activeMatterContext.snapshot() === null` 时走 `admitDeviceAggregateRead`（caller + 登录身份会话 + 就绪未污染 frame，读后复验）。有活动事项时仍走完整 matter 链（read-policy + fresh scope + candidate + freshness），不放宽。
3. F-011：不改码，标「不成立（测量误报）」。真机几何：天時卡 traits 组 bounds y763–789、对话按钮 y807–847、卡片 `min-height:316px` flex 列无 `overflow:hidden`（styles.ts:355,367–370），chip 行完整在卡内。同 F-010/F-017 的截图分区测量误报族。
4. 其余「填入会话草稿」类控件（知识库 `onUseKnowledgeBase`、协作 `onCarryToSession`、自动化 `onRunAutomation`、专家交付工作流 `onStartDeliverableWorkflow`）保持 `setComposeNew(false)`：其文案明示「带入**会话**」，语义本就是当前事项。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| F-013 改用 `navigate('新任务')` | 否 | navigate 额外复位 settingsInitialPane 并置 notice；与同级 handler 的 `setComposeNew+setPage` 直写一致，diff 最小 |
| F-013 让专家对话直接创建事项（跳过 quick-start 确认卡） | 否 | 事项创建必须经 draft/convert 链与用户确认（ADR-0449 D2/D5）；composeNew 复用同一入口，不新增写路径 |
| F-021 search.query 永远走 session-scoped | 否 | 有事项时完整链的 read-policy 决策仍是纵深防御；只在无事项这一它必然失败的分支放行 |
| F-021 在 UI 层把 unavailable 翻成「请先打开事项」 | 否 | 用户已裁决允许无事项搜索；且文案不能替代准入事实 |
| F-011 改 CSS 防裁切 | 否 | 几何证据显示无裁切机制；为不存在的缺陷改样式是投机修改 |

## Consequences

- 单测：`desktop-page.spec.tsx` 新增「与 天時 对话 → 新任务页 HomeContent + 草稿含专家 prompt + 会话转录不再渲染」用例；`projection-read-production.spec.ts` 新增「inactive 时 search.query session-scoped 读、scope=null」用例。`test/product-app` + `projection-read-production` 相关 spec 全绿。
- 准入边界变化：`search.query` 成为第二个 session-scoped 操作（首个是 `state.read`，ADR-0324）。`admitDeviceAggregateRead` 的文档注释已同步；其余操作不受影响（`session.history.list` 等仍在 inactive 时 initial-context 拒绝，有测试钉住）。
- 搜索数据可见性：无事项时本地全量 matter drafts 命中与 base visible-only 会话命中可返回——与 `state.read` 已暴露的名册同级，身份会话 + frame 复验仍在。
- `audit-check`：PASS；issues 21（待确认仅剩 F-015）。

## 复验读数

- 打包链：`pnpm --dir apps/sage-shell build → produce-inputs --replace → assemble --replace → sign-local --execute → dmg --execute --replace`；DMG `Sage-0.1.1-internal-arm64.dmg` 已覆盖安装 `/Applications/Sage.app`（0.1.1）。签名授权两次由用户当场批准；此前两次 180 s 超时各留一条「Sage Local Code Signing」用户信任项（指纹 `29D7A202…`），已按 export→PlistBuddy 删 trustList 项→import 清除，系统侧 trustList 现为 0 条。
- 门禁插曲：`sage-route-authority` 把 device aggregation read 钉在 `state.read` 单操作；F-021 放行 `search.query` 属登记事实漂移，已同步 `scripts/gates/sage-route-authority.mjs`（钉两行守卫原文 + 注释 + note）与 `sage-route-authority.test.mjs`（relaxedGuard/thirdOperation/duplicatedSite 三类反例），`pnpm run gate` 59/59。
- F-013（dmg 真机）：全部任务无「打开事项」按钮（名册形态不同），直接在当前事项会话态下 专家→「与 天時 对话」→ 落「新任务」表面（晚上好/继续已有事项/试试这些），无会话转录；已选专家 chip「天時 · 首席执行官 CEO」+「移除专家 天時」；任务输入框含交办 prompt「请以『首席执行官 CEO（天時）』的岗位职责协助我…」；状态行「已选择专家…交办目标已填入草稿」「发送后会先生成开工确认卡」。发送任务 → 开工确认卡 → 开始执行 → 「任务脉络」会话，prompt 已发出（`shots/f013-*.png`，快照 s36gd7sim57hv4 / f013-executing）。
- F-021（dmg 真机）：全新启动无活动事项 → 搜索「差评」→ 事项命中 2 条真实结果（可读标题 + 「命中字段：目标」），`search-result-unrecognised` 与 `projection-read-unavailable` 均不出现；会话段独立降级「会话搜索失败（bridge-provider-failed）」（`shots/f021-search-nomatter.png`，快照 s37xdyun13ixg3）。会话段 code 直出属 F-003 族，记为新发现 F-022（P3，待排期）。
- F-011：真机几何复核不成立（测量误报），台账已标「不成立」并保留依据。
- F-015：保持待确认——两次受控断网尝试后用户指示不再断网，离线失败文案无法与凭据缺失区分，无非断网验证路径。
- 单测：`test/product-app` 相关 spec 全绿（F-013 新用例 + session-scoped search 用例）；`pnpm run gate`（quick）59/59。
- `audit-check`：PASS；issues 22（P1 4 全部已修复复验；P2 15；P3 3；待确认 1 = F-015）。
