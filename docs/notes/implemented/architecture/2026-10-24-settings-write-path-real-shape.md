---
title: settings 写路径批的真实构成——37 行复现不出来，能动的是 3 行
doc_type: architecture
module: sage-shell
topic: settings-write-path-real-shape
status: stable
created: 2026-10-24
updated: 2026-10-24
owner: self
source: human+ai
---

# settings 写路径批的真实构成

对应 ADR：[ADR-0398](../../../adr/ADR-0398.md)。

## Problem

计划把 C2 描述成「settings 写路径 **37 行**」。动手前先按 blocker 原文逐条归类，
结果与这个数字对不上：

| 组 | 行数 | blocker 实际说的是什么 |
| --- | --- | --- |
| WRITE | 3 | 字面写着「write path not assembled」 |
| AUTHORITY | 14 | `direct-provider-bypass` 或被对抗审计降级 |
| NOTIMPL | 29 | 子页内容从未装配（`writeEntry: null`） |
| 无标记 | 2 | 文案对齐 |

59 条 `QDR.P06.settings.*` 行里 48 条 blocked。「37」既不是其中任何一组，
也不是任何两组的和。**这个数字复现不出来。**

还有一层：AUTHORITY 的 14 行里 11 行被 [ADR-0381](../../../adr/ADR-0381.md) 卡住，
而该 ADR 至今是 `proposed`。那不是「还没做」，是「等 owner 裁定」。

所以可动的只有 AUTHORITY 里的 3 行。

## Decision

见 ADR-0398。这里只记两处判断。

### 三条 blocker 的说法先验证，再动手

三条降级 blocker 都写着一个具体理由。全部核实：

```
grep -rn createSettingsController test/   → 0 处
desktop-settings-r17c.spec.tsx 的 mount() → 4 次调用，全部不传 settings
```

blocker 说得对。它们各自写着重新取证的路径，其中两条写得足够具体到可以直接执行：

- `general.default`：「用 stubbed fetch 驱动真实 controller 的渲染测试，断言 header 在三态上的文案」。
- `appearance.entry`：「入口级测试，驱动真实路由」。

### 只记 2 行，不是 3 行

`general.entry` 的 blocker 要求「该入口有自己的、可观察的路由依赖」。
但入口是 PANES 表里的导航按钮，**它本身不发请求**——新测试驱动的移动的是
**面板 header 文案**，那是 `general.default` 那一行的事实。

同一份证据同时支撑两行，等于让一个观察替两件事背书。这与本批上一节
（OBS02 只记 7 行不记 13 行）是同一条纪律。

## Alternatives considered

**按「37 行」硬推。** 拒绝。那个数字指向不到的集合。按它排期只会得到一张
永远填不平的清单，且没人能说清差在哪。

**顺手把 ADR-0381 从 proposed 推成 accepted。** 拒绝。ADR-0381 的裁定权在 owner，
不在我。它涉及的 `/.sage/credentials` 与 `/.sage/model-config` 是凭证面与外部供应商面，
不是「顺手」。

**把 NOTIMPL 的 29 行也接上。** 拒绝并入。它们缺的不是写路径，是子页内容本身
（观察记录里根本没有那些页的控件），那是另一类工作，工作量也不在同一个数量级。

## Consequences

### 正面

- 3 行 AUTHORITY 里 2 行重新取证。矩阵 `applicationService` verified 26 → 28、
  blocked 166 → 164。
- 新增 `settings-controller-general.spec.tsx`，6 条。这是 `test/` 下**第一次**
  实例化 `createSettingsController`——此前 0 处。
- 三处变异验证：合并 read/unavailable 两分支、让坏 payload 谎称读成功、
  让未核验分支复用「已保存」文案，三处各自转红。

### 代价

- 两行仍是 `electronAcceptance` 与 `visualAcceptance` pending，`integrated` 未变（仍 13）。
- 新增 spec 依赖 `device-preferences` 的闭合 DTO（八键齐全、枚举值受限）。
  写错一个枚举值 payload 就判 unavailable——我在写这条时踩了两次（见下）。

### 我在这一批踩的三个坑

1. **`requested` 要八个键全齐。** 我只给了 `theme` 与 `density`，
   `hasExactKeys` 直接判 unavailable。测试红了，我先怀疑产品的分支逻辑，
   实际是我构造的 payload 不合法。
2. **枚举值不是任意字符串。** `language` 只能是 `zh|en`（我写了 `system`），
   `contentWidth` 只能是 `standard|wide`（我写了 `comfortable`）。
   改成合法值后才读到 `read`。
3. **`appearance` 入口的 label 是「外观与显示」不是「外观」。** 按错误 label
   查找返回 undefined，我最初把它读成了「入口不存在」。

前两个是同一类：**我以为自己知道 DTO 的形状，没有去读解析器。**
第三次是先读 `PANES` 表才发现的。

### 未覆盖（登记，不是完成）

1. `general.entry` 仍 blocked，理由已重写为真实的那一条。
2. AUTHORITY 剩 12 行：11 行等 ADR-0381，`appearance.entry` 之外的其余未动。
3. WRITE 3 行、NOTIMPL 29 行、无标记 2 行，全部未动。
4. 本批没有任何一行 `integrated`——三行都还差 EA 与 VA。
