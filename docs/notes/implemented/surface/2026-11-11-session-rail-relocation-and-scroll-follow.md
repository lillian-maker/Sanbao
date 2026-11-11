---
title: 会话页三区块归位右栏 tab 与滚动跟随真实内容底
doc_type: architecture
module: sage-shell
topic: session-rail-relocation-and-scroll-follow
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Note · F-024 侧聊/集成终端/会话档案迁入右栏 + F-025 滚动跟随真实内容底

对应决策：[ADR-0458](../../../adr/ADR-0458.md)。

## Problem

1. **F-024（P2）布局归属错误**：侧聊、集成终端、会话档案三个区块渲染在 `.conversation` 滚动列内、消息流下方。Figma 最终版比对（file `dnmr3E1NLP19pX3X3ZSRxo`）：
   - 帧 09「任务详情 · 侧聊」(653:2)：侧聊对话本体在右栏专用面板，主区只有「侧聊 3 条 · 安界」「由侧聊带回主线」内联标记。
   - 帧 13「右栏多标签」(683:2)：右栏 tab「进度/成果/资料/预览/编排/侧聊」，上限 6 个。
   - 票 043：「集成终端只在工作台侧面板内提供」——侧面板即右栏 tab 体系。
   - 会话档案无 Figma/票据位置规格，但票 009 要求历史运行只读能力，用户裁决保留（选项 A）。
2. **F-025（P2）滚动跟随缺口**：`transcriptEnd` 哨兵位于 `.message-scroll` 末尾、观测区块之上；区块增长不触发跟随评估（effect 只依赖 `[streaming, messages.length]`，ResizeObserver 只观察 scroller 与 `.message-scroll`），跟随目标也永远到不了区块底。ADR-0298 当年「观测卡不追」的决定在没有集成终端的年代成立，现约束已变。

## Decision

1. **三区块迁入 `ArtifactRail`**：新增 `extraTabs` 扩展面（`{id,label,content}`），与既有「任务脉络/产出」同一 tab 条、同一 `radiobutton/tabpanel` 语义、同一 6 上限。tab 顺序：任务脉络 / 产出 / 侧聊 / 终端 / 档案。`sideChats`/`terminal` 为 null 时对应 tab 不出现（不虚构空面板）；档案 tab 常驻（其「尚未读取」本身就是诚实空态）。区块组件去掉 `<details className="session-drawer">` 抽屉 chrome——rail tab 本身就是展开层，内容直接渲染，组件内部状态（草稿、已开终端、busy）跨 tab 切换保留（`hidden` 面板不卸载）。主区不再渲染三区块；Figma 的内联标记行（「侧聊 N 条」）当前产品无对应数据投影，本批不虚构，记为后续项。
2. **F-025 跟随目标改为真实内容底**：消息流之后的剩余内容（已决审批、工具结果、待继续/队列、队列不可用提示）包进 `.conversation-tail`（flex column，`flex-shrink:0`，保持原 flex item margin 语义）；`transcriptEnd` 哨兵移到 tail 末尾。ResizeObserver 同时观察 `.message-scroll`（转录增长）与 `.conversation-tail`（尾部增长），scroller 本身仍观察（窗口缩放）。跟随语义不变：`anchored` 只由读者自己的滚动决定，增长永不重决；显式发送仍强制贴底；读者上翻后增长不拉回。
3. **样式**：rail 内三区块去卡片化（`.artifact-rail .X-section` 高优先级覆盖 margin/padding/border/bg/shadow，卡片 chrome 由 `.rail-section` 提供）；删除死的 `.session-drawer`/`summary` 规则；`.conversation > .control-note` 选择器补 `.conversation-tail > .control-note`（含 overhaul 移动端 gutter）。

## Alternatives considered

- **档案删除（选项 B）**：否决——票 009 的历史运行只读能力是真实验收票据，克制原则不删已验收能力。
- **三区块各自新建滚动容器留在主区**：否决——Figma 明确侧聊在右栏；终端票 043 明确只在侧面板；主区继续堆叠观测卡与「输出面板」形态相悖。
- **跟随目标保持 transcriptEnd、给区块加「有新输出」提示**：否决——用户预期是「最新输出可见」；终端/工具结果迁入 rail 各自独立滚动后，主区剩余增长源（工具结果）贴底跟随更符合直觉，改动也更小。
- **sentinel 放 `.conversation` 末尾不加 tail 包裹**：否决——`end.parentElement` 会变成 scroller 本身，ResizeObserver 无法感知内容增长；包裹层是让「真实内容底」可观测的最小结构。

## Consequences

- 右栏 tab 条变为「任务脉络 / 产出 / 侧聊 / 终端 / 档案」（数据可用时）；全部沿用既有 tab 键盘导航（方向键/Home/End）与 `hidden` 面板语义。
- 主区 `.conversation` 只剩转录 + 审批 + 工具结果 + 队列；跟随到达会话列真实底部，工具结果增长在 anchored 时可见。
- 读者停在「消息末尾但尾部内容未到底」时不算 anchored（距离 >80px）——语义收紧为「在真实底部」，与 F-025 目标一致。
- 移动端（≤700px）队列不可用提示 gutter 由 overhaul 规则同步覆盖。
- 已知缺口：Figma 帧 09 的侧聊内联标记行（主区「侧聊 N 条 · 专家」）无数据投影支撑，本批未实现；右栏 tab 命名与 Figma「进度/成果/资料/预览/编排/侧聊」不一致属既有差距，不在本批范围。
