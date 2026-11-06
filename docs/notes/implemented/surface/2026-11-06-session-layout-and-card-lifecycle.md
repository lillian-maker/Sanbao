---
title: 会话布局与卡片生命周期修复落地记录
doc_type: architecture
module: sage-shell
topic: session-layout-and-card-lifecycle
status: stable
created: 2026-11-06
updated: 2026-11-06
owner: self
source: human+ai
---

# 会话布局与卡片生命周期修复落地记录

关联决策：[ADR-0437](../../../adr/ADR-0437.md) · 前置：[ADR-0436](../../../adr/ADR-0436.md)

## Problem

ADR-0436 修了滚动权属与 gutter，但会话页仍有四类问题：状态投影把「读不到」当成「没有」且未消费审批回执/失效记录；决策卡随正文滚走或完成后仍常驻待处理区；跟随公式混用坐标原点；队列截断靠渲染层猜长度并且截断后连移除都做不了。

上一轮审计的 51 条候选只表示覆盖，不表示缺陷数。本批按用户指令把状态投影、卡片生命周期、滚动与指定同类位移一次做完，并在真实 Electron 窗口中用受控本地桩跑完合同 §8.3 的 7 条动态序列与多主题/多密度/多视口矩阵。

## Decision

见 [ADR-0437](../../../adr/ADR-0437.md) D1-D7。

### 实际改动文件

| 文件 | 变更 |
| --- | --- |
| `src/appservice/contracts.ts` | 队列槽增加 `state: 'no-session'`、`occurrences[].truncated?`、`reason?`（全部可选，旧载荷合法） |
| `src/main/session-channel.ts` | `queuePreviewFact` 在截断处同时给出 `preview` 与 `truncated`；no-session 分支不再报 `unavailable` |
| `src/main/model-queue.ts` | 记录窗口内最新 `turn/start`；旧回合的 `ready` 在新回合开始后降为 `idle`，retry 行保留 |
| `src/main/side-chats.ts`、`src/appservice/composition.ts` | 真实读取失败的槽位带上具名 `reason` |
| `src/product/app/desktop/session.ts` | 解析 `truncated`（缺失或非法 -> `null` = 完整性未知）、`no-session`、`reason`；补齐 `parseApprovals` 对 `lapsed`/`receipts` 的解析、旧载荷兼容与局部格式告警 `partialWarning` |
| `src/product/app/desktop/session-control-sections.tsx` | 三块卡 `unavailable` 渲染具名状态；`ApprovalsSection` 渲染只读 `lapsed`/`receipts`（明确 `accepted` 不等于已生效）；`ClarificationsSection` 为 `deferred-only` 补标题、折叠 `accepted`/`effective` 回执并保持 `unknown`/`aborted` 展开；`ControlItemList` 增加 `removable` |
| `src/product/app/desktop/session-scroll.ts` | 新增：跟随判据的纯函数（距离、锚定、目标位置、显式发送识别） |
| `src/product/app/desktop/session-view.tsx` | 注意力卡移入 `.session-pending` 兄弟区；已完成无 pending 的审批回执/失效记录下沉到 `.conversation` 历史区；跟随改用 rect 单次测量 + 意图 ref；消费 `truncated`/`removable` |
| `src/product/app/desktop/styles.ts` | `.session-main`/`.session-pending`/限高 `min(32vh, 220px, calc(100vh - 560px))`；`focus-visible` 迁到 `.conversation`；保留并显式声明审批卡左边框 `3px solid var(--sage-warning)`；状态文案与撤销条、市场工具栏 |
| `src/product/app/desktop/styles-overhaul.ts` | 合规警告槽位 |
| `src/product/app/desktop/edit-drafts-view.tsx` | 操作行移到合规警告之前 |
| `src/product/app/desktop/extensions-market.tsx` | 清空按钮改为保留槽位 |

### 测试

