---
title: ambient macOS metadata 移出 runtime artifact subject——producer/consumer 一条规则
doc_type: architecture
module: profile
topic: ambient-metadata-artifact-subject
status: stable
created: 2026-10-17
updated: 2026-10-17
owner: self
source: human+ai
---

# ambient macOS metadata 移出 runtime artifact subject（ADR-0167 修订 · D7/D8）

## Problem

**新装用户的第一次启动会失败。** 而且失败的姿势取决于时机，不是必然。

### 真机读数

新裸根（`mkdir -m 700`、pristine、无 symlink）在 dmg-08 上两次首启均失败：

| 次数 | 错误 | 阶段 |
|---|---|---|
| 1 | `artifact-set-digest-mismatch` | `verifyRuntimeArtifactAttestation` |
| 2 | `ENOTEMPTY` | `stageTemplateGeneration` 的 `finally` 清理块 |

两次都未出主窗，`.sage-generations` 始终为空。

### 根因：`.DS_Store` 与「树在操作期间不变」互斥

三步定位，唯一自变量：

1. **模板源合法**：用应用自身 `inspectInstalledArtifactSet` 直扫模板目录，`artifactSetDigest`
   与 attestation 声明逐位相等。失败不在源。
2. **复制后副本不合法**：同一 `cp` 参数复制后，源 `.DS_Store` 计数 0，副本 4。
3. **它是竞态，不是脏文件**：macOS 在新建目录里写 `.DS_Store`（目录 `birth 17:30:04` →
   `.DS_Store` `birth 17:30:04~17:30:16`），落在扫描窗口内就炸。

**单变量对照**（决定性）：

```
clean     : sha256:d20baaf6…  （无 .DS_Store）
with junk : sha256:6ab207d1…  （追加一个 .DS_Store）
junk 是否成为 portable entry: {"kind":"file","path":"…/.DS_Store", …}
删掉后    : sha256:d20baaf6…  == clean? true
```

即：一个由操作系统随时写入、与安装内容无关的字节，进入了内容身份。

### 为什么只按名过滤不够

往一个已有目录写 `.DS_Store`，**该目录自身的 stat 会变**：

```
dev / ino / mode  : SAME
size              : 96 -> 128        CHANGED
nlink             : 3  -> 4          CHANGED
mtimeNs / ctimeNs : 同值变化          CHANGED
```

`visit()` 里对目录自身的 `sameSnapshot(before, after)` 会因此抛 `artifact-tree-changed`。
所以必须同时改目录稳定性判据。

### 影响面不是「只有首启」

同一条校验被 7 个入口调用：首启、升级激活、事务清理 `rm`、打包生产 `produce-inputs`、
打包门禁 `validate-inputs`、启动期 reconcile 采纳、启动期 runtime inventory。

## Decision

### D7 · 精确名 regular-file 形状的 `.DS_Store` 移出 subject

`AMBIENT_METADATA_NAMES = new Set(['.DS_Store'])`。`visit()` 遇到该名：

- `lstat` 后**必须是 regular file**。同名目录 / symlink / 特殊文件仍抛 `artifact-entry-unsupported`。
- 是 regular file → `continue`，不进入 `entries`，不影响 `artifactSetDigest`，
  也不进入 `installerMetadataDigest`。

精确名，无 glob、无正则。近名 `.DS_Store.bak` 仍进入 `entries`。干净树的 digest **完全不变**；
含 `.DS_Store` 的旧 seal 继续失败——**必须重新产包，不得宣称旧包被本修复覆盖**。

### D8 · 目录稳定性 = 目录身份 + 过滤后的 entry 名单 + 逐条目复核

原来的 `sameSnapshot(before, after)` 对目录改成 `sameDirectoryIdentity`（`dev`/`ino`/`mode`
+ `isDirectory`）。成员关系由**过滤后的 readdir 名单**负责。文件与 symlink 的 `sameSnapshot`
判据**不变**。

**逐条目复核是必须的，不是可选的。** 我在第一版实现里漏了它，被对抗审计抓到：

