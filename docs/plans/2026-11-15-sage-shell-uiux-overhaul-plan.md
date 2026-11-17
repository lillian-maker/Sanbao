---
title: Sage 产品壳与桌面端 UI/UX 深度改良——诊断与迭代计划
doc_type: workflow
module: sage-shell
topic: shell-uiux-overhaul
status: draft
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# Sage 产品壳与桌面端 UI/UX 深度改良——诊断与迭代计划

- 审计对象：`main@250dea85` 工作树构建的 Sage 0.1.6（试用模式，全新数据根）。
- 审计方法：隔离实例（独立 `SAGE_ROOT`，CDP 驱动）逐页截图 34 张；原生窗口截图 1 张；DOM computed style 读数；源码计数。
- 证据位置：`/private/tmp/sage-uiux-audit/shots/`（一次性产物，不入库）。
- 前序输入：2026-11-10 桌面状态机审计（`.scratch/desktop-audit/report.md`，0.1.1）、Figma 最终版差距方案（[2026-11-11](2026-11-11-figma-final-gap-implementation-plan.md)）。

## 1. 结论

Sage 的后端合同、准入和诚实降级已经成型。当前短板在最后一层：界面用系统的语言说话，不用用户的语言说话。
前序两轮工作（Figma 逐帧对齐、状态机审计）核对了「页面是否存在、文字是否一致、状态是否可达」。它们没有核对「用户第一眼能否看懂、下一步是否只有一条路」。
本计划把改良拆成 7 个批次。批次 1 在本轮执行，只改无并发改动的文件。

## 2. 术语

- **壳**：Electron 窗口、标题栏、启动占位页、应用菜单、DMG 安装窗口。
- **首启**：登录页、三步引导、首页、首次发送，直到第一条 AI 回复。
- **工程口吻**：界面文案叙述系统内部事实（原因码、Host、Matter、回读、投影），不叙述用户能做的事。
- **状态面板**：一个统一组件。它呈现「空 / 不可用 / 失败 / 需登录」四类状态，每类只给一句人话和一个动作。

## 3. 问题诊断

### 3.1 六个根因

| # | 根因 | 现象 | 证据 |
| --- | --- | --- | --- |
| R1 | 文案由合同驱动，不由用户任务驱动 | 界面直出原因码和内部术语 | 源码中 `（${code}）` 式插值 114 处；「不据此断言」28 处；「未接通 / 尚未接通」67 处。自动化页：「主进程定时器正在运行」「以送达回执为准，不以时钟推断」「当前没有活动 Matter，不能创建 Host 提醒」。扩展页：「插件安装链（落盘、校验、装载）尚未建立」。开工确认卡：「开工计划暂不可用（kickoff-plan-turn-error）」 |
| R2 | 视觉层级扁平 | 页面没有焦点；标题比正文小 | 19 种字号，其中 12px 163 次、13px 133 次、11px 42 次。首页问候语声明为 22px，实测 13px：`.welcome-heading p`（0,2,1）盖过 `.home-hero-title`（0,2,0）。13 种圆角值 |
| R3 | 壳没有产品感 | 原生灰色标题栏叠在侧栏预留区上方；启动时是一行纯文本 | `window.ts` 未设 `titleBarStyle`；侧栏已预留 42px `sidebar-top` 与 52px `.window-dots`；CSS 中 `app-region` 规则 0 条；启动占位为 `<p>正在加载 Sage…</p>`；窗口未设 `backgroundColor` |
| R4 | 首启路径过长 | 从安装到第一条回复约 9 个动作、跨 3 个界面 | 试用进入 → 引导 3 步 → 首页卡片 → 跳转设置·模型 → 粘贴保存 → 返回 → 输入 → 发送 → 确认卡 → 开始。引导第 1 步无品牌标识、无价值说明；引导收集的市场/渠道/品类在 `src/` 中没有任何消费方 |
| R5 | 状态设计各页各写 | 同一事实在不同页面有不同措辞与样式；多数失败态没有恢复动作 | 「事项名册读取不可用（原因码 …）；不据此断言无事项」在 2 个文件各写一次；首页连接状态条用 1×1 裁剪隐藏，只有读屏可见；会话失败页同时出现错误卡、「当前会话尚无可读消息」、「工具结果（23）· 其他×3」和原始工具名 |
| R6 | 信息架构未收敛 | 入口多，未接通的面直接暴露 | 侧栏 12 个入口；`Page` 联合 19 个值；设置 13 个面板，其中 4 个企业面板没有后端；外观面板自述「其余六项仅保存，尚未接入产品显示」 |

### 3.2 按界面的问题清单（MECE）

