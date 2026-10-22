---
title: 开发根与打包根产出同一 runtime digest——四次复发的根因与两条防线
doc_type: architecture
module: sage-shell
topic: profile-normalization-single-source
status: stable
created: 2026-10-22
updated: 2026-10-22
owner: self
source: ai
---

# 开发根与打包根产出同一 runtime digest

对应 ADR：[ADR-0391](../../../adr/ADR-0391.md)。

## Problem

同一类故障的第四次复发：

```
77c41ff1 → 492591cb → 672c7099 → 754d061d
```

每次重发布把兼容矩阵钉的 runtime pair 在两个根之间搬一次。搬向普通 materialize 根，
打包版失配；搬向打包根，开发根失配。

实测：开发根 `POST /.sage/session/send` 恒答 `matrix-pair-not-found`，打包版 `accepted`。

链式根因：

```
归一化只有一侧执行
  → node_modules 字节不同（实测差 34 项：node-pty 非 arm64 载荷 20 + pnpm 生成物 14）
  → artifactSetDigest 不同（3520888f vs 0a9a6e47）
  → runtimeDescriptorDigest 不同（e2244f57 vs c963bc16）
  → 矩阵只钉打包根那一半
  → 开发根结构性永不相配
```

单独看每个提交都合理。合起来是：**最常见的那个环境里，发送功能不存在。**

## Decision

见 ADR-0391 的 D1–D4。三笔提交：

| 提交 | 内容 |
|---|---|
| `ea9f6005` | 归一化迁到共享模块；`defaultInstall` 补 `--prod --ignore-scripts` |
| `aba1d28d` | 删除打包侧两份副本；归一化移进事务；新增门禁 8 例反向自测 |
| `0e066c23` | 两个入口加字节比对：CLI 警告、打包链拒绝 |

## 三个关键判断

### 一、为什么调用点必须移进事务

打包链传自己的 `install` 回调：

```js
await (input.install ?? defaultInstall)(stage)
```

归一化住在 `defaultInstall` 里，对打包分支**根本不执行**。这不是疏忽，是结构：
只要还有第二条 install 路径，把逻辑放在某一条里就永远是错的。

### 二、为什么只在打包侧比是循环对账

打包配方录出来的 digest 自然等于打包根。对四次复发会**全绿**。

真正要拦的是「开发根 ≠ 打包根」，所以开发侧才是主战场。两处都做。

### 三、为什么比 artifactSetDigest 而不是整个 descriptor digest

`runtimeDescriptorDigest` 还覆盖 provider / model / preset / capability face。
那些会在**没有安装变化**时正常移动——比如新增一个模型预设。

比它会让这条检查动辄谎报，而会谎报的检查很快会被关掉（P-02）。
`artifactSetDigest` 不同 = 装出来的字节不同，正是复发的那一类。

## 门禁检查自己抓到过我两次

第一条版本有两个真缺陷，都是它自己报出来的：

1. 我把 `readIfExists` 当作「文件不存在返回 null」，但它返回 `''`。
   于是「旧打包文件已删除」这条断言永远认为文件还在。
2. 我把自测里的 fixture 字符串当成了「第二份实现」——
   测试文件里写 `export function normalizeInstalledProfile(...)` 就会让门禁红。

第二条尤其值得记：**会因自己的 fixture 判红的检查，很快会被当成噪声。**
现在收集器排除 `*.test.*`，和判据一起测。

## 验证

| 层 | 证据 |
|---|---|
| digest 一致 | 新配方开发根 `0a9a6e47` = 打包根；`runtimeDescriptorDigest = c963bc16` |
| 真实回合 | 开发根 `send` → `accepted`，`ADMISSION-PROBE state:"dispatched"` |
| 门禁 | 42/42（新增 2 项）；`sage-profile-normalization` 扫 409 文件 0 违规 |
| 反向自测 | 8 例：第二份实现 / 旧文件复活 / 事务内调用被删 / 调用早于 install / 单一家缺失 / 空射程 / 只调用不定义 |
| 变异验证 | 比对四条：相同→null、差一位→报出、改前开发根真实值→报出、记录缺失→undefined |
| 打包测试 | `native-projection-test` / `pnpm-install-artifacts-test` 迁移后仍 PASS |

## Consequences

- 门禁 40 → 42 项；`gate-scope.test.mjs` 有序名单同步。
- `materialize.spec.ts` 的精确 argv 断言更新（断言的意图是「frozen install」，未变）。
- **仍未覆盖**：
  - descriptor 的非 artifact 半变化
  - 记录来源本身可疑（记录可以来自错误的根）
  - 真机发送
- 本决策把「第五次靠真机发现」前移到本地与打包前，**不替代**真机验收。

## 方法

三次都是先取证再动手，其中一次取证推翻了我和编排者的初判：

原计划「双 pair」，取证实测发现它只在当前两个 artifact 代有效，
依赖变化即失效；而 unify-roots 从根因消除差异。判据从「能否解决」换成
「重建后是否仍有效」，结论就变了。
