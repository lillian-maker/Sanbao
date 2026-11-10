---
title: 桌面审计小修一批 · 签出拒绝文案与路径、开工卡取消按钮名、chip 移除按钮命中区；F-010/F-017 判为测量误报
doc_type: architecture
module: sage-shell
topic: desktop-audit-small-fixes
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# 桌面审计小修一批

- 对应 ADR：[ADR-0454](../../../adr/ADR-0454.md)；前序 [ADR-0450](../../../adr/ADR-0450.md)–[ADR-0453](../../../adr/ADR-0453.md)。
- 用户 2026-11-10「同意下一批建议」（plan.md 第 2 组）。

## Problem

1. F-014：签出或身份未就绪时发送，输入舱通知「发送尚未接通：状态读取被拒绝（identity-refresh-unavailable）…」——原始码直出且没有恢复路径。同族：首页「服务状态」横幅「服务未允许本次状态读取：<code>」与工作区列表 blocked 文案「状态读取被拒绝（code）」（第一轮 dmg b9bcdd2b… 复验时发现横幅仍直出码）。
2. F-012：开工确认卡「取消」按钮 aria-label 为「取消开工」，可见文字为「取消」，名称与可见标签不一致（WCAG 2.5.3）。
3. F-020（本批新登记，P3）：输入舱上下文 chip 的「×」移除按钮命中区 19–20 px（专家 / 技能 chip），低于本审计 20 px 门槛，也低于 macOS 常见 24 px 点击目标。
4. F-010 与 F-017 复核为误报：F-010 的「标签在输入框下方」是裁剪边界截到了上一字段的输入框，源码中标签始终在字段上方（`new-matter.tsx:233-239`）；F-017 的「有活动事项。先接入…」是正则把「当前没有活动事项。先接入…」截掉了前三个字，原文案自洽（`session-controller.ts:180`）。

## Decision

1. 拒绝文案按身份族分流：`identity*` → 「发送尚未接通：尚未登录或登录状态未就绪，打开「账号与设置」完成登录后重新发送，草稿已保留。」；其余 → 「发送尚未接通：状态读取被拒绝，本次未发送，草稿已保留。可在「帮助与诊断」查看原因。」。原始码不进正文（与 ADR-0450 D3 同则）。首页「服务状态」横幅按同一族分流：identity* → 「尚未登录 … 打开「账号与设置」完成登录后重新读取」；其余 → 「读取被拒绝 … 原因可在「帮助与诊断」查看」，码留 `data-reason`。工作区列表 blocked 文案同步去码。
2. 开工确认卡取消按钮去掉 aria-label，名称即可见文字「取消」（帧 04 原文）。
3. chip 移除按钮 `min-width/min-height: 24px`，用负外边距保持视觉尺寸不变。
4. F-010、F-017 在 issues.csv 标「不成立（测量误报）」并保留行与依据；视觉清单「控件尺寸」列把高/宽 <12 px 的节点视为折叠/离屏/装饰条（不适用），而不是不通过。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 在拒绝通知里放「去登录」按钮 | 后续 | 通知是状态行，不承载动作；先给路径，按钮进入帮助与诊断面板统一处理 |
| chip 按钮直接放大视觉尺寸 | 否 | 改变 chip 版式；命中区与视觉区分离是常见做法 |
| 删除 F-010/F-017 行 | 否 | 审计规则：台账行不删，标状态写依据 |

## Consequences

- 单测：`desktop-matter-admin.spec.tsx` 改为新文案 + 签出态用例；`test/product-app` 522 passed。
- 真机复验：见下方。

## 复验读数

- dmg：`Sage-0.1.1-internal-arm64.dmg` sha256 `b38624dec7801758…`（packaging-sage 链，本机自签内测）。
- F-012：开工确认卡按钮读数「取消」「开始执行」，无「取消开工」（snap `s2wt631q5pbgu7`）。
- F-014：签出后发送通知「发送尚未接通：尚未登录或登录状态未就绪，打开「账号与设置」完成登录后重新发送，草稿已保留。」；首页服务状态横幅「尚未登录 / 状态读取需要登录身份；打开「账号与设置」完成登录后重新读取。」，正文无原始码，码在 `data-reason`；⌘Q 重开试用身份自动恢复（snap `sszbae8iivccl`、`s1xtso3ipgu4b9`）。
- F-020：专家 chip「移除专家 天时」按钮实测 25×24 px（snap `sf5stbcecgpfy`）。
- F-010 / F-017：复核为测量误报，台账标「不成立」并保留依据。
- 测量事故：`packaging-sage/staging/accept-gateB/installed/Sage.app`（11-02 旧构建）常驻，LaunchServices 对 `com.lute.sage` 解析不唯一，曾使三轮复验读到旧渲染。审计驱动已改为按 `/Applications` 进程 pid 过滤窗口并直接 exec 启动。
- `pnpm run gate` 59/59；`test/product-app` 522 passed；`audit-check` PASS（issues 20）。
