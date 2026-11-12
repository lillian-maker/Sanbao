---
title: DMG-06 验收移除 voice 相位（ADR-0474 删除批收口）
doc_type: other
module: packaging-sage
topic: dmg-06-acceptance
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# DMG-06 验收移除 voice 相位

## Problem

`accept-dmg.mjs` 无条件执行 `voice` 相位，但 ADR-0474（WP22 删除批）已删除语音设置 pane 与 `desktop-live-check.mjs` 的 voice 相位。0.1.2 打包验收到 third launch 时以 usage error 失败。验收契约钉住了一个已下线的产品面。

## Decision

- `accept-dmg.mjs`：删除 voice 整个 launch 块与 `result.voice`、cleanup 字段；knowledge 相位顺延为第三次启动。
- `promote-evidence.mjs`：`PHASES` 移除 `voice`。
- `release-evidence-fixture.mjs` 与 `promote-evidence-test.mjs`：同步三相位。
- `desktop-live-check.mjs` 的 treeStamp 断言翻转为「必须不存在」（c6755c96 已按 Figma 最终版删除欢迎页印章）。

保留的 settings.v1 写覆盖：first-save 的 onboarding POST+GET 回读、restart 的 device-preferences 指纹对。voice/general 族的 API 写路径仍在（settings.v1 兼容），但已无 UI 可达面，不再占用验收相位。

## Alternatives considered

- 保留 voice 相位、只删 pane 断言：voice 族写路径无 UI 可达，等于为幽灵能力维持测试面；且 promote-evidence 要求每相位三张截图，削减后仍需伪造视觉面。
- 把 voice 族写断言并入 restart：两族语义不同，合并会模糊相位职责。

## Consequences

- DMG-06 验收相位从四个减为三个：first-save / restart / knowledge。
- 历史含 voice 相位的验收证据不能再通过 promote-evidence；新证据按三相位生成。
- settings.v1 voice/general 写路径失去专项验收覆盖；如需恢复，应以可达 UI 面为前提另行立项。
