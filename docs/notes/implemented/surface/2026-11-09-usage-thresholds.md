---
title: 用量告警阈值接线：settings 第四族贯通五段链，参数控件首次接入真实场景
doc_type: note
module: sage-shell
topic: usage-threshold-family
status: implemented
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# 用量告警阈值接线

- 日期：2026-11-09
- 决策依据：[ADR-0446](../../../adr/ADR-0446.md) D1–D8
- 关联：[参数控件 Note](2026-11-08-parameter-field.md)（该 Note 结尾记录的「尚未接入」由本批关闭）

## Problem

ADR-0444 的控件没有接入任何场景。用户明确要求「现在就接线」，并同意阈值单独存放、不并入显示偏好。

接线要先定落盘位置。核查后否决了我自己先前的推荐（新开 `/.sage/usage/thresholds`）：

| 事实 | 影响 |
| --- | --- |
| 新增路由须同步 `route-authority-matrix.json` 与 `EXPECTED_ROUTES=76` | 那是并行会话刚改过的已审计安全面 |
| `main/index.ts` 已 1678 行，上限 1700 | 只剩 2 行余量 |

改用 settings 第四族：复用既有五段链，不新增路由，不碰路由矩阵。

## Decision

五段链逐段落点：

| 段 | 文件 | 改动 |
| --- | --- | --- |
| 契约 | `appservice/contracts.ts` | `UsageThresholdValues` / 读侧 / 闭集写解析 / 族集与写请求联合扩一项 |
| 路由 | `appservice/route-skeleton.ts` | `parseSettingsWrite` 增 `usage` 分支 |
| main 端口 | `main/app-service.ts` | 回执族名联合 + 校验器扩 `usage` |
| 领域存储 | `main/settings.ts` | 读侧默认与文档读、逐族合并 |
| UI | `settings-controller` + `usage-billing-page.tsx` | 读回 `usage`、`saveUsageThresholds`、`ParameterField` 两枚 |

`page.tsx` 把既有 `settingsController` 传给用量页——**没有新建控制器**。

## 实施中修掉的缺陷

### 1. 我推荐的落盘方案本身站不住（决策缺陷）

我先推荐新开独立路由，理由是「`DisplayPreferenceValues` 的注释写死是 display preference」。核查后发现我把 `/.sage/preferences`（显示偏好）与 `settings.ts`（语音/常规/快捷键）当成了同一个东西——`settings.ts` 并不是显示偏好。原意（阈值不混入显示偏好）保留，实现改为 settings 第四族。

### 2. 第一条断言是空断言（测试缺陷）

我写 `expect(voice.recordingMaxMinutes).toBe(30)`。但 `30` **就是** `VOICE_SETTINGS_DEFAULTS.recordingMaxMinutes`。变异测试证实：把 voice 段重置为默认值，该测试仍然绿。

改用 `correctionWords: ['sanbao-fixture','Sage']` 与 `realtimeShortcut` 这类**不等于默认值**的事实后，同一变异立刻判红。

### 3. 拒绝测试没测到拒绝（测试缺陷）

我用 `vi.stubGlobal('fetch', ...)` 在渲染后替换，想让 POST 失败。但控制器在 mount 时已捕获全局 `fetch`，替换无效——那次保存其实成功了，测试却断言它是拒绝。

改为桩内部读一个模块标志 `settingsRefusePost`，拒绝才真的发生。

### 4. 变异恢复覆盖了功能（工艺缺陷，最严重）

我用 `cp /tmp/x.bak 目标` 恢复变异。倒数第二次的备份早于后续编辑，一次 `cp` 把六个文件的 `usage` 实现连同测试一起冲掉。

后果：`tsc`、全量 3083、门禁 57/57 **全部报绿**，但功能不存在——测试也一起丢了，所以没有东西会变红。读数是真的，被度的东西是空的。

