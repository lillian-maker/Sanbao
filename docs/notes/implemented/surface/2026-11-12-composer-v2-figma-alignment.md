---
title: Composer v2——Figma 对话框重构（资料/专家/技能三入口 + 绑定行 + 圆形上下文环）
doc_type: other
module: sage-shell
topic: desktop-composer
status: stable
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# Composer v2（Figma 最终版会话页输入区）

## Problem

旧 composer 把控件全塞进卡内（+菜单五类、选择文件钮、ModelSelector、三文字钮），卡下只有状态文本；Figma 最终版是「卡内三入口 chip + 发送，卡下主责/模型绑定读数 + 环形用量」。同时存在伪建议 chip（硬编码三条与当轮无关）、常驻免责文案、64px 定高 textarea。

## Decision

按批准的 P1 方案重构，信息架构改为「草稿面 + ContextBundle 入口 + SessionBindings 读数」：

- 卡内底行：`资料`/`专家`/`技能` 三个 `composer-entry` chip（互斥弹层）+ 发送钮。目标/计划模式不再有常驻入口——`/goal` `/plan` 斜杠命令走同一 `pickMode()` 且能力更强；已激活模式仍以 chip 显示。
- `资料` 菜单 = 上传附件（原 pick→upload 链路）+ 工作区文件引用/修改稿（原搜索→引用链路），两通道合并为一个入口。
- `技能` 菜单 = 技能 + 插件（同属 inputSelections 投影），沿用原勾选语义。
- `专家` chip 与卡下 `主责：X▾` 共用同一 roster（EXPERT_REGISTRY + fetchCustomExperts 懒加载），选择写入 page.tsx 的 activeExpert 槽位；chip 预设注入逻辑不变。
- 卡下绑定行：`主责：{alias|Sage 助手（自动）}▾` · `模型：{route}▾`（ModelSelector `binding` 变体，档位/备选/推理强度全保留在弹层）· 右端 `ComposerContextRing`。
- 上下文环：SVG 圆环 18px，`role="progressbar"`，阈值 60/85（warning/danger），正常态 `--sage-action` 安静蓝；无投影不渲染；title 带 token 原值。
- textarea：`field-sizing: content` 自适应（min 28px / max 240px），placeholder 随专家 `回复{alias}，或补充要求…`。
- 执行中：`追加到队列`（有草稿时）+ `停止生成` 双钮并显；发送钮保持 disabled（P7-O2 契约不变）；`继续会话` 仅 paused 态出现（无暂停横幅，保留单文字钮）。
- 删除：desktop-context-menu.tsx（拆为 composer-materials-entry / composer-inputs-entry / composer-expert-picker / composer-bindings-row / composer-context-ring）、选择文件钮、+菜单、会话内伪建议 chip、常驻免责文案；`.context-usage` 文本与 `.context-usage` 死 CSS 移除。
- 保留：`.composer-status-line` 仅两种实义——uncertain 警告、无会话时「发送后会先生成开工确认卡」发送契约披露（desktop-page.spec 锁定，ADR-0449）。

## Alternatives considered

- Devin 式单按钮隐式排队：否决——停止生成是高危操作，埋进「清空草稿才出现」的路径不诚实；双钮并显让停止永远可见。
- 目标/计划保留 composer 入口：否决——/goal /plan 同源且更强，Figma 只有三个入口。
- 环形阈值 70/90：用户裁决改 60/85。
- 「本机试用」徽标：用户裁决不做。
- 建议 chip 接真实 follow-up 投影：无生产者，删除硬编码伪建议。

## Consequences

- `desktop-context-menu.tsx` 删除；其五类入口由三个 entry 组件承接，键盘行为（Escape 焦点归还、ArrowLeft 返回）保留。
- 文件引用 pick 后子菜单不自动关闭（读取/修改稿是后续动作），自动关闭收敛到生成修改稿成功后的 `close()`；paper-tiger Wave 101-102 断言同步更新。
- composer 相关 CSS 新增块放 styles-overhaul.ts（Wave 139 <800 行契约）；styles.ts 现 779 行。
- 新 spec `desktop-composer-v2.spec.tsx` 9 例：绑定行默认态、环三档阈值、专家选择器正/反向、执行中双钮、paused、chips 纪律。注意 `button[aria-label="专家"]` 与侧栏导航行同名，测试须用 `.home-composer` 作用域。
- 打包未做：安装态仍是 0.1.2，composer v2 只在源码层；下次出包生效。
