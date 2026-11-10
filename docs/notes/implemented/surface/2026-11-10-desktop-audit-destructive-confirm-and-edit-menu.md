---
title: 桌面审计 P2-4/5/6 · 移除工作区原位确认、事项管理单一主操作、右键编辑菜单
doc_type: architecture
module: sage-shell
topic: desktop-audit-destructive-confirm
status: stable
created: 2026-11-10
updated: 2026-11-10
owner: self
source: human+ai
---

# 桌面审计 P2-4/5/6

- 对应 ADR：[ADR-0453](../../../adr/ADR-0453.md)；前序 [ADR-0450](../../../adr/ADR-0450.md)–[ADR-0452](../../../adr/ADR-0452.md)。
- plan.md 第 4、5、6 项（用户 2026-11-10「继续」）。

## Problem

1. F-009：工作区行「重命名」「移除工作区」同样式并列，移除是一次点击立即生效，无原位确认（审计视觉清单「单一主操作」不通过；Arc delete 行为：原位确认 + 可撤销）。
2. F-007：事项管理卡 7 个同权重按钮（批量归档×2 / 批量恢复 / 重命名 / 归档×2 / 恢复），无主操作；说明文案「归档、恢复、批量、重命名与分组均已接通；重命名经本机托管存储裁决并回读生效值」是工程口吻。
3. F-005：全应用右键无任何菜单。`desktop-context-menu.tsx` 实为输入舱「添加上下文」按钮菜单，与右键无关；渲染层与主进程都没有 `contextmenu` 处理。

## Decision

1. 移除工作区：按钮改 `danger-button` 样式；点击先在行内展开确认条「移除「X」的登记？目录与其中的文件保留在磁盘上。」+「确认移除」「取消」。取消不发请求；确认才调用 `mutateDesktopWorkspace({ kind: 'delete' })`。重命名与移除互斥展开。撤销留给 plan（需要主进程的注册回滚）。
2. 事项管理：归档的「已完成 / 已停止」从两个按钮改为一个「归档依据」select + 一个「归档所选 / 归档」主按钮，「恢复所选」为次级；卡片说明改为面向用户的文案。接线事实在本 Note，不在界面。
3. 右键：主进程 `webContents.on('context-menu')` 弹原生编辑菜单——可编辑字段给 撤销/重做/剪切/拷贝/粘贴/全选（按 editFlags 禁用），有选中文字给 拷贝，空白处不弹。内容相关右键菜单（消息、事项行）另立 plan 项。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 移除用系统 `dialog.showMessageBox` | 否 | 原位确认不打断上下文，Arc/HIG 对低风险可恢复操作的建议 |
| 立即移除 + 撤销条 | 后续 | 撤销需要主进程保存被移除的注册并支持回滚，本批不扩 Application Service 面 |
| 右键菜单做成渲染层自绘 | 否 | 编辑动作属原生角色，原生菜单与系统一致且零新组件 |

## Consequences

- 单测：`desktop-workspace-form.spec.tsx` 原 Q3-18 用例改为「先确认条→取消不发请求→确认后发请求」；`desktop-matter-admin.spec.tsx` / `plan-lifecycle.spec.tsx` 改为 select 归档依据 + 单一归档按钮；`app-menu.spec.ts` 新增右键菜单模板 2 条。`test/product-app` 与 `app-menu` 全绿。
- 真机复验：见下方。

## 复验读数（dmg sha256 8ee5350b…，安装后 verify-p4.json）

- F-009：点「移除工作区」出现行内确认条（确认移除 / 取消），取消后列表不变（工作区行 1→1；snapshot s2g1m091neohx9）。
- F-007：事项管理卡归档/恢复按钮为 ['批量归档所选事项', '批量恢复所选事项']，「归档依据」select 存在，「均已接通」工程文案不再出现（snapshot s1lbdwoownoehd）。
- F-005：任务输入框右键弹出 ['撤销', '重做', '剪切', '拷贝', '粘贴', '全选']（snapshot smudszwjvqdj3）；侧栏空白处右键不弹菜单。
- 本批打包签名的系统授权由用户当场批准。
