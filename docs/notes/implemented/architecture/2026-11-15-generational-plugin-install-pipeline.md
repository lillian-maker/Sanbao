---
title: 世代级插件安装管线——插件市场一键安装的世代事务化（T17）
doc_type: architecture
module: sage-shell
topic: generational-plugin-install-pipeline
status: stable
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# 世代级插件安装管线（T17）

对应决策登记：[ADR-0486](../../../adr/ADR-0486.md)。
前置裁决：[ADR-0479](../../../adr/ADR-0479.md)（封印冲突定论）、
[ADR-0482](../../../adr/ADR-0482.md)（预装世代输入）、
[ADR-0326](../../../adr/ADR-0326.md)（跨代重观测重发程序）。

## Problem

ADR-0479 已裁定：`ctx.pluginManager.installBundle` 在封印世代内改写
`package.json` / `pnpm-lock.yaml` / `node_modules`，这些字节被 profile receipt 与
runtime artifact attestation 覆盖——装好即作废。插件市场卡片因此长期标注
「安装动作未接线」。批次 A（ADR-0482）已证明「依赖作为世代输入」可行，但那是
构建期 seed 编辑，不是用户在卡片上点出来的运行时请求。T17 要回答的是：一次
点击安装如何被建模成一次合法的新世代事务，而不是一次运行时变异。

需要同时成立的事实：

1. 安装输入必须在世代之外持久化——世代目录是 immutable 的，意图不能写进被封印的字节里。
2. 挂载声明必须在世代之外持久化——`cordis.local.patch.yml` 是用户层，本就允许运行期写。
3. 新世代必须走与 `pnpm run materialize` 完全同构的事务：stage → 组合 → 安装 →
   规范化 → owned-file 快照 → attestation → receipt → rename → 原子指针切换。
4. 失败必须具名且可回滚——已写的意图输入要能干净地撤掉，active 指针不能动。
5. 当前运行世代内「立刻可用」在物理上不可能——宿主的插件 fiber 在 boot 时已冻结。

## Decision

**插件安装 = 一次新世代输入事务**，五段式：

```
POST /.sage/extensions/install {name, spec, mountId, peerRange?}
  → admit（packaged / busy / 非法输入 / 重复 / 声明 peer 不兼容 → 具名拒绝）
  → 提交持久输入：plugin-installs.json 追加一条 ledger 行
                  + cordis.local.patch.yml 追加一条 {insert:[{id,name}]} 挂载行
  → materializeProfile({seed, shellRoot, paths, applyInputs})  整个 ledger 重放
      stage 内：deps 合并进 staged package.json → pnpm install（非 frozen）
      → 对注入包的**已解析 manifest** 跑上游 evaluatePluginCompatibility 语义
        （engines.dsh 单独决定；否则全部 @deepseek-ai/dsh* peer 须满足 pin，
         includePrerelease；workspace:* peer 豁免 = 当前运行时）
      → defaultInstall --frozen-lockfile → 规范化 → owned-file 快照
      → createRuntimeArtifactAttestation + verify → receipt → rename → 指针切换
  → 成功：job.phase=installed，generation 落地，卡片显示「将于重载后生效」
  → 失败：删挂载行 + 回 ledger，job.phase=failed，code 为管线各段自己的具名 code
```

1. **持久输入两份、一个真相**：`plugin-installs.json`（`<Sage root>` 下，ledger，
   schema `sage.plugin-installs.v1`，原子 tmp+rename）是唯一的安装意图账本；
   `cordis.local.patch.yml` 的挂载行是 loader 声明。ledger 先行、挂载行随后，
   两处都在世代外，从不被 receipt 封印。
2. **`applyInputs` 是 materialize 的唯一合法输入缝**：插在「composeProfile 完成」
   与「owned-file 快照」之间。缝内写的字节与 seed 拷贝的字节同样被快照、attest、
   封印——没有第二条信任路径。冲突（同名不同 spec 的依赖）具名
   `plugin-dep-conflict`，从不静默改写。
3. **peer 兼容前置双判**：请求时按卡片声明的 `peerRange` 先判一次
   （`incompatible-version` 具名拒绝），物化时再按**已解析包的真实 manifest**
   判一次——声明可以撒谎，resolved manifest 不会。判据复用 T16 的
   `dshPeerOk`（单一 range 求值器，与上游 `evaluatePluginCompatibility` 语义一致：
   includePrerelease、engines.dsh 优先、workspace: 豁免）。
4. **安装只受理 dev lineage**：`packaged` 根没有 seed 也没有 pnpm，具名
   `plugin-install-packaged-unsupported`。打包链的世代来自签名 bundled 模板。
5. **一份 ledger、全量重放**：物化时依赖集 = seed deps + 全部 ledger 行，
   一次安装绝不会丢掉兄弟插件。`scripts/materialize.mjs` 同样重放 ledger——
   手工重物化不会静默卸载已装插件。
6. **busy 串行化**：任一时刻最多一个世代事务在跑，第二个请求具名
   `plugin-install-busy`。并发收敛/UI 美化是后置工作。
7. **无 host bridge 写端点**：物化是主进程职责（与 `pnpm run materialize` 同构），
   Host 是被封印的运行时——碰它恰恰是被裁决禁止的失败模式。写端点就是
   admitted app-service 路由；运行时观测仍走既有
   `extensions/plugin-inventory` 只读桥。
8. **卡片状态机**：mounted（运行时 fold 证据）→ none → running（物化中）
   → installed（已安装·将于重载后生效）/ staged（已登记·待物化）/
   failed（具名 code）。「installed」只证明新世代激活了，不宣称当前运行时可用。

## Alternatives considered

- **宿主侧 installBundle + 事后重封印**：先运行时装，再补物化。否掉——ADR-0479
  已裁定封印字节不可运行期改；「先装后封」在装与封之间留下一个未封印的窗口，
  正是该裁决消灭的状态。
- **bridge write 端点让 Host 自己物化**：否掉——Host 是封印运行时自身，物化是
  主进程（Electron）职责，与 `scripts/materialize.mjs` 同一身份平面；给 Host
  加写端点只会再造一个绕过面。
- **只写挂载行、下次启动时补装**：否掉——挂载行声明的包不在 node_modules 里时
  loader 报的是「找不到包」而非「待安装」，且把兼容判断推迟到 boot 路径，
  失败时机的可观测性更差。当前方案把解析失败留在可回滚的事务内。
- **进度事件流（桥推/轮询细化）**：MVP 后置——卡片 2 s 轮询 GET 已能呈现
  running/installed/failed 三相；细分到 pnpm 阶段的进度是后续改进，不是正确性问题。

## Consequences

- 一次安装的物质成本 = 一次完整世代物化（本机实测 ~40 s 含 pnpm 解析与校验），
  比运行时装慢两个数量级——但这是唯一不违反封印的路径，卡片用
  「物化中」如实呈现耗时。
- 新世代激活后 artifactSetDigest 必然偏离既有出货记录（插件字节变了）——
  job 视图如实携带 `artifactSetDigest` 与 `pairDrift`；修复手段是 ADR-0326
  的重观测重发，不是假装没动。
- 账本与挂载行是用户可手改的面：损坏的 ledger 使 read 具名
  `plugin-ledger-unreadable`，不猜测为空集；`materialize` 脚本遇 unreadable
  拒绝物化，绝不静默丢插件。
- 并发安装当前以 `plugin-install-busy` 串行；队列化（排队 + 取消）是显式后续工作。
- 「removal」未实现：卸载同样是世代事务（从 ledger 删行再物化），属于下一阶段；
  本阶段 ledger 只增不删，失败回滚是唯一的删除路径。