> 在目录 visit 窗口内，对**已 hash** 的条目做 `unlink` + `rename` 同名替换，
> 过滤后名单不变、目录 `dev/ino/mode` 不变 → verify 返回 **PASS**，而磁盘上已是攻击者字节。
> 同一序列在修复前的代码上抛 `artifact-tree-changed`（目录 `mtimeNs` 变了）。

我亲自复现了这条绕过（payload 放在 profile 外，避免污染扫描树）：

```
swap fired        : true
verify verdict    : PASS (verify 认为完好)     ← 绕过成立
磁盘实际内容      : export const v = "PWNED"
目录 mtime 变了?  : true  (旧逻辑会因此判红)
目录 dev/ino/mode : true
```

修法：循环中记录每个非 ambient 条目的 `lstat`，循环结束后逐个重新 `lstat` 比对——
文件 / symlink 用完整 `sameSnapshot`，目录只用 `sameDirectoryIdentity`。
ambient 写只会动目录自身的 stat，不会动兄弟条目的 `dev/ino`，所以该判据**既容忍
`.DS_Store`，又保住同名替换检测**。

修复后同一脚本：

```
verify verdict : FAIL artifact-tree-changed ::
                 installed artifact entry was replaced while the tree was inspected: node_modules/wide/f00000.js
```

### 清理不再覆盖主结果

`removeDisposableTree`：`rm(..., { recursive, force, maxRetries: 5, retryDelay: 100 })`，
最终失败只写一行 stderr，不抛出。`force` 只压 `ENOENT` 不压 `ENOTEMPTY`，而 `finally` 里的
`await` 拒绝会**覆盖 try 的 return** —— 一次成功的激活曾被清理失败整体 reject。
四处调用点全部改用该 helper（`bundled-profile.ts` 的 `:242` / `:243` / `:323` / `:329` / `:337`）。

### 剥离器与扫描器形状规则对齐

`packaging-sage/scripts/macos-metadata.mjs` 的 `statSync` → `lstatSync`，且只删 regular file。
原有 `statSync` 会跟随 symlink，与 D7「只容忍 regular file」不一致。

**剥离的位置不动。** 我先前对用户说「剥离发生在 digest 封印之后，这是真问题」——**该说法是错的**。
`createRuntimeArtifactAttestation` 在 `materialize.ts:401`，早于 `produce-inputs.mjs:513` 的复制。
`produce-inputs.mjs:518` 写 `template-manifest.json` 只 hash `profile-manifest.json` 与 attestation
文件，不 hash 树。所以移动剥离位置对两个 seal 都没有影响。剥离只作 hygiene，正确性由扫描规则保证。

`validate-inputs.mjs:317` 直接 `import` 应用侧 `lib/profile/runtime-artifact-attestation.js`
并调用 `verifyRuntimeArtifactAttestation`，**自动获得本修复**，无需改 validator。

## Alternatives considered

- **只按名过滤 entry，不动目录判据**：否决。实测目录自身 `size`/`nlink`/`mtime`/`ctime`
  都会变，`sameSnapshot` 照样抛 `artifact-tree-changed`。过滤只解决了三种失败形态中的两种。
- **保持判据强度，改为有界重试整次扫描**：否决。这是「重试到过为止」，P-02 假绿家族的典型形状：
  一次真实的瞬时篡改会被重试掩盖。且真机实测 `.DS_Store` 删除后 6 秒内再生，重试窗口内可能一直被撞。
- **把 staging 目录挪到系统 tmpdir 以避开 Spotlight**：否决。跨卷 `rename` 会失败；
  且它没有改变「任何外部写入者仍能触发」这一事实，只是赌某个位置不被索引。
- **完全去掉目录稳定性检查**：否决。那会同时丢掉同类替换与整子树交换的检测（见下方「残留风险」）。
- **只改 producer（打包期剥离），不改 consumer**：否决。剥离赢不了竞态；真机实测删 4 个后
  6 秒内又生 2 个。producer 归一化是纵深防御，不能替代规则。