| 层 | 界面 | 主要问题 | 批次 |
| --- | --- | --- | --- |
| 安装 | DMG 窗口 | 卷内只有 `Sage.app` 与 `Applications` 链接；无背景图、无图标布局、无卷图标 | B5 |
| 壳 | 主窗口 | 双层标题栏；无拖拽区；深色模式启动白闪风险（未设背景色） | B1 |
| 壳 | 启动占位 | 纯文本一行，无品牌 | B1 |
| 首启 | 登录页 | 卡片悬在空白画布中央；无产品价值说明；试用入口是一行下划线小字 | B1 |
| 首启 | 引导 3 步 | 第 1 步是空卡片；第 2 步按钮行贴住最后一排选项；第 3 步只给 3 种主题（产品有 6 种视觉风格） | B1 |
| 主路径 | 首页 | 问候语 13px；建议卡在输入框上方抢焦点；接通模型要离开首页；确认卡、凭据卡、建议卡同时堆叠 | B1 |
| 主路径 | 会话页 | 以工具结果与回合编号为主体，不以对话为主体；右栏页签折成两行；失败态信息重复 | B2 |
| 列表 | 收件 / 进行中 / 成果 / 全部任务 | 读取失败只有一行原因码，无重试；「返回任务输入」占据标题行 | B1（试点）/ B3 |
| 目录 | 专家 | 质量最好的一页。卡片内 3 层信息 + 实心按钮 × 53，主操作过多 | B4 |
| 目录 | 知识中心 / 扩展 | 空态只有一行字；扩展页副标题为工程口吻 | B3 |
| 运营 | 自动化 | 5 张卡全部是系统叙述；用户看不出「我能自动化什么」 | B3 |
| 运营 | 用量与账单 | 4 张卡中 3 张是「尚未读取 / 未接通」 | B3 |
| 设置 | 13 个面板 | 表单行左对齐占半屏；企业面板无后端仍占导航；诊断页直出 Harness 版本与 Profile 代次 | B4 |
| 全局 | 状态与反馈 | 无统一空态/错态/加载态；全站只有 9 条过渡规则 | B1（底座）/ B3 |

### 3.3 未验证项

- 深色模式实际渲染：未验证。主题由主进程 `nativeTheme` 决定，CDP 媒体查询仿真不生效。确认方法：在外观设置中切换后截图。
- 会话页流式输出与审批卡：未验证。隔离实例没有模型凭据。会话页证据来自对运行中开发实例的一次被动截图。
- 已安装 DMG 的首启：未验证。隔离实例使用未打包构建加 `SAGE_TRIAL_MODE=1`。

## 4. 目标受众

来源：[UI 一致性合同](../specs/2026-09-27-sanbao-to-sage-ui-consistency-contract.md) 第 2 节。

| 角色 | 到达时的状态 | 第一眼必须看到 |
| --- | --- | --- |
| 运营执行者（主要） | 手上有一件具体的事要交办；不懂 Agent 术语 | 一个可以直接写任务的输入框；任务被接住的确认 |
| 责任人 / 审批者 | 被通知拉回来做决定 | 待我处理的事项、证据、一个明确的批准或退回 |
| 管理者 | 定期查看进展 | 在途事项、卡点、可验收成果 |
| 内测部署者（当前阶段） | 拿到 DMG，需要自己填 API Key | 最短的接通路径；失败时的人话原因 |

三类业务角色都不是工程师。界面中的 Host、Matter、Session、Playbook、Trigger、原因码对他们没有意义。

## 5. 可用资源

### 5.1 仓内

- 渲染层：React 19 + esbuild 单包内联；样式为 TS 字符串中的 CSS，消费 `theme-tokens.ts` 的语义变量；字体 Manrope + Noto Sans SC 已随包。
- 设计资产：Sage 标识（`icons.tsx` 的 `SageBrandMark` / `SageBrandLogo`）、53 位专家头像、6 套视觉风格 token、Figma 最终版参照图。
- 后端：81 条 `/.sage/*` 路由；凭据写入、设置族、偏好、事项名册、通知、用量等读写模型已在位。
- 验证：55 个 `product-app` 渲染测试；隔离预览实例 + CDP；`agent-desktop`；Sage BASE 门禁。
- 打包：`packaging-sage/`（produce-inputs → assemble → sign-local → dmg → verify）。

### 5.2 外部参照与取用方式

| 参照 | 取用 | 不取用 |
| --- | --- | --- |
| assistant-ui | 会话页结构：消息为主体；工具调用折叠在所属回复内；空线程给欢迎与建议；滚动到底按钮；分支切换 | 本轮不引入依赖。它的运行时层与 Sage 的投影读模型需要先做适配评估（B2 前置） |
| deepseek-ai/chat-demo | 思考过程折叠、引用来源、停止与继续、附件拖放的交互细节 | 浏览器直连 API 的架构 |
| xyflow | 编排视图、知识图谱、专家协作网络的画布 | 等多专家运行时与依赖准入后再接（B6） |
| awesome-claude-design（DESIGN.md 格式） | 用「token + 规则 + 理由」同文件的格式沉淀 Sage 设计系统（B7） | 不套用其中任何品牌的视觉 |

