---
title: Sage 分支合并治理规格（to-spec）
doc_type: architecture
module: process
topic: branch-merge-governance
status: proposed
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage 分支合并治理规格

- 日期：2026-12-06
- 状态：proposed（本文定义合并契约，不含执行授权）。
- 方案文档：[分支合并方案](../plans/2026-12-06-branch-merge-governance-plan.md)（下文简称「方案 §x」）。
- 执行票据：[分支合并执行票据](../plans/2026-12-06-branch-merge-governance-tickets.md)（下文简称「票据 BM-xx」）。
- 决策记录：[ADR-0624](../adr/ADR-0624.md)。

---

## 1. 权威定位与受众

1. 本规格是分支合并动作的契约来源。合并方式、处置矩阵、工作面清理顺序与验收判据都以此为准。
2. 方案文档记录读数与推导过程。票据记录执行步骤。ADR 记录决策与被否决的备选。三者冲突时，本规格优先。
3. 受众是执行合并的 agent 与复核合并的人。读者不需要读全部 162 个提交就能执行。
4. 本规格不授权任何写操作。授权在票据逐条给出。

## 2. 术语

| 术语 | 规范定义 |
| --- | --- |
| **主干落后（lagging）** | `main` 是 HEAD 的祖先，且 `git rev-list --count HEAD..main` = 0。落后不等于分叉 |
| **分叉（diverged）** | `main` 与 HEAD 互不为祖先。此时合并会产生内容冲突面 |
| **已并入（merged into main）** | 分支 tip 是 `main` 的祖先，`git cherry main <branch>` 全部输出 `-` |
| **已含于（contained in）** | 分支 tip 是当前 HEAD 的祖先 |
| **独有提交（unique commit）** | `git cherry main <branch>` 输出 `+` 的提交。main 与当前分支都没有等价内容 |
| **patch 等价** | 提交内容相同但 SHA 不同。`git cherry` 判定为 `-` |
| **快进合并（fast-forward）** | 目标分支指针直接移到源分支 tip。不产生新提交，全部 SHA 保留 |
| **压平合并（squash）** | 把源分支的全部提交合成一个新提交。源分支 SHA 在目标分支上消失 |
| **退役面（retired surface）** | 已按决策删除的目录或产品线。合并复活它属于回退 |
| **脏树（dirty worktree）** | 存在未提交的已跟踪文件改动 |

## 3. 可验收成功标准（S1–S12）

| 编号 | 成功标准 | 判定方式 |
| --- | --- | --- |
| S1 | `main` 与 `feat/sage-ui-admission-batches-20261206` 的 tip 相同 | `git rev-parse main` 与 `git rev-parse feat/sage-ui-admission-batches-20261206` 输出相同 SHA |
| S2 | 合并前后 HEAD 的 162 个 SHA 全部保留 | `git rev-list --count main..feat/sage-ui-admission-batches-20261206` 在合并后为 0，且 `git cat-file -e fb7f8bcb0` 成立 |
| S3 | 发布证据门禁在 main 上为绿 | `node scripts/gates/sage-release-evidence.mjs` 退出码 0 |
| S4 | 架构门禁在 main 上为绿 | `pnpm run gate` 退出码 0，且报告中 `sage-architecture-rules` 为 pass |
| S5 | 本地分支数从 23 降到 8 | `git branch --list \| wc -l` = 8（第一类 13 个与第二类 2 个删除后剩 main、当前分支、第三类 6 个） |
| S6 | 远端分支数从 6 降到 1 或 2 | `git branch -r --list 'origin/*' \| grep -v HEAD \| wc -l` = 1（只保留 `origin/main`）或 2（另有用户裁定的审计锚点） |
| S7 | 第三类 6 个分支的独有提交未被合并 | `git cherry main <branch>` 的 `+` 计数与合并前相同 |
| S8 | 退役路径未被复活 | `git cat-file -e HEAD:packaging`、`HEAD:dsh-overseas-skills`、`HEAD:scripts/ecc` 均失败 |
| S9 | worktree 登记数从 18 降到 1 | `git worktree list \| wc -l` = 1 |
| S10 | stash 只剩 `stash@{1}` 的内容 | `git stash list \| wc -l` = 1 |
| S11 | `stash@{1}` 的内容仍可恢复 | 丢弃前用 `git stash show --stat stash@{1}` 记录文件清单，并确认该 stash 未被 `git stash drop` |
| S12 | 合并前后门禁行为面一致 | 合并后 `pnpm run gate:list` 的检查项集合与合并前逐项相同 |

