---
title: 每轮进度同步 SOP——多维表格写入与群总结推送
doc_type: sop
module: sage-shell
topic: per-round-progress-sync
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# 每轮进度同步 SOP

- 决策：[ADR-0400](../adr/ADR-0400.md)
- 权威进度源：[tracked state matrix](../specs/2026-09-27-sanbao-to-sage-ui-state-map.json)
- 分类台账：[sage-product-progress-taxonomy.json](../specs/sage-product-progress-taxonomy.json)

## 何时执行

每一轮完成「矩阵行状态变更 + 提交」之后执行一次。顺序固定：

1. 改矩阵并提交。
2. 写表（`sync-feishu-progress.mjs`）。
3. 推群（`notify-feishu-progress.mjs`）。

**不得先写表再提交。** 表是投影，先写表会让表短暂领先于权威源；一旦提交失败，表和仓库就不一致，而表里没有任何东西能说明它领先过。

## 凭证

凭证只从环境变量读，**不写入仓库、不写入提交信息、不写入任何证据文件**。

| 变量 | 用途 |
| --- | --- |
| `FEISHU_APP_ID` | 企业自建应用 ID |
| `FEISHU_APP_SECRET` | 应用密钥 |
| `FEISHU_CHAT_ID` | 目标群 chat_id |

默认值在脚本里：

- 多维表格：`D1pubUrX7atU3CsXzzMcNTGZnJc` / `tblMzipdQYQyEwYw`
- 群：`oc_bae1d3b75e27e5952895e7d86e81effd`（开始赢）

可用 `FEISHU_BITABLE_APP_TOKEN` / `FEISHU_BITABLE_TABLE_ID` 覆盖表位置。

## 步骤

### 步骤 1 · 先 dry-run

```bash
node scripts/sync-feishu-progress.mjs --dry-run
node scripts/notify-feishu-progress.mjs --dry-run
```

两个 dry-run 都不发请求、不读凭证。核对目标行数与总结文案。

### 步骤 2 · 写表

```bash
FEISHU_APP_ID=... FEISHU_APP_SECRET=... node scripts/sync-feishu-progress.mjs
```

输出形如：

```
现表 206 行 → 目标 206 行：新增 0 更新 206 未变 0 多余 0
```

`多余 N 行` 表示表里有矩阵已不存在的行。确认后用 `--prune` 删除。**默认不删**。

### 步骤 3 · 推群

```bash
FEISHU_APP_ID=... FEISHU_APP_SECRET=... FEISHU_CHAT_ID=... node scripts/notify-feishu-progress.mjs
```

输出形如：

```
已推送群消息 message_id=om_...
```

### 步骤 4 · 回读核对

写完必须回读，不能只看脚本返回码：

1. 表里 `完成状态` 的分布是否等于矩阵的派生分布。
2. 伞行（`*.scope.unexpanded`）是否全部为「待展开」。
3. `阻塞原因` 为空的非阻塞行数是否等于「已完成 + 待展开 + 不适用」的行数。

## 表结构约束

`完成状态` 是单选字段，选项必须包含：`已完成` / `进行中` / `阻塞` / `未开始` / `不适用` / `待展开`。

`待展开` 是 2026-10-25 新增的第 6 个选项。它对应 ADR-0379 D1 的伞行语义：这些行不承载自身 UI，核销只能由组内叶状态表达，因此不进 required 分母，也不是阻塞。

**如果 `待展开` 选项被删除，写表会失败。** 恢复方式：在飞书表里手工补回该选项，或用 `PUT /bitable/v1/apps/{app}/tables/{table}/fields/{field_id}` 更新 `完成状态` 的 `property.options`（字段 `field_id` 当前为 `fldOeQqVrm`）。

## 已知边界

1. **分类未经 owner 逐条审阅。** 8/49/129 的三级划分已验证自洽且覆盖完整，但产品心智模型的正确性由 owner 判断（2026-10-25 owner 确认分类合理）。
2. **`预计完成日期` 恒空。** 仓库没有这个事实，脚本留空待人填。
3. **`实际完成日期` 取自证据文件名的日期。** 它是「最新证据日期」，不是「被签字完成的日期」。两者可能不同。
4. **同步不幂等于幂等。** 脚本按 `事项ID` upsert，但 `最后同步` 字段每轮都变；该字段已被排除在相等比较外，所以未变行不会被重复写。
5. **脚本不建表、不改字段 schema。** 表结构变更必须手工做并更新本页。