- **删掉 `.DS_Store` 或关掉 Spotlight 作为缓解**：否决。那是掩盖，不是修复；下一次写入者仍在。

## Consequences

正面：

- 新裸根首启不再被 `.DS_Store` 打断（模板源与干净树的 digest 不变）。
- producer 与 consumer 共用一条规则，封印时刻与验证时刻自动一致。
- 同名替换检测保住了——它是逐条目复核，不依赖目录时间戳。
- 清理失败不再能把一次成功的激活变成失败。

负面 / 显式记账：

- **扫描窗口内「加了又删」的瞬时改动不再被目录时间戳捕获**。净 entry 名单看不出它。
  这与 ADR-0167 D6 已接受的 observable TOCTOU 同类，但**不是同一件事**：D6 接受的是
  「读到的旧值」，本修订接受的是「目录 stat 不作为内容证据」。
- **目录 `nlink` 不再参与判据**。硬链接增删不会被目录层发现；但每条 entry 的
  `nlink` 仍由文件级 `sameSnapshot` 覆盖。
- **本修复不覆盖 dmg-08**。它含此缺陷，`verify` 会继续失败——这是正确行为，须重新产包。
- **`accept-dmg` 的 fresh-root 判据不覆盖并发写入者**。它的 `passed=true` 只证明
  「无并发写入者的首启」通过（实测：accept-dmg root 目录 `birth 07:22:19`、其 `.DS_Store`
  `birth 14:05:26`，间隔 6 小时 43 分）。给 accept-dmg 加并发写入者相位是**独立待办**，
  本轮未做。
- **`apps/sage-shell/scripts/test.mjs` 不 build**。修改 `src` 后直接跑 spec 测的是上一次的
  `lib/`。本轮我一度因此误判新用例是假绿。任何 attestation 相关的验证必须
  `npx tsc --noEmitOnError false` 重建后运行。

## 验证记录

| 项 | 命令 | 结果 |
|---|---|---|
| 单变量对照 | 直接调 `inspectInstalledArtifactSet` | 含/不含 `.DS_Store` 的 digest 相同；删除精确复原 |
| tamper 围栏 8 条 | 一次性脚本 | 近名 / 同名目录 / 同名 symlink / 非 junk 新文件 / 内容篡改 / mode 变更 / 不同内容目录替换 —— 全部 FAIL；只有「同内容重建目录」通过（正确） |
| 绕过复现（修复前） | `unlink`+`rename` 同名替换 | **PASS**（绕过成立） |
| 绕过复现（修复后） | 同上 | **FAIL** `artifact-tree-changed`，精确命中 `node_modules/wide/f00000.js` |
| profile 全 spec | `pnpm --dir apps/sage-shell test …` | 72 passed |
| 打包契约 | `pnpm run test:gate` | 275 pass / 0 fail |

**反向验证的未完成项**：对「逐条目复核」做「回退后该 spec 必须红」的反向验证时，
我被 auto mode 以 `[Security Weaken]` 拦下——它判定「从真实源码移除安全复核再编译」属于削弱
安全控制。该判断正确，我未绕行。绕过的有效性由上方修复前 / 修复后的**同一脚本**两次读数证明，
不是由「回退 spec」证明。

## 未运行

- `accept-dmg` 的并发写入者相位（独立待办）。
- 重新产 DMG 与新裸根首启（依赖 re-pack；本修复本身不覆盖 dmg-08）。
- 打包链全量重跑（`produce-inputs` / `assemble` / `accept-dmg`）——本轮只跑了契约层。

## References

- [ADR-0167](../../../adr/ADR-0167.md)（修订段与 D7/D8）
- [RD-6 缺陷票](../../../plans/2026-10-16-sage-p0-residual-defect-tickets.md)
- [dmg-08 收口记录](../packaging/2026-10-17-dmg08-closure-and-cross-copy-retraction.md)
- `tmp/outputs/p0-6-turn-20261016/P0-5-T4-dmg08-result.json`（真机失败读数）