## 6. 设计方向

### 6.1 定位

Sage 的界面模式是 Operate：用户在做事，界面服务任务。雄心体现在精确与克制，不体现在装饰。
保留现有品牌：Sage 标识、蓝墨色系、Manrope + Noto Sans SC。重做的是层级、话术、状态和壳。

### 6.2 话术规则（产品会说话）

1. 每条状态文案回答三件事：发生了什么、对用户意味着什么、下一步点哪里。
2. 界面不出现原因码。原因码写入 `data-reason` 属性，供诊断与测试读取。
3. 不使用内部术语。对照表：Matter → 任务；Session → 对话；Host → 不出现；Playbook → 流程模板；Trigger → 触发条件；回读 / 投影 / 裁决 → 不出现。
4. 诚实降级保留，但换成用户的句子。「不据此断言无事项」改为「任务列表暂时读不出来」加一个「重试」按钮。
5. 未接通的能力不占版面。能隐藏的隐藏；必须出现的写「即将支持」，不叙述缺了哪个后端。

### 6.3 视觉规则

- 字号收敛到 7 级：11 / 12 / 13 / 14 / 16 / 20 / 28。正文 14，页面标题 20，首页与首启标题 28。
- 圆角收敛到 4 级：6（控件）/ 10（卡片内块）/ 14（卡片）/ 999（胶囊）。
- 每屏一个主操作。实心按钮每屏至多一个；其余用描边或文字按钮。
- 层次用留白和字重表达。卡片只在需要表达「可点击的独立对象」时使用。
- 动效只表达状态变化，150–220ms，支持 `prefers-reduced-motion`。
- 浏览器默认面也归设计系统管：选区、滚动条、焦点环、数字等宽。

### 6.4 壳规则

- macOS 使用 `hiddenInset` 标题栏。交通灯落在侧栏顶部预留区；侧栏顶部和主区顶部 44px 是拖拽区；其中的按钮是非拖拽区。
- 窗口背景色与画布色一致，避免启动闪白。
- 启动占位页显示品牌标识和一句状态，不显示裸文本。

## 7. 迭代计划

每个批次独立可验收。顺序按「用户最先遇到的界面优先」和「并发改动冲突最小优先」排列。

### B1 壳、首启、首页、话术与设计底座（2026-11-15 已完成代码修改）

范围只含工作树中无并发改动的文件。决策记录：[B1 Note](../notes/implemented/surface/2026-11-15-shell-first-run-overhaul-b1.md)。

执行结果：

- 已验证：`tsc --noEmit` 退出码 0；`node scripts/test.mjs run` 312 个文件、3557 项通过、1 项跳过；`pnpm run gate` 61/61 通过。
- 已验证：隔离实例截图复核（引导 3 步、首页、开工确认卡、进行中、全部任务、原生窗口、侧栏折叠、880 宽）。问候语 computed font-size 28px；`.sidebar-top` 的 app-region 为 `drag`。
- 未验证：拖动窗口的手感（需要人工操作）；深色模式；已安装 DMG；登录页真机渲染（试用模式下不出现登录页，只有渲染测试覆盖）；真实 API Key 的保存（只有渲染测试覆盖）。
- 未做：ADR 登记（等并发任务提交 `docs/adr/README.md` 与 `decisions.json`）；提交。

| 项 | 要做 | 验收 |
| --- | --- | --- |
| B1-A 壳 | 主窗口改 `hiddenInset`；增加拖拽区；设置窗口背景色；启动占位页带品牌标识 | 原生窗口截图中没有灰色标题栏；交通灯位于侧栏顶部；拖动侧栏顶部可移动窗口（人工） |
| B1-B 首启 | 登录页改为左右分栏：左侧说明 Sage 能做的三件事，右侧登录与试用两个明确按钮。引导 3 步重排：第 1 步有品牌与价值说明；步骤条可见；按钮行固定在卡片底部 | 截图中每步有唯一主按钮；按钮行不贴内容；既有 9 条登录/引导测试通过 |
| B1-C 首页 | 修复问候语层级；输入框上移为页面焦点；建议卡改为输入框下方的次级行；API Key 在首页卡片内直接填写保存；确认卡出现时收起建议卡；确认卡内不出现原因码 | 问候语 computed font-size ≥ 24px；从首页完成 API Key 保存不离开页面；确认卡截图无括号原因码 |
| B1-D 话术底座 | 新增状态面板组件与原因码→人话字典；先接「收件 / 进行中 / 成果 / 全部任务」四页的读取失败态 | 四页失败态显示一句人话 + 「重试」；原因码只在 `data-reason` |
| B1-E 设计底座 | 新增 `styles-shell.ts`：拖拽区、焦点环、选区、滚动条、按压反馈、数字等宽、减弱动效、页面标题级 | 构建通过；全站截图无布局回归 |

