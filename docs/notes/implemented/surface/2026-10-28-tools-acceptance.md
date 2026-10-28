---
name: tools-acceptance
description: M03 工具结果与 M05 工具详情的真机验收记录，涵盖真实 bash 调用读数与两处取样陷阱。当复核工具结果呈现或做 M03/M05 签字时使用。
---

# M03 工具结果 / M05 工具详情 · 真机验收

- 证据包：[读数](evidence/2026-10-28-tools-va-readings.json)
- 截图：`assets/sage-reference/screenshots/2026-10-28-tools-va/`
- 同批受阻：[执行中追加输入被流关闭拒绝](../process/2026-10-28-mid-turn-send-blocked-by-stream-close.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1`，规范 `0700` 数据根 |
| 触发 | 真实回合，要求模型用 bash 跑 `ls -la` |
| 读数来源 | `/.sage/state` 的 `toolResults` 槽 |

## 真实读数

```
toolResults.state  read
results            2
tool               bash
field kind         text
text               total 0
                   drwxr-xr-x@  2 pray  staff   64 10月 28 07:30 .
                   drwxr-xr-x@ 10 pray  staff  320 10月 28 07:30 ..
```

turn：`completed` · 耗时 3s · 2 步。

**结果数是 2，因为真的调用了两次 bash**——历史累积，不是同一结果重复渲染。

## 工具结果走 sanitized 投影

到达渲染层的字段是 `{kind: 'text', text}`。没有原始 payload、没有命令的完整 argv、没有环境变量。

这与 `contracts.ts` 的 `ToolResultField` 六型一致：`text / key-values / table / link / image / refused`。

## 采样过程犯的两个错

### 1 · 我对 `dsh-app://` 窗口做了 reload

`Page.reload` 之后服务状态变成「不可用」，全部读数归零。

**这违反 AGENTS.md 的明文禁令。** 恢复必须重启 Electron，reload 不会恢复。

### 2 · 我忘了上下文激活是内存态

重启后 session 对象为空，页面落回首页 `HomeContent`，工具结果区根本不渲染。读数全是 `false`，我一度以为结果没接线。

真实原因是没走激活链：`workspace/adopt → matter/link → set-default → context/select`。

补齐后立刻读到 2 条结果。

**这两条都不是产品缺陷，是取样方法错。** 但它们足够容易重犯，写进记录。

## 宽度读数

| 视口 | docScrollWidth | docClientWidth |
| --- | --- | --- |
| 1440 | 1440 | 1440 |

无横向溢出。

## 覆盖的叶

| 叶 | 依据 |
| --- | --- |
| `QDR.M03.tool.bash-output` | bash 结果以 text 字段渲染 |
| `QDR.M05.result.details` | 详情即字段展开后的结果本身 |

**未覆盖**：`M03.tool.web-search` / `M03.tool.web-fetch` 需要模型主动调用联网工具（当前回合没触发）；`M05.result.unsupported` 需要工具声明未知类型，模型不会主动产出。

## 请 owner 确认

1. 工具结果以等宽文本块呈现、不做语法高亮——这个取舍是否认可。
2. `M05.result.details` 与 `M03.tool.bash-output` 共用同一份读数是否可接受（详情就是结果本身，不是两个不同的呈现）。
