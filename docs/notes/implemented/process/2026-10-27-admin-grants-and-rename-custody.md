---
name: admin-grants-and-rename-custody
description: 事项归档族授权放开后的真机读数，涵盖三条通过、重命名按契约如实拒绝的边界。当复核 matter.admin 授权或重命名缺口时使用。
---

# 归档族授权与重命名托管边界（2026-10-27）

- 前序：[owner 三项决定](2026-10-27-owner-decisions-s06-o04-blocked-leaves.md)
- 相关决策：[ADR-0227](../../../adr/ADR-0227.md)、[归档重命名批量记录](../architecture/2026-10-03-matter-admin-archive-rename-batch.md)
- 上游建叶：[PR #6](https://github.com/zjgulai/sanbao_ui/pull/6)

## 授权变更

试用策略模板新增四条 `local-write`：37 → 41 条。

| operation | actionScope | effectClass |
| --- | --- | --- |
| `matter.admin.rename` | `matter.admin` | `local-write` |
| `matter.admin.archive` | `matter.admin` | `local-write` |
| `matter.admin.restore` | `matter.admin` | `local-write` |
| `matter.admin.batch` | `matter.admin` | `local-write` |

四条与已批准的 `matter.groups.*` 形态完全一致：都是 `role:owner`、`local-write`、`requiresDecision: false`。它们早已在 `action-authority-table.ts` 定义，模板缺授权是 `protected-effect-denied` 的唯一原因。

## 真机读数（新数据根，策略 41 条含 admin 4 条）

| 命令 | 结果 |
| --- | --- |
| `archive`（带 `ground: completed`） | **200 ok** |
| `restore` | **200 ok** |
| `batch`（archive 单目标） | **200 batch** |
| `rename` | 200 refused / `matter-rename-unavailable` |

trail 顺序：`archive → restore → archive`。

**重命名的拒绝原因变了**：从 `protected-effect-denied`（授权层）变成 `matter-rename-unavailable`（端口层）。授权已经通过。

## 重命名不是缺陷，是契约

ADR-0227 D2 明确决定：

> `renameMatter` 端口裁决；视图字段 `requested` 与 `effective` 分开（只取回读值）；未接线如实 `matter-rename-unavailable`。
> production：**正式记录归托管侧**。

也就是说：事项标题的权威在托管侧，Sage 只持有投影。没有托管侧裁决通道时，端口保持未接线是**正确行为**，不是漏接。

补这个端口 = 新能力（接入托管侧标题权威），不是补接线。

## 三条命令为什么能通过

`archive` / `restore` / `batch` 写的是 **Sage 自有归档记录**（`matter-admin.ts` 的 `MatterAdminStore`），不碰托管侧正式记录。它们不需要裁决通道。

这与重命名形成清晰分界：

| 能力 | 权威 | 状态 |
| --- | --- | --- |
| 归档 / 恢复 / 批量 | Sage 自有记录 | 可用 |
| 事项标题 | 托管侧 | 端口未接线（如实） |
| 分组 | Sage 自有存储 | 可用 |

## 一处排查弯路

第一次尝试时 `context/select` 答 `active-context-unavailable`，重命名与归档都答 `protected-effect-unavailable`。

原因是链路没连：新建的 matter 还没 `matter/link` + `set-default`，上下文激活不了。

`active-context-unavailable` 与 `protected-effect-unavailable` 都是**兜底码**，它们吞掉了真实原因。补齐 link → set-default → select 之后，真实码才显形。

这条与 [会话面接线前提](2026-10-27-session-surface-activation-prerequisite.md) 记录的是同一个模式。

## Consequences

1. **试用写面继续扩大**：归档/恢复/批量在试用模式可写，仍限 Sage 自有记录，不碰托管侧。
2. **重命名保持不可用**：矩阵里 `admin.rename` 仍是阻塞叶，但阻塞原因要改写——从「未授权」改成「托管侧裁决通道未接入」。
3. **`admin.archive` / `admin.batch` 可转为可用叶**：真机已通过，等 owner 视觉验收后在矩阵核销。
