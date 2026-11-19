---
title: A14 语音输入承诺移除——后端 voice 设置族删除与迁移安全
doc_type: architecture
module: sage-shell
topic: voice-promise-removal
status: stable
created: 2026-11-19
updated: 2026-11-19
owner: self
source: human+ai
---

# A14 语音输入承诺移除（ADR-0499）

- 日期：2026-11-19
- 状态：implemented
- 决策记录：[ADR-0499](../../../adr/ADR-0499.md)
- 来源：A14 票据（`docs/plans/agent-modules.json`），用户指令「做 A14」

## Problem

A14 要求二选一：挂载 voice bundle 并提供麦克风，或移除设置中的无效承诺。

事实边界：

1. 可见承诺已被 ADR-0474 删除（语音页签、导航项、麦克风入口都不存在），但后端仍保留 12 键 voice 设置族：`/.sage/settings` 的 POST 接受 `family:'voice'`，密封存储读写该段，渲染层控制器投影无人消费的字段。
2. 挂载 voice bundle 只得到 host 侧 `ctx.speechToText` 服务——上游麦克风按钮属于 DSH Web client 的 slot，Sage 已关闭 web client 并自绘 composer。真正接线需要 host 挂载、新 bridge 端点、录音与重采样、main 权限 handler、打包 Info.plist 麦克风声明（当前打包链主动移除并断言缺席）、首次使用下载约 239 MB 模型；麦克风与 TCC 无法在 CI 验证。
3. Figma 最终版没有语音面（w5 矩阵 C09/C28/C29 已删），重开麦克风面与 ADR-0448/0474 冲突。

## Decision

1. **选 B**：本版不提供语音输入；不挂载 bundle、不加麦克风、不改打包隐私边界。
2. **删除后端 voice 族**：contracts 的 12 键类型/默认值/parser/reader、写请求成员、family 白名单与字段、store 读写行、路由分支、两处写回执 union、gate 逐字符串钉值。
3. **迁移两个 family 探针**：main 的 `isSettingsStoredRead` 改用 `general`；渲染层 `classifySettingsRead` 改为要求 `families` 为对象，各族走共享 reader。
4. **渲染层同步**：删 voice 字段，`SettingsVoiceState` 改名 `SettingsState`。
5. **死资产清理**：`.settings-voice-*` 死 CSS、失效的 `capture-o02-voice-shortcuts-visual.mjs`、矩阵与注释中的 “closed voice family”、产品手册三处“语音设置已落盘”。
6. **无数据迁移**：旧文档的 voice 段读取时忽略，下次保存整份重写丢弃；新增测试钉住旧文档可读且不复活。

## Alternatives considered

- **挂载 voice bundle + 麦克风（方案 A）**：得到 host 服务但 composer 仍需全新录音链路；打包隐私边界要反转并同步三处断言；239 MB 模型下载；TCC 不可在 CI 验证；与 Figma 最终版冲突。成本与风险远高于收益，且需要用户显式裁决偏离 Figma。
- **只删 UI 不动后端**：UI 已删，后端空转继续接受 `family:'voice'` 写入——「设置里有但用不了」在 API 层仍成立。
- **保留 voice 族留作将来**：字段无消费者、每份设置文档多带一段死数据，且每新增 family 都要继续携带它。
- **数据迁移脚本**：ADR-0474 已裁定残留不清理不迁移；读取侧宽容即可，不需要迁移。

## Consequences

- 设置只剩五个真实可写的族；`family:'voice'` 写入现在 400。
- 产品手册与代码不再声称语音功能；将来重启语音需要新的完整接线决策。
- 旧版本回退后语音设置回到默认值（下次保存已丢弃该段）。
- 验证：`settings-routes.spec.ts` 30 项通过，其中新增「旧文档携带已删除 voice 段仍可读且不复活」用例；全量单测 331 文件 / 3715 通过。