修法：恢复不再从可变备份 `cp`。先重建全部层，再用**固定锁存目录** `/tmp/sagelock`（9 个文件）并逐文件核对 `usage` 出现次数（0 即丢失）。之后每次变异只从锁存恢复，且恢复后立刻复核计数。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 新开 `/.sage/usage/thresholds` | 否决 | 触碰已审计路由分母；`main/index.ts` 无行余量 |
| 并入 `DisplayPreferenceValues` | 否决 | 该契约注释会变成假话 |
| 阈值存内存 | 否决 | 重启即丢 |
| 越界钳制到 0–100 | 否决 | 藏起输入错误 |
| 缺段视为读失败 | 否决 | 旧数据根全变不可读 |
| 保留嵌套三元式加分支 | 否决 | 写错槽位会静默丢数据 |
| 从可变 `/tmp` 备份 `cp` 恢复 | 否决 | 实测导致功能与测试同时丢失且全绿 |

## Consequences

- 正面：用量页可设两枚阈值，控件首次接入真实场景。
- 正面：旧文档缺 `usage` 段照常读作「没设告警」，保留 `savedAt`。
- 正面：`null` / 数字 / 不可用三态在控件、DTO、存储一致。
- 负面/代价：`settings.ts` 合并逻辑从三元式改逐族映射，改动面更大。
- 负面/代价：门禁字面量 pin 随族集合增长，每次加族同步两处。
- **未决：阈值不驱动任何提示行为。** 本批只做到「设了能存、能读回」。界面写称「剩余比例低于阈值时 Sage 会提示」，该判定逻辑不在本批，需另立批次。不得把这个控件当作告警已上线。
- 未决：ADR-0445 的近期加权仍未持久化。

## 验证

| 项 | 读数 |
| --- | --- |
| `npx tsc --noEmit` | 0 |
| `npm run build` | 0 |
| `npm run test` | **3083 passed / 1 skipped**（较上批 3074 增 9） |
| `npm run test:electron` | 47 passed / 1 skipped |
| `node scripts/gate.mjs --scope sage --mode quick` | **57/57** |
| `node --test scripts/gates/sage-route-authority.test.mjs` | 73 pass / 0 fail |

变异验证（每次均从锁存恢复并复核计数）：

| 变异 | 结果 |
| --- | --- |
| 删除 `parseSettingsWrite` 的 `usage` 分支 | 4 条判红 |
| 文档读忽略已存 `usage` 段 | 4 条判红 |
| 非 voice 保存把 voice 段重置为默认 | 1 条判红（修好空断言后才红） |
| `null` 渲染成 `0` | 1 条判红 |
| 断开保存端口 | 1 条判红 |
| 组件乐观回显用户输入 | 1 条判红（拒绝保存用例） |
| 回执发布但不应用新读数 | 全绿 → 等价变异（`authoritativeRead` 内已发布），改换上面的乐观回显变异 |

一次门禁假红已归因：load 51–59（8 核）、退出码 124 超时；失败用例 `sage-frame-policy-window.spec.ts` 只在 `test:electron` 的 47 条里跑且当时全过；负载回落后复跑 57/57。

## 机器可读决策

```json
{
  "decisions": [
    {"id":"N1","text":"我先前推荐的独立路由方案站不住：把显示偏好与 settings 文档当成了同一个东西。","constraints":["原意保留：阈值不混入显示偏好","实现改为 settings 第四族"]},
    {"id":"N2","text":"断言不得使用等于族默认值的期望。","constraints":["30 就是 VOICE_SETTINGS_DEFAULTS.recordingMaxMinutes","改用 correctionWords 等非默认事实"]},
    {"id":"N3","text":"渲染后替换全局 fetch 无法让控制器保存失败。","constraints":["控制器在 mount 时已捕获 fetch","拒绝须由桩内部标志触发"]},
    {"id":"N4","text":"变异恢复不得从可变备份 cp；须用固定锁存并逐文件核对计数。","constraints":["实测导致功能与测试同时丢失且全绿","计数为 0 即丢失"]},
    {"id":"N5","text":"门禁超时红须先看 load 与退出码，不按代码缺陷读。","constraints":["退出码 124 是超时","失败用例须单独复跑"]},
    {"id":"N6","text":"阈值尚未驱动提示行为，报告不得称告警已上线。","constraints":["只做到设定-存盘-回读","判定逻辑另立批次"]}
  ]
}
```
