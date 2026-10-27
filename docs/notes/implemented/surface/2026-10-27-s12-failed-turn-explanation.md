---
name: s12-failed-turn-explanation
description: S12 回合失败可解释的真机验收记录，涵盖四处真机缺陷与三层信息排版。当复核会话失败呈现或修改 turn-failure 时使用。
---

# S12 · 回合失败可解释

- 证据：`docs/notes/implemented/surface/evidence/2026-10-27-s12-va-readings.json`
- 截图：`assets/sage-reference/screenshots/2026-10-27-s12-va/`
- 代码：`apps/sage-shell/src/product/app/turn-failure.ts`
- 前置：[会话面接线前提](../process/2026-10-27-session-surface-activation-prerequisite.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1`，独立规范数据根 |
| 关键条件 | **`env -u DEEPSEEK_API_KEY`**——真实缺凭证，不是伪造 |
| 触发 | 真实 `POST /.sage/session/send` |
| 读到的 | `runSeq 47` / `turn 4` / `endReason error` / `code MISSING_CREDENTIAL` |

## 四处真机缺陷

四处都通过单元测试，只在真实失败下显形。

### 1 · 失败轮继承上一轮正文（最严重）

`sessionChannel.reply` 是 `{ text: <上一轮成功回复>, failed: true }`。

界面因此在「回合失败」上方展示了一段看起来成功的答复——用户会以为模型答了。

根因：`turn/start` 清了 `lastTurnEnd`，没清 `assistantText`。

### 2 · 失败没有任何解释

桌面会话视图只渲染页脚一个「回合失败」。`turn-failure.ts` 早就存在，但只有产品版
`session-view.tsx` 引用它，桌面版从未接。

### 3 · 失败说明放在滚动容器外

文字贴窗口左边缘，不随消息滚动，与正文排版不一致。

### 4 · 原始 message 与建议混成一段

一行 346 字的机器文本压过了「该怎么做」。

## 修法

| 缺陷 | 修法 |
| --- | --- |
| 1 | `turn/start` 时 `assistantText: null`、`lastTurnError: null` |
| 2 | 桌面视图接 `explainTurnFailure`，`lastTurnEnd === 'error'` 时渲染说明 |
| 3 | 说明移进 `.message-scroll`，与正文同内边距、同滚动 |
| 4 | 拆成三层：红色标签 / 正文 / 灰色等宽原始行 |

## 三层信息

```
缺少凭证                                    ← 哪一类，红色
这次调用没有可用的凭证，请求没有发出去。      ← 发生了什么 + 下一步
到设置的模型配置里补上凭证后重新发送。
MISSING_CREDENTIAL · llm-pi-ai: no credential …  ← 机器事实，灰色等宽
```

机器事实不在文案里消失。没有 `error` 时显示「未知失败」并原样展示，不猜原因。

## 读数

| 项 | 值 |
| --- | --- |
| `reply.text` | **null**（修复前是上一轮正文） |
| 说明位置 | 滚动区内（`insideScroll: true`） |
| 内边距 | 258 − 228 = **30px**，与正文一致 |
| 横向溢出 | 无（`docSw 1440 = docCw 1440`） |

## 成功轮复验（同一天补做）

改的是 fold 的起点行为，必须确认没有破坏成功路径。

| 项 | 读数 |
| --- | --- |
| 条件 | 同一数据根，注入真实密钥后重启，重新 `context/select` 再发送 |
| 回合 | `runSeq 67` / `turn 6` / `completed` / 2 条消息 |
| `reply.text` | 有正文（正常） |
| `reply.failed` | false |
| 失败说明 | **不出现**（`failureNotePresent: false`） |
| 消息气泡 | 1 条回复 |
| 页脚 | 已完成 · 耗时 3s · 1 步 |

两个方向都有真机读数：失败轮不继承上一轮正文，成功轮仍各自保留自己的文本。
后者也有单元测试反向断言（连续两个成功回合各自持文）。

## 请 owner 确认

1. 三层信息的取舍是否认可（标签 + 建议 + 原始行）。
2. 「未知失败」时保留原始行、不猜原因——这个保守做法是否符合预期。