### B2 会话页重构（2026-11-16 完成）

决策记录：[B2 Note](../notes/implemented/surface/2026-11-16-session-page-b2-process-folding.md)、[范围与评估 Note](../notes/implemented/surface/2026-11-15-session-page-b2-scope.md)。

- 已完成：
  - 对话为主体：已落定的最后一回合的工具过程折叠进产生它的回复（`process-turn-inline`），更早回合按 `turn` 分组留在会话尾部；执行中全部展开。
  - 过程按动作归类用人话摘要（「处理了 N 项 · 运行命令×2」），耗时与步数只用 `turnProcess` 投影；右栏进度页签用同一份分组平铺。
  - 失败态只留一张卡；「当前会话尚无可读消息」在失败时不显示。
  - 右栏默认收起，与视口无关；仅在成果 / 资料 / 预览有真实事实时给侧面板按钮加注意力圆点，预览激活时自动展开。
  - 会话头部 = 标题 + 状态 + 有效入口（编排按 Figma 帧 21 合同条件渲染；侧面板开关是收起态唯一入口）。未引入「更多」菜单——只有两个真实动作。
  - assistant-ui 评估结论为不引入（包体余量、依赖年龄、第二权威冲突，见范围 Note）。
- 四态验收（2026-11-16）：真实回合的流式 / 审批 / 澄清 / 失败四态已在 0.1.7 staging 包上经 CDP 走查截图，证据与方法见 [四态验收 Note](../notes/implemented/surface/2026-11-16-session-four-state-verification.md) 与 [证据包](../notes/implemented/packaging/evidence/2026-11-16-b2-session-states/)。B2 全部完成。
- 验收状态：会话相关 5 个 spec 共 107 项测试通过；`tsc --noEmit` 通过。

### B3 话术全量替换与状态统一（2026-11-15 部分完成）

决策记录：[B3 Note](../notes/implemented/surface/2026-11-15-copy-voice-b3.md)。

- 已完成：21 个无并发改动的文件中 63 处原因码插值改走 `explainRefusal`；诊断页新增「最近未完成的操作」；用量与账单、收件渠道、自动化运行面板、侧栏用量弹层改为用户叙述；棘轮测试 `desktop-copy-voice.spec.ts` 在位。
- 未做：13 个带并发改动的文件中的 54 处插值；自动化页、知识中心、扩展页的页面级叙述；全部空态接入状态面板；引导选择接入推荐。它们等并发改动提交后执行。

- 要做：
  - 把 114 处原因码插值全部改走字典。
  - 自动化、扩展、知识中心、收件渠道、用量与账单五页的系统叙述改写为任务叙述。
  - 所有空态接入状态面板，每个空态教用户下一步。
  - 加一条门禁：`product/app/desktop/*.tsx` 的可见文本中不得出现 `（${…code…}）` 插值和禁用术语表。
- 验收：门禁通过；五页截图复核。

### B4 信息架构收敛（2026-11-15 部分完成）

- 已完成：侧栏按「搜索 / 工作 / 资源」分组（[ADR-0491](../adr/ADR-0491.md) D4），合同与门禁同步。
- 已完成：设置导航把没有后端的「企业管理」移到末尾并默认折叠（标注「即将支持」，面板仍可达）；专家卡的「对话」降为次级按钮，只在指向的卡片上填充。
- 已完成：工作区页拆成四个带标题的区块（列表在前），已保存的图标与颜色显示在工作区行上，三处失败读数改为状态面板加重试；诊断页先给「导出诊断包」，运行读数折叠为「技术详情：运行环境」（[ADR-0491](../adr/ADR-0491.md) D5）。
- 决策记录：[B4 Note](../notes/implemented/surface/2026-11-15-workspace-page-and-diagnostics-b4.md)。
- 2026-11-16 收尾：侧栏工作区树与工作区页共用 `workspace-appearance.ts` 的已保存图标/色调；事项行内给出意图动作并显示工作区徽标，关联管理表单折叠为「工作区关联管理」。决策记录：[事项行内动作 Note](../notes/implemented/surface/2026-11-16-matter-row-actions.md)（ADR-0491 D9）。B4 全部完成。
- 注意：渲染包距 5.4 MB 预算只剩约 2.5 KB。后续批次新增样式前，先在 B7 清掉随包发出的 CSS 注释与未引用规则。

