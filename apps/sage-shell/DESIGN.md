---
title: Sage 桌面端设计规则
doc_type: other
module: sage-shell
topic: design-system
status: stable
created: 2026-11-16
updated: 2026-11-16
owner: self
source: human+ai
---

# Sage 桌面端设计规则

规则、数值和理由写在同一处。决策来源：[ADR-0491](../../docs/adr/ADR-0491.md)。

## 定位

Sage 是任务型产品界面。界面服务于「交办一件事并看到结果」。精确和克制优先于装饰。

## 话术

- 每条状态文案回答三件事：发生了什么、对用户意味着什么、下一步点哪里。
- 机器原因码不进入可见句子。写动作的拒绝走 `explainRefusal`；只读态放 `data-reason`。理由：用户读不懂原因码，但排查需要它。
- 不使用内部术语：Host、Matter、Session、Playbook、Trigger、回读、投影。
- 界面只陈述已交付的事实。未接通的能力写「即将支持」或隐藏。

## 字号

七级：11 / 12 / 13 / 14 / 16 / 20 / 28 px。

| 用途 | 字号 |
| --- | --- |
| 徽标、键位提示 | 11 |
| 辅助说明 | 12–13 |
| 正文、控件 | 14 |
| 区块标题 | 16 |
| 页面标题 | 20 |
| 首页问候、首启标题 | 28 |

理由：此前有 19 种字号，标题与正文拉不开层级。头像内的首字不属于文字层级，随头像尺寸缩放。

## 圆角

四级：6（控件）/ 10（卡片内的块）/ 14（卡片）/ 999（胶囊）px。

## 颜色与层次

- 所有颜色来自 `theme-tokens.ts` 的语义变量。样式表不写字面色值。
- 每屏一个实心主按钮；其余用描边或文字按钮。
- 一个区块只用一种层次手段：边框或阴影，不叠加。

## 状态

- 空态与不可用态使用 `StatePanel`。失败读数不得显示成空列表，并且要带「重试」。
- 技术细节（运行读数、原因码日志）默认折叠，保留在 DOM 中。

## 窗口与安装

- macOS 使用 `hiddenInset` 标题栏；拖拽区内的每个控件显式 `no-drag`。
- DMG 安装窗口的版式是卷名的纯函数，见 [ADR-0492](../../docs/adr/ADR-0492.md)。

## 机制

- `test/product-app/desktop-copy-voice.spec.ts`：原因码插值的逐文件上限，只减不增。
- `test/product-app/desktop-design-scale.spec.ts`：字号与圆角的逐文件上限，只减不增。
- `scripts/css-comment-strip.mjs`：样式表注释不随包发出；包体预算 5,400,000 字节。
