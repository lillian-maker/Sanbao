---
name: o12-run-history-visual-acceptance
description: O12 执行记录工作面的视觉验收记录，涵盖真实运行数据、三处真机缺陷与四条状态措辞。当复核 O12 呈现或修改执行记录面板时使用。
---

# O12 执行记录 · 视觉验收

- 证据：实时会话 `session-5f88ad00…`，真实回合 `completed` / 6290ms
- 截图：`assets/sage-reference/screenshots/2026-10-27-o12-va/`
- 前置：[会话面为什么没接线](../process/2026-10-27-session-surface-activation-prerequisite.md)
- 分流：[B 档真机取证](../process/2026-10-27-b-tier-live-evidence.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1` + 独立 `SAGE_ROOT`（`/private/var/…/sage-o12`） |
| 工作区 | `SAGE_TRIAL_WORKSPACE` 指向独立目录 |
| 数据根 | 规范路径 + `0700`（两条都是 matter store 的硬要求） |
| 数据 | 真实创建 matter → 激活 → 发一条真消息 → 模型返回 |
| 驱动 | Electron + CDP `127.0.0.1:9222` |

## 真实数据（不是 fixture）

```
runSeq         4
provider/model deepseek-official / deepseek-flash
endReason      completed
messages       4
outputPreview  订单异常核对的第一步是：先明确"异常"的判定标准…
```

## 四条状态各有各的说法

| 状态 | 文案 |
| --- | --- |
| 没读过 | 尚未读取执行记录——历史需要显式读取，不在此处断言有没有。 |
| 没有会话 | 这个事项还没有建立会话；发出第一条输入后才有执行记录。 |
| 读不出 | 执行记录读取未完成（网络或超时）——这不表示没有历史。 |
| 真的空 | 这个会话还没有执行过的运行。 |

**没读过 ≠ 没有。** 面板挂载时不自动读；一个没被问过的问题不该看起来已经有答案。

## 一处必须写清的边界

**Issue 与 run 之间没有关联事实。**

`IssueRecord` 只有 `issueId/projectId/title/summary/status`；`SessionHistoryRunView` 只有
`runSeq/turn/provider/model/endSeq/endReason/messages`。没有任何字段把两者连起来。

所以本面板呈现的是「**当前激活事项的会话**」的运行记录，不假装某次运行属于某条 Issue。
源工作台的 `IssueRunTranscript` 是演示回放（它自己写着「不是真实执行日志」），照抄会造出
一个不存在的关联。

## 真机发现并修复的三处缺陷

三处在单元测试里都通过，只在真实渲染与真实点击下可见。

### 1 · 结局措辞分裂

列表说「已完成」，详情说「结局：completed」——同一事实两种说法。
修法：抽出 `runOutcomeLabel()` 作为唯一措辞家，两处都读它。

### 2 · 筛选行残留

执行记录没有筛选维度，但 `全部/待处理/澄清/动态` 仍显示。四个按钮点了不改变任何东西。
修法：该 section 不渲染筛选行。

### 3 · 重置筛选残留

同一处原因：没有筛选就没有可重置的东西。按钮暗示了一个不存在的筛选。
修法：该 section 不渲染重置控件。

### 4 · 详情横向溢出（首次取证没抓到）

`<pre class="collaboration-run-output">` 没有任何样式规则。`<pre>` 默认 `white-space: pre`，
而模型输出是一整行，于是详情面板横向滚到 1302px（容器 740px）。
修法：补 `.collaboration-run-output`，折行 + 断词 + 纵向滚动上限。

**这条是靠一次失败的取证才发现的。** 第一次拍详情时我点了 `li`，而点击处理挂在
`button.collaboration-row-main` 上——页面没有变化，我却把列表截图存成了 `02-detail`。
读数与列表完全相同（`hasPre:false`、无「返回执行记录」）是唯一漏出的破绽。
改点正确的元素后，溢出才显形。

## 一次排查弯路（如实记录）

我一度认定 UI 加载的是旧 bundle，因为我在 `lib/main/desktop-bundle.js` 里搜不到新加的中文串。

**那个判断是错的。** 该文件里连早就上线的「协作」都搜不到——说明它不是渲染来源，我的搜索对象从一开始就选错了。真正的证据来自运行时 DOM：页签存在、未读文案正确、点击后拿到真实运行。

教训：产物文件里的字符串搜索不能证明「代码没生效」；要看运行时。

## 修复前后读数

| 读数 | 修复前 | 修复后 |
| --- | --- | --- |
| 详情 section `scrollWidth / clientWidth` | 1302 / 740 | **740 / 740** |
| 输出 `pre` `scrollWidth / clientWidth` | 无样式，撑开容器 | **695 / 695** |
| document `scrollWidth / clientWidth` | 1440 / 1440 | 1440 / 1440 |

## 请 owner 确认

1. 四条状态的措辞是否合适。
2. 运行详情用 `<pre>` 原样展示模型输出（markdown 不渲染），这个取舍是否认可。
3. 记录区不提供搜索与筛选，是否符合预期。
