---
title: produce 隔离安装环境透传 COREPACK 变量
doc_type: architecture
module: packaging
topic: isolated-install-corepack-passthrough
status: stable
created: 2026-10-19
updated: 2026-10-19
owner: self
source: ai
---

# produce 隔离安装环境透传 COREPACK 变量（ADR-0376）

## Problem

`produce-inputs.sh` 在本机（2026-10-19）连续失败，报错形状是网络故障：
corepack 的 `Engine.ensurePackageManager` 连接 `registry.npmjs.org` 超时。

逐层排查后根因不是网络，而是 env 丢弃：

1. `pnpm` 是 corepack shim（`~/.nvm/.../bin/pnpm` → corepack `pnpm.js`）。
2. `produce-inputs.mjs` 的 `run()` 起子进程时，`isolatedInstallEnvironment`
   （`packaging-sage/scripts/produce-inputs.mjs:228`）把子进程 env **整体替换**为
   六项白名单：`PATH / HOME / TMPDIR / CI / LANG / LC_ALL`。
3. 子进程 `HOME` 是临时目录，`~/.cache/node/corepack` 在其下不存在——corepack 缓存
   （`~/.cache/node/corepack/v1/pnpm/11.8.0`）对子进程不可见。
4. 父进程 export 的 `COREPACK_HOME` / `COREPACK_ENABLE_NETWORK=0` 属于「工具链定位
   变量」，被白名单静默丢弃。
5. 于是子 corepack 判定缓存缺失 → 重新下载 pin 的 pnpm → 走直连 egress。本机直连
   registry 已退化，超时。

可推广形态：**当一个构建步骤用整体替换的 env 起子进程时，parent 里任何工具链定位
变量都会静默消失，症状指向网络，根因是 env**（编排账本候选坑点 C14）。

时间线佐证：p1（2026-10-19 00:40）同样的代码成功——当时直连 egress 可用，子 corepack
当场下载成功；p2（04:37 起）直连退化后同一路径必然失败。环境退化暴露了这层隐性依赖。

## Decision

`isolatedInstallEnvironment` **可选透传**两个变量：

- `COREPACK_HOME`：指向已预热的 corepack 缓存家（本机 `~/.cache/node/corepack`）。
  **必须传父目录**：corepack 自己在传入目录下追加 `v1`（缓存实际位于
  `<COREPACK_HOME>/v1/pnpm/...`）。传子目录（`.../corepack/v1`）会让 corepack 找不到
  缓存、触发下载，断网时以 corepack 下载超时失败（实测 `EXIT_B=1`）。
- `COREPACK_ENABLE_NETWORK`：操作员设 `0` 时，corepack 只用缓存、不联网。

合同：**produce 的子进程 env 是整体替换；任何子进程需要的工具链定位变量必须在
`isolatedInstallEnvironment` 里显式透传。** 未设置时行为与改动前逐字相同
（opt-in，无默认值，不硬编码路径，不新增必需 env）。

改动提交后必须先落 commit、再跑 produce——`write-build-metadata.mjs` 的 dirty
检查范围含 `packaging-sage`，未提交状态会把 `relevantTrackedWorktreeClean` 记为
`false`，削弱证据链。

## Alternatives considered

| 方案 | 结论 |
| --- | --- |
| PATH 前置 wrapper，直接 exec 缓存里已解包的 `pnpm.cjs` | 否决：绕过 corepack 执行外部下载代码，触发本机执行授权门；且 corepack 的版本校验层被跳过。 |
| 把缓存路径或 `pnpm.cjs` 路径硬编码进仓库 | 否决：把「构建依赖本机 corepack 缓存位置」写进仓库，换机器、换 node 版本、corepack 缓存家不同即失效（ADR-0292 同类教训）。 |
| 等网络恢复后原样重跑 | 否决：构建对直连 egress 的隐性依赖不消除，下次网络退化必然复发；且 p1 的成功本身就是靠当场下载，非确定性。 |
| 透传全部 `COREPACK_*` 前缀变量 | 否决：透传面大于需求；只透传两个已知必需变量，保持最小面。 |

## Consequences

- 操作员设 `COREPACK_HOME`（可另加 `COREPACK_ENABLE_NETWORK=0`）后，produce 的子
  pnpm 使用共享缓存，离线可复现；不设则行为与历史逐字相同。
- 该透传成为 `isolatedInstallEnvironment` 的合同先例：后续若子进程还需要其他
  工具链定位变量（如 `NODE_OPTIONS` 类），必须显式加白名单，不允许隐式继承。
- 残余边界：若操作员既不设变量、机器又无直连 egress，produce 仍然失败——这是
  显式失败，报错形状是 corepack 下载超时，排障入口即本 Note。

## 机器可读决策

```json
{
  "adr": "ADR-0376",
  "decisions": [
    {
      "id": "D1",
      "text": "isolatedInstallEnvironment 可选透传 COREPACK_HOME 与 COREPACK_ENABLE_NETWORK；未设置时行为逐字不变。",
      "constraints": ["no default values", "no hardcoded paths", "opt-in only"]
    }
  ]
}
```