- 要做：
  - 侧栏分三组：「工作」（新任务、进行中、收件、成果）、「资源」（专家、知识中心、扩展、自动化）、底部（搜索、用量、账号）。
  - 设置面板：没有后端的 4 个企业面板移出导航；诊断信息折叠到「帮助与诊断 › 技术详情」。
  - 专家卡：整卡可点，实心「对话」按钮降级为悬停出现的次级按钮。
  - 工作区页：拆成「工作区列表」与「任务管理」两个清晰区块。
- 注意：侧栏顺序受 `figma-surface-alignment` 门禁与 ADR-0438 D8 约束。本批需要新 ADR 取代 D8，并同步更新 `docs/specs/2026-11-09-figma-final-surface-contract.json`。
- 验收：导航截图；键盘可达性复核；门禁按新合同通过。

### B5 安装体验（2026-11-16 收口：合同 v3 + 关于面板 + 卷图标结论）

决策记录：[DMG 窗口版式 Note](../notes/implemented/packaging/2026-11-15-dmg-window-layout.md)、[B5 v3 Note](../notes/implemented/packaging/2026-11-16-dmg-v3-gatekeeper-guide.md)、[ADR-0492](../adr/ADR-0492.md)（D1–D7）。

- 已完成（2026-11-15）：DMG 安装窗口版式（背景图、图标布局、窗口尺寸）；卷内容合同 v2；校验器与验收端同步；隔离根内完成一次真实的建卷、验收与候选验证。
- 已完成（2026-11-16）：Gatekeeper 首开指引以卷根第五项 `打开 Sage 前请阅读.txt` 交付，卷内容合同 v3（inventory v3 / receipt v3），v1/v2 回执继续被验收端接受；「关于 Sage」设置页经 `sage-build.json` 戳展示版本/构建/签名/数据位置；卷图标完成有界实测——UDRW+SetFile+UDZO 可行但需可写挂载，违反 D1 约束，延后至公开发布链（ADR-0492 D7）；测试 DMG 真实构建 + 挂载 + Finder 截图验证通过。
- 已完成（2026-11-16）：0.1.8 内测映像出包并全链验收——版本 `6f34ff5d`、源提交 `0153083b`，DMG `Sage-0.1.8-internal-arm64.dmg`（sha256 `f93d9273…`）；DMG-06 r1 一次通过（卷根精确五项、v3 `.DS_Store` 与指引字节同黄金值）；verify-candidate cold-start+refusal+real-turn 三相 19 断言全真；证据包 `f93d9273…-862509e2fd36d833/` 入库，矩阵 27 处引用迁移，manifest 原子指向 0.1.8；`pnpm run gate` 61/61。发布记录：[0.1.8 release Note](../notes/implemented/packaging/2026-11-16-sage-018-release.md)。B5 全部完成。
- 验收（已达成）：挂载 DMG 的 Finder 窗口截图已核对（背景图、三图标、指引文件、状态栏 3 项目）；`pnpm run test:packaging-sage` 通过；v3 回执 `assertDmgReceipt` 通过；0.1.8 正式映像 DMG-06 + verify-candidate 全链通过。

### B6 画布类界面（2026-11-17 完成：多专家编排运行时 P1–P4 + N3/N4 收口）

- 决策记录：[B6 立项 Note](../notes/proposed/architecture/2026-11-17-b6-orchestration-runtime-charter.md)、[ADR-0493](../adr/ADR-0493.md)（D1–D11）。
- 已完成：
  - **P1 读模型合同（D6）**：`PlaybookRunStepRecord` 步级状态（`unrun/running/succeeded/failed/skipped`、`outputRef`、`reason`）与 `executed-collaborates / executed-handoff` 图谱运行时协作边（[P1 Note](../notes/implemented/architecture/2026-11-17-b6-orchestration-runtime-p1-read-model.md)）。
  - **P2 顺序步骤执行（D7）**：联合校验内置 `EXPERT_REGISTRY` 与本机自建专家，经 `sessionChannel.send` 派发并实时持久化每步状态、产出回执与失败/跳过原因码（[P2 Note](../notes/implemented/architecture/2026-11-17-b6-orchestration-runtime-p2-sequential-execution.md)）。
  - **P3 多专家并行与 DAG 调度（D8）**：扩展 `dependsOn` 前置依赖声明（`1 <= dep < ordinal` 无环校验），拓扑波次并发调度，图谱沿 `dependsOn` 精确投影交接边（[P3 Note](../notes/implemented/architecture/2026-11-17-b6-orchestration-runtime-p3-parallel-dag.md)）。
  - **P4 零依赖 SVG 泳道画布（D9）**：重评否决引入 `@xyflow/react`，采用确定性手写 SVG（专家泳道 × 拓扑波次网格 + 三次贝塞尔依赖连线）渲染真实运行与定义拓扑（[P4 Note](../notes/implemented/surface/2026-11-17-b6-orchestration-runtime-p4-swimlane-canvas.md)）。
  - **N3/N4 协作网络与自动化联动（D10–D11）**：`ExpertNetworkPage` 接入 `fetchKnowledgeGraph()` 展示运行交接/运行协作记录；`AutomationRunsPanel` 展示绑定 Playbook 名称并提供行内「执行流程模板」动作与步级完成统计（[N3 Note](../notes/implemented/surface/2026-11-17-n3-expert-network-and-orchestration-copy.md)、[N4 Note](../notes/implemented/surface/2026-11-17-n4-automation-playbook-runtime-link.md)）。