| 文件 | 新增/校准断言 |
| --- | --- |
| `test/product-app/desktop-session-scroll-policy.spec.ts`（新） | 6 条：单坐标系、负距离、钳制、大段输出仍跟随、上滑不拉回、显式发送识别 |
| `test/product-app/desktop-session-scroll-ownership.spec.tsx` | 6 条：唯一滚动器、`flex-grow: 0`、五卡 32px 左缘、真实类名、10px 圆角计算值与源文本、窄屏规则尾部顺序 |
| `test/product-app/desktop-session-view.spec.tsx` | 4 条：三块卡不可用态各自具名 + `.session-pending .approvals-section` 在 light/dark 下的 `3px solid var(--sage-warning)` 计算值校验 |
| `test/product-app/desktop-session.spec.tsx` | 5 条：截断项可移除不可编辑、旧载荷完整性未知、从未发送不报队列失败、审批 `lapsed`/`receipts` 全链路与完成后移出 `.session-pending`、澄清 `deferred-only` 标题与已确认回执默认折叠 |
| `test/model-queue.spec.ts` | 1 条：恢复后的旧回合不驻留下一个回合 |

## Alternatives considered

| 方案 | 结论 |
| --- | --- |
| 只把 `offsetTop` 换成 rect | 否决。不解决「增长后重判意图」，大段输出仍停止跟随。 |
| 待处理区不限高或固定 `min(38vh, 320px)` | 否决。真机实测 `.home-page` 固定开销约 460px，320px 限高在多条澄清时把 `.conversation` 压到 35.61px；校准为 `min(32vh, 220px, calc(100vh - 560px))` 后在 840px 与 600px 高度下正文均保持可用。 |
| 截断项一律不可操作 | 否决。文案让用户「删除后重发」，移除键必须真的可用。 |
| 旧载荷缺 `truncated` 默认完整 | 否决。把未知当已知。 |

## Consequences

### 已验证（行为级 Red -> Green）

| 项 | Red 证据 | Green |
| --- | --- | --- |
| 三块卡不可用态 | 变异：三个 `unavailable` 分支改回 `null` -> 3 条用例变红 | 恢复后全绿 |
| 编辑/移除分离 | 变异：`removable` 退回 `editable` -> 4 条用例变红 | 恢复后全绿 |
| 跨回合 ready | 先写用例，实测 `expected 'ready' not to be 'ready'` | 实现后 `8 passed` |
| 待处理区限高 | 真机序列 3 初跑 `min(38vh, 320px)` 触发 `AssertionError: Conversation must remain usable, got height=35.61` | 校准为 `min(32vh, 220px, calc(100vh - 560px))` 后序列 3 `conv.h=134.8px`，全绿 |

### 命令与退出码

| 命令 | 结果 |
| --- | --- |
| `pnpm run typecheck`（包根） | 退出码 0 |
| 受影响定向 spec 套件 | 全部通过，退出码 0 |
| `test/paper-tiger-census.spec.ts` | `94 passed`，退出码 0 |
| `node tmp/probes/session-layout-7-sequences-probe.mjs` | 7 条动态序列 + 主题/密度/视口矩阵全部通过，退出码 0 |
| `pnpm run gate` | `57/57 项通过`，退出码 0 |

### 真实窗口动态验收读数（Electron 隔离根 + CDP + 受控本地桩，零付费调用）

完整 JSON 报告：`tmp/outputs/session-layout-7-sequences-20261106/dynamic-7-sequences-report.json`；截图目录：`tmp/screenshots/session-layout-7-sequences-20261106/`。

1. **序列 1（长会话 → 向上阅读 → 流式增长 → 审批出现 → 审批完成）**：
   - 初始 28 条消息定位于末尾：`scrollTop=4253`，`distancePx=0`。
   - 用户上滑至 `scrollTop=260`（首条可见消息 `#1`，`offsetFromConvTop=-128`）；流式增长 3 段后 `scrollTop` 保持 `260` 不被拉回。
   - 审批卡出现于 `.session-pending`（`inPending=true, inConversation=false`，`pending.h=174.5px, conv.h=217.5px`），正在阅读的消息相对 `.conversation` 顶部偏移保持 `-128px` 不变。
   - 点击「允许一次」完成后，只读回执移出 `.session-pending` 进入 `.conversation`（`inPending=false, inConversation=true`，`pending.h` 回到 `9px`）。
