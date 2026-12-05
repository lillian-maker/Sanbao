---
title: Sage Chat-UI / UX 与动态执行面全维度优化方案
doc_type: other
module: sage-shell
topic: chat-ui-ux-dynamic-surface
status: accepted
created: 2026-11-30
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage Chat-UI / UX 与动态执行面全维度优化方案

- 日期：2026-11-30
- 决策：[ADR-0585](../adr/ADR-0585.md)，[决策记录](../notes/proposed/surface/2026-11-30-chat-ui-ux-dynamic-surface-upgrade.md)
- 规范面（to-spec）：[Chat-UI/UX 与动态执行面规格](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md)
- 执行票据（to-ticket）：[Chat-UI/UX 与动态执行面执行票据](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md)
- 承接基线：[ADR-0546](../adr/ADR-0546.md)（会话层业务化改版）、[G-Design 拍板材料](../design-loop/2026-11-28-g-design-session-merge/README.md)、[ADR-0542](../adr/ADR-0542.md)（`BR-08` 45 帧复用升级）、[ADR-0575](../adr/ADR-0575.md)（桌面端卖家文案与九轮静态视觉改造）

---

## 2026-12-06 增量 · GUI-04 组件家族与页头切片（已签认，A/B1/B2 已收口，C 审计与 C1–C4 已实施）


用户已签认分母与首片。GUI-04-A 已完成：4 个顶层页面使用共享 `PageHeader`。GUI-04-B1 已完成：设置三处弹窗迁到共享 `Modal/ConfirmDialog`。GUI-04-B2 已完成：知识三处弹窗与自动化表单迁到 `Modal`，自动化未保存确认迁到 `ConfirmDialog`。GUI-04-C 审计完成；F02、F04 与 F07 全部修复。侧栏 S1 与 S2 已完成。

