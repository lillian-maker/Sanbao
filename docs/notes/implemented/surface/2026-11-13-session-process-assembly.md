# 会话过程装配层 A1：toolResults → 类分组 + 双 View

日期：2026-11-13。状态：implemented。

## Problem

真机第二轮验证确认会话输出是「平铺消息流 + 原始工具转储」：`bash 原始输出·113行`、
`web_fetch 原始输出·368行` 直接倾倒在会话尾部，无分类、无折叠层级。「进度」tab 只有
标题+更新时间，没有任何执行轨迹。Figma/Devin 的目标形态是活动流：脊柱是对话，
过程是可折叠分组，产出有落点。

约束：现有投影里唯一带逐步执行事实的是 `toolResults`（有界 32 条、typed fields、
`tool` 名、无 turn 边界/序号）；`turnProcess` 只覆盖最后一个回合；其余投影
（approvals/clarifications/artifacts/reply.actions）已各有独立卡片渲染。

## Decision

新增 `session-process.tsx` 作为装配层 v1，只消费既有 `toolResults` 投影：

1. **工具类注册表** `TOOL_NAME_CLASS`：已知工具名 → `shell/search/question/file`，
   未知名 → `other`（组标签仍显示真实工具名，不虚构分类）。写族
   （write/edit/apply_patch）本就不到达此投影，不映射。
2. **`groupProcessResults`**：纯函数 fold，固定类序（命令→检索→提问→文件→其他），
   组内保持 fold 原序（时序）。空类不产生组。
3. **双 View 同节点**：
   - 会话尾 `ProcessResults`：每类一个 `<details class="process-group">`，默认折叠，
     `live`（execution==='executing'）时展开；回合结束 prop 翻回，React 移除 `open`
     属性自动收起——Devin「已工作 Xs」式折叠。组标签 = `类名 · n`。
   - 右栏「进度」`ProcessTrajectory`：同一节点集扁平全展开（无嵌套 disclosure），
     经 `ArtifactRail` 新增 `trajectory` 槽位渲染在标题/更新时间之下、折叠辅助段之上。
4. **诚实性**：`state!=='read'` 两个视图都点名 reason；`read`+空表在尾卡渲染
   nothing（沿用旧契约），轨迹视图显示「本会话暂无工具执行记录」（verified-empty）。
5. 字段渲染复用 `ToolResultFieldView`（从 session-control-sections 导出），
   原始文本 `tool-result-raw` 折叠、表格/链接/图片/拒收语义全部不变。

## Alternatives considered

- **按回合分组的 ProcessGroup**（plan 原案 {duration, stepCount, toolRefs}）：
  toolResults 是有界滚动窗口且无 turn 边界/序号字段，跨回合混排时无法诚实归组；
  turnProcess 只覆盖末回合。按类分组是当前投影能支撑的最诚实切分。
  回合级分组待 A2 投影补 turn/seq 事实后再做。
- **新事件流/主进程节点装配**：投影已在 main fold 完成，renderer 侧纯函数
  regroup 不引入第二事件流，符合「不新增第二事件流」约束。
- **每工具独立卡片注册表**：类级分组已消除裸奔转储；逐工具卡片（bash 命令卡、
  fetch 来源卡）需要 per-tool 展示事实，归 A2 与来源/成果投影一起做。

## Consequences

- 会话尾从 N 张平铺结果卡变为 ≤5 个类分组 disclosure；执行中实时展开，
  结束自动收起。
- 「进度」tab 从空壳变为真实执行轨迹（同节点集、全展开），不再只有标题+时间。
- 双 View 使 tool-result DOM 在尾卡与轨迹各渲染一次——测试断言需按
  `.conversation-tail` / `.process-trajectory` 作用域查询。
- 未做：回合级 ProcessGroup（缺 turn/seq 投影）、kickoff/建议/来源/成果节点
  （无投影）、标为重要后端——均归 A2。
- `/Applications/Sage.app` 仍为旧包，不含本批。