- 前置评估（2026-11-16）：[B6 立项评估](../notes/proposed/surface/2026-11-16-b6-canvas-admission.md)。

### B7 设计系统收口（2026-11-15 前半完成）

- 已完成：构建期剥离 CSS 注释；删除 44 条未引用规则；包体余量恢复到约 16 KB（[B7a Note](../notes/implemented/surface/2026-11-15-renderer-bundle-budget-b7a.md)）。
- 已完成（2026-11-16）：字号七级、圆角四级在 4 个样式表落地（83 处）；`apps/sage-shell/DESIGN.md`；尺度棘轮测试（[B7b Note](../notes/implemented/surface/2026-11-16-design-scale-b7b.md)）。
- 已完成（2026-11-16 B7c）：`styles-overhaul.ts` 33 处离尺度值清零、棘轮豁免删除；卡片级圆角走 `var(--sage-radius)`，标准主题 radius token 12→14px 与 DESIGN.md 对齐，命名样式 overlay 保留实测半径（[B7c Note](../notes/implemented/surface/2026-11-16-design-scale-b7c.md)，ADR-0491 D11）。B7 全部完成。

- 要做：字号 19 → 7、圆角 13 → 4 的全量替换；把规则写成 `DESIGN.md`；加 token 门禁（禁止新增字号与圆角字面量）。
- 放在最后的原因：B2–B4 会改写大量样式。先收口会重复劳动。

### B8 扩展管理矩阵卡片（2026-11-17 完成）

- 已完成：技能/连接器已安装内容统一为矩阵卡片（复用市场卡类名与网格），卡片打开整页详情；预置技能按业务组分节、内置 MCP 契约、已保存 MCP 服务器、本机安装项分区成卡；详情只渲染真实数据源字段（[B8 Note](../notes/implemented/surface/2026-11-17-extensions-installed-matrix-cards.md)，ADR-0491 D12）。
- 验证：`desktop-extensions.spec.tsx` 19 项（新增 4 项卡片/详情用例），`test/product-app/` 57 文件 663 项全过，`tsc --noEmit` 0。

### 知识中心列表/详情 IA（2026-11-17 完成）

- 已完成：知识库改 `ExtensionCard` 矩阵卡片；`repoWiki.projects` 投影上屏为「仓库 Wiki」只读分区；详情改 `ExtensionDetailShell` 整页详情，条目支持搜索与行内全文展开；「沉淀卡片」改真实填写对话框（删除搜索框借用与硬编码兜底）；卡片/列表双布局移除，页签切换关闭详情态（[Note](../notes/implemented/surface/2026-11-17-knowledge-centre-list-detail-ia.md)，ADR-0491 D13）。
- 验证：knowledge specs 26 项、`test/product-app/` 57 文件 664 项全过，`tsc --noEmit` 0。

### 专家目录分组与经营域筛选（2026-11-17 完成）

- 已完成：53+ 专家卡按注册表 `group` 分节平铺（管理身份 → 8 个经营域 → 自建专家），节头示域名与真实人数；工具行新增「按经营域筛选」下拉，选项与计数只统计注册表 AGT，随类别 chips 联动；自建专家声明 group 不混入域归属，切无域类别时域状态复位（[Note](../notes/implemented/surface/2026-11-17-experts-grouped-directory.md)，ADR-0491 D14）。
- 验证：`desktop-experts.spec.tsx` 10 项（新增 3 项分节/域筛选/自建边界用例）、`tsc --noEmit` 0。

### 自动化运行记录与真实创建闭环（2026-11-17 完成）

- 已完成：运行台账按本地日分组 + 实算耗时 + 全量计数 + 结果/定义筛选；新建自动化表单收敛为名称+Playbook+调度（手动/每N分钟）+开关，经 `/.sage/automation` save 落成真实定义；删除模块内存草稿、本地/云端范围筛选与合同无法承载的表单字段（[Note](../notes/implemented/surface/2026-11-17-automation-run-ledger-and-real-save.md)，ADR-0491 D15）。
- 验证：`desktop-automation-runs.spec.tsx` 新增 2 项（分组/筛选/清空、save 载荷与刷新），`test/product-app/` 全过，`tsc --noEmit` 0。