- to-spec：[§3.2.10](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#3210-gui-04-组件家族与页头切片2026-12-06)。
- to-tickets：[GUI-04](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-04--组件家族与页头切片)。
- ADR：[ADR-0621](../adr/ADR-0621.md)（accepted）。
- 实施记录：[Note](../notes/implemented/surface/2026-12-06-gui-04-a-page-header.md)、[B1](../notes/implemented/surface/2026-12-06-gui-04-b1-settings-dialogs.md)、[B2](../notes/implemented/surface/2026-12-06-gui-04-b2-knowledge-automation-dialogs.md)、[C1](../notes/implemented/surface/2026-12-06-gui-04-c1-local-token-limits.md)、[C2](../notes/implemented/surface/2026-12-06-gui-04-c2-tablist-keyboard.md)、[C3](../notes/implemented/surface/2026-12-06-gui-04-c3-form-attributes.md)、[C4](../notes/implemented/surface/2026-12-06-gui-04-c4-never-read-states.md)、[S1](../notes/implemented/surface/2026-12-06-gui-04-s1-sidebar-dialog-contract.md)、[S2](../notes/implemented/surface/2026-12-06-gui-04-s2-sidebar-menus.md)。
- 准入记录：[Note](../notes/proposed/surface/2026-12-06-gui-04-component-family-admission.md)。
- 分母：17 个顶层页面、2 个入口、15 个设置 pane。`协作` 归 `全部任务`。子视图不单独计数。
- 首片：专家团队、专家协作网络、编排视图、新建专家迁到共享 `PageHeader`。
- 未批准：形状与宽度变更。
- 侧栏弹窗：S1 与 S2 已实施（[ADR-0622](../adr/ADR-0622.md)、[ADR-0623](../adr/ADR-0623.md)）。记录见[S1 记录](../notes/implemented/surface/2026-12-06-gui-04-s1-sidebar-dialog-contract.md)、[S2 记录](../notes/implemented/surface/2026-12-06-gui-04-s2-sidebar-menus.md)与[S2 评估](../notes/proposed/surface/2026-12-06-gui-04-s2-sidebar-menus-scope.md)。
- 小收口：事项三页三态、删除/归档回焦、关注区归零回退、用量名称与文档纠偏已实施。记录见[小收口批](../notes/implemented/surface/2026-12-06-small-closure-batch.md)。

## 2026-12-06 增量 · GUI-03-B 字体与形状准入（已签认，证据准备完成，先不引入字体）

用户已签认字体身份、作用域、六项证据门、预算规则与形状边界。证据准备完成。Space Grotesk 与 Geist 通过；Atkinson Hyperlegible 仅 400；Atkinson Hyperlegible Next 通过但需家族签认。品牌/展示位几乎无拉丁文本。用户决定先不引入字体，当前 Manrope 与 Noto Sans SC 保持。

- to-spec：[§3.2.9](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#329-gui-03-b-字体与形状准入2026-12-06)。
- to-tickets：[GUI-03-B](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-b--字体与形状准入)。
- ADR：[ADR-0620](../adr/ADR-0620.md)（accepted）。
- 准入记录：[Note](../notes/proposed/surface/2026-12-06-gui-03-b-font-shape-admission.md)。
- 推荐：字体身份采用观察映射，fashion 使用 Manrope，Syne 不准入；逐风格拉丁字体只用于品牌/展示角色；新字体逐项通过六项证据门；预算上限保持 3.6MB；形状沿用 §3.3，矩阵几何不进入组件。
- 未批准：新增或替换字体文件、全 UI 字体、逐组件风格圆角、提高预算。
- 后续：批准后先做证据准备；字体通过逐字体门后再请求生产替换签认。

## 2026-12-06 增量 · GUI-03-C 默认密度与旧偏好兼容（已签认并收口）

用户已签认请求态模型与初始映射表。Red→Green→构建→实窗→标准 gate 已完成。实施与验收见 [Note](../notes/implemented/surface/2026-12-06-gui-03-c-density-follow.md)。

- to-spec：[§3.2.8](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#328-gui-03-c-默认密度与旧偏好兼容2026-12-06)。
- to-tickets：[GUI-03-C](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-c--默认密度与旧偏好兼容)。
- ADR：[ADR-0619](../adr/ADR-0619.md)（accepted）。
- 准入记录：[Note](../notes/proposed/surface/2026-12-06-gui-03-c-density-admission.md)。
- 推荐：请求值新增 `follow`；有效值保持两档；映射表初始全部 `comfortable`；旧 v2 显式值原样保留；存储壳仍为 v2。
- 未批准：逐风格 `compact` 映射、存储版本变更、新 DTO 字段。
- 后续：批准后按 Red→Green→typecheck→build→设置实窗→标准 gate 执行。字体与头像仍独立准入。

## 2026-12-05 增量 · A2 限定颜色接线

用户已签认A2角色用途和缺失状态规则。执行批准子集，不将字体、密度、头像和缺原稿项目一并晋升。

- to-spec：[§3.2.7](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#327-gui-03-a2-获准颜色的限定用途接线2026-12-05)。
- to-tickets：[GUI-03-A2](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-a2--获准颜色的限定用途接线)。
- ADR：[ADR-0618](../adr/ADR-0618.md)。
- 状态、证据与未验边界只读[实施记录](../notes/implemented/surface/2026-12-05-theme-a2-scoped-paints.md)。
- 顺序：来源与兼容Red→作用域token及实际消费者→最终级联/状态配对→实窗与外围回归→标准gate。缺证角色不猜值。
- 后续C/B仅在密度模型及字体/字形/许可分别签认后实施；TEC编码与质量独立。125原稿仍等待新来源，不重复同一版本请求。

## 2026-12-05 增量 · 下一批准入分析（历史A2-PRE）

本轮先执行GUI-03-A2-PRE。完成来源/用途/兼容与资源缺口的盘点，不把新视觉目标默认为已签认。前序切片保持工作树工程收口，不重开；未提交、真实宿主与安装边界保持。

- to-spec：[§3.2.6](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#326-gui-03-a2-pre-准入分析2026-12-05)。
- to-tickets：[GUI-03-A2-PRE](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-a2-pre--主题与资源准入分析)。
- ADR：[ADR-0617](../adr/ADR-0617.md)。
- 全部待办、准入、排序和实测边界：[唯一盘点记录](../notes/implemented/surface/2026-12-05-ui-next-admission.md)。
- 当前执行：逐项来源与反向token准入；不修改生产色值、字体、密度、头像、导航、MCP或IPC。
- 后续按用途/状态批准、密度模型、字体/字形及编码画质就绪度推进。预算估算不是所有方案的下界，资源投递不是压缩。
- 不提交、推送、打包或创建worktree。分析与文档校验不能代替产品、安装或全量视觉验收。

## 2026-12-05 增量 · GUI-03-A1 当前主题同源

本轮先执行GUI-03-A1。用户已签认预览显示对应风格：设置卡片展示各自风格与当前明暗；首次引导明暗示意使用所选风格。保持当前页面实际CSS颜色、控件形状、字体、密度与头像不变。

- to-spec：[§3.2.5](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#325-gui-03-a1-当前主题同源2026-12-05)。
- to-tickets：[GUI-03-A1](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-03-a1--当前主题解析与预览同源)。
- ADR：[ADR-0616](../adr/ADR-0616.md)。
- 顺序：冻结当前实际CSS矩阵 → Red锁定resolver差异与错误示意 → 同源修复 → 逐角色、预览、偏好兼容与实窗回归 → 构建及标准gate。
- A2只接有来源与用途裁决的角色。字体、形状、默认密度分别签认；本轮不顺手修改。
- 头像保持锁源 → 分画风编码 → 画质签认 → 共同预算 → 投递及安装闭包。未签认q72不替换生产资源。
- 125帧原稿继续阻塞；不重复同一file/version请求。兼容映射不重做。
- MCP交接已读取[三项修复记录](../notes/implemented/contract/2026-12-05-external-mcp-provider-standard.md#后续三项最小修复d14d16)。参数、env和pending审批拦截不重开；真实服务、显式清空浏览器和安装缺口独立排队。未提供端点或沙箱对象时不执行真实业务。
- 不提交、推送、打包或创建worktree。不触碰对端page.tsx和导航结构。不新增IPC；renderer预算仍为3,600,000 B。

## 2026-12-05 增量 · 回底控件与 settling 证据

用户要求本轮制定计划并执行。先执行 GUI-06-B，再执行 GUI-07-S。MCP／审批由并行同事负责；本轮不接管其代码或失败断言。

- to-spec：[§3.2.4](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#324-gui-06-b-回底控件与-gui-07-s-交接证据2026-12-05)。
- to-tickets：[GUI-06-B / GUI-07-S](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-06-b--回底控件遮挡复现与修复)。
- ADR：[ADR-0615](../adr/ADR-0615.md)。实施记录只维护真实输出，不复制前序通过数字。
- 顺序：保存改前实窗遮挡证据 → 红测试 → 最小布局修复 → 宽窄窗与真实200%缩放回归 → SSE到耐久投影取证 → 构建与标准 gate。
- PREVIEW-01-F专项与后续标准gate已通过；工程收口状态见[实施记录](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md#标准-gate)。MCP／审批归并行同事，本片未接管。
- 后续主题：GUI-03-A1只统一当前 resolver/CSS/预览输出；A2只接已获准角色。字体、形状、默认密度分别签认后实施。
- 后续头像：锁源 → 分画风编码 → 画质签认 → 共同预算 → 投递与安装闭包。q72只是候选，未批准就不替换生产资源。
- 125帧源码兼容映射已完成。原稿仍阻塞；不重复请求同一文件版本。
- 保留左导航、对端 page.tsx、审批语义、状态机、头像与主题资产。不增加IPC。不提交、不推送、不打包、不建worktree。renderer预算仍为3,600,000 B。

## 2026-12-05 增量 · 原生预览共同几何

用户已单独签认 PREVIEW-01-F：宽窗并排，净宽不足时单一预览工作面，控制区始终位于原生面之外。保留左侧导航与既有会话 owner，不增加 IPC。

- to-spec：[§3.2.3](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#323-preview-01-f-共同几何与返回契约2026-12-05)。
- to-ticket：[PREVIEW-01-F](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#preview-01-f--原生预览共同几何修复)。
- ADR：[ADR-0614](../adr/ADR-0614.md)。
- 状态与证据：[实施 Note](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md)。旧 GUI-06-A 阻塞只有本片正向原生验收通过才解除。

## 2026-12-05 增量 · 侧聊生命周期与非模态覆层

用户批准 GUI-06-A 执行顺序：先保存草稿和在途互斥，再修右栏局部覆层、焦点与滚动。实现保持现有四动作 API，不增加持久化、主题或导航结构改造。

- to-spec：[侧聊增量 §3.2.2](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#322-gui-06-a-侧聊生命周期与覆层增量2026-12-05)。
- to-ticket：[GUI-06-A](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-06-a--侧聊生命周期与非模态覆层)。
- ADR：[ADR-0612](../adr/ADR-0612.md)。
- 实施与证据：[Note](../notes/implemented/surface/2026-12-05-side-chat-lifecycle-overlay.md)。
- 既有预览共存缺陷阻塞该组合验收，单列票据；不因本片执行授权修改主列预览宽度公式。GUI-06-B、GUI-07-S、全量主题、头像和原稿补证仍独立。

## 2026-12-05 增量 · 当前主题下 Chat 呈现契约修正

用户已批准按 GUI-05-A → 条件 GUI-05-B 执行。以 [ADR-0611](../adr/ADR-0611.md) 限定本批，不晋升全局主题草案。

1. **GUI-05-A**：审批部分失败改为会话词源中的业务句，诊断仍可追溯。Rail 复用成果类型名称，保留原始类型用于业务判断。
2. **GUI-05-B**：恢复本规格既定 L1/L2 配方与可增高轮次条，保留 Dock 的主题阴影例外。不改装配层、流式交接、授权或计时器。
3. 复用现行隔离窗口与 fixture；以最终 computed style、状态输入、真实缩放和键盘路径验收。完整 Figma 色板、侧聊覆层、字体/密度、头像及缺失原稿仍独立处理。

- to-spec：[Chat 规格](../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#32-三级视觉层级与卡片配方)。
- to-ticket：[GUI-05-A/B](2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-05-ab--当前主题下-chat-呈现契约修正)。
- 真实结果与未运行项：[实施记录](../notes/implemented/surface/2026-12-05-chat-presentation-contract.md)。

## 1. 产品全景与本次整合背景

### 1.1 产品定位与用户群

Sage 是面向**跨境电商卖家、店铺运营与经营负责人**的桌面端 AI 经营工作台，核心目标不是写代码，而是「交办一件经营事项，实时看懂做到哪一步，在关键节点清晰拍板，最后拿到可预览、可验收的确定性成果」。

- **主画像**：跨境运营 / 电商负责人。熟悉商品表格、Listing 合规、差评归因、广告复盘与 PDF/Excel 交付物；不关心也不理解 `bash`、`apply_patch`、KV Cache、token、sessionId、`runSeq` 等工程内部概念。
- **次画像**：内部测试与高级运营。需要排障或审阅执行细节时，可通过「技术详情」二级折叠区（`[data-tech-detail]`）查看原始工具名、参数摘要、输出片段与 diff。

### 1.2 2026-11-30 历史基线：静态壳升级与会话动态面的断层

§1.2、§1.3 的时点数字及 §2 的问题表记录 2026-11-30 基线，不是当前缺陷或当前预算。历史源码版本为 `51c1a9f2e006a81595c86c4b56ebc8f900ec5d5b`；文件链接用于定位文件，历史内容须以 `git show <版本>:<路径>` 核对。当前切片及未验范围见 [实施记录](../notes/implemented/surface/2026-12-05-chat-presentation-contract.md)，当前资源预算见 [ADR-0608](../adr/ADR-0608.md)。

2026-11-30 上午完成的 [ADR-0575](../adr/ADR-0575.md) 已将桌面端 12 个功能域的静态壳重构至统一水准：集中卖家词库（[copy-catalog.ts](../../apps/sage-shell/src/product/app/desktop/ui/copy-catalog.ts)）、全量 4px 间距栅格、`box-shadow` 焦环、按钮 `scale(0.96)` 按压、系统字体优先栈、`1.5px` 线性图标与单层卡片阴影约束。出于并行避让原则，[ADR-0575](../adr/ADR-0575.md) D6 刻意未触碰 `session-view.tsx` 主列装配。

与此同时，[ADR-0546](../adr/ADR-0546.md) 第一阶段（`X-C01`–`X-C06`、`X-C14`）已将 [session-copy.ts](../../apps/sage-shell/src/product/app/desktop/session/session-copy.ts)、[session-assembly.ts](../../apps/sage-shell/src/product/app/desktop/session/session-assembly.ts) 与 [session-card-registry.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-card-registry.tsx) 写入代码库，但 [session-view.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-view.tsx)（790 行）仍运行旧渲染路径，[G-Design 拍板材料](../design-loop/2026-11-28-g-design-session-merge/README.md)（2026-11-29 签认）确立的「`BR-08` 45 帧为壳 + `ADR-0546` 装配层为里」也尚未融合今早 `ADR-0575` 静态视觉语言与流式渲染全维度细节。

### 1.3 底层基座红线（不可突破）

- **运行时固定**：`@deepseek-ai/dsh-*@0.2.2-rc.5`，只 pin 不改（[docs/architecture.md](../architecture.md)）。
- **门禁与预算**：[styles.ts](../../apps/sage-shell/src/product/app/desktop/styles.ts)（793/800）、[session-view.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-view.tsx)（790/800）、[page.tsx](../../apps/sage-shell/src/product/app/desktop/page.tsx)（795/800）、[main/index.ts](../../apps/sage-shell/src/main/index.ts)（1616/1680）紧贴行数上限；渲染包体上限 `5,430,000` 字节（[ADR-0547](../adr/ADR-0547.md)，今早实测 `5,418,406` 字节）；[theme-tokens.ts](../../apps/sage-shell/src/product/theme-tokens.ts) 锁定 35 主题 + 5 密度 token（含 6 套视觉风格）；空闲渲染门禁要求 60 秒空闲 `productFrames <= 2`。
- **兼容契约 C1–C12 不动**：`execution === 'executing'` 是运行态唯一判定；流式文本只做展示、回合结束以耐久折算替换；`outcome-unknown` 只给核对、禁止自动重发；审批只有 `allowed-once` / `rejected`，长期授权只走 grant 台账。

---

## 2. 2026-11-30 历史 Chat-UI / UX 问题剖析

| 维度 | 历史源码实况与证据（以上述版本为准） | 当时的体验问题 |
| --- | --- | --- |
| **1. 双轨割裂与过程重复** | [session-assembly.ts](../../apps/sage-shell/src/product/app/desktop/session/session-assembly.ts) 与 [session-card-registry.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-card-registry.tsx) 未被 [session-view.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-view.tsx) 消费；`StreamToolRow`、`LiveProcessRow`、`ProcessTurnDetails`、`TurnProcessFooter`、`ProcessResults`、`ProcessTrajectory` 并存，`artifact` 在注册表仍返回 `null` | 同一轮工具调用在主列和右栏重复出现 4–5 遍；信息噪音极高，用户找不到真正要看的结论与成果 |
| **2. 流式输出断层与闪烁** | [session-controller.ts](../../apps/sage-shell/src/product/app/desktop/session/session-controller.ts#L161-L167) 在 SSE `finally` 中立即 `setStreamingText(null)`，而耐久折算靠 2s 轮询抵达；[main/index.ts](../../apps/sage-shell/src/main/index.ts#L1206-L1229) 只推送 `{text}` 与 `{reasoning, block}`；[markdown.tsx](../../apps/sage-shell/src/product/app/markdown.tsx) 无帧节流且代码块缺语言头 | 回复刚写完瞬间整段消失 0–2 秒再闪回；工具执行或触发审批存在 2 秒盲窗；长表格流式到达时频繁抖动 |
| **3. 静态壳视觉调性割裂** | [styles.ts](../../apps/sage-shell/src/product/app/desktop/styles.ts)（历史版本 L758） 用户气泡用实心 `--sage-action` 白字；审批/澄清/队列/审核卡同时叠加 `border` 与 `box-shadow`；深色模式下 `--sage-warning`（`#9a5b13`）与 `--sage-success`（`#2e7d5b`）作深底文字对比不足 | 用户气泡比主操作按钮更刺眼；页面卡片重影堆叠；与 [ADR-0575](../adr/ADR-0575.md) 静态壳的静谧克制感明显断层 |
| **4. 字符图标与排版细节失焦** | [session-reply-actions.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-reply-actions.tsx#L77-L81) 残留 `⑂`/`⋯`；[session-message-items.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-message-items.tsx#L37) 残留 `▾`/`▸`/`‹`/`›`；[session-view.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-view.tsx)（历史版本 L696） 残留 `↓`；[styles.ts](../../apps/sage-shell/src/product/app/desktop/styles.ts)（历史版本 L774） 内联 `code` 设 `padding: 4px 4px` 撑破行距 | 与静态壳 `1.5px` 线性图标体系冲突；内联代码把中文正文撑得高低不平 |
| **5. 动态卡片形态散落与工程词漏网** | 审批/澄清分散在 `.session-pending` 顶栏与流内两处；`ApprovalsSection` / `ClarificationsSection` 露出 `requestId` 与工具名；`ModelQueueCard` 露出 `provider` / `failureCode`；`UserMessageItem` 默认露出 `有效上下文指纹`、`memory:` 与英文 `unsent`；`SessionParallelSubRunsCard` 露出 `toolCallId`；`ReviewReportsSection` 露出 `artifactId` | 买家/运营看不懂「要我做什么、影响什么」，且容易错过顶部或夹缝里的拍板卡 |
| **6. 控制交互反馈与扩展位缺口** | 澄清主按钮用弱化 `.text-button`；工具表内置「提炼知识卡」仍往输入框写入 `/dream ...`；[session-companion-browser.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-companion-browser.tsx) 与旧右栏布局在 6-Tab 合同下偏重；[外部资料规格](../specs/2026-11-29-external-assets-integration-spec.md) 与 [Native Agent 规格](../specs/2026-11-30-native-agent-gap-spec.md) 缺界面挂载槽 | 主次操作层级错位；后续接入交付物契约齐备度、MGT 顾问标注与本机 token 告警时缺少统一扩展锚点 |

---

## 3. 六大优化支柱（全维度整合设计）

### 3.1 支柱一：Editorial Task Canvas 视觉语言与三级色彩层次

不新增任何 [theme-tokens.ts](../../apps/sage-shell/src/product/theme-tokens.ts) token，100% 消费既有 35 主题变量 + 5 密度变量，天然兼容 6 套视觉风格（标准 / 新锐·电光 / 时尚·编辑 / 舒适·易读 / 极简·专注 / 深色模式）：

| 视觉层级 | 适用对象 | 容器配方（唯一层次规则） | 深浅色高对比保证 |
| --- | --- | --- | --- |
| **Level 0 · 静默阅读面** | AI 回答正文、`MarkdownText`、回执行、操作条 | 无背景、无边框、无阴影；仅按内容宽度（`780px` / `1080px`）居左铺排 | 正文 `--sage-ink`，次级元信息 `--sage-muted` / `--sage-faint` |
| **Level 1 · 轻容器面** | 用户消息气泡、轮次状态条、成果卡、建议胶囊、思考过程折叠卡 | `--sage-bubble` / `--sage-raised` / `--sage-surface` + `1px solid var(--sage-border-tertiary)`，**零阴影** | 用户气泡改 `--sage-bubble` 底 + `--sage-ink` 字 + `--sage-border-tertiary` 描边，释放 `--sage-action` 主色给发送/拍板按钮 |
| **Level 2 · 语义行动面** | Action Dock（审批/澄清/额度/估算）、交付验收卡、内容审核卡、失败卡、并行工作卡 | `--sage-surface` 底 + `1px solid var(--sage-border)` + `3px` 语义左色条 + `color-mix(in srgb, var(--sage-<role>) 10%, var(--sage-surface))` 浅语义头带；**仅 Action Dock 保留 `var(--sage-shadow)`，其余不叠阴影** | 深色模式下标题与正文一律使用 `--sage-ink` / `--sage-muted`，语义色（`warning`/`success`/`danger`/`brand`）只用于左色条、小图标和 `color-mix` 徽章底，禁止直接用作深底小号正文 |

同步收口全会话区视觉细节：
- 全部非线性字符图标（`⑂` / `⋯` / `▾` / `▸` / `‹` / `›` / `↓` / `↑` / `×`）替换为 `ui/icons.tsx` `1.5px` 线性 `<Icon>`（`16px` / `18px`）。
- 全会话卡片、间距、按钮、输入框严格遵循 4px 栅格（`4/8/12/16/24/32px`）、7 级字号（`11–28px`）、4 级圆角（`6/10/14/999px`）、`box-shadow: 0 0 0 2px var(--sage-focus)` 焦环与 `scale(0.96)` 按压反馈。
- `.reply-body code` 改用 `padding: 0 4px; font-size: 12px`（移除垂直 `4px` 内距），`.reply-body` 段落与列表行距按编辑排版节奏收敛。

### 3.2 支柱二：完整流式输出闭环（零闪烁 · 帧合并 · 零空闲动画）

```mermaid
flowchart LR
    S["空闲 / 待命 (idle)"] -->|"用户发送 / 收到执行态"| T["准备与思考 (thinking · 呼吸点 + 计时)"]
    T -->|"SSE 首字到达 (text)"| ST["流式输出 (streaming · rAF 帧合并 + 行尾光标)"]
    T -->|"SSE {event:'tool' | 'attention'} (Phase C)"| R["节流 250ms 触发 state 重读"]
    R --> T
    ST -->|"SSE 流自然关闭"| SE["无缝交接缓冲 (settling · 保持 streamingText 展示)"]
    SE -->|"立即 refresh('background') · 耐久 turns 到达"| D["耐久态 (durable · 无缝切换至 ConversationNode)"]
    SE -->|"4s 超时保护 或 切换 matterRef"| CL["安全释放缓冲并回落状态投影"]
```

1. **无缝交接（Settling Bridge）**：消除 SSE 结束后 `setStreamingText(null)` 导致的 0–2 秒整段消失闪烁。流关闭后保留渲染态直至下一次 `refresh('background')` 带回新耐久 `turns` 或 `lastTurnEnd !== null`（或触发 4s / 切任务兜底清理），全程守住 C2「耐久折算为唯一真相」。
2. **rAF 帧合并与 Markdown 稳态**：`session-controller.ts` 使用单发 `requestAnimationFrame` 批量合入高频 SSE delta（无空闲自驱循环，结束即取消），避免高频 token 抖动重排；`MarkdownText` 补齐代码块顶部语言标签（来自 `language-*`）与已复制反馈，表格开启 `tabular-nums` 避免数字跳列。
3. **执行期微动效与空闲不变量**：呼吸指示点、流式行尾光标与状态条脉冲仅在 `data-executing="true"` 时挂载 CSS 动画，且服从 `prefers-reduced-motion: reduce`（动画归 `0.01ms`）；空闲态元件完全卸载，确保 `sage-idle-render`（60 秒 `productFrames <= 2`）稳定通过。
4. **W3 轻量实时提示帧（Phase C）**：在 [main/index.ts](../../apps/sage-shell/src/main/index.ts) 的 `sessionStream` 复用 `sessionChannel.followLive`，对工具开始/结束与审批/澄清请求推送轻量提示帧 `{event:'tool', callId, name, state}` 与 `{event:'attention', kind, requestId}`；渲染层 250ms 节流重读 `/.sage/state`，不改 Harness pin、不以提示帧作真相。

### 3.3 支柱三：三层空间架构与 15 类动态组件全收录

```text
┌ 侧栏 256px (可收起至 52px) ──┐┌ 顶栏：可编辑标题 · 主责专家(含MGT顾问标) · 状态 · [右栏开关] ──┐
│ ＋ 新任务                     ││                                                                │
│ 等你处理 (n)  ◀── 审批/澄清/失败││ 主列 (780px/1080px 单一叙事脊柱)        │ 右栏 320px (上限 6 Tabs)│
│ ─ 任务列表 (任务行语义徽标) ─   ││  1. 用户气泡 (轻底 · 纯净正文 · 悬停操作) │ [进度][成果][资料]    │
│                               ││  2. 轮次状态条 (一句话 · 思考/工具/子任务)│ [参与者][浏览器][预览] │
│                               ││  3. 答案正文 + 操作条 (复制/有用/没用/更多)│ ───────────────────── │
│                               ││  4. 成果卡 (类型/状态/预检/预览/打开)      │ 选中成果自动预览一次   │
│                               ││  5. 业务结果卡 (验收8态/审核5态/并行/失败) │ (进度底：技术详情 ▸)   │
│                               ││  6. 确认回执行 + 下一步建议胶囊            │ ───────────────────── │
│                               │├──────────────────────────────────────────┤ 覆层：侧聊面板(不占Tab)│
│                               ││ 底部输入/拍板区：                          │                       │
│                               ││  · 条件提示条 (80%容量/本机token告警)      │                       │
│                               ││  · 紧凑排队条 (排队/插话，可编辑/移除)     │                       │
│                               ││  · [常态] 输入舱 OR [待拍板] Action Dock   │                       │
└───────────────────────────────┘└──────────────────────────────────────────┴───────────────────────┘
```

关键收口裁决（融合 `G-Design` 签认稿与 `BR-08` 45 帧）：
- **底部 Action Dock 独占拍板**：有待处理审批或澄清时替换输入舱（原草稿保活）；审批排在澄清前，多条显示「第 `i / n` 项」；审批卡内置「将要做什么 / 会影响什么 / 有效范围」三行说明、`允许这一次` / `不允许` 按钮，折叠展开「长期授权范围」（`672:2` #scope）与「用量与成本估算 9 态」（`2736:*`），额度耗尽展示友好提示卡（`761:2`）；澄清卡主提交升级为 `.primary-button`。
- **主列统一经 `renderNode` 渲染**：将 `SessionArtifactCard`、`DeliveryAcceptanceCard`（含存为 Playbook 4 态）、`ReviewReportsSection`（5 态一键改写）、`SessionParallelSubRunsCard`、`ModelQueueCard`、`SessionSuggestions`、`SessionHistoryBanner`（滚顶自动续翻 + 12 轮视口折叠）全部纳入 `ConversationNode` 与 `session-card-registry.tsx`，彻底消灭游离渲染分支。
- **右栏与侧聊覆层**：右栏遵守 `ARTIFACT_RAIL_TAB_LIMIT = 6`（进度 / 成果 / 资料 / 参与者 / 伴随浏览器 / 当前打开预览），首次出现 `ready` 成果每会话自动打开预览一次（用户关后不再自动）；侧聊由消息「更多 → 侧聊」打开为右栏内嵌覆层面板（不占 Tab 名额、支持多轮会话与一键「带回主会话」）。
- **外部资料与 Native Agent 扩展槽预留**：
  - `DeliveryAcceptanceCard` 预留「交付物契约齐备度」可选槽（缺失必填条款时禁用「验收通过」或标「不完整」）。
  - 顶栏与参与者标签预留 `MGT-001–003`「顾问」徽标及「决策由您本人作出」提示槽。
  - 输入区条件提示条支持接入「本机 token 上限告警」只读提示（区分于云端 Credits）。

### 3.4 支柱四：全链路交互触发矩阵与键盘可访问性

- **全局快捷键**：`⌘\` 展开/收起侧栏；`⌘K` 打开搜索浮层；`⌘⇧G` 打开右栏「进度 › 技术详情 › 编排」；`⌘⇧F` 基于最新回复另开任务（原分叉）；`Esc` 按层退场（菜单/弹层 → 侧聊覆层 → 搜索浮层，**绝不关闭 Action Dock**）。
- **Action Dock 焦点锁**：待审批/澄清出现时保留用户未发送草稿文本与光标位置，不强制窃取已有文本焦点；当用户通过侧栏「等你处理」或通知深链跳入时，自动滚动到对应轮次并聚焦 Action Dock 主按钮。
- **诚实反馈边界**：`有用`/`没用` 仅在 `/.sage/feedback` 返回 `accepted` 时提示「已记录，感谢反馈」；`outcome-unknown` 仅允许「核对一下」；所有拒绝与错误码通过 `explainRefusal` / `sessionCopy` 转为买家可理解句子，机器码仅存 `data-reason` 与 `[data-tech-detail]`。

---

## 4. 改版前后 10 大经营场景对照

| 经营场景 | 改版前（现行实码） | 改版后（本方案终态） |
| --- | --- | --- |
| 1. 任务运行中（流式） | 工具行 + LiveProcessRow + 尾栏 + 右栏同时刷屏；SSE 结束文字闪消失 0–2s | 顶部单条轮次状态条实时动词 + 计时；正文平滑流式输出，结束零闪烁无缝落地 |
| 2. 完成并产生成果 | 尾栏统计 + 内嵌工具折页重复；成果藏在关闭的右栏，主列无卡片 | 状态条折叠为「已完成 · 用时 · 查阅 N 份资料 · 生成 M 份成果」；主列出现成果卡，首次自动展开右栏预览 |
| 3. 需要授权拍板 | 顶栏 `.session-pending` 与工具行夹缝双卡，标题含 `apply_patch` 与 tokens | 底部输入区变为琥珀左色条 Action Dock：「需要你确认：修改文件 listing-us.csv」，三行说明 + `允许这一次`，长期范围折叠 |
| 4. 需要用户澄清 | 澄清卡混在顶部滚区，提交钮是暗色文字按钮 | Action Dock 引导清晰问答选项 + 实心主按钮 `发送答案`，处理后主列留下单行确认回执 |
| 5. 多专家并行协作 | 并行卡直接打印 `toolCallId` / `sessionId` | 状态条展示「正在安排团队成员 · 2 项进行中」，主列并行卡使用专家中文岗位与进度条 |
| 6. 内容合规审核 | 审核卡带双层重阴影并外露 `artifactId` | 三级语义卡清晰列示高/中/低风险、引用原文与「应用全部改写 → 核对差异 → 逐条撤销」闭环 |
| 7. 交付验收与存流程 | 验收卡使用「候选产物」，缺交付物契约提示位置 | 「待您验收的成果」，支持通过/填因退回/存为可复用流程，并预留交付物契约齐备度区 |
| 8. 失败与结果未知 | 轮底 `endError.message` 与失败卡并存，部分队列/编辑露出英文状态码 | 单一失败卡给出一句卖家解释与合法动作；结果未知只给「核对一下」，技术原文收进详情 |
| 9. 空态启动与历史消息 | 冰冷单句「当前会话尚无可读消息」；消息气泡下直接贴工程上下文指纹 | 问候语 + 专家关联场景模板卡；用户气泡改轻底，指纹/版本导航默认收进悬停/详情 |
| 10. 多任务并发处理 | 侧栏无待处理集中入口，需要逐条点任务排查 | 侧栏顶部「等你处理 (n)」（审批→澄清→失败），任务行带状态徽标，点击或通知直达对应 Action Dock |

---

## 5. 三阶段解耦执行路线与并行避让

为避免与并行进行的 **数据根归属守卫（`BR-54–78`）**、**架构降熵线（`AW-06b`）** 与 **Native Agent 缺口线（`NA-00–11`）** 冲突，本方案采用三阶段推进：

1. **Phase A · 独立预制波（`CUX-01`–`CUX-07`，立即可做）**：
   - 新建 `session/styles-session.ts`（不碰 `styles.ts` 793 行上限），收编会话动态面样式并纳入尺度/token 单测。
   - 实现 `session-controller.ts` 流式无缝交接与 rAF 节流、`markdown.tsx` 排版与代码块语言头增强、会话全图标清零。
   - 预制高保真 `SessionActionDock`、`SessionArtifactCard`、`SessionTurnStatus` v2、`SessionSuggestions`、`SessionEmptyState`、`SessionSideChatDrawer` 与扩充 `session-assembly.ts` / `session-card-registry.tsx`（暂不切 `session-view.tsx` 主入口）。
2. **Phase B · 主列切换与 45 帧合并波（`CUX-08`–`CUX-11`，待 `BR-03` 解锁）**：
   - 将 `session-view.tsx` 主列一次性切换至 `session-main-column.tsx`（整合原 `M1 = C07 + BR-08`），删除 4 处旧重复过程块。
   - 接入 `SessionActionDock`、原型输入舱（衔接 `BR-07`）、成果首次自动预览、右栏 6-Tab + 侧聊覆层、12 轮视口折叠 + 滚顶自动加载历史。
   - 完成 `45 帧 × 6 风格 × 深浅色 × 880/1024/1440px × 60s 空闲渲染` 全量验收；若瘦身后包体仍超 `5,430,000` 字节，按 [ADR-0547](../adr/ADR-0547.md) 先例独立立 ADR 申请放宽至 `5,460,000` 字节；审批应答真机路径登记 `Sanbao#1` 补验条款。
3. **Phase C · 实时感知与跨会话收口波（`CUX-12`–`CUX-17`，待 `main` 与 `L2` 路由矩阵收口）**：
   - 落地 `main/main-session-ux-wiring.ts`（`main/index.ts` 仅增 ≤ 2 行挂载）：SSE 提示帧 `B1`、审批摘要投影 `B2`、后续建议 `B4`、侧栏「等你处理」与通知深链 `B5` + `A12` 捎带、首轮选专家 `B6`、运行中插话 `B7`。

---

## 6. 风险、约束与明确不在范围

- **不在范围**：修改 `vendor/dsh-desktop.pin` 或 Harness `0.2.2-rc.5` 运行时包；引入 `assistant-ui`、Tailwind、Radix 或任何新 UI 依赖库；新增 `theme-tokens.ts` token 键；改动非会话域 18 个静态页面（已由 [ADR-0575](../adr/ADR-0575.md) 收口）；向 Figma 强行回写增量三卡（保留在 Phase B 验收后由用户决定）。
- **风险对策**：高危行数文件（`styles.ts` 793、`session-view.tsx` 790、`desktop-composer.tsx` 762、`page.tsx` 795、`main/index.ts` 1616）均遵循「新建模块文件 / 先拆后接」原则；`Sanbao#1`（`activeAttemptId` 单例楔子）在 Phase B 期间如实登记阻塞项，不以单测 mock 冒充真机验收。
