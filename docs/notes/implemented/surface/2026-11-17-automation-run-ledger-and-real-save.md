# 自动化运行记录深化与真实创建闭环（ADR-0491 D15）

- 日期：2026-11-17
- 状态：已实现
- 决策记录：[ADR-0491](../../../adr/ADR-0491.md) D15
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 纵深面「自动化运行记录页」

## Problem

自动化页有三层断裂：

1. **运行台账是平铺列表**：`endedAt` 字段闲置（算不出耗时）、无分组、无筛选、无统计；500 条上限的真实账本在 UI 上不可读。
2. **创建闭环是假的**：`writeDesktopAutomation` 与 main 端 `automation-store` 都支持 `save`，但渲染层从不调用——用户「新建自动化 → 存为本机草稿」产出的是模块级内存变量 `cachedLocalAutomations`（刷新即丢），与调度器是两套平行宇宙。
3. **表单合同不匹配**：表单收集「每天 09:00 + 时区 + 任务内容/上下文/工作区/模型/到期/授权」，而真实 `AutomationDefinition` 只有 `{manual | minutes}` + `playbookRef` + `enabled` + 可选 `executor`——cron 式每日调度与自由任务文本在合同里根本没有位置，字段要么静默丢弃要么造假。
4. **范围筛选是第二存储语义**：「全部/本地/云端」筛选只作用于草稿列表，云端恒空；真实定义不带来源标签，筛选器只会说谎。

## Decision

1. **运行台账**（`automation-runs-panel.tsx`）：
   - 按本地日分组（今天/昨天/M月D日，组内保持投影倒序）；
   - 行内 `startedAt→endedAt` 实算耗时，`running` 显示「进行中」，无 `endedAt` 不渲染；
   - 顶部全量真实计数：`共 N 次运行 · 成功 a · 失败 b · 跳过 c · 运行中 d`；
   - 结果 chips（全部/成功/失败/跳过/运行中）+ 定义下拉（仅 ≥2 个定义有记录时出现）；
   - 筛选为空给「没有符合当前筛选」+ 清空筛选；零记录给下一步指引。
2. **创建闭环**（`automation-form.tsx` 重写）：表单收敛为名称 + 运行内容 Playbook（下拉，必选）+ 调度方式（手动触发/按间隔 N 分钟，1–10080）+ 开启调度开关。保存走既有 `writeDesktopAutomation({operation:'save'})` → `POST /.sage/automation`；回执 `saved` 才关闭并触发 `onAutomationChanged` 刷新，`refused`/`unavailable` 如实提示。Playbook 清单未读取或为空时保存禁用并给出指引（先到编排视图存为 Playbook）。
3. **治理**：删除 `cachedLocalAutomations`/`localAutomations`/`visibleAutomations` 草稿体系、「全部/本地/云端」范围筛选、`data-automation-scope`、`onRunAutomation` 属性与 page.tsx 接线；模板卡移除编造的「每天 HH:MM · 模式」徽标，只预填名称进新建对话框；死样式 `.automation-form-grid` 三条规则与两处 census/tiger 钉点同步更新。

## Alternatives considered

- **扩 schedule 合同加 daily/cron**：否决（本批）。模板与旧表单暗示每日调度，但 `computeNextRunAt`、parser、scheduler、写路由 authority 文本与测试全要动；manual/minutes 已能闭环真实定义，daily 是独立合同变更，留作后续立项。
- **草稿持久化到 localStorage**：否决。草稿的本质是「任务文本暂存」，与自动化定义是不同对象；持久化一个永远不会被调度的「自动化」只会继续误导。需要带入会话的文本应走会话草稿，不在自动化页伪装。
- **保留 executor 绑定字段**：否决。表单没有专家选择器，`workspaceRoot` 自由文本无法验证；executor 缺省如实缺省，运行仍记 `executor-not-wired` 跳过。

## Consequences

- `AutomationPage` 不再接收 `onRunAutomation`；page.tsx 同步移除。`buildCrossBorderLoopSchedule` 仍被 composer 的 `/loop` 斜杠命令使用，不受影响。
- 新建自动化的真实路径：选 Playbook → 手动/间隔 → 保存 → 定义进「规则」列表 → 到点或「立即运行」记入台账。执行器未接通时运行如实记 `skipped/executor-not-wired`，不冒充成功。
- spec：`desktop-automation-runs.spec.tsx` 新增 2 项（分组/耗时/计数/双重筛选/清空；save 写路由载荷与刷新回调），`desktop-page.spec.tsx` 与 `desktop-knowledge-sites.spec.tsx` 的表单断言改写为新合同，`paper-tiger` 两处源码钉点同步。
- 未覆盖：daily/cron 调度、executor 绑定 UI、运行详情页（展开 reason 全文）——均为后续立项候选。
