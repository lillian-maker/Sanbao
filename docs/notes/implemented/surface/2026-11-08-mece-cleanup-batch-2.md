---
title: MECE 收敛第 2 批落地：设置导航 30→19 与 5 项能力接线
doc_type: note
module: sage-shell
topic: mece-cleanup-batch-2
status: implemented
created: 2026-11-08
updated: 2026-11-09
owner: self
source: human+ai
---

# MECE 收敛第 2 批落地

- 日期：2026-11-08
- 决策依据：[ADR-0442](../../../adr/ADR-0442.md) D1–D9
- 规格：[MECE 收敛规格](../../../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 票据：[第 2 批执行票据](../../../plans/2026-11-08-sage-mece-cleanup-batch-2-tickets.md)
- 前批：[第 1 批 Note](2026-11-08-mece-cleanup-batch-1.md)

## Problem

第 1 批交付后仍有三类阻塞：

1. **设置导航挂着 20 个零控件 pane。** 用户点进去看到的是「只展示结构，不保存任何设置」，手册无法写任何一步操作。其中「QQQ 游乐场」整页只有一个无数据源的示例行。
2. **四项能力数据面在但无入口。** 交付验收只能看候选不能裁决；知识库列表点不进详情；消息不能分叉为新任务；快捷键改完只在当前窗口有效，页头却写「保存在本设备」。
3. **全部任务页名实不符。** 侧栏入口叫「项目与 Issue」，进的是协作页；第 1 批已把 `workspaceRef`/`workspaceTitle` 接通但页面未用。

开工时还查实两处前序文档错误：其一，规格把「QQQ 游乐场」的修订归属写成 ADR-0317/0332/0337，三篇实为审批写路径、root profile 升级、设置族几何，全文零命中；其二，规格写「12 个零控件 pane」，普查实测为 15 个 `SETTINGS_MISSING_PAGES` 条目。

## Decision

1. **B3 设置导航 30→19（删 12 项，含 Q3-01 与 Q3-22 的 mode pane）。** 删除判据不是「在 `SETTINGS_MISSING_PAGES` 里」，而是「任何 props 组合下都不渲染自己的 button/input/select 且没有真实落地计划」。据此保留 security／workspace-index／connections（ADR-0312 的三片真实设置叶）、audit-ledger（读 10 大领域账本）、enterprise×4（ADR-0438 D6 要求保留骨架）。`SETTINGS_MISSING_PAGES` 15→5。
2. **Q3-22 常规页 19 行→5 行。** 保留依据是 `session-window-bag.ts` 的 `GENERAL_TOGGLE_DEFAULTS`（5 个可真正切换的行），不是照抄清单。`GENERAL_ROW_KEY_MAP` 9→5，其余 4 个 key 本来就没有对应 switch，是死映射。整个「模式配置」pane 删除。
3. **Q3-20 供应商在渲染层收窄，不删源表。** 判据是「名字能映射到可写的 provider id 或 catalog route」。17 项/3 组 → 6 项/2 组；「推荐」组因只剩未映射项整组消失；默认供应商由 aliyun 改为 deepseek（否则表单开在一个列表里已不存在的供应商上）。`PROVIDER_GROUPS` 保留原 17 项作为源表，过滤发生在菜单渲染处——删源表会让后续接线的名字无处可查。
4. **tracked 矩阵只改 `delivery` 不删行。** `QDR.P06.settings.playground.entry` 是上游镜像行，被 `PIN.stateIdsSha256` / `sourceRowsSha256` / `prototypeRowsSha256` 三重摘要钉住；删行判 `state-id-set-drift`。摘要覆盖面是 `{sourceStateId, source}` 与 `{sourceStateId, prototype}`，不含 `delivery`。
5. **R5 验收语义五段链。** `AcceptanceDecision{outcome,reason,artifactVersion}` + `AcceptanceLock` → `POST /.sage/acceptance/decide` → acceptance 端口 → `<root>/acceptance/decisions.v1`（sealed 0600 原子 rename）→ 卡片双动作。退回空原因在路由 400 且 store 再拒一次；accepted 可随决策锁版本，锁后同事项拒绝新验收。**代码无任何从回合结束推导 accepted 的路径**（spec 断言挂载后 fetch 调用数为 0）。
6. **R6 快捷键改真落盘。** `saveCustomShortcut` 原写 `writeLocalJsonMap('shortcuts')` → `session-window-bag.ts` 的 `shortcutSessionCustom` + `flushToWindowName()`，即 `window.name`，重启丢失，而页头写「保存在本设备」。改走 `POST /.sage/settings` 的 `shortcuts` family；无该 seam 时明写「这个构建没有接线快捷键保存」，不假装成功。
7. **R7 分叉带真实 `sessionId`。** `forkSource{sessionId,turn}` 随 `POST /.sage/draft/create` 携带，`turn` 取消息渲染的 `index`。**不用 matterRef 冒充 sessionId**：custody 层会把该值写进新事项的 scope 文案，填错就是假来源。`session-view.tsx` 已贴 800 行上限，故按 `delivery-acceptance-card.tsx` 先例抽成 `session-fork-menu-item.tsx`。
8. **R8 知识库详情同页切换。** 复用 `GET /.sage/knowledge/detail?baseId=`；`detailSeq` 令牌保证 A 库的迟到响应不会画到 B 库名下；空库只显示「还没有资料」，不摆假添加按钮。
9. **R9 判定为部分完成，且不改原因码。** 用量端口无额度源，`plan`/`resources` 保持 `unavailable`。前序建议把 `usage-provider-unavailable` 换成人话，否决：现有「用量读数未接通」已是人话，括号里的码是可诊断的工程事实，删掉只削弱诊断力，且会连带改 6 处断言。**不新增 provider、不估算、不加进度条**。
10. **R4 任务总表落地。** 新建 `all-tasks-page.tsx`：任务/工作区/状态/更新时间四列，筛选 chip 计数与侧栏角标同源，不可点行给具名原因，空态不写假计数。侧栏入口从「项目与 Issue」改回「全部任务」——这是 Q3-15 要求的「页面命名与内容相符」。
11. **五分区之外的 F/G 分区收口。** F：4 个 spec 的旧断言按新事实改写（不放宽）。G：`settings-controller.ts` 增 `saveShortcuts` 与 `shortcuts` 回读。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 删除 tracked 矩阵的 playground 行 | 否决 | PIN 三重摘要钉住 `sourceStateId` 集合，删行判 `state-id-set-drift`；`delivery` 不在摘要面内 |
| 按 `SETTINGS_MISSING_PAGES` 全表删除（15 项） | 否决 | 会切掉 extensions／archived-tasks 的真实跳转与 security／connections／workspace-index 的真实叶读数 |
| 删 `PROVIDER_GROUPS` 里未映射的名字 | 否决 | 那是数据源表；删掉后后续接线无处可查。过滤放在渲染处 |
| 保留 `window.name` 写 shortcuts 但把页头改成「仅本次窗口」 | 否决 | 数据面已就绪，改文案是次优路径；真落盘成本仅一个 family 分支 |
| 用 matterRef 填 forkSource.sessionId | 否决 | 该值会写进新事项 scope 文案，是假来源 |
| R9 把原因码换成用户语言 | 否决 | 不增加能力，削弱诊断力，连带改 6 处断言 |
| 在 `session-view.tsx` 内联分叉菜单项 | 否决 | 该文件已 798 行，上限 800；按既有先例抽独立模块 |
| 顺手修 `sage-route-authority.mjs` note 的「6 local-system」文案漂移 | 未做 | 该漂移在本批之前就存在（HEAD 已 `local-system: 7` 却写 6）；本批只把它推到 9。按「不做未请求的顺手修改」记录不修 |

## Consequences

- 正面：设置导航 30→19，零控件占位从 12 降到 0；手册可写的设置路径从「只能写导航」变成「每项都能写一步」。
- 正面：R5/R6/R7/R8 各有可见入口与具名拒绝；R4 表格用第 1 批已就绪的字段。
- 正面：新增 2 条路由（`/.sage/acceptance/decide`、`/.sage/knowledge/detail`），route-authority 分母 69→71、方法记录 70→72，`sage-route-authority` 自检 73/73。
- 负面/代价：删「模式配置」pane 后，ADR-0438 D4 的「设置内默认任务模式偏好」失去落点，需在 ADR-0438 补一句改口或指定后续落点。
- 负面/代价：ADR-0345 D2「未映射的观测条目保持惰性」措辞失效——现在它们根本不进列表，需同步。
- 已裁决：Q3-21 驳回（见 `0ca4c274`）——向导不是假功能：七步可走、输入进内存、右侧实时预览、上一步/下一步均真实可用。不能保存专家来自构建期硬约束（`scripts/experts/renderer-assets.mjs:107` 要求 `designStatus === 'design_only'` 且 `productionAuthorized === false`，注册表 53 项全部如此）。真正的缺陷是同一事实重复五处（违反 ADR-0442 D2），改为文案收口：页头 `role=status` 收为唯一说明，删底部重复句与入口浮层的内部原因复述。
- 未决：R9 无额度源，保持诚实空态。
- 未决：ADR-0438 B5 记录的「设置导航 30 项」需改为 19。
- 已修：`observed-pages.tsx` 曾被并发写入留下三元结构失衡（`</>)}` 提前闭合），本批已修复并通过 tsc。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"B3-D1","text":"设置导航 30→19：删除判据是「任何 props 组合下不渲染自己的控件且无真实落地计划」，不是「在某张清单里」。","constraints":["保留 security/workspace-index/connections 的真实叶读数","保留 audit-ledger 与 enterprise×4 骨架","SETTINGS_MISSING_PAGES 15→5"]},
    {"id":"B3-D2","text":"常规页 19 行→5 行，保留依据是 GENERAL_TOGGLE_DEFAULTS 的 5 个可切换行；GENERAL_ROW_KEY_MAP 9→5 因为其余 4 个 key 没有对应 switch。","constraints":["删除整个模式配置 pane","不保留死映射"]},
    {"id":"B3-D3","text":"供应商在菜单渲染处按「能映射到可写 provider id 或 catalog route」过滤，PROVIDER_GROUPS 源表保留。默认供应商 aliyun→deepseek。","constraints":["不删数据源表","空组整组消失"]},
    {"id":"B3-D4","text":"tracked 矩阵行保留，只把 playground 的 delivery 改 not-applicable。","constraints":["PIN 摘要不含 delivery","删行会判 state-id-set-drift"]},
    {"id":"R5-D1","text":"验收决定必须由用户点击写入；退回空原因路由 400 且 store 再拒；accepted 可锁版本，锁后拒绝新验收。","constraints":["无回合结束推导 accepted","unavailable/refused 显示具名原因"]},
    {"id":"R6-D1","text":"快捷键走 POST /.sage/settings 的 shortcuts family 真落盘，停止写 window.name。","constraints":["无可写 seam 时明写未接线","不假装保存成功"]},
    {"id":"R7-D1","text":"分叉来源用真实 sessionId + 消息 index；sessionId 缺失时拒绝而不是用 matterRef 顶替。","constraints":["turn 取渲染 index","独立模块以守 800 行上限"]},
    {"id":"R8-D1","text":"知识库详情同页切换，序列令牌防迟到覆盖；空库不摆假添加按钮。","constraints":["不新增页面路由","不可用原因具名"]},
    {"id":"R9-D1","text":"R9 部分完成：无额度源，保持诚实空态，不改原因码文案。","constraints":["不新增 provider","不显示估算数字","tokens 与 plan 类型分离"]},
    {"id":"R4-D1","text":"全部任务页用第 1 批已就绪的 workspaceRef/workspaceTitle 渲染四列表格，筛选计数与侧栏角标同源；侧栏入口改名「全部任务」。","constraints":["不可点行给具名原因","空态不写假计数"]}
  ]
}
```
