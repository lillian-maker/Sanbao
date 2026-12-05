---
title: GUI-03-C 默认密度跟随风格实施记录
doc_type: architecture
module: sage-shell
topic: gui-03-c-density
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-03-C 默认密度跟随风格实施记录

- 决策：[ADR-0619](../../../adr/ADR-0619.md)（accepted）。
- 规范：[§3.2.8](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#328-gui-03-c-默认密度与旧偏好兼容2026-12-06)。
- 票据：[GUI-03-C](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-c--默认密度与旧偏好兼容)。
- 准入提案：[Note](../../proposed/surface/2026-12-06-gui-03-c-density-admission.md)。
- 状态：请求态模型、投影、偏好兼容、定向测试、构建、实窗与标准 gate 已通过。工程验收收口。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

`density` 原先只有 `comfortable | compact`。默认值是 `comfortable`。该值直接作为应用事实。

产品要求默认密度跟随风格。旧请求值无法表达“跟随”。

旧 v2 记录无法区分显式 `comfortable` 与旧默认 `comfortable`。迁移会静默重写可能的显式选择。

`bootstrap` 的 `display.density` 是封闭两值形状。直接透传 `follow` 会让整个 bootstrap 读失败。

逐风格映射没有节点或设计证据。不得写入猜测值。

## Decision

按 [ADR-0619](../../../adr/ADR-0619.md) D1–D5 实施。

1. 请求密度增加 `follow`。有效密度仍为 `comfortable | compact`。唯一表 `STYLE_DEFAULT_DENSITY` 解析跟随值。显式值优先。旧 `dark` 使用 `sage` 映射。
2. 初始映射六个键全部为 `comfortable`。`compact` 映射仍需独立证据与签认。
3. 旧 v2 记录的具体值视为显式覆盖，原样保留。缺失记录默认 `follow`。非法值沿用逐字段回退。
4. 存储壳保持 `sage.preferences.v2`。旧版本把 `follow` 降级为 `comfortable`，其他八项保留。
5. root `data-sage-density` 与 bootstrap `display.density` 只投有效两值。请求值只经 device-preferences GET 的 `requested` 暴露。不新增 IPC 或 DTO 字段。
6. 设置页增加“跟随风格”。预览按同一 resolver 投有效值。保存回读仍是唯一权威。

## Alternatives considered

- 独立 `densityMode` 字段：需要迁移与缺失字段处理。拒绝。
- 旧 `comfortable` 迁移为 `follow`：静默重写显式选择。拒绝。
- 语义猜测 `compact` 映射：无证据。拒绝。
- 存储版本升到 v3：旧版本会锁死设置页。拒绝。
- renderer 直接投 `follow`：CSS 无规则。拒绝。

## Consequences

- 跟随机制可用。初始五风格视觉与今天一致。`compact` 仍来自显式选择。
- 未来改映射只改一张表与 fixture。用户记录不迁移。
- 降级旧版时丢失跟随标记并回到 `comfortable`。测试证明其他八项保留。
- 本片不证明全量可访问性、真实宿主、安装或发布。

## Verification

### Red

包根运行 `node scripts/test.mjs run test/density-follow.spec.ts test/preferences.spec.ts test/bootstrap-routes.spec.ts test/device-preferences-routes.spec.ts test/desktop-device-preferences.spec.ts test/product-app/desktop-settings-view.spec.tsx`。

结果为 6 文件失败、12 项失败、61 项通过。失败覆盖：缺少 `resolveEffectiveDensity` 导出、默认值仍是 `comfortable`、POST 拒绝 `follow`、GET/root 拒绝 `follow`、bootstrap 把 `follow` 投进封闭 DTO、设置页缺少第三项。原始日志：`tmp/outputs/gui-03-c-20261206/red-tests.log`。

### Green

补齐写入侧 `PREFERENCE_VALUES.density` 后，同一组 6 文件 73/73 通过，退出码 0。日志：`tmp/outputs/gui-03-c-20261206/green-tests-v2.log`。

修正值键标签冲突后，最终同组 6 文件 73/73 通过，退出码 0。日志：`tmp/outputs/gui-03-c-20261206/green-tests-final.log`。

外围回归 11 文件 301/301 通过，退出码 0。覆盖 settings routes、desktop client/page、theme tokens、settings controller、suggestions、attention、settings profile、session、login onboarding。日志：`tmp/outputs/gui-03-c-20261206/regression-tests.log`。

### Typecheck 与 build

首轮 `pnpm run typecheck` 退出 2。根因是值键标签表已有 `terminalTheme` 的 `follow: '跟随应用'`，新增同键重复。密度控件使用自己的选项标签，因此移除值键表里的重复项。第二轮退出 0。日志：`tmp/outputs/gui-03-c-20261206/typecheck-v2.log`。

包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,280,531 B，低于 3,600,000 B。日志：`tmp/outputs/gui-03-c-20261206/build.log`。

### 实窗

隔离 dev 根：`tmp/outputs/gui-03-c-20261206/app-root`。首启通过产品界面完成。实窗脚本报告 19/19 断言通过。报告：`tmp/outputs/gui-03-c-20261206/window/report.json`。

关键读数：

1. 新根请求密度为 `follow`，root 有效密度为 `comfortable`。
2. 密度控件出现“跟随风格 / 舒适 / 紧凑”三项，“跟随风格”选中。
3. 预览“紧凑”只改 root，不写 GET；保存后请求与 root 均为 `compact`。
4. 显式 `compact` 下切换风格，root 仍为 `compact`。取消预览恢复权威值。
5. 恢复 `follow` 并切到 `fashion-editorial` 后，root 仍为 `comfortable`。保存后请求为 `follow` + `fashion-editorial`。
6. 真实 `webContents.setZoomFactor(2)` 下，三项密度控件均可见、中心命中；`follow` 仍解析为 `comfortable`。
7. 同根重启后，请求仍为 `follow` + `fashion-editorial`，root 仍为 `comfortable`。

### 标准 gate

首轮仓根 `pnpm run gate` 为 65/66，退出码 1。唯一红项是 `adr-agent-records`：ADR 状态更新后未重建派生账本。`sage-shell-quality` 通过。日志：`tmp/outputs/gui-03-c-20261206/standard-gate.log`。

按脚本重建账本后复跑：66/66 通过，退出码 0。objects expected/discovered/checked 均为 1409，skipped=0，failed=0。日志：`tmp/outputs/gui-03-c-20261206/standard-gate-v2.log`。退出码：`tmp/outputs/gui-03-c-20261206/standard-gate-v2-exit.json`。

门禁前记录的 12 个源码与测试哈希在门禁后复算全部一致。清单：`tmp/outputs/gui-03-c-20261206/pre-gate-hashes.txt`。

### 未运行

`gate:full` 的两项 `sage-release-worktree-clean` 与 `sage-idle-render` 未运行。真实宿主服务、MCP 业务、安装与发布未验收。旧版本可执行文件的降级行为只在文档记录，本构建无法执行旧二进制。未提交、未推送、未打包。

### 证据边界

实窗使用隔离 dev 根与试用模式。未调用真实模型。设置密度行为来自真实 renderer 与 main 进程。重启是真实进程重启。

门禁后只更新本记录与状态链接。产品源码、测试与 fixture 未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
