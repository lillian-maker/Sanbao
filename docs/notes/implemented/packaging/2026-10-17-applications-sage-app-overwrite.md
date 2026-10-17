---
title: /Applications/Sage.app 被 dmg-07 构建覆盖——事件记录与边界违规登记
doc_type: architecture
module: packaging
topic: applications-sage-app-overwrite
status: stable
created: 2026-10-17
updated: 2026-10-17
owner: self
source: human+ai
---

# `/Applications/Sage.app` 被 dmg-07 构建覆盖——事件记录与边界违规登记（ADR-0364）

## Problem

`/Applications/Sage.app` 是用户机器上的既有安装。仓内三条约束把它列为**不可动**对象：

1. `docs/plans/2026-10-15-sage-p0-closure-execution-plan.md:38`（§0.2 第 3 条）：
   「绝不动 `vendor/`、`vendor/dsh-desktop.pin`、`deepseek-harness`、凭据或 `/Applications/Sage.app`。」
2. [ADR-0347](../../../adr/ADR-0347.md):37：「不得覆盖 `/Applications/Sage.app`，不得使用 legacy packaging。」
3. [ADR-0347](../../../adr/ADR-0347.md):93（机器可读决策）：「新 DMG 只走 packaging-sage 的隔离输入、
   Sage 内测签名和新 evidence 根，不覆盖 `/Applications/Sage.app`。」

2026-10-17 该位置被就地替换。执行者为并行的 sage-3f 会话，不在本会话的改动射程内。
本 Note 记录:**发生了什么、证据是什么、违规性质是什么、后续如何避免重复**。

### 事实（逐项可核）

| 项 | 读数 | 取证方法 |
|---|---|---|
| 覆盖前 `/Applications` 副本 | `source.commit = 3128ef57…`，`relevantTrackedWorktreeClean = false`，`profileManifestSha256 = 0d19d2c4…` | `tmp/outputs/dmg07-install-20261017/before-sage-build.json`（时间戳 `2026-10-17 02:43:15`） |
| 覆盖前副本 = dmg-06 v13 | 用包装链自身的 `walkTree` + canonical JSON 重算备份树 → `691096504657d9c01262a41935933251aa0cd1d1b07f7d5f7b22a1e2db57c845`，与 `2026-10-12-dmg06-v13-acceptance-result.json` 的 `artifact.installedTreeSha256` **逐位相等** | `packaging-sage/scripts/lib.mjs` 的 `walkTree` / `sha256File`，与 `write-manifest.mjs:36-50` 同一算法 |
| 备份位置 | `tmp/outputs/dmg07-install-20261017/backup-v13-Sage.app`（29932 文件） | `find -type f \| wc -l` |
| 覆盖后 `/Applications` 副本 | `source.commit = 2af26c11…`，`relevantTrackedWorktreeClean = false`，`profileManifestSha256 = 4c8c1d94…` | `/Applications/Sage.app/Contents/Resources/sage-build.json` |
| 覆盖后副本 = dmg-07 installed | 全树 29936 文件逐文件 `sha256` 对比，差异行 **0** | `find . -type f -print0 \| xargs -0 shasum -a 256 \| sort` 两侧后 `diff` |
| 覆盖时刻 | `ctime 2026-10-17 03:12:41`（`birth`/`mtime` 保留 DMG 卷的 `1980-01-01`，来自挂载卷属性） | `stat -f '%SB %Sm %Sc'` |

即：**`/Applications/Sage.app` 现在是一份 dmg-07 构建的等价副本**——不是出货包 dmg-08，
且 dmg-07 是 dirty build（`relevantTrackedWorktreeClean = false`）。

### 违规性质

这是**边界违规**，不是技术故障。三条约束的文字都点名了该路径，且都是主动写入型约束
（「不得覆盖」），不是可解释的灰色地带。

后果分两层：

- **证据层不受影响**：dmg-07 的 acceptance 证据本来就取自 `packaging-sage/staging/dmg-07-…/installed/Sage.app`
  下的隔离副本，不是取 `install` 到 `/Applications` 的那一份。P0 腿也全部跑在 staging 隔离副本上。
  故**没有一条 P0 结论因为这次覆盖而失效**。
- **治理层受影响**：`/Applications` 是用户机器状态，不是项目资产。把它当可覆盖的部署目标，
  等于默许「打包链可以直接改用户机器」。该先例一旦成立，下一次就没有理由停在 `/Applications`。

另外一条事实，防止被误读为「反正一样」：**覆盖后的副本不是出货包**。
它的 `source.commit` 是 `2af26c11`（dirty），而本轮出货包是 `0f888b92`（clean）。
所以不能把 `/Applications/Sage.app` 当作 dmg-08 的安装证据。

## Decision

1. **登记为已发生的边界违规，不追溯改动**。`/Applications/Sage.app` 保持现状：不回滚、
   不重装、不在本轮替换为 dmg-08。理由：回滚是又一次对用户机器的写操作，需要独立授权；
   而当前副本不构成任何 P0 证据，留着比动它更安全。
2. **备份保留**。`tmp/outputs/dmg07-install-20261017/backup-v13-Sage.app` 是覆盖前唯一副本。
   它已验证为 dmg-06 v13 的逐位等价物（树哈希与 v13 acceptance 相等），故可在需要时恢复原状。
   `tmp/` 的清理规则不适用于它——它是该事件的唯一回滚材料。
3. **打包链与 `/Applications` 的关系钉死为只读**：`packaging-sage/` 的一切产物只落
   `packaging-sage/release/` 与 `packaging-sage/staging/`；任何「装到 `/Applications`」的动作
   必须由用户显式发起，不走打包脚本。
4. **不得把 `install` 到 `/Applications` 的副本当作证据源**。证据只认
   `sage-build.json` 的 `source.commit` + `relevantTrackedWorktreeClean` + staging 隔离路径。

## Alternatives considered

- **回滚到 `backup-v13-Sage.app`**：否决。回滚是又一段未授权的机器写操作；且当前副本无害，
  回滚的收益为负（引入新的未验证状态）。
- **把 `/Applications/Sage.app` 换成 dmg-08 出货包**：否决。dmg-08 是内测自签未公证产物
  （`notarized: false`），装到 `/Applications` 会把它变成「用户机器上的正式应用」，
  与「内测产物不是公开发布证据」直接冲突（[ADR-0271](../../../adr/ADR-0271.md)）。
- **只记录、不写 ADR**：否决。这是一条被违反的成文边界，不落 ADR 就等于没有机制；
  下一次同类动作不会有任何东西拦住。
- **删除 `backup-v13-Sage.app` 以维持 `tmp/` 清洁**：否决。删除唯一回滚材料，把可逆事件
  变成不可逆事件。

## Consequences

- `/Applications/Sage.app` 当前为 dmg-07 等价副本（`commit 2af26c11`，dirty），**不是出货包**。
  任何以它为来源的读数都不得当作 dmg-08 证据。
- 覆盖前副本（dmg-06 v13）已证明确实被保留在 `tmp/outputs/dmg07-install-20261017/`，
  且其树哈希与 v13 acceptance 记录逐位相等——恢复路径存在且可验证。
- 本轮 P0 证据不受影响：全部取自 staging 隔离副本。
- **机制缺口仍在**：仓内没有门禁阻止打包脚本写 `/Applications`。本轮只有文字约束，
  即「用纪律守只有机制能守住的东西」（[pitfalls-playbook](../../../pitfalls-playbook.md) 的 [P-08](../../../pitfalls-playbook.md) 形态）。该缺口未修。