## 4. 分支层级契约

### 4.1 四类判定

每个分支引用必须落在且只落在一类。判定用三条命令，顺序固定。

```
git merge-base --is-ancestor <branch> main
git merge-base --is-ancestor <branch> HEAD
git cherry main <branch>
```

### 4.2 处置矩阵

| 类别 | 判定 | 处置 | 合并动作 |
| --- | --- | --- | --- |
| L1 已并入 main | 是 main 祖先，且 cherry 全 `-` | 合并后删本地分支 | 无 |
| L2 已含于当前分支 | 不是 main 祖先，但是 HEAD 祖先 | 合并后删本地分支与远端分支 | 无 |
| L3 独有提交 | cherry 存在 `+` | 保留分支引用，不合并、不删除 | 禁止 |
| L4 当前工作分支 | 领先 main 的唯一分支 | 快进合入 main | 快进 |

### 4.3 L3 分支的逐条约束

`archive/lute-200-pipeline`、`archive/lute-200-research`、`archive/overseas-skills-files-manifest`、`archive/sage-pre-base-20260927` 的独有提交全部指向 HEAD 已删除的路径。合并它们会复活 `packaging/`、`dsh-overseas-skills/`、`scripts/ecc/`。禁止合并。

`archive/sage-p0-snapshot-5cdc6f5` 的提交信息自述为 transient 快照，触及 266 个文件。禁止合并。

`codex/sage-gate-hygiene` 的独有代码只包含 `scripts/lib/run-script.mjs` 的 `undefined` 环境变量清洗护栏。禁止合并该分支。若采纳该护栏，按独立提交移植，并补一条覆盖 `extraEnv` 值为 `undefined` 的测试。

## 5. 合并动作契约

### 5.1 方式

必须使用快进合并。命令形态：

```
git merge --ff-only feat/sage-ui-admission-batches-20261206
```

### 5.2 排除的方式与理由

| 方式 | 排除理由 |
| --- | --- |
| 压平合并 | `scripts/gates/sage-release-evidence.mjs:156` 断言 `manifest.source.commit` 是 HEAD 的祖先。压平后 `fb7f8bcb0` 失去祖先关系，门禁在 main 判红 |
| rebase | rebase 改写 162 个 SHA，同样破坏该祖先关系，且新增一份旧新 SHA 映射表 |
| merge commit | 允许但不采用。树内容与快进相同，额外引入一个 SHA 并在历史里留下一个无内容的合并节点 |
| cherry-pick 逐提交 | 允许但不采用。逐提交重放会重写全部 SHA，且 3 个历史 merge 提交的拓扑无法用 cherry-pick 表达 |

### 5.3 前置条件

合并动作必须在下列条件全部成立后才执行。

1. 工作树干净。`git status --porcelain` 输出为空。
2. 没有并发写入者。同一仓内没有其他门禁进程或 agent 会话在写。
3. 门禁绿。`pnpm run gate` 退出码 0，记录于票据 BM-03。
4. 有回退点。合并前存在 tag 或 bundle 指向 `1f71cccdd`。

### 5.4 目标状态

合并后：

- `main` = `1f71cccdd`。
- 当前分支仍指向 `1f71cccdd`。
- 工作树干净，stash 保留 1 个，worktree 只剩主工作树。

## 6. 工作面契约

### 6.1 脏树

合并前工作树必须干净。判据是合并当刻 `git status --porcelain` 输出为空。

2026-12-06 的读数记录了三个时点的脏树状态。读数 A：`apps/sage-shell/src/main/local-system-runners.ts`，新增 29 行、删除 11 行，内容是 MCP 写路径的调试插桩。读数 B（同一会话稍后）：该文件已不脏，改为 `apps/sage-shell/src/host/index.ts`，新增 5 行，同一形态的调试插桩。读数 C（门禁跑完后）：`host/index.ts` 已不脏，改为 `apps/sage-shell/src/main/extensions/mcp.ts` 与 `apps/sage-shell/test/mcp.spec.ts`。

前两处插桩都按 ADR-0583 与 ADR-0584 判红，因此不能直接提交进 main。脏文件集在读数期间换了两次，所以处置清单以合并当刻的读数为准。

处置只有两条路径：

1. 按 `base/probe-log.ts` 的 `writeProbeStderr` / `emitProbeStderr` 改造，环境变量在 `SAGE_ENV_REGISTRY` 登记后再提交。
2. 放弃该改动。

