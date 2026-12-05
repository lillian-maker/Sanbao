---
title: Chat 呈现契约修正实施记录
doc_type: knowledge
module: sage-shell
topic: chat-presentation-contract
status: stable
lifecycle: implemented
class: surface
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# Chat 呈现契约修正实施记录

- 决策：[ADR-0611](../../../adr/ADR-0611.md)。
- 规范：[Chat 规格 §3.2](../../../specs/2026-11-30-chat-ui-ux-dynamic-surface-spec.md#32-三级视觉层级与卡片配方)。
- 票据：[GUI-05-A/B](../../../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#gui-05-ab--当前主题下-chat-呈现契约修正)。
- 基线 HEAD：`b2561211789af9466484b25f1a08f379a310f44f`。本次证据来自未提交工作树，不等于该 HEAD 的已提交内容。

## Problem

1. 审批部分失败提示将原始原因码拼入默认业务句。两个生产入口使用相同旧句，不能只修 Dock。
2. Rail 直接显示原始成果类型，主列已有业务名称映射。
3. 最终注入的会话 CSS 将 L1 与普通 L2 表面层反置。轮次条消费透明 L0 配方，未符合既定紧凑容器契约。

## Decision

1. 新业务句只放在 `session-copy.ts`。Dock 与历史 ApprovalsSection 共用 `approvalWarningCopy`。有有效待决项时说明请求保留；无有效待决项时不作该承诺。诊断码仍保留在 `data-approval-warning`。
2. Rail 复用 `artifactKindLabel`；未知类型显示 `文件`。打开与预览仍使用原始 ID 和类型，不用译名决定业务。
3. 仅修正 `styles-session.ts` 最终配方，数值以现行 Chat 规格为唯一来源。普通 L2 不加阴影；Dock 保留主题 token 例外；轮次条使用最小高度，长内容可增长。
4. 复用编译后的产品 renderer 与既有有状态内存 fixture，在隔离 Electron 窗口检查最终 CSS。新增小型呈现探针，运行器分别统计配方、几何、状态、缩放与键盘证据，不将分层矩阵称为完整笛卡尔积。

## Alternatives considered

- 只换 Dock 文字：拒绝。会遗留历史呈现入口。
- 新增无待决项 Dock：拒绝。会改变显示行为。
- 普通卡片和 Dock 全部去阴影：拒绝。误删已接受的 Dock 例外。
- 固定轮次条高度：拒绝。长状态及缩放会裁切。
- 修改停止状态推导以满足 fixture：拒绝。修正测试输入为现有 `stopped`，保持产品状态机不变。
- 用鼠标 click 或设置 `details.open` 替代键盘验证：拒绝。复用既有专家探针的 CDP Enter 路径。

## Consequences

- 不改审批按钮、禁用条件、调用参数、一次性授权、未知结果、Dock 条件、装配层和流式交接。
- 不改左侧导航结构与分类、专家紧凑切片、主题色值、字体、密度偏好或头像资源。不触碰并行会话的 `page.tsx`。
- 侧聊覆层、完整 Figma 主题、五套头像及 q72、125 帧原稿仍独立准入。本次不晋升全局方案。
- 回退仅恢复本次会话呈现、测试、探针及对应记录；不覆盖其他工作树改动。

## Verification

### Red / Green

- 文案/标签 Red：3 项失败，旧告警暴露原始原因码，Rail 输出原始类型。
- 样式 Red：改前 26 份采样中 L1 用 surface、普通 L2 用 raised、轮次条透明且最小高度 28px。对采样执行新断言失败；新样式单测也失败。
- 定向 Green：14 文件、166 项通过，包含装配/注册表、审批、Rail、Markdown、stream-buffer、settling、专家目录及侧栏测试。
- 构建：`pnpm run build` 退出 0；renderer 文件 `3,266,087 B`，预算 `3,600,000 B`。没有放宽预算。

### 隔离窗口与仪器边界

- `matrix-v2`：91 次呈现检查；56 个分层组合（24 个样式/外观/卡族配方，含 legacy dark 兼容；32 个视口/密度/列宽/右栏组合）；7 类状态；2 个真实 200% 页面缩放场景。控制台错误与失败加载均为 0。
- 五可选风格 × 浅深在当前 token 下检查；legacy `dark` 单列，不计为第六风格。几何矩阵在 sage 浅色下检查，不称所有轴的完整笛卡尔积。
- 运行/待确认/完成/停止/失败/未知及 stream-broken 降级均由 fixture 经生产装配层呈现。内存 fixture 不证明真实模型、审批续跑或外部服务。
- `settling`：组件与流式缓冲测试通过；本轮未完成实窗 SSE 到耐久结果的交接验证。
- `matrix-v1` 因停止 fixture 错用 `interrupted` 失败；修为 `stopped`，没有修改产品逻辑。原始失败输出保留。
- `matrix-v3` 因旧输入路径未展开步骤失败；改用现有 CDP Enter 输入并核对初始焦点及展开状态，不删除键盘断言。
- 最终 `matrix-v10`：93 次呈现检查、56 个分层组合、7 类状态、2 个真实 200% 缩放场景，退出 0。显式打开成果右栏后验证可见标签为「文档」「文件」；accepted 结果按生产结果标识验证，实窗可达头带为 brand/danger/warning。
- fallback summary 的 success 头带由注册表组件测试覆盖，不称该分支最终颜色已获实窗验证。新增测试后该文件 10/10 通过；探针 4/4 Node 自测通过，包含错误配方、空覆盖、未知 tone 与告警条件负例，不把重跑数字重复累加到原 166 项。
- 几何断言读取实际列宽、输入舱宽度与 token；Chat 卡内间距不随密度变化。状态等待使用唯一文案，降级统计只计可见节点。CDP Enter 展开步骤、Tab 必须移动到预期控件；执行状态点有 no-preference 正对照与 reduce 反对照。
- `matrix-v5` 返回 DOM 引用造成序列化失败，改为 void；`matrix-v7` 错等 fallback success 分支，改为生产 accepted 结果；`matrix-v8` 错把未打开的成果右栏设为该场景必需字段；`matrix-v9` 点击未挂载 tab，修为等待挂载。只修仪器，失败日志保留，未改变产品行为。
- 专家窗口 1/1 通过；静态外围回归 864 次页面检查、72 组合、90 设置面板检查，控制台错误与失败加载均为 0。该结论仅限采样面，不称全局零回归。
- 长轮次标题自然增高与键盘可达已验；截图中的回底浮钮可遮挡部分步骤区域，不声明整个状态卡无遮挡。该布局问题未在本片改动。
- 受保护的专家切片、侧栏/主题/资源与并行 `page.tsx` 哈希未变。标准 `pnpm run gate` 在暂停仓库写入期间通过：66/66，objects expected/discovered/checked 均 1405，skipped=0、failed=0，退出 0。quick 未覆盖 `sage-release-worktree-clean` 与 `sage-idle-render`，不称 full/strict 验收。
- 标准 gate 的同一命令前置文档自检先失败，shell 仍继续执行门禁；整体退出 0 不能证明前置自检通过。原始完整输出保留于 `tmp/outputs/chat-contract-20261205/standard-gate.log`。失败为历史方案 3 个失效源码行号链接；门禁结束后只修正历史范围和链接，并单独复验文档。未将门禁通过替代文档校验，也未称最后文档修正后重跑完整门禁。

证据位于仓内临时目录 `tmp/outputs/chat-contract-20261205/`，属于本机临时证据，不是出货资产。

未提交、未推送、未打包。未运行 `gate:full`、安装包闭包、真实模型/审批业务链或全量新 Figma 色板验收。
