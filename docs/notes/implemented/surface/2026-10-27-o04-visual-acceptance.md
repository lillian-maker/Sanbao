---
name: o04-visual-acceptance
description: O04 事项管理与分组的视觉验收记录，涵盖三条真机读数、一处过期文案缺陷与重命名的托管边界。当复核事项归档或分组呈现时使用。
---

# O04 事项管理与分组 · 视觉验收

- 证据包：[读数](evidence/2026-10-27-o04-va-readings.json)
- 截图：`assets/sage-reference/screenshots/2026-10-27-o04-va/`
- 授权与托管边界：[归档族授权与重命名边界](../process/2026-10-27-admin-grants-and-rename-custody.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1`，规范 `0700` 数据根 |
| 策略 | 41 条授权，含四条 `matter.admin.*` 与四条 `matter.groups.*` |
| 数据 | 真实事项 `matter:805e126e…`，真实命令，不是 fixture |

## 真机读数

| 命令 | 结果 |
| --- | --- |
| `archive`（带 `ground: completed`） | 200 ok |
| `restore` | 200 ok |
| `batch`（archive 单目标） | **200 batch · 共 1 · 受理 1 / 拒绝 0** |
| `rename` | 200 refused / `matter-rename-unavailable` |
| 分组创建 + 加成员 | 200 created / 200 batch，`异常核对 1 项` |

trail 顺序：`archive → restore → archive`。

## 一处真缺陷：过期文案

事项管理卡原本写着：

> 批量与分组写路径尚未接通（L1-B 与选择态）；可在此重命名、归档或恢复当前事项。

这句话把**三种状态写成一种**：

| 能力 | 当时的真实状态 |
| --- | --- |
| 批量 | 真机 200 |
| 分组 | 真机 200 |
| 重命名 | 被拒，但原因是托管侧权威，不是未接线 |

修后的句子分开说：

> 归档、恢复、批量与分组均已接通；重命名需托管侧裁决通道，本地未接入，因此如实拒绝。

## 更值得记的一点：测试在守这条假文案

`desktop-matter-admin.spec.tsx` 第 237 行原本断言：

```ts
expect(section?.textContent).toContain('批量与分组写路径尚未接通（L1-B 与选择态）')
```

**测试把错误钉住了。** 改文案必须先改断言——这是好事（阻止随手改字），也说明「有测试」不等于「测试守的是真事实」。

已改为断言真实句子，并加一条 `not.toContain` 防回退。

## 重命名不是缺陷

ADR-0227 D2：事项标题的**权威在托管侧**，Sage 只持投影。没有裁决通道时端口保持未接线并答 `matter-rename-unavailable`。

分界很清楚：

| 能力 | 权威 | 状态 |
| --- | --- | --- |
| 归档 / 恢复 / 批量 | Sage 自有记录 | **可用** |
| 分组 | Sage 自有存储 | **可用** |
| 事项标题 | 托管侧 | 未接线（如实拒绝） |

## 宽度读数

| 视口 | docScrollWidth | docClientWidth |
| --- | --- | --- |
| 1440 | 1440 | 1440 |
| 320 | 320 | 320 |

无横向溢出。

## owner 签字

owner 于 2026-10-28 签字通过本验收（对话内确认「同意签字」）。

签字范围：`QDR.O04.groups.manage`、`QDR.O04.admin.archive`、`QDR.O04.admin.batch` 三条。

**不含** `QDR.O04.admin.rename`——它仍是阻塞叶，阻塞原因是托管侧权威未接入。