### S1 P0 阻断与对比度修复（2026-11-17 完成）

- 已完成：4 套命名视觉风格（`sharp-electric`/`fashion-editorial`/`comfortable-legible`/`minimal-focus`）补齐深色 `action-text`（对比度 ≥ 4.5:1，入 `theme-tokens.spec.ts`）；`main/extensions.ts` 对未创建的 `skills/connectors/agents.json` 返回真实空列表 `{state:'read',items:[]}`（根除 `extensions-home-absent` 假报错）；首页内联保存 API Key 时若 `catalog.default` 为空则自动将 `deepseek-official` 首个模型设为默认，且 `actOnSession('send')` 对冷启动 `runtime-inventory-pending` 执行有界重试；修复 `composing` 态下首页「进行中」任务与恢复芯片点击无响应缺陷；统一左下角「关于 Sage」弹窗与设置面板的 `appVersion/build/dataRoot` 事实源，静默 `#sage-trial-banner` 读屏属性（[Note](../notes/implemented/surface/2026-11-17-s1-p0-contrast-and-first-run-handoff.md)，ADR-0491 D16）。
- 验证：`theme-tokens.spec.ts`、`style-matrix.spec.ts`、`extensions-routes.spec.ts`、`trial-mode.spec.ts`、`desktop-extensions.spec.tsx`、`desktop-page.spec.tsx` 共 205 项通过，`tsc --noEmit` 0。

### S2 动态会话层与 Composer 重构（2026-11-17 完成）

- 已完成：`ReasoningDisclosure` 摘要分隔符与 `stripInjectedUserContext` 全版本注入头剥离；用户消息编辑新增一键「保存并重发」；回合失败卡片新增一键「重新发送」；消除内联过程与 `TurnProcessFooter` 的耗时/步数重复，成果计数对齐已完成文件写入数；新增向上滚动时的「↓ 回到底部」胶囊；修复 `SessionArchiveSection` 渲染 `runState` 的分页状态源；Composer 发送前自动上传 `candidate` 附件并按 UTF-8 字节预算裁剪工作区文件引用片段（[Note](../notes/implemented/surface/2026-11-17-s2-session-and-composer-overhaul.md)，ADR-0491 D17）。
- 验证：`test/product-app/` 57 文件 672 项全过，`tsc --noEmit` 0，`pnpm run build` 0。

### S3 任务生命周期闭环（2026-11-17 完成）

- 已完成：`createAcceptanceWiring` 新增 `pendingCandidateCount` 使已锁定/已通过验收的事项退出「待验收」分区，`DeliveryAcceptanceCard` 消费持久态 `state.acceptance` 并触发全局刷新；`commerce-session-bridge.ts` 读取 `workspace-rules/rules.json` 的活跃规则自动注入会话上下文；`WorkspacePage` 工作区行在活动会话下仍可点击编辑图标/颜色/描述；`NotificationCenterPage` 标记已读与工单决策后同步刷新顶栏铃铛未读数，修复「通知设置」深链至 `notifications` 面板；`AllTasksPage` 已归档行新增行内「恢复」按钮（[Note](../notes/implemented/surface/2026-11-17-s3-lifecycle-and-workspace-rules-closure.md)，ADR-0491 D18）。
- 验证：`test/product-app/` 57 文件 674 项全过，`tsc --noEmit` 0，`pnpm run build` 0。

### S4 设置中心与首启画像贯通（2026-11-17 完成）

- 已完成：首次引导 Step 2 `markets/channels/categories` 接入首页建议卡提示词与「设置 › 个人资料」业务范围展示；`MemoryPane` 补齐三分组「+ 添加记忆」行内创建表单（`item-create`）；`ShortcutsPane` 同步 `session-window-bag` 发送键并接入 `page.tsx` 全局热键监听；`NotificationsPane` 修复勿扰时段重复时间文本；`DiagnosticsExportSection` 新增脱敏诊断摘要一键复制（[Note](../notes/implemented/surface/2026-11-17-s4-settings-and-onboarding-profile-closure.md)，ADR-0491 D19）。
- 验证：`test/product-app/` 57 文件 675 项全过，`tsc --noEmit` 0，`pnpm run build` 0。

### S5 资源目录与自动化闭环（2026-11-17 完成）

- 已完成：自建专家（`USR-*`）资料页新增「编辑资料」与「删除专家」闭环（调用 `POST /.sage/experts` `update`/`remove`）；`ExpertTeamsPage` 与 `ExpertNetworkPage` 新增「返回专家目录」按钮；`NewExpertWizardPage` 第 1 步「从现有专家复制」输入内置专家名自动预填职责、岗位与风格；`KnowledgeBaseDetail` 点击「带入会话」传入真实条目摘要；`BuiltinConnectorDetail` 配置连接器向 `McpForm` 预填名称，`McpForm` JSON 识别候选自动回填表单；`AutomationPage` 新增「前往编排视图」入口（[Note](../notes/implemented/surface/2026-11-17-s5-directories-and-automation-handoff.md)，ADR-0491 D20）。
- 验证：`test/product-app/` 57 文件 676 项全过，`tsc --noEmit` 0，`pnpm run build` 0。

