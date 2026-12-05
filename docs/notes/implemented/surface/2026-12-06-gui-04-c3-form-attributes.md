---
title: GUI-04-C3 F04 表单属性与错误关联实施记录
doc_type: architecture
module: sage-shell
topic: gui-04-c3-form-attributes
status: stable
created: 2026-12-06
updated: 2026-12-06
owner: self
source: human+ai
---

# GUI-04-C3 F04 表单属性与错误关联实施记录

- 决策：[ADR-0621](../../../adr/ADR-0621.md)（accepted，D4）。
- 规范：[§3.2.10](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- 票据：[GUI-04](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- 审计：[GUI-04-C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md)。
- 状态：F04 六处属性级缺口已修复。F07 其余五项未开始。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f` 上的未提交工作树。

## Problem

F04 审计发现 6 个输入表单缺口。缺口都在属性或标记层：必填字段没有 `aria-required`；错误提示不是 live region；字段与错误说明没有 `aria-describedby` 关联；禁用保存按钮没有可读的原因。数据流、提交守卫与业务回调没有缺口。

## Decision

按 [ADR-0621](../../../adr/ADR-0621.md) D4 做定向修复。只加属性、局部说明与文案。没有重写控件，没有改数据形状。

1. MCP 表单：notice 加固定 `id` 与 `role`。错误用 `alert`，信息提示用 `status`。连接器标识格式错误补 `mcp-name-invalid` 原因码。预置卡片清空旧原因码。JSON 解析错误关联 JSON 输入；标识错误关联标识输入。文案统一为「连接器标识」。
2. 新建专家：专家名称、岗位名称、职责描述加 `aria-required`。创建按钮加 `aria-describedby`，指向常驻必填说明。说明只在第 7 步存在按钮时渲染。
3. 模型表单：接口地址、Model ID、API Key 加 `aria-required`。Model ID 与 API Key 的必填性按现有保存判据动态计算。新增 `saveBlockedReason`，在保存按钮旁用 `role=status` 说明当前阻塞原因。catalog 与只读回退不新增文案，避免同一事实两处说明。文件 798 行，`split('\n')` 为 799，低于 800 硬上限。
4. 收件渠道：飞书授权、企业微信验签、新建渠道三组必填字段加 `aria-required`。HMAC 签名密钥保持可选，不标记。三个保存按钮加 `aria-describedby`。复用现有说明段，补出必填边界与保存条件。
5. 自动化间隔：错误文案收为模块常量，`blocked` 链与字段错误共用一处。新增 `intervalInvalid`。间隔输入加 `aria-invalid` 与 `aria-describedby`。间隔错误从共享 `role=note` 段落拆为独立 `role=alert` 段落；其它阻断消息保持 `role=note`。
6. 首页开工卡：交付物与责任方标签补「（必填）」，输入加 `aria-required`、`aria-invalid` 与常驻说明关联。清空字段时动态渲染 `role=alert` 字段错误。新增文案进 `copy-catalog`；`use-quick-start` 的空值提示改为引用同一 key。

## Alternatives considered

- 使用原生 `required`：部分容器不是 `<form>`，模型表单的 Enter 提交会触发浏览器原生校验，改变现有静默禁用行为。拒绝。
- 批量重写表单控件或新建通用表单组件：超出 F04 审计的定向范围。拒绝。
- 给每个错误加 toast 或独立错误摘要：会制造第二套反馈通道。拒绝。
- 只在按钮 `title` 上写阻塞原因：键盘与读屏都不稳定。拒绝。

## Consequences

- 六处表单现在向辅助技术暴露必填语义、错误关联与动态错误播报。
- 收件渠道的三组表单使用同一缺口修法。企业微信 HMAC 字段保持可选事实。
- 首页字段错误按当前值实时推导。用户清空字段后立即看到错误，不必先点「开始执行」。提交守卫仍由 `use-quick-start` 负责。
- 已知限制：知识库列表 panel 等 F02 限制不变。F07 剩余五项不改。禁用按钮不可聚焦，可见说明是主要通道。
- 视觉、布局、导航与业务回调不变。

## Verification

### Red

审计逐项确认六处缺口：必填字段无标记、错误无 live 语义、字段与错误无关联、保存按钮无阻塞说明。见[C 审计](../../proposed/surface/2026-12-06-gui-04-c-audit.md#f04--输入表单)。实施前的只读复核再次确认六处仍存在。

### Green

8 个相关 spec 共 266/266 通过，退出码 0。覆盖 MCP 表单两种错误、专家向导、模型表单、收件三组表单、自动化间隔、首页开工卡与行数硬上限。日志：`tmp/outputs/gui-04-c-20261206/f04-tests.log`。

新增断言：

1. MCP：标识错误与 JSON 错误的 notice 为 `alert` 且字段 `aria-describedby` 指向 notice；预置提示为 `status` 且无原因码。
2. 专家：三个字段 `aria-required=true`；创建按钮描述指向必填说明。
3. 模型：三个字段必填标记与阻塞文案随输入切换；Model ID 录入后标记变为 `false`。
4. 收件：三组必填字段与保存按钮说明；HMAC 字段无必填标记。
5. 自动化：间隔为 0 时 `aria-invalid=true`，错误元素 `role=alert`，文案只出现一次。
6. 首页：默认值下显示常驻说明；清空交付物后字段 `aria-invalid=true`，错误元素 `role=alert`；恢复值后错误消失。

### Typecheck 与 build

包根 `pnpm run typecheck` 退出 0。包根 `pnpm run build` 退出 0。`desktop-bundle.js` 为 3,285,783 B，低于 3,600,000 B。日志：`tmp/outputs/gui-04-c-20261206/f04-typecheck.log` 与 `f04-build.log`。

### 实窗

隔离实例使用本机 `tmp/outputs/gui-03-c-20261206/app-root`。实窗脚本报告 22/22 断言通过。报告：`tmp/outputs/gui-04-c-20261206/window/f04-report.json`。日志：`tmp/outputs/gui-04-c-20261206/f04-window-check.log`。

覆盖：

1. 新建专家第二步：三个字段 `aria-required=true`，创建按钮描述指向常驻说明。
2. 自动化：间隔改为 0 后输入 `aria-invalid=true`，错误元素 `role=alert`，Chromium AX 树存在未忽略的 alert。
3. 收件抽屉：飞书两项、企业微信校验密钥、渠道名称均为必填；三个保存按钮描述指向对应说明；HMAC 字段无必填标记。
4. 模型表单：接口地址、Model ID、API Key 均必填；阻塞文案从接口地址切换到 Model ID。
5. MCP 表单：标识错误与 JSON 错误的 notice 为 `alert`；两个出错字段均关联 notice。
6. 首页开工卡：两个字段必填与常驻说明；清空交付物后错误 `role=alert`、输入 `aria-invalid=true`。

### 标准 gate

仓根 `pnpm run gate` 为 66/66，退出码 0。objects expected/discovered/checked 均为 1411，skipped=0，failed=0。日志：`tmp/outputs/gui-04-c-20261206/f04-standard-gate.log`。退出码：`tmp/outputs/gui-04-c-20261206/f04-standard-gate-exit.json`。

门禁前的 15 个源码与测试哈希在门禁后复算一致。清单：`tmp/outputs/gui-04-c-20261206/f04-pre-gate-hashes.txt`。

### 未运行

F07 剩余五项未开始。侧栏弹窗未迁移。`gate:full` 两项未运行。真实宿主与安装未验收。未提交、未推送、未打包。

门禁后只更新本记录与状态链接。产品源码与测试未再修改。没有再次运行整套 gate；门禁后另跑文档链接、ADR 索引与账本检查。
