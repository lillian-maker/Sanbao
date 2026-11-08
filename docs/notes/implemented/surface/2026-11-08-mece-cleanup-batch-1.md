---
title: MECE 收敛第 1 批落地：清除 20 处噪音与接线 4 项能力
doc_type: note
module: sage-shell
topic: mece-cleanup-batch-1
status: implemented
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# MECE 收敛第 1 批落地

- 日期：2026-11-08
- 决策依据：[ADR-0442](../../../adr/ADR-0442.md) D1–D9
- 规格：[MECE 收敛规格](../../../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 票据：[第 1 批执行票据](../../../plans/2026-11-08-sage-mece-cleanup-batch-1-tickets.md)
- 前序：[ADR-0438](../../../adr/ADR-0438.md)（导航契约）、[ADR-0441](../../../adr/ADR-0441.md)（Playbook）

## Problem

第 1 批开工前的三个结构性事实：

1. **噪音比缺口更伤害手册。** 界面上的假按钮、工程码、重复入口会被手册作者当成真实能力写进步骤。取证统计：29 处噪音、21 项僵尸功能、9 项外部依赖。
2. **「工作区未接入」是全局阻塞态，但解释散在三处。** 首页卡、composer 底部小字、工作区页各写一半，用户无处读到完整原因。
3. **页面命名与内容不符。** 侧栏「全部任务」进「项目与 Issue」；「协作」进同一页；两处入口争同一批对象。

## Decision

1. **B1 八项文案与语义修正（零删除）**：
   - MCP「添加 MCP」→「登记本机草稿」并降为次按钮（Q3-11）。
   - 自动化「创建」→「存为本机草稿」并降级；删「保持设备唤醒」整行 switch（Q3-12）。
   - 三处时间格式统一为相对时间，原始 ISO 只进 `title`（Q3-17）。
   - 「移除登记」→「移除工作区」（Q3-18）。
   - 编排页删除「帧 22 → 59」「WakerFlow 七要素草稿」（Q3-19）。
   - 「工作区未接入」原因集中到 composer 下一行唯一 `role=status`（Q3-24）。
   - 通知入口 ⓘ 改铃铛（Q3-26）。
   - 所有 disabled 主按钮补 `title` 与行内原因（Q3-28）。

2. **B2 十二项单控件与重复入口删除（页面保留）**：
   - 顶栏「终端」、用量浮层「刷新」、About「检查更新」、首页活动 tab 与槽位、站点「添加站点/共享给我的」、「回复操作 · 待采集」、审批卡「范围」span、侧栏「协作」重复入口、侧栏「新建工作区」纯 + 图标、右栏「环境信息/来源」两 tab、首页工作区卡 `role=button`、收件「@ 与指派」筛选。

3. **R2 常规设置开关持久化**：新增 `parseGeneralSettingsPatch` 与 `SettingsWriteRequest`，复用既有 `POST /.sage/settings`（未新增路由），按 family 合并写入并保留另一 family；`GET` 回读 general。general patch 只接受 9 个 boolean key，未知 key / 非 boolean 一律 400。

4. **R3 工作区元数据保存**：新增 `WorkspaceMeta{icon,color,description}`，复用 `POST /.sage/workspace/mutate` 的 `kind:'meta'`（未新增路由）。存储落到 `<root>/preferences/workspace-meta.v1`（sealed、0600、原子 rename）。**title 不接受在 meta 里**（仍走 `kind:'rename'`），保持「一份事实一个家」。

5. **R4 任务总表字段**：`MatterListItem` 新增 `workspaceRef` 与 `workspaceTitle`，来源是 matter-workspace-links 的默认关联加已折叠工作区列表标题。**没有加 `ownerKind`**：仓库不存在指派/提及的真实投影，按票据停止条件不编造。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 先接线再清理 | 否决 | 会让页面同时承载新旧两套语义，返工成本更高 |
| 为 R4 补 owner/lead/shared 假字段 | 否决 | 无真实投影，违反「不编造」停止条件 |
| R2 若无写路径就新增独立 settings 路由 | 否决 | 复用既有 `POST /.sage/settings` 已足够，新增路由要同步 route-authority 台账 |
| R3 把 title 也放进 meta | 否决 | title 已由 `kind:'rename'` 在 base registry 持久化，复制会制造第二事实家 |
| 一次做完 Q3 全部 29 项 | 否决 | B3/B4 涉及 ADR 修订与产品确认，混做会让验收失焦 |

## Consequences

- 正面：20 处噪音被清除或改正；手册作者不会再照着假按钮写步骤。
- 正面：R2/R3/R4 的数据层已端到端接通（契约 → 路由 → main 端口 → 存储 → 客户端解析），且未新增任何 `/.sage/*` 路径，route-authority 分母仍为 69。
- 正面：`main/index.ts` 保持在 1679 行（< 1680 上限），新增接线外移到独立文件。
- 负面/代价：`test/settings-routes.spec.ts` 的旧断言「general 写入必须 400」被替换为「general 往返 + voice 段不被清空」的更强断言；这是源事实变更的配套，不是放宽。
- 未决：R2 的 UI 半段（`settings-controller.ts` / `settings-view.tsx`）未接线，5 个常规开关仍只写 session window bag。
- 未决：R3 的 UI 半段（`workspace-and-matter-pages.tsx` 的图标/颜色保存入口）未接线，列表仍以 title 为主文案。
- 未决：R4 的 `<全部任务>` 表格 UI 未实现，字段已就绪。
- 未决：R1（Playbook 运行可用态）由壳层分区处理，结果见提交记录。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B1-D1","text":"MCP 主按钮改「登记本机草稿」并降为次按钮，因为该动作只登记本机草稿不安装。","constraints":["不改变实际行为","不改路由"]},
    {"id":"B1-D2","text":"自动化「创建」改「存为本机草稿」；删除「保持设备唤醒」整行，因为调度未接通。","constraints":["不保留无接线的 switch"]},
    {"id":"B1-D3","text":"时间格式统一为相对时间，原始 ISO 只放 title。","constraints":["三处一致","不丢原始值"]},
    {"id":"B1-D4","text":"工作区未接入的原因只在 composer 下一行一个 role=status 元素里出现。","constraints":["保留 disabled 门禁本身","删除重复表达"]},
    {"id":"B2-D1","text":"删除顶栏终端、用量刷新、检查更新、首页活动 tab、站点假入口、待采集菜单项、审批范围 span、协作重复入口、新建工作区纯图标、右栏两个假 tab、首页工作区卡 role=button、收件@与指派筛选。","constraints":["页面保留","真实能力不删"]},
    {"id":"R2-D1","text":"常规设置复用 POST /.sage/settings 的 general family，不新增路由；general patch 只接受 9 个 boolean key。","constraints":["未知 key 与非法类型一律 400","写入保留另一 family"]},
    {"id":"R3-D1","text":"工作区元数据走 POST /.sage/workspace/mutate 的 kind:meta，title 不在 meta 内。","constraints":["title 仍走 rename","存储 sealed 0600 原子 rename"]},
    {"id":"R4-D1","text":"MatterListItem 新增 workspaceRef 与 workspaceTitle，不加 ownerKind。","constraints":["来源必须是真实投影","null 表示无默认关联，不猜"]}
  ]
}
```