### S6 编排视图与知识图谱升级（2026-11-17 完成）

- 已完成：`OrchestrationPage` 支持按步骤通过下拉选择器或 `@专家别名` 绑定 `expertRef`（对接 `EXPERT_REGISTRY`），并展示已保存 Playbook 的完整步骤链与负责专家；`KnowledgeGraphView` 对 `>18` 个专家节点采用内外双同心椭圆环布局消除重叠，新增 SVG `viewBox` 缩放控制（`75%–175%`）与行内「+ 新增实体」表单（接入 `POST /.sage/knowledge/graph` `entity-create`）（[Note](../notes/implemented/surface/2026-11-17-s6-orchestration-and-knowledge-graph-upgrade.md)，ADR-0491 D21）。
- 验证：`test/product-app/` 57 文件 678 项全过，`tsc --noEmit` 0，`pnpm run build` 0。

### 0.1.9 内测映像出包与全链验收（2026-11-17 完成）

- 已完成：版本升至 `0.1.9`（源提交 `81d3b877`），DMG `Sage-0.1.9-internal-arm64.dmg`（sha256 `551f8f70…`）；DMG-06 r1 一次通过；`verify-candidate` `cold-start,refusal,real-turn` 三相 19 项断言全真；证据包 `551f8f70…-144a72d74abd2262/` 入库，`current-release-manifest.json` 指向 `0.1.9`，并覆盖安装至本机 `/Applications/Sage.app`。发布记录：[0.1.9 release Note](../notes/implemented/packaging/2026-11-17-sage-019-release.md)。

### 0.1.10 内测映像出包与全链验收（2026-11-17 完成）

- 已完成：版本升至 `0.1.10`（源提交 `a85e61ec`，涵盖 `ADR-0493 D6–D11` 多专家编排运行时 `P1–P4` 与 `N3/N4` 收口），DMG `Sage-0.1.10-internal-arm64.dmg`（sha256 `121dceb7…`）；DMG-06 r1 一次通过；`verify-candidate` `cold-start,refusal,real-turn` 三相 19 项断言全真；证据包 `121dceb7…-12035f27dda5fd53/` 入库，`current-release-manifest.json` 指向 `0.1.10`，全仓 `61/61` gate 通过，并覆盖安装至本机 `/Applications/Sage.app`。发布记录：[0.1.10 release Note](../notes/implemented/packaging/2026-11-17-sage-0110-release.md)。

### 0.1.11 内测映像出包与全链验收（2026-11-17 完成）

- 已完成：版本升至 `0.1.11`（源提交 `6e8ebbb0`，涵盖 `ADR-0491 D22` 扩展卡片全量 SOP、外观保存自愈实时生效与全站精简），DMG `Sage-0.1.11-internal-arm64.dmg`（sha256 `f6ceda4c…`）；DMG-06 r1 通过；`verify-candidate` `cold-start,refusal,real-turn` 三相 19/19 断言全真；证据包 `f6ceda4c…-501968099861e198/` 入库，`current-release-manifest.json` 指向 `0.1.11`，全仓 gate 通过，并覆盖安装至本机 `/Applications/Sage.app`。发布记录：[0.1.11 release Note](../notes/implemented/packaging/2026-11-17-sage-0111-release.md)。

## 8. 执行约束

- 工作树有 133 个已修改文件和 79 个未跟踪文件，属于进行中的其他任务（T19、插件市场、调度、领域层）。本计划不暂存、不回退、不整理它们。
- B1 只编辑当前干净的文件。`page.tsx`、`desktop-composer.tsx`、`session-*.tsx`、`styles-overhaul.ts` 留给 B2。
- 门禁不作为设计的边界。与新设计冲突的门禁，随批次用新 ADR 更新合同；未更新前如实报告门禁状态。
- `docs/adr/README.md` 与 `decisions.json` 正被其他任务编辑。B1 的 ADR 登记推迟到它们提交之后；B1 先落决策 Note。
- 不提交、不推送，除非得到明确指示。

## 9. 待确认

- B4 侧栏分组会取代 Figma 最终版的导航定序（ADR-0438 D8）。是否接受以可用性为先、偏离 Figma。
- B2 是否允许引入 `@assistant-ui/react`。默认方案是只借用交互模式，不引入依赖。
- B5 的 DMG 背景图是否使用现有 `assets/sage/` 候选资产。该资产的权属与视觉批准状态仍为 `unapproved`。
