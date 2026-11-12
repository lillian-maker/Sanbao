---
title: Composer C1——单卡片化、单按钮 morph、模型真名、会话工作区目录导入
doc_type: other
module: sage-shell
topic: desktop-composer
decision_status: accepted
created: 2026-11-12
updated: 2026-11-12
owner: self
source: ai
---

# Composer C1 单卡片化

## Problem

真机对照发现四处与 Figma/Devin 范式的偏差：

1. 绑定行（主责/模型/上下文环）渲染在卡片外下方，卡片底边与外框底边不齐；瞬态通知与常驻绑定读数争位置。
2. 模型标签用「默认模型」「自动」占位，没有展示真实路由名。
3. 执行中是「追加到队列 + 停止生成 + 发送任务（禁用）」三钮并列，发送钮在执行中仍存在且需要禁用来防 backend refusal；暂停态再加第四个「继续会话」文字钮。
4. 资料菜单没有任何方式把本地目录挂为会话工作区——用户无法导入项目路径。

## Decision

**单卡片**：`ComposerBindingsRow` 移入 `.composer` 卡片内成为最后一行（`border-top` 分隔），卡片底边即外框底边。`pickNote`/`notice` 等瞬态状态行保留在卡片内、绑定行之上，不再与绑定读数争位。「已进入收件箱…」等提交回执仍走 session-controller 的 notice 通道——它在卡片内是状态行，不占绑定行；消息流系统事件/toast 化归 A1 批次，本批不动通知机制。

**模型标签**：binding 变体显示 `模型：{selectionLabel(catalog)}`，复用页面 signed-in 预读的 `catalogDefault`；未读目录显示「未知」，绝不显示占位路由名。aria-label 同步为 `模型：{label}`。selector 仍保持懒加载（菜单首次打开才读 catalog）——曾尝试挂载即读，被「signed-out 不发 catalog 请求」的门禁契约否决，已回退。

**单按钮 morph**：工具行右侧只保留一个 `data-composer-action` 主按钮，四态互斥——

| 状态 | 渲染 | 动作 |
| --- | --- | --- |
| 空闲 + 草稿 | 发送任务 ↑ | `submit()`（含斜杠展开/专家前缀） |
| 执行中 + 草稿 | 追加到队列 ↑ | `onAction('send')`（transport 固定 `mode:'queue'`） |
| 执行中 + 无草稿 | 停止生成 ■ | `onAction('stop')` |
| 暂停 | 继续会话 ↻ | `onAction('resume')` |

禁用条件与旧实现逐态对齐（`busy || uncertain`；send 另保留 draft/canSubmit 闸）。P7-O2 的「执行中发送被拒」缺陷被结构性消除——执行中根本不存在发送钮。队列计数徽标仍只在 `queue.state==='read'` 时渲染。

**文件夹导入**：资料菜单新增「添加文件夹…」。仅会话创建前可用（会话 cwd 在创建时固定，运行中改挂记为诚实边界，菜单内注明原因）。流程复用既有 `/.sage/workspace/adopt`：原生目录选择 → main 校验并注册真实 workspace → 返回 `{workspaceId,title,path}` → composer 显示可移除 chip（title 为路径）→ 开工确认时 `startQuickMatter` 以该 `workspaceId` 直接 `matter/link`+`set-default`+`context/select`，跳过「未关联工作区」隐式 adopt。任意本地目录均可（用户裁决）；adopted/cancelled/refused 三态逐字呈现，超时/传输失败归入 refused 不虚构成功。状态与流程抽到 `composer-workspace-pick.ts`（page.tsx 800 行硬门禁）。

## Alternatives considered

- **运行中改挂 workspaceRoot**：拒绝。session/create 的 `cwd` 在创建时写入，运行时换根需要新的 context/select 语义且会改变进行中回合的事实边界；菜单内禁用+说明是诚实降级。
- **composer 内路径输入框**：拒绝。手输路径绕过原生选择器的存在性校验与用户确认，且与「工作区文件」引用语义混淆。
- **挂载即读模型目录**：拒绝。page 的 catalog 预读已按 signed-in 门控；selector 自读会绕过该门（signed-out 契约测试直接判红），且与预读重复请求。
- **通知改 toast/消息流事件**：延后。notice 是全 composer 动作的统一诚实反馈通道，单独为「已进入收件箱」开 toast 会造成同类回执两种呈现；消息流系统事件属 A1 装配层范围。

## Consequences

- `desktop-composer.tsx` 单按钮 IIFE 分支替代四钮；`data-composer-action` 成为 morph 状态的可测钩子。
- `page.tsx` 净减行（806→789），paper-tiger 800 行门禁恢复通过；workspace pick 逻辑独立成 `composer-workspace-pick.ts` 可单测。
- `quick-start.ts` 新增可选 `preferredWorkspaceRef`，缺省行为不变（仍走 unassigned adopt）。
- 会话内「添加文件夹」禁用是有意边界；如需运行中换目录属新 session/context 能力，另立项。
- spec 同步：morph 四态、绑定行入卡断言、模型 `模型：` 前缀、文件夹 adopt/chip/禁用原因；P7-O2 用例改写为「执行中无发送钮」的新契约。
