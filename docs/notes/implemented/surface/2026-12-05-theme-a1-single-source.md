---
title: 当前主题解析与对应风格预览同源
doc_type: architecture
module: sage-shell
topic: theme-a1-single-source
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# GUI-03-A1 当前主题同源

- 决策：[ADR-0616](../../../adr/ADR-0616.md)。
- 规范：[§3.2.5](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#325-gui-03-a1-当前主题同源2026-12-05)。
- 票据：[GUI-03-A1](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-a1--当前主题解析与预览同源)。
- 当前状态：核心实现、定向测试、构建、受控实窗与标准gate通过；A1工程验收已收口。不标全局风格完成。
- 基线：`b2561211789af9466484b25f1a08f379a310f44f`上的当前工作树；既有未提交改动保留。

## Problem

四个非标准风格在深色CSS中重新覆盖17个表面、文字、描边和按钮角色。旧resolver仍返回浅色覆盖值。设置风格卡全部读取当前根主题；首启明暗示意忽略选中风格。

系统明暗刷新还有既有闭包错误：订阅收到新快照，却使用挂载时快照重新写root。新增测试复现首次dark观测被写成light。未知明暗曾被猜成light。

## Decision

1. 提取同一深色覆盖决策供CSS与resolver消费。生成theme、style、density样式与改前逐字节相同。
2. 设置卡只局部展示对应风格的raised/action；首启示意用所选风格解析。system保留浅深双栏。
3. 订阅将当次快照传给root预览；未知明暗保留unknown并隐藏卡片色块。不猜测系统明暗。
4. 不改保存、取消、拒绝恢复与旧dark存储格式。首启旧dark的历史选择规则保持原样，不自动迁移；未声称该路径完整升级。

## Alternatives considered

- 用旧resolver回写根主题：拒绝，改变当前视觉。
- 复制新色板给预览：拒绝，会重新漂移。
- 所有主题值直接内联到产品根：拒绝，绕过既有token归属；动态颜色仅限局部示意。
- 未知时猜light：拒绝，系统可能为dark。
- 同时换字体、默认密度与五套头像：拒绝，未通过各自来源、兼容与画质签认。

## Consequences

- A1只证明当前输出同源，不证明新Figma值、全量可访问性或头像接入。
- 标准主题输出不变，但system新观测不再被旧闭包反写。
- 无有效明暗时不展示对应风格色块，卡片名称与既有选择入口保持。
- 不改左导航结构、对端page.tsx、MCP交接修复、字体、密度、头像、IPC或预算。

## Verification

### Red / Green

- 首轮3项新增Red：resolver的`sharp-electric.dark.canvas`为`#ffffff`而实际为`#0f151c`；设置色块没有对应风格局部颜色；首启fashion浅色仍为`#ffffff`而非`#fcfbf9`。
- 第二轮2项Red：system首次有效dark被旧快照写成light；未知明暗色块仍显示。
- 修改旧overlay断言，使其显式核对深色CSS最终覆盖；保留全部角色、来源及对比度仪器，不减少断言射程。
- 包根运行`node scripts/test.mjs run test/product-app/desktop-settings-view.spec.tsx test/product-app/desktop-login-onboarding.spec.tsx test/style-matrix.spec.ts test/theme-tokens.spec.ts test/desktop-device-preferences.spec.ts test/display-theme.spec.ts test/preferences.spec.ts`：7文件82项通过。
- 包根`pnpm run typecheck`与`pnpm run build`退出0。renderer file为3,275,362 B，低于3,600,000 B。

### 受控实窗

使用编译产品与真实Chromium样式计算；宿主状态、偏好和内容源受控，不是安装版或真实服务验收。

- [改前根主题读数](../../../../tmp/outputs/theme-a1-20261205-200848/baseline-window/tokens.json)：12组，每组35角色；四个深色非标准风格各17项resolver差异。
- [最终根主题与设置卡](../../../../tmp/outputs/theme-a1-20261205-200848/green-v2-window/report.json)：12组×35角色与改前相同且与resolver相同；浅深各5张设置卡的实际背景和按钮示意匹配。
- [最终首启](../../../../tmp/outputs/theme-a1-20261205-200848/onboarding-v2-window/report.json)：5风格×浅/深/system，共15个示意；所有rect填色与输入描边匹配，1440与800宽度无水平溢出。
- [最终CSS回落](../../../../tmp/outputs/theme-a1-20261205-200848/fallback-v2-window/report.json)：48组合，对照独立改前stylesheet；missing/unknown/light/dark属性与系统明暗媒体条件组合均保持当前CSS输出。不将unknown媒体回落称为已观测的有效主题。
- [设置真实200%缩放](../../../../tmp/outputs/theme-a1-20261205-200848/zoom-window/report.json)：窗口内容1280，实际CSS视口640；5张卡片有非零宽高且位于水平边界内，对应深色示意匹配。未记录卡片纵向位置，截图未展示卡片；不证明5张卡片均在可视区，也不证明全部键盘或辅助技术通过。
- [system刷新](../../../../tmp/outputs/theme-a1-20261205-200848/system-v3-window/report.json)：dark→light重开刷新后root与5张示意一致。首轮失败确认旧闭包；修复后第二轮仅因返回页面不保证`.session-page`而超时，改为验证设置已退出，不改变产品导航。
- [外围回归](../../../../tmp/outputs/theme-a1-20261205-200848/chat-regression-v4/report.json)：93呈现检查、56分层组合、7状态、2真实200%缩放、14侧聊组合、36场景；console与failedLoad均0。两次几何等待失败原因未确定，保留失败样本；未改产品布局或放宽断言，连续采样复跑通过，不称根因已修。

### 标准gate

- 仓根运行`pnpm run gate`：66/66项通过，退出码0；quick模式核对1408个对象，skipped=0、failed=0。[原始输出](../../../../tmp/outputs/theme-a1-20261205-200848/standard-gate.log)与[退出码](../../../../tmp/outputs/theme-a1-20261205-200848/standard-gate-exit.json)分别保存。
- quick不含`sage-release-worktree-clean`与`sage-idle-render`。标准gate不替代安装、真实宿主或全量视觉验收。
- 门禁后仅更新本记录与执行票据。6个本片源码/测试文件与门禁前哈希一致；未声称记录更新后重跑整套门禁。

### 未运行

`gate:full`、真实宿主/MCP服务、安装验收、新Figma角色、字体替换、默认密度与五套头像。未提交、推送或打包。
