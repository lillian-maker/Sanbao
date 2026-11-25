---
title: ADR-0540 装机策略授权漂移的启动时 add-only reconcile 记录
doc_type: architecture
module: security
topic: organization-policy-grant-reconcile
status: stable
created: 2026-11-25
updated: 2026-11-25
owner: self
source: human+ai
---

## Problem

[ADR-0352](../../../adr/ADR-0352.md) 确立 `organization-policy.json` 只在新根首启后供给一次，此后无任何机制跟上授权目录增长。A30 实证：10-15 手工供给的 35 条 grant 快照缺 48/63 个 `ACTION_AUTHORITY_TABLE` 表内操作，`draft/create` 恒 `unavailable`——`resolveIdentityPolicy` 返回裸 `denied`，上层剥码后用户只见「服务暂时不可用」。漂移按构造复发：每次正常的 operation 注册都会让所有已供给旧 policy 的安装静默拒绝新操作。

## Decision

[ADR-0540](../../../adr/ADR-0540.md) 确立启动时 add-only reconcile：

- `main()` 内 trial 分支之外对 `paths.organizationPolicyFile` 执行一次 `reconcileOrganizationPolicyGrants`（`src/main/organization-policy-reconcile.ts`），早于 `readActiveProfile` 与任何受保护效果 resolve，结果写一行启动日志。
- 只增不删：缺失 grant 按 `(roleRef, operation, actionScope)` 三元组追加；维度不符的记 `diverged` 上报不改写；文件缺席/非法/符号链接一律不写。
- 期望 grant 集只由代码常量生成：`ACTION_AUTHORITY_TABLE` + `PROJECTION_READ_OPERATIONS` + `SELECTION_READ`/`PROJECTION_ACTION_SCOPE`（自 `projection-read-policy.ts` 导出，求值器与生成器同源）+ ADR-0352 D2 两条惰性形状，按 `membership.roleRefs` 逐角色展开。
- 检测用计算 grant 集差分，不用 `policy.version`（自由文本、无注册表语义）。
- 写安全：lstat plain-file 判定、`O_NOFOLLOW` 读、`wx` 临时文件 + `renameSync` 原子落盘、`0o600`；失败 fail-soft，内核具名拒绝码仍是唯一执法面。
- `sage-policy-grant-reconcile` 门禁新增断言：reconcile 模块 inert 名单 == 供给样例 out-of-table 集合——此前 out-of-table 名单只存在于 Note（无代码家），现已钉死。

## Alternatives considered

- 版本化 policy + `policy-stale` 拒绝：为无安全收益的自愈漂移新增操作员负担与拒绝面，且 version 字段无法判定新旧。
- 仅文档化重新供给：依赖人记得，A30 证明漂移静默复发。
- 全量 reconcile（含删除/改维度）：会抹掉操作员刻意撤销；代码不替操作员做减法。
- trial 同样 reconcile：trial 策略文件每次启动由模板整体重写，自带新鲜度。

## Consequences

- 正面：operation 注册后旧安装下次启动自动补齐 grant，A30 类静默拒绝不再复发；期望集合单一代码家，门禁覆盖。
- 负面/边界：操作员刻意删 grant 会在下次启动被补回——`instance-operator` 下按操作撤销本不受支持；未来若需撤销须配不同 membership mode 或显式 deny 机制，届时 add-only 边界需重议。reconcile 每次启动跑一次；运行中手工改文件仍即时生效（resolve 每次重读）。
- 安全论证：追加的 grant 与供给样例同源（当前二进制注册目录）；`instance-operator` 语义是「本机已验证身份持有所声明角色」，角色权限面由二进制注册表定义，补齐只是让文件追上二进制。内核仍逐请求校验全部维度与有效期。

## 测试边界

- `test/organization-policy-reconcile.spec.ts`：absent/invalid/current/reconciled/diverged/symlink/幂等/多角色 8 例。
- `sage-policy-grant-reconcile.test.mjs`：inert 名单正负例（第 11 例）。
- packaged 复验待下个含本改动的 DMG 批次；dev 形态由 spec 与门禁覆盖。
