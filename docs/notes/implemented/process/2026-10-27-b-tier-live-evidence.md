---
name: b-tier-live-evidence
description: B 档四组在真实会话打通后的真机取证结论，涵盖可做的、不可做的与各自的实测依据。当决定 B 档下一步或复核某组可行性时使用。
---

# B 档真机取证：会话面打通之后

- 前置：[会话面为什么没接线](2026-10-27-session-surface-activation-prerequisite.md)
- S12 观察：[S12 观察](2026-10-26-b-tier-observation-s12.md)
- 分流依据：[32 条零叶伞行分流](2026-10-26-zero-leaf-triage-and-deferral.md)

## 会话面已打通（实测）

```
凭证   → {"state":"saved","name":"DEEPSEEK_API_KEY"}
路由   → {"state":"saved","route":"deepseek-official"}   test-connection: ok / 482ms
工作区 → {"state":"adopted","workspaceId":"a6499b3f…"}
matter → {"state":"converted","matterRef":"matter:0d8969ec…"}
link   → isDefault: true
激活   → {"state":"selected","context":{"state":"active",…}}
发送   → {"state":"accepted","sessionId":"session-884c5d9b…","mode":"queue"}
回合   → lastTurnEnd: "completed"，6290ms，iterations 1，records 19
```

四道数据根门禁都是正确的 fail-closed，不是缺陷：

| 报错 | 真实要求 |
| --- | --- |
| `matter-store-unsafe-mode` | 数据根必须 `0700` |
| `matter-store-non-canonical-root` | 必须是规范路径（`/var` 是符号链接，要用 `/private/var`） |
| `active-context-unavailable` | 需要先 adopt 工作区 + link + set-default |
| `protected-effect-denied` | 试用策略没授予该操作 |

## 逐组结论

### O12 执行记录 —— 可以做（真实数据已在）

`/.sage/session/history {action:'list'}` 实测返回真实运行：

```json
{"runSeq":4,"turn":1,"provider":"deepseek-official","model":"deepseek-flash",
 "endSeq":18,"endReason":"completed","messages":4}
```

`{action:'detail',runSeq:4}` 返回 `outputPreview`（完整回复正文）、`endReason`、`provider/model`、`endSeq`。

**这些是真事实，不是 fixture。** O12 可以如实实现为「本次事项的本地执行记录」。

### S06 执行步骤与阻塞 —— 不能做（Sage 没有逐步事实）

源工作台展示的是一份**步骤清单**：

```
确认任务边界 ✓  →  整理页面与说明 ●  →  等待范围确认（阻塞）
```

Sage 侧对应当前回合的可读事实只有聚合量：

| 字段 | 值 | 是步骤吗 |
| --- | --- | --- |
| `iterations` | 1 | 否，是计数 |
| `durationMs` | 6290 | 否 |
| `retries` | 0 | 否 |
| `fileWrites` | `[]` | 否，只收 write 类工具 |

`FoldTurnProcess.items` 的名字叫 items，但 `WRITE_LIKE_TOOLS = {write, edit, apply_patch}` —— 它只收**文件写入**，不收通用步骤。

**没有「步骤名 + 步骤状态 + 阻塞原因」这一维。** 照源工作台做一份步骤清单，就是凭空造四种 Sage 判断不了的状态——与 S12 的配额那三条同一个错误。

### S12 失败可解释 —— 已做（收窄版），真机可验但需造失败

代码已完成（`turn-failure.ts`）。本次回合 `completed`，没有失败可看。要验需要构造一次真实失败（例如临时清掉凭证再发）。

### O04 分组成员 —— 不能做（策略未授权）

试用策略模板的 33 条授权里没有 `matter.groups.*`，也没有 `matter.admin.*`：

```
template grants: 33
matter.groups.*: []
matter.admin.*:  []
matter.*: ['matter.link.add', ..., 'matter.read']
```

写操作返回 `protected-effect-denied`（不是 `unavailable`）——鉴权链通了，是策略拒绝。这是正确的 fail-closed。

## Decision

按可验证性排序，下一步做 **O12**：它是 B 档唯一「数据已在、且不依赖新授权」的一组。

S06 与 O04 分别登记为：

| 组 | 阻塞原因 | 解除条件 |
| --- | --- | --- |
| S06 | Sage 无逐步事实 | 需要 turn 日志暴露步骤级事件，或接受「只有聚合量」的设计 |
| O04 | 试用策略无 `matter.groups.*` | 产品决定是否扩大试用写权限 |

## 一处真实缺陷（顺带发现）

`matterGovernanceFailureCode()` 把准入失败的 `stage` 压平了：

```ts
return result.state === 'dispatched' ? 'protected-effect-outcome-unknown' : result.code
```

调用方只看到 `protected-effect-denied`，看不到是哪一步拒的。我为此多花了数轮才定位到策略层。与 `active-context-unavailable` 吞掉四种原因是同一类问题。