2. **序列 2（空会话 → 发送 → 排队 → 重试 → 回复 → 下一回合）**：
   - 空会话 `queue.state='no-session'`，不显示「队列快照不可用」。
   - 发送后进入排队与 `retrying`（`data-queue-verdict="retrying"`）；本轮恢复后显示 `ready`；下一回合开始后旧 `ready` 降为 `idle`，卡片从 `.session-pending` 移除。
3. **序列 3（澄清待回答 → 提交 → 已确认或未知回执 → 展开历史）**：
   - 多条澄清表单下 `.session-pending-scroll` 限高 `220px`（`scrollHeight=933, clientHeight=220, overflowY=auto`），`.conversation` 高度 `134.8px`，`composer.bottom=816 <= 840`。
   - 提交后 `effective` 回执默认折叠（`foldOpen=false`），`unknown` 回执保持展开可见；点击 `<summary>` 后历史回执展开（`foldOpen=true`）。
4. **序列 4（队列未截断/已截断 → 编辑/移除 → 消费后冻结）**：
   - 未截断排队项 `editable=true, removable=true`；140 字已截断项 `editable=false, removable=true`；插队项与已消费项均为 `false/false`。实测编辑未截断项、移除截断项生效。
5. **序列 5（局部读取失败 → 恢复 → 不重复显示过期状态）**：
   - 四类槽位 `unavailable` 各自显示具名原因码；恢复为 `read` 空态后，所有失败提示条立即消失，无残留。
6. **序列 6（预览关闭/打开 → 缩放 → 长工具结果 → 键盘导航）**：
   - 8 列长字段表格 + 240 字符连续 token 下，预览关闭（1280×840）、预览开启（1280×840）、缩放至原生最小窗口（880×600）均保持 `docOverflowX=false` 且 `conversation.scrollWidth === conversation.clientWidth`。
   - `.conversation` 具备 `role="region" aria-label="会话消息" tabIndex=0`，聚焦时 `outline: 2px solid`。
7. **序列 7（模型状态/撤销提示、草稿合规提示、市场清空按钮分别显隐）**：
   - 草稿合规预警显隐前后，保存/Diff/准备回写三枚按钮坐标恒为 `y=1344`（零位移）。
   - 市场搜索框键入前后，清空按钮由 `visibility: hidden` 切为 `visible`，`.market-topbar` 高度恒为 `38px`（零跳动）。
   - 模型路由删除后，`.settings-observed-note-bar` 以 `display: flex; min-height: 40px`（实际 `48px`）稳定渲染撤销按钮。
8. **跨主题 / 跨密度 / 跨视口矩阵与审批 warning 色条**：
   - 原生窗口下限（`window.ts`）：`minWidth=880, minHeight=600`。
   - `light`/`dark` × `comfortable`/`compact` × `1280×840`、`880×600`、`1440×1200` 共 6 组真实窗口读数全部 `docOverflowX=false`；`.approvals-section` 左边框恒为 `3px solid`，浅色计算色 `rgb(147, 80, 17)`（对应 `--sage-warning: #935011`），深色计算色 `rgb(223, 194, 140)`（对应 `--sage-warning: #dfc28c`）。
   - 680×800 窄视口通过 CDP Emulation 模拟覆盖（明确标注为模拟，非原生窗口尺寸）：尾部卡片左右边距切换为 `13px`。

### 边界说明

- 动态窗口序列由真实构建的 Electron 渲染进程与受控本地桩驱动（零付费模型调用），证明了完整 UI/投影/DOM/CSS/滚动链路；不声称包含线上付费 LLM 供应商的网络往返。
- 未打包改动到 `packaging-sage/release/`。