不允许的路径：带着该改动合并，或用 `git stash` 把它藏起来后合并。后者会让脏内容在合并后的工作树里重新出现。

### 6.2 stash

| stash | 处置 | 判据 |
| --- | --- | --- |
| `stash@{0}` | 丢弃 | 31 个文件内容与 HEAD 相同 |
| `stash@{1}` | 保留 | `docs/adr/decisions.json`、`docs/adr/README.md`、`src/profile/paths.ts`、`src/profile/bundled-profile.ts` 等与 HEAD 不同 |
| `stash@{2}` | 丢弃 | 引用的 `src/product/renderer.ts`、`component-renderer.ts` 已随旧渲染栈退役从 HEAD 删除 |
| `stash@{3}` | 丢弃 | 同上 |
| `stash@{4}` | 丢弃 | 同上，另含 `src/main/host-process.ts` |
| `stash@{5}` | 丢弃 | 引用的 `packages/`、`shared/client/` 在 HEAD 已不存在 |

丢弃前逐个记录 `git stash show --stat` 输出。

### 6.3 worktree

| worktree | 处置 |
| --- | --- |
| `/Users/pray/project/Sage_hub/Sage` | 保留 |
| `amber-lever`、`devin/arch-entropy-governance-20261129`、`gilded-hopper` 三个活体 | 先 `git worktree remove`，再删对应分支 |
| 14 个 prunable 登记 | `git worktree prune` |

`git worktree remove` 会删除工作树目录。执行前确认该目录内没有未提交改动。`git worktree prune` 只清理失联元数据，不删磁盘文件。

## 7. 远端契约

合并后远端只保留 `origin/main`。删除清单：

| 远端分支 | 删除理由 |
| --- | --- |
| `origin/codex/sage-ui-wiring-convergence` | 300 个提交全部与 main patch 等价 |
| `origin/feat/appearance-plugin-6themes` | 300 个提交全部与 main patch 等价 |
| `origin/qoder/ui-wiring` | 452 个提交全部与 main patch 等价 |
| `origin/docs/billing-accounts-reuse-tickets-20261126` | tip 在合并后是 main 的祖先 |
| `origin/docs/chat-ui-business-ux` | 唯一独有提交 `f8ef82acc` 在合并后是 main 的祖先 |
| `origin/feat/sage-ui-admission-batches-20261206` | 合并后与 main 同 SHA。可保留作审计锚点 |

## 8. 不做项

本规格不覆盖以下动作。

1. 不合并 L3 的 6 个分支。理由见 §4.3。
2. 不压平、不 rebase。理由见 §5.2。
3. 不清理 `stash@{1}`。理由见 §6.2。
4. 不重写 main 历史。2026-11-13 的重写已产生一次旧新 SHA 映射表，本轮不再引入第二次。
5. 不动 `packages/`、`packaging/`、`dsh-overseas-skills/`、`scripts/ecc/`。这四处是退役面，本轮不复活也不新建。
6. 不打包、不公证、不安装、不发布。发布链由 0.2.3 批次独立负责。
7. 不改任何产品代码。本规格与配套文档不涉及 `apps/sage-shell/` 的行为。

## 9. 与既有决策的关系

| 既有记录 | 关系 |
| --- | --- |
| [ADR-0009](../adr/ADR-0009.md) | 一份事实只有一个家。本规格的分支处置矩阵是唯一家，票据与方案只引用不复述 |
| [ADR-0015](../adr/ADR-0015.md) | ADR 四段与索引、账本、Note 回引要求。本轮新增件按此登记 |
| [ADR-0061](../adr/ADR-0061.md) | 旧出货 preset 生成链退役记录。本轮不复活旧面 |
| [ADR-0141](../adr/ADR-0141.md)、[ADR-0143](../adr/ADR-0143.md)、[ADR-0146](../adr/ADR-0146.md) | 旧合并拓扑的历史先例。本轮不重复其分支策略 |
| [ADR-0538](../adr/ADR-0538.md)、[ADR-0539](../adr/ADR-0539.md) | 0.2.3 签名与公证链。本轮不触碰 |
| [ADR-0583](../adr/ADR-0583.md) | 运行面环境变量账本。脏树插桩按此判红 |
| [ADR-0584](../adr/ADR-0584.md) | probe 日志归一。脏树插桩按此判红 |
| [历史重写 Note](../notes/implemented/process/2026-11-13-main-history-rewrite-and-force-push.md) | main 历史曾被重写。本轮以快进合并避免新增 SHA 映射 |
