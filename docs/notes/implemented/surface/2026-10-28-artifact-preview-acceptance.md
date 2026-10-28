---
name: artifact-preview-acceptance
description: S13 产物预览局部失败与 A05 产物版本/预览失败的真机验收与 owner 签字记录。当复核产物预览失败呈现或做 S13/A05 签字时使用。
---

# S13 预览局部失败 / A05 版本与预览失败 · 真机验收与签字

- 证据包：[读数](evidence/2026-10-28-artifact-preview-readings.json)
- 截图：[2026-10-28-artifact-preview-failed.png](evidence/2026-10-28-artifact-preview-failed.png)
- 修复决策：[ADR-0403](../../../adr/ADR-0403.md)
- 修复前记录：[预览打不开的根因](../process/2026-10-28-artifact-preview-open-blocked.md)

## 采集条件

| 项 | 值 |
| --- | --- |
| 应用 | `SAGE_TRIAL_MODE=1`，规范 `0700` 数据根 `sage-real` |
| provider | 真实 DeepSeek（非 fixture） |
| 触发 | 让模型 `write` 一个文件并 `present`，随后从磁盘删除该文件 |
| 读数来源 | `/.sage/state` 的 `artifacts.preview` 槽 + 界面 `[data-artifact-preview]` |

## 为什么必须先修才能取证

修复前 `artifacts.open` 一律返回 `projection-read-unavailable` / `stage=candidate-match`，
预览**走不到失败态**。两个叠加缺陷（解析器未接线 + bridge 抛出未转具名）已由
[ADR-0403](../../../adr/ADR-0403.md) 修好。

## 健康路径（对照）

| 读数 | 值 |
| --- | --- |
| open | `state: opened` |
| preview | `state: ready` |
| artifact | `report-demo.md`（markdown） |

## 失败路径

| 读数 | 值 |
| --- | --- |
| 制造方式 | 从磁盘删除 `vfail-demo.md` |
| open | `state: opened` |
| preview.state | `failed` |
| preview.code | `artifact-source-absent` |
| preview.retryable | `true` |
| 界面选择器 | `[data-artifact-preview=failed]` |
| 界面文本 | 打开失败：文件已不在工作区 |
| 按钮 | 重试 |

## S13 的判据：失败必须局部

同屏同时成立：

- 失败块只占预览区域
- 产物卡片仍显示 `vfail-demo.md / markdown / 98 B`
- 任务脉络、来源两块正常渲染

所以「失败范围限定在该预览内」成立——不是整页报错。

## A05 的判据：卡片与预览各自报状态

| 面 | 状态 |
| --- | --- |
| 卡片 | 保有最后一次观察到的版本（98 B / markdown） |
| 预览 | `failed` + `artifact-source-absent` |

两者不同步是正确的：卡片记录「曾观察到什么」，预览回答「现在能不能打开」。

## owner 签字

owner 于 2026-10-28 确认证据并签字，两条叶转 `integrated`。

## 未覆盖（不拿一条覆盖另一条）

- `artifact-version-changed` 分支：本轮只造了「源文件消失」，没有造「版本变了」。
  两条 code 走同一个 `fail()`，但按要求分别取证。
- 点「重试」后是否真的重读同一版本：未点击。
- `image` / `html` 走的 `readAll` 路径：已改走 `callAnswer`，未真机验。

## 已知限制

`artifacts` 的 records 是**进程内数组**：重启后记录为空，点旧产物返回
`artifact-unknown`。这是既有设计（卡片是观察结果，不是持久事实），
不在本次签字范围内。
