---
name: owner-decisions-s06-o04-blocked-leaves
description: owner 对 S06、O04 与三个阻塞叶的三项决定记录，涵盖决定内容、依据与真机验证读数。当复核 B 档处置或试用策略边界时使用。
---

# owner 三项决定（2026-10-27）

- 上游建叶：[PR #5](https://github.com/zjgulai/sanbao_ui/pull/5)
- S12 证据：[S12 失败说明](../surface/2026-10-27-s12-failed-turn-explanation.md)
- 分流依据：[32 条零叶伞行分流](2026-10-26-zero-leaf-triage-and-deferral.md)

## D1 · 三个阻塞叶保留

`QDR.S12.failure.quota` / `.throttled` / `.license` 维持 `integrationStatus: blocked`。

**理由**：叶存在、呈现机制存在，缺的是事实来源。留在伞行里，「机制有、数据没有」会被「待展开」掩盖；两种情况的处理方式完全不同。

**代价（如实记录）**：`required` 157 → 162，完成率 98.7% → 95.7%。owner 已知悉并接受。

## D2 · S06 关闭

`QDR.S06.scope.unexpanded` 记为 `reviewStatus: explicit`，`rationale` 写明「已关闭」。

**关闭指不再追求逐步视图**，不是删除缺口事实。

依据是 Sage 真的没有逐步事实：

| 事实 | 现状 |
| --- | --- |
| `turnProcess.iterations` / `durationMs` / `retries` | 有（聚合量） |
| `FoldTurnProcess.items` | 只收写类工具 |
| 步骤名 / 步骤状态 / 阻塞维度 | **没有** |

若将来日志新增逐步事件，需要新证据与新叶，**不是本条复活**。

## D3 · O04 加授权

试用策略模板 `apps/sage-shell/config/trial-organization-policy.template.json` 新增四条 `local-write` 授权：33 → 37 条。

| operation | actionScope | effectClass |
| --- | --- | --- |
| `matter.groups.create` | `matter.groups` | `local-write` |
| `matter.groups.rename` | `matter.groups` | `local-write` |
| `matter.groups.remove` | `matter.groups` | `local-write` |
| `matter.groups.membership` | `matter.groups` | `local-write` |

四条早已在 `action-authority-table.ts` 定义，模板缺它们才是 O04 被 `protected-effect-denied` 卡住的唯一原因。补的是**授权与已定义权限之间的缺口**，不是新增权限面。

## 真机验证（O04 首次跑通）

同一数据根，物化后策略为 37 条且含 groups 授权。四条命令完整闭环：

```
create  → 200 created    groupId 911df286…
rename  → 200 renamed    名称「异常核对（改名）」
assign  → 200 batch      memberIds [matter:75834967…]
assign  → 200 batch      memberIds []
remove  → 200 removed    groups []
```

trail 顺序：`create → rename → add-members → remove-members → remove`。

此前必答 `protected-effect-denied`；本轮无一拒绝。

## Consequences

1. **试用写面扩大**：分组创建/改名/删除/成员变更在试用模式下可写。这四条都是 `local-write`（只写本机分组存储），不触外部服务。
2. **完成率下降**：三个阻塞叶进 required 分母，95.7%。这是 owner 选择诚实反映缺口的直接结果。
3. **S06 从待办转为已决**：不再占用观察队列；若日志能力变化，按新叶重新评估。
4. **O04 仍需建叶**：授权解锁的是「能不能写」，不是「矩阵里有没有叶」。建叶仍需要真实业务对象，下一步再做。
