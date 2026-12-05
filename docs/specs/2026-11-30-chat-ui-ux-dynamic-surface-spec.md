---
title: Sage Chat-UI / UX 与动态执行面全维度规格（to-spec）
doc_type: architecture
module: sage-shell
topic: chat-ui-ux-dynamic-surface
status: stable
created: 2026-11-30
updated: 2026-12-06
owner: self
source: human+ai
---

# Sage Chat-UI / UX 与动态执行面全维度规格

- 日期：2026-11-30
- 状态：stable（规范于 2026-11-30 签认；实施状态按票据与 Note 分片登记，2026-12-05 的 GUI-05-A/B 由 [ADR-0611](../adr/ADR-0611.md) 限定）。
- 方案文档：[全维度优化方案](../plans/2026-11-30-chat-ui-ux-dynamic-surface-plan.md)
- 执行票据：[全维度执行票据](../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md)
- 决策记录：[决策 Note](../notes/proposed/surface/2026-11-30-chat-ui-ux-dynamic-surface-upgrade.md)
- 继承与协同边界：
  - 本规格基于 [ADR-0546](../adr/ADR-0546.md)（[2026-11-26 会话层规格](2026-11-26-chat-ui-business-ux-spec.md)）、[G-Design 拍板记录](../design-loop/2026-11-28-g-design-session-merge/README.md)、[桌面复用规格](2026-11-26-billing-accounts-desktop-reuse-spec.md)（[ADR-0542](../adr/ADR-0542.md) `BR-08`）与 [ADR-0575](../adr/ADR-0575.md)（[静态设计规则](../../apps/sage-shell/DESIGN.md)）升级整合而成。
  - 三文件发生冲突时：规范细则以本规格为准；原则冲突以 [ADR-0585](../adr/ADR-0585.md) 为准；`BR-08` 45 帧分母以[桌面页面清册](2026-11-26-billing-accounts-desktop-surface-map.json)为准。

---

## 1. 权威定位、受众与扩展术语

### 1.1 受众定义

1. **主用户（默认视图唯一服务对象）**：跨境电商经营者、店铺运营、选品与投放负责人。默认会话视图中**零工程术语**。
2. **次用户（二级路径可达）**：测试人员与高级运营。通过 `[data-tech-detail]` 折叠区或「技术详情」入口可查看原始工具名、参数摘要、stderr/stdout、diff hunk、成本与诊断码，不得删除任何信息，只允许结构分层。

### 1.2 术语与扩展槽

| 术语 | 规范定义 |
| --- | --- |
| **Editorial Task Canvas** | 本规格确立的会话视觉范式：轻底用户气泡 + 开放阅读列 AI 回复 + 三级语义权重动态卡片 |
| **Settling Bridge（无缝交接缓冲）** | SSE 流结束到下一次 `/.sage/state` 耐久轮询返回之间的展示保持态，消除 0–2s 答案闪烁 |
| **Action Dock** | 底部输入区在存在 pending 审批/澄清时接管输入位置的唯一决策卡槽，保留未发草稿 |
| **叙事脊柱** | 主列唯一消息流组织序：`用户消息 → 轮次状态条 → 答案正文 → 成果卡 → 业务结果卡 → 回执行 → 建议胶囊` |
| **预留扩展槽（不阻断当前波次）** | ① 交付物契约齐备度槽（[外部资料规格](2026-11-29-external-assets-integration-spec.md)）；② `MGT-001–003` 顾问标注槽（[Native Agent 规格](2026-11-30-native-agent-gap-spec.md) §5.10）；③ 本机 token 上限告警槽（同上 §5.3） |

---

## 2. 可验收成功标准（S1–S12）

| 编号 | 可量化标准 | 验证方式 |
| --- | --- | --- |
| **S1** | 会话主列仅经 `session-card-registry.tsx` `renderNode` 渲染；单轮常规对话默认 DOM 最多出现 5 类核心节点（`turn-status`、`answer`、`artifact`、`receipt`、`suggestions`），业务结果卡（`delivery-acceptance`、`review-report`、`parallel-subruns`、`model-queue`、`failure`）仅在存在对应权威投影数据时按条件挂载 | 组件单测统计 `[data-node-kind]` 与 DOM 唯一性 |
| **S2** | 会话层默认可见文本（排除 `[data-tech-detail]`）**100% 不含工程禁词表**（见 §7），包括 `requestId`、`toolCallId`、`sessionId`、`unsent`、`KV`、`tokens`、`bash`、`apply_patch`、`/dream`、`有效上下文指纹` 等 | 扩展 [session-copy-voice-gate.spec.tsx](../../apps/sage-shell/test/product-app/session-copy-voice-gate.spec.tsx) 覆盖 8 种会话场景 |
| **S3** | 同一 `callId` 过程事实在默认主列 DOM 中最多只渲染 1 次（位于所属 `turn-status` 展开区）；旧版 `LiveProcessRow`、`TurnProcessFooter`、`ProcessResults`、`StreamToolRow` 内嵌重复路径在 Phase B 全部下线 | 组件测试断言 `callId` 唯一出现且旧选择器数量为 0 |
| **S4** | SSE 流结束到耐久 `turns` 到达期间，`answer` 节点内容不出现空白闪烁帧；流式 `MarkdownText` 更新经 `requestAnimationFrame` 帧合并节流；60 秒空闲态 `productFrames <= 2` | `session-controller` 交接测试 + `sage-idle-render` 门禁 |
| **S5** | 待处理审批或澄清存在时，底部由 `Action Dock` 替换输入框，原草稿与光标保留，Send 快捷键被拦截；审批排在澄清前，多条显示「第 `i / n` 项」；处理完成后插入 `receipt` 节点 | `Action Dock` 组件测试 + 键盘/草稿保活测试 |
| **S6** | 会话内首次出现 `state === 'ready'` 成果时右栏自动切到预览（每会话最多自动打开一次；用户手动关闭后不再自动触发）；多于 3 张成果卡自动折叠 | `use-artifact-autopen` hook 与组件测试 |
| **S7** | 右栏 Tab 严守 `ARTIFACT_RAIL_TAB_LIMIT = 6`；侧聊作为右栏覆层抽屉（`SessionSideChatDrawer`），不占 Tab 槽位且带回主会话需用户显式触发 | `ArtifactRail` 与侧聊抽屉组件测试 |
| **S8** | 全会话组件零残留文本字符图标（`⑂`/`⋯`/`▾`/`▸`/`‹`/`›`/`↓`/`↑`/`×`），全量改用 `ui/icons.tsx` 线性 `<Icon>`；零字面色值与阴影边框双叠 | [theme-tokens.spec.ts](../../apps/sage-shell/test/theme-tokens.spec.ts) + [desktop-design-scale.spec.ts](../../apps/sage-shell/test/product-app/desktop-design-scale.spec.ts) + 图标静态扫描 |
| **S9** | `BR-08` 45 帧（含并行卡 06、交付验收 8 态 08、侧聊 09、编辑/运行 11、作用域 12、右栏 13、额度 14、估算 9 态 `2736:*`、Playbook 4 态 22、内容审核 5 态 23、6 风格与窄窗）全部在隔离样本可抵达并核验 | `45 帧 × 亮暗 × 880/1024/1440` 截图与 DOM 探针核验（审批应答真机路径受 `Sanbao#1` 约束按 §8.4 补验） |
| **S10** | 所有样式符合 `4px` 栅格、7 级字号（`11/12/13/14/16/20/28`）、4 级圆角（`6/10/14/999`）及全 6 套视觉风格深浅色对比度规则 | 设计尺度测试 + 6 风格深浅对比核验 |
| **S11** | 兼容契约 `C1–C12`（§8.1）100% 保持，不降级任何诚实态与授权语义 | 既有会话单测全绿 + 装配层全分支单测 |
| **S12** | 代码行数门禁与模块名册不退化：`styles.ts < 800`、`session-view.tsx < 800`、`desktop-composer.tsx < 800`、`page.tsx < 800`、`main/index.ts < 1680`；新增文件全部落入 `session/` / `composer/` / `main/` 已登记名册 | `paper-tiger-census.spec.ts` + `sage-architecture-rules` + `build-renderer.mjs` |

---

## 3. 视觉系统与 Editorial Task Canvas 规范

### 3.1 Token 零扩展约束与样式落位

- **唯一颜色源**：仅消费 [theme-tokens.ts](../../apps/sage-shell/src/product/theme-tokens.ts) 既定 35 个 `--sage-*` 与 5 个 `--sage-density-*` 变量；禁止新增 CSS 变量、禁止字面 hex/rgb/rgba/gradient（`theme-tokens.spec.ts` 硬守卫）。
- **独立样式模块**：新增会话动态样式一律写入已登记模块 `apps/sage-shell/src/product/app/desktop/session/styles-session.ts`（新建），由 `styles.ts` 汇总导出（`styles.ts` 仅增 ≤ 2 行 import 与模板插值，必须先删等量旧注或迁移旧规则使 `styles.ts < 800`）。`styles-session.ts` 必须加入 `theme-tokens.spec.ts` 与 `desktop-design-scale.spec.ts` 的 `SHEETS` 检查列表。

### 3.2 三级视觉层级与卡片配方

| 层级 | 组件集合 | 精确 CSS 契约 |
| --- | --- | --- |
| **Level 0 静默阅读面** | AI 回复正文、Markdown 块、确认回执行、回复操作条、历史分隔条 | 背景 `transparent`，`border: 0`，`box-shadow: none`。正文宽 `min(100%, 780px)`（`data-content-width="wide"` 时 `1080px`）；正文行高 `1.65`（`14px / 23–24px`），段落间距 `12px`。 |
| **Level 1 轻容器面** | 用户消息气泡、轮次状态条、成果卡、思考过程折叠卡、建议胶囊、排队窄条 | 背景 `--sage-bubble`（用户气泡）或 `--sage-raised`（状态条/成果卡）或 `--sage-surface`（建议胶囊）；单层边框 `1px solid var(--sage-border-tertiary)`；**禁止 `box-shadow`**；圆角：`14px`（用户气泡）、`10px`（状态条/成果卡）、`999px`（建议胶囊）。 |
| **Level 2 语义行动面** | `Action Dock`（审批/澄清/估算/额度）、交付验收卡、内容审核卡、并行子任务卡、失败卡、模型排队卡 | 背景 `--sage-surface`；外框 `1px solid var(--sage-border)`；语义左色条 `border-left: 3px solid var(--sage-<role>)`（审批/排队=`warning`、失败=`danger`、澄清/审核=`brand`、验收通过=`success`）；顶带浅底 `background: color-mix(in srgb, var(--sage-<role>) 10%, var(--sage-surface))`；**仅 `Action Dock` 允许 `box-shadow: var(--sage-shadow)`**，主列卡片禁止叠阴影。 |

### 3.2.1 GUI-05-A/B 呈现增量（2026-12-05）

- `partialWarning` 的默认业务句由 `session-copy.ts` 唯一维护。有效待决项存在时说明当前请求仍保留；不存在时不作该承诺。诊断码保留于 `data-approval-warning`，不得拼进默认可见句。
- Rail 与主列复用 `artifactKindLabel`，未知类型回退通用文件名。原始类型继续用于打开/预览等业务判断。
- 轮次条继续使用 §6 的 32px 最小高度与 10px 圆角，长内容自然增高。普通 L1/L2 配方按上表；Dock 的阴影以当前 `--sage-shadow` 解析值为准，允许主题关闭阴影。
- 不新增 token 或状态，不改按钮、禁用条件、回调参数、一次性授权、未知结果、装配/settling 或计时器。当前主题验证不能替代新 Figma 色板验证。
- 验收需对编译后产品做 computed-style、逐场景非空覆盖、可见状态、真实页面缩放与键盘展开/焦点迁移检查；探针自身应有拒绝错误配方和缺覆盖的负例。
- 左侧导航结构、专家切片、字体/密度与头像资源不变。实施证据见 [Note](../notes/implemented/surface/2026-12-05-chat-presentation-contract.md)。

### 3.2.2 GUI-06-A 侧聊生命周期与覆层增量（2026-12-05）

本条由 [ADR-0612](../adr/ADR-0612.md) 局部签认。只替代 §6 第 14 项的侧聊宽度与交互细则，不改变右栏、主列或左导航几何。实施与验收状态见 [Note](../notes/implemented/surface/2026-12-05-side-chat-lifecycle-overlay.md)。

1. 状态属于现有 `DesktopSessionView`。按 `matterRef` 保存内存桶，按 `sideChatId` 保存草稿及编辑版本；busy、回看和诊断一起保留。关闭侧聊、Esc、关闭右栏只隐藏展示。同一 view 中切回旧事项可恢复；view 卸载、登出或重启不承诺恢复，不新增持久化。
2. 请求捕获发起事项。迟到结果只更新原桶，不刷新新事项、不重新打开其抽屉。accepted 仅清除提交时编辑版本；修改后改回相同文本也不得被旧回执清除。refused/unknown 保留输入与现有核对语义；附带回读不得覆盖更新的主动回读。隐藏不解除在途互斥，不取消或重放请求。
3. 侧聊使用右栏内非模态覆层，`role="dialog"`、`aria-modal="false"`。宽度随现行承载净宽，沿用桌面 300px rail 与现行窄窗最大宽规则，不另设固定 320px 侧聊。底层 Tab/预览仅在被覆盖时局部 inert，关闭后恢复；父页面不加全局遮罩、焦点陷阱或 body 锁滚。
4. 两入口打开同一实例。菜单入口记录稳定“更多回复操作”按钮；重复打开也移入焦点。显式关闭在解除底层 inert 后恢复实际入口；入口消失则回退到当前事项的侧栏开关。事项切换自动关闭不夺焦点。Esc 只关闭焦点所属侧聊；IME 组词和已消费事件不触发关闭，Tab/Shift+Tab 可离开。外部点击不自动关闭。
5. 右栏底层与侧聊内容分别滚动。侧聊标题/关闭控件不收缩，内容可滚动且抑制滚动链。输入与操作必须有可用面积、可滚动到达；不能用两次相同的零高度或 DOM 存在证明可用。关闭后保留底层 Tab、预览和滚动位置。
6. 保持 create/send/read/return 的服务接口、请求参数、独立子会话身份、授权与未知结果语义。不修改审批、流式装配、主题、字体、头像或并行 `page.tsx`。
7. 预览开启时的既有主列压缩缺陷单列 [DEF-GUI06-PREVIEW-01](../plans/2026-11-30-chat-ui-ux-dynamic-surface-tickets.md#def-gui06-preview-01--预览共存的既有布局阻塞)。本片核心通过不代表该组合可用；真实宿主执行、安装包与完整新主题也需独立证据。

### 3.2.3 PREVIEW-01-F 共同几何与返回契约（2026-12-05）

本条由 [ADR-0614](../adr/ADR-0614.md) 局部替代旧预览占位与自动选择预览 Tab 规则。成果首次 ready 的自动打开、版本与安全契约不变。实际验收状态见 [实施记录](../notes/implemented/surface/2026-12-05-preview-workface-geometry.md)。

1. renderer 根据实际会话净宽容纳预览、打开时的右栏与可用主列。宽度不足或展开时切换为单一预览工作面。左导航的结构、分类、顺序、布局及既有响应规则不改。
2. renderer 输出唯一 `data-preview-slot`。原生容器只读取自有 shell 的 slot，以页面 zoom 转换 CSS rect，再裁剪至窗口内容区。不得用窗口外框、固定 DIP 顶部高度或两套断点重复计算。
3. 关闭/返回、展开/退出展开、独立窗口控件置于 slot 外的可换行控制区。不得依赖 DOM z-index 覆盖原生面。
4. 单一工作面仅隐藏并 inert 底层正文和右栏，隐藏输入舱。会话 owner、Tab、侧聊状态与草稿不卸载。toolbar 承接控制时保留原 Tab；返回恢复同事项的可用焦点，不抢新事项焦点。
5. resize、菜单或程序 zoom 后更新原生 bounds。无有效 slot 时隐藏原生面。关闭容器或主窗口须停止采样、清理监听器与本容器资源；晚到测量不可重新显示已销毁视图。
6. 验收转换至同一坐标后检查原生面与导航、控制区、正文、右栏、输入舱的相交。单一工作面不要求隐藏正文非零；要求预览可用面积、可见返回控件、返回状态与窗口级真实命中。定向 DOM 点击、仅 renderer 截图、相同零几何或采集退出 0 都不是通过证据。
7. 保留独立窗口的同版本零额外读取、成果 CSP/非特权边界、侧聊 API、审批与未知结果语义、主题和 3,600,000 B 预算。不增加 IPC、持久化或新的模态系统。

### 3.2.4 GUI-06-B 回底控件与 GUI-07-S 交接证据（2026-12-05）

本轮执行边界由 [ADR-0615](../adr/ADR-0615.md) 维护。前序预览与侧聊契约不重开。

1. 回底控件不得遮挡正文、步骤、审批或输入舱。先用编译后的真实布局复现；以实际相交与命中确定根因，不按 sticky 字样直接判缺陷。
2. 若阅读流内浮层产生遮挡，将现有按钮置于主列内独立非滚动行。仅在用户离开底部时显示；不得新增按钮、计时器、全局定位或业务状态。按钮保留原回底算法与键盘语义。
3. 实窗检查长内容、宽窄窗、右栏开闭、真实200%缩放、动态出现与消失。按钮及焦点环完整可见；正文和输入舱不相交。回底后锚定恢复，不重复派发动作。单一预览工作面继续隐藏正文控件。
4. GUI-07-S 必须经产品实际 SSE 客户端与缓冲逻辑进入 settling，再延迟耐久state使交接可观测。不能直接给组件传 `streamPhase='settling'`、改DOM属性或改文案替代状态源。
5. 保存连续样本：终止前流文本、settling保留文本、耐久轮次到达、流节点消失且正式答案唯一。含延迟、断流、切事项及卸载的现有测试与实窗范围分别说明。未覆盖项明确记录；没有缺陷不改状态机。
6. 验收与标准gate独立。MCP／审批由并行同事维护；其失败不允许改断言或扩大本片allowlist。主题、字体、密度、头像画质与原稿仍按独立签认推进。

### 3.2.5 GUI-03-A1 当前主题同源（2026-12-05）

局部决策由[ADR-0616](../adr/ADR-0616.md)维护。本片不晋升新Figma值。

1. 当前生成CSS的实际级联是兼容基线。resolver须返回相同最终值；不以旧resolver值反改真实界面。
2. 浅色风格覆盖、深色表面回落、风格action与白字覆盖、旧dark组合保持现状。CSS与resolver复用同一角色决策，不能各维护另一套深色合并规则。
3. 设置的每张风格卡仅示意该卡对应风格与所选明暗；首启的浅/深/system示意使用所选风格。system示意保留双栏，不制造第三套主题。未读取有效偏好时不显示虚构权威状态。
4. 只为示意设置局部视觉值。保存、取消、拒绝后的恢复、旧dark读写、首启保存时机与system观测保持现有契约；不改导航几何、字体、密度、头像或数据协议。
5. 改前与改后逐角色computed值相同；5风格×2外观、旧dark兼容、unknown/system回落单列。预览须与同源role匹配，不能只查data属性。
6. 对比度仪器必须保留。若同源化暴露既有CSS对比度失败，将其列为A2视觉修复前置，不改断言或调色求绿；本片不能宣称全量可访问性达标。
7. 定向测试、实际构建、设置与首启实窗、标准gate分别给证据。安装、真实MCP业务和gate:full不属本片；没有对应授权不执行。

### 3.2.6 GUI-03-A2-PRE 准入分析（2026-12-05）

本条只批准分析与执行边界，由[ADR-0617](../adr/ADR-0617.md)承接。盘点与结果只在[准入记录](../notes/implemented/surface/2026-12-05-ui-next-admission.md)维护，不晋升目标色板。

1. 逐项登记来源JSON pointer、节点、paint摘要、roleScope、候选token、消费位置与待裁决项。反向列出全部现行token的来源缺口；候选关系不得标为已批准映射。
2. 原始提取JSON是采样数值唯一来源。当前resolver输出仅作兼容快照，不用于反推Figma值。
3. 外框、chip、徽标等局部paint不能自动提升为全局表面、导航选中底或焦点角色。action与brand-action、正文与按钮文字必须按实际消费者成对核对。
4. 缺danger、交互态、嵌套表面或派生规则时保留现有实现；不得借分析授权补色或放宽对比度断言。
5. 字体许可/字形/具体组件形状、默认密度请求态/effective模型、头像源/编码/画质/投递各自准入。不以成品哈希不同否定压缩血缘，不以估算情景声称全部编码方案不可行。
6. 本片不改产品、偏好、左导航、对端page.tsx、MCP、资源或IPC。分析数据可在drafts保存；正式流程必须说明其本机依赖，不冒充干净克隆闭包。
7. 验收要求来源集合与反向集合精确完整、每项有状态/owner、链接可达、原始输入与受保护文件哈希不变。测试、构建、实窗与标准gate按本次实际执行分别报告，不沿用前序数字。

### 3.2.7 GUI-03-A2 获准颜色的限定用途接线（2026-12-05）

用户签认角色用途与缺失状态规则。[ADR-0618](../adr/ADR-0618.md)记录局部决策；[实施记录](../notes/implemented/surface/2026-12-05-theme-a2-scoped-paints.md)维护验收。§3.2.5的输出不变要求仅指A1历史基线，本片仅改变获准角色。

1. 5风格×浅深的来源按节点、属性和值锁定。14个来源角色接线；外框border、selectionMark与selectedSurface共30项缺少明确消费者，继续延期。不声称170项全部接线。
2. 全局仅更新canvas、sidebar、ink、muted、success、warning。主按钮、未读徽标、附件chip、链接、输入框描边与画布三级文字使用限定用途token；旧action、brand-action、accent、focus、faint与嵌套表面保留。
3. 默认主按钮背景与文字成对改变。缺hover/pressed/disabled来源的状态保留原选择器的完整旧配对；搜索按钮不得继承新默认文字到旧bubble底。保留既有对比度偏差，不调色或放宽断言求绿。
4. 画布三级文字只用于首页画布上的kicker。最终高特异性规则必须消费该角色。输入框stroke不得提升为全局focus光环；附件chip不得提升为全部卡片背景。
5. CSS、resolver与设置/首启示意同源。missing/unknown依据系统媒体回落，但不修改effective观测。旧dark两种明暗组合保持原外观，偏好读写与保存取消不变。
6. 来源值、兼容快照、文本对比度和最终级联分别断言。实窗覆盖搜索hover/active/disabled、最终首页选择器、设置逐卡滚动与200%缩放；报告受控组件与实际业务的区别。
7. 不改导航结构、对端page.tsx、MCP、IPC、字体、形状、密度与头像。预算保持3,600,000 B。构建、专项实窗、外围回归和标准gate各自提供真实结果。

### 3.2.8 GUI-03-C 默认密度与旧偏好兼容（2026-12-06）

状态：已签认并实施收口（2026-12-06）。[ADR-0619](../adr/ADR-0619.md) 记录请求态模型与初始映射表。实施与验收见 [Note](../notes/implemented/surface/2026-12-06-gui-03-c-density-follow.md)。

1. 请求密度增加第三值 `follow`。有效密度仍只有 `comfortable | compact`。`follow` 按唯一映射表解析为具体密度。显式 `comfortable/compact` 优先。旧 `dark` 风格使用 `sage` 的映射。
2. 映射表 `STYLE_DEFAULT_DENSITY` 是唯一事实家。初始准入值如下。任何风格改 `compact` 必须另附节点或设计证据，并单独签认。不得猜值。

| 风格 | 初始默认密度 |
| --- | --- |
| `sage` | `comfortable` |
| `sharp-electric` | `comfortable` |
| `fashion-editorial` | `comfortable` |
| `comfortable-legible` | `comfortable` |
| `minimal-focus` | `comfortable` |
| `dark`（旧兼容） | `comfortable` |

3. 旧 `sage.preferences.v2` 记录中的 `comfortable/compact` 一律视为显式覆盖。读取原样保留。不迁移。不重写。缺失记录默认 `follow`。非法值沿用现有逐字段回退规则。`readState` 三态语义不变。
4. 存储壳版本保持 `sage.preferences.v2`，只增加枚举值。旧版本把 `follow` 按其旧默认 `comfortable` 应用。旧版本后续保存可能写回 `comfortable`。降级只丢失跟随标记，其他八项保留。新版本读取旧记录时显式值不变。
5. root `data-sage-density` 只投有效两值。请求值只经 `device-preferences` GET 的 `requested.density` 暴露。`bootstrap` 的 `display.density` 投有效值。其封闭两值 DTO 不变。不新增 IPC 或 DTO 字段。
6. 设置页增加“跟随风格”选项。`follow` 下切换风格即时刷新有效密度预览。显式覆盖后切换风格不改变密度。保存回读仍是唯一权威。POST 回执不得直接改 UI。
7. 不改导航结构、既有两档密度 token 含义、业务组件结构、颜色、字体与头像。不把响应式断点当作密度来源。
8. 验收必须覆盖：无记录、旧 v2 `comfortable`、旧 v2 `compact`、旧版本不可读记录、仅改 `style`、保存其他偏好、显式覆盖、恢复跟随、非法值、存储拒绝、降级回退。读盘、严格校验、bootstrap、DOM 与持久化必须给出同一结果。映射表、resolver 与 root 属性须有独立断言。

### 3.2.9 GUI-03-B 字体与形状准入（2026-12-06）

状态：已签认并实施收口（2026-12-06）；证据准备完成；用户决定先不引入字体；生产替换未批准。[ADR-0620](../adr/ADR-0620.md) 记录字体身份、作用域、证据门与形状边界。

1. 字体身份目标采用观察映射。旧 `dark` 使用 `sage` 的字体。Syne 不进入准入。

| 风格 | 拉丁目标 | 中文 |
| --- | --- | --- |
| `sage` | Manrope | Noto Sans SC |
| `sharp-electric` | Space Grotesk | Noto Sans SC |
| `fashion-editorial` | Manrope（观察值；Syne 未准入） | Noto Sans SC |
| `comfortable-legible` | Atkinson Hyperlegible | Noto Sans SC |
| `minimal-focus` | Geist | Noto Sans SC |
| `dark`（旧兼容） | Manrope（同 `sage`） | Noto Sans SC |

2. 逐风格拉丁字体只用于品牌与展示角色。正文、控件、表单和 Chat 正文保持系统字体优先栈（[ADR-0575](../adr/ADR-0575.md) D3）。全 UI 字体另立决策。
3. 每个新字体逐项通过证据门：许可文件、字重范围、拉丁子集配方、中文回退、sealed 离线资产、真实加载、实测字节。全部通过前不新增或替换生产字体。
4. 预算上限保持 3,600,000 B。当前余量 319,469 B。字体与头像共享该预算。每个字体按实测子集字节计入。不提高上限，不用头像预算补贴字体。
5. 形状契约沿用 §3.3。新增字面圆角只能取 6 / 10 / 14 / 999。风格差异只经 `--sage-radius`。不批量替换 14px，不改专家目录 SUI-11、Chat 10px、胶囊 999 与头像现值。
6. 矩阵 `geometry` 是矩阵呈现证据，不是组件规格。不得把 `matrixOuterRadius`、`buttonRadius`、`composerRadius`、`chipRadius` 批量映射到产品组件。逐组件风格圆角需要直接组件节点证据与独立签认。
7. 本片先做准入与证据准备。字体文件通过逐字体门后，再请求生产替换签认。形状没有直接组件节点时保持现状。
8. 证据准备结果：Space Grotesk 与 Geist 通过 400/500/600 与真实加载；Atkinson Hyperlegible 仅 400，未通过；Atkinson Hyperlegible Next 通过 400/500/600，但属于不同家族，需要身份签认。品牌/展示位当前几乎没有拉丁文本。逐字体生产替换与作用域扩展另行签认。证据见[准入记录](../notes/proposed/surface/2026-12-06-gui-03-b-font-shape-admission.md#证据准备结果2026-12-06)。
9. 2026-12-06 用户决定先不引入字体。当前 Manrope 与 Noto Sans SC 保持。身份与证据保留。生产替换与作用域扩展不在本阶段。

### 3.2.10 GUI-04 组件家族与页头切片（2026-12-06）

状态：已签认并实施收口（GUI-04-A、B1、B2，2026-12-06）。GUI-04-C 审计完成；F02、F04 与 F07 全部修复。侧栏 S1 与 S2 已实施。[ADR-0621](../adr/ADR-0621.md) 记录分母、家族边界与首片范围；[ADR-0622](../adr/ADR-0622.md) 与 [ADR-0623](../adr/ADR-0623.md) 记录侧栏 S1/S2。

1. 分母取当前代码：17 个顶层页面、2 个入口、15 个设置 pane。`协作` 归 `全部任务`。工作区详情、扩展详情、专家资料、搜索覆层、预览与侧聊是子视图，不单独计数。
2. 家族注册沿用 F01–F08。专家目录归 SUI-11。Chat 复合组件归正式 Chat 规格。空间画布与系统承载不在本片。
3. 首片 GUI-04-A 只做 F01：专家团队、专家协作网络、编排视图、新建专家迁到共享 `PageHeader`。保留标题、副标题、返回动作、`aria-label` 与内容宽度。
4. GUI-04-B 后续只做 F08：设置、知识、自动化与市场自写弹窗迁到共享 `Modal/ConfirmDialog`，补焦点进入、Esc、焦点恢复与 Tab 循环。不重做视觉。
5. GUI-04-C 后续只做 F02/F04/F07 审计与定向修复。不批量重写原生表单控件、按钮类名或 Tab。
6. 不改导航、对端 `page.tsx`、Chat/SUI-11、MCP、IPC、基座与门禁豁免。不改形状与字面圆角。标准页 1040/1480 与 Chat 780/1080 职责不变。
7. 本片不声称 GUI-04 全部完成。A、B、C 分别独立验收。
8. GUI-04-A 已实施：4 个顶层页面使用共享 `PageHeader`。标题、副标题、返回动作、`aria-label` 与内容宽度保持。定向 41/41、实窗 40/40、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-a-page-header.md)。
9. GUI-04-B1 已实施：快捷键编辑、模型表单与放弃确认迁到共享 `Modal/ConfirmDialog`。共享 Modal 新增 `backdropClassName`，ConfirmDialog 新增 `className`/`backdropClassName`，Escape 增加输入法守卫。设置弹窗保留既有宽度、背景与无入场动画。定向 159/159、实窗 15/15、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-b1-settings-dialogs.md)。GUI-04-B2（知识/自动化）与侧栏弹窗未开始。
10. GUI-04-B2 已实施：创建知识库、创建外部 MCP 知识库、沉淀知识卡片与自动化表单迁到共享 `Modal`；自动化未保存确认迁到 `ConfirmDialog`。移除重复遮罩包装；`.sg-dialog.knowledge-dialog`/`.automation-dialog` 保留 auto 宽度；MCP 初始焦点改为稳定的名称输入。市场安装确认与 MCP 表单保持内联。定向 234/234、实窗 13/13、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-b2-knowledge-automation-dialogs.md)。GUI-04-C 与侧栏弹窗未开始。
11. GUI-04-C 审计完成：F02 发现 13 个真实 Tab 组缺 roving tabIndex、方向键与 `aria-controls`；F04 发现 6 个属性级必填/错误关联缺口；F07 发现 6 个 undefined slot 被画成空态或不可用。F07-01（本机 token 上限未读时仍可编辑空输入并保存，可清空已存值）已修复。记录见[C 审计](../notes/proposed/surface/2026-12-06-gui-04-c-audit.md)与[C1 实施](../notes/implemented/surface/2026-12-06-gui-04-c1-local-token-limits.md)。
12. GUI-04-C2 已实施：共享 `handleTablistKeyDown` 接线 11 个真实 Tab 组，补 ArrowLeft/ArrowRight/Home/End 与 roving `tabIndex`；新增 `ui/tab-panel.tsx`，11 组补 `id`/`aria-controls` 与 `tabpanel` 包装；MCP 表单改用 `SegmentedControl`。键盘定向 236/236、实窗 19/19；panel 定向 235/235、实窗 32/32；两次标准 gate 均 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-c2-tablist-keyboard.md)。
13. GUI-04-C3 已实施：F04 六处属性级修复。MCP 表单 notice 加 `role`/`id` 与字段关联；新建专家、模型表单、收件三组表单、自动化间隔与首页开工卡补必填语义、错误关联与阻塞说明。定向 266/266、实窗 22/22、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-c3-form-attributes.md)。
14. GUI-04-C4 已实施：F07 剩余五处拆出「未读取」状态。全部任务、自动化、知识库列表、产物资产与修改草稿在 slot 缺席时只显示「尚未读取」，不带原因码、重试或空态动作；读取失败与真实空态保持原分支。定向 314/314、实窗 10/10（工作区文件页因隔离根无工作区未到达）、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-c4-never-read-states.md)。GUI-04-C 的 F02/F04/F07 全部收口；侧栏弹窗仍是独立范围。
15. GUI-04 S1 已实施：侧栏 3 个模态外壳、5 种模式迁到共享 `Modal`。关于、编辑/移除工作区、重命名/归档任务获得焦点进入、Tab 循环、共享 Escape 栈与显式回焦；危险操作使用 `alertdialog` 与取消初始焦点。工作区菜单外部点击与外观 select 方向键两项缺陷同片修复。定向 306/306、实窗 13/13、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-s1-sidebar-dialog-contract.md)。
16. GUI-04 S2 已实施：账号弹层改非模态 `dialog`，快捷外观改 disclosure。工作区与任务命令菜单保留 `menu` 并接入共享 `MenuSurface`；任务菜单补 Shift+F10 打开。用量弹层补容器焦点、document Escape 与 `aria-controls`。关注区修 `listitem` 覆盖、名称重复与行卸载回退；任务行名称并入关注状态。定向 285/285、实窗 13/13、标准 gate 66/66。记录见[实施记录](../notes/implemented/surface/2026-12-06-gui-04-s2-sidebar-menus.md)。侧栏 GUI-04 范围全部完成。

### 3.3 深色模式与五套视觉风格（旧 dark 兼容另列）

- A2前的深色模式（旧dark兼容仍保留）中，`--sage-warning`（`#9a5b13`）与 `--sage-success`（`#2e7d5b`）在 `--sage-surface`（`#1d2631`）上对比度低于 WCAG AA 4.5:1。A2批准风格的当前值与范围由[§3.2.7](#327-gui-03-a2-获准颜色的限定用途接线2026-12-05)维护，不以这里的历史常量回写。**强制规则**：所有语义卡片的正文、标签、徽标文字在深色模式下必须消费 `--sage-ink` 或 `--sage-muted`（状态徽标底使用 `color-mix(in srgb, var(--sage-<role>) 18%, var(--sage-raised))`），严禁将 `--sage-warning` / `--sage-success` 直接作为深色背景小号字色；`--sage-danger`（深色为 `#f19b9b`）可用于警告/错误短标题。
- 所有胶囊按钮、选项卡与卡片圆角在 `fashion-editorial`（`radius: 3px`）、`sharp-electric`（`radius: 18px`）、`minimal-focus`（`radius: 7px`）、`comfortable-legible`（`radius: 12px`）下保持可读：卡片级用 `var(--sage-radius)` 或 `10px/14px` 阶梯，控件固定 `6px`，徽标与胶囊固定 `999px`。

### 3.4 图标、栅格与交互微反馈清零清单

1. **禁止字符图标**：以下组件必须在实施波中清除字符符号并改为 `<Icon name="..." size={16} />`：
   - `session-reply-actions.tsx`：`⑂` → `Icon("activity" 或 新增 "fork"/"git-branch" 于 ui/icons.tsx)`、`⋯` → `Icon("more")`。
   - `session-message-items.tsx`：`▾` / `▸` → `Icon("down" / "chevron")`、`‹` / `›` → `Icon("back" / "right")`。
   - `session-view.tsx`：`↓ 回到底部` → `Icon("down") + "回到底部"`。
   - `desktop-composer.tsx`：`×` 移除按钮 → `Icon("close", size=12/14)`（SVG `strokeWidth=1.5`）。
   - `session-turn-status.tsx`：running 呼吸点用 `<span className="session-status-dot" aria-hidden="true" />`，completed 用 `Icon("check")`，failed 用 `Icon("close")`，waiting 用 `Icon("clock")`。
2. **栅格与焦环**：所有内边距与外边距必须为 `4px` 倍数；所有可交互控件 `:focus-visible` 仅使用 `outline: none; box-shadow: 0 0 0 2px var(--sage-focus)`；主要/次要按钮按压使用 `transform: scale(0.96)` + `var(--sage-motion)`。

---

## 4. 流式输出状态机与 Markdown 稳定性规格

### 4.1 五态流式生命周期

```ts
export type StreamRenderPhase =
  | 'idle'       // 无运行中回合，streamingText === null
  | 'thinking'   // execution === 'executing'，尚无正文 delta（仅呼吸点 / 思考块 / 工具进度）
  | 'streaming'  // 正在接收 text delta，按 rAF 合批刷新
  | 'settling'   // SSE 已结束，保留最后缓冲文本等待下一次 /.sage/state 耐久 turns 到达
  | 'durable'    // 耐久 turns 已涵盖本轮输出，渲染正式 ConversationNode 答案节点
```

1. **无缝交接规则（严守 C2）**：
   - 当 `consumeSessionStream` 返回/结束时，`session-controller.ts` **不得**立即执行 `setStreamingText(null)`；须将 `streamPhase` 置为 `'settling'` 并立即调用 `refresh('background')`。
   - 清除缓冲的触发条件（三选一成立即清理）：
     1. 下一次 `state` 投影返回 `execution === 'idle'` 且 `lastTurnEnd !== null` 或最新 `turns` 已包含本轮文本；
     2. 切换了 `matterRef` / 发生退出登录（`epoch` 递增）；
     3. 超过 `4,000ms` 兜底定时器仍未收到结束态，强制清理并触发一次核对读取，防止过期流文本长期滞留。
   - 若 `streamBroken === true`，立即退回平铺 `messages` 降级视图并隐藏流式缓冲（C10）。
2. **rAF 帧合并节流**：
   - SSE `onDelta` / `onReasoning` 到达的文本先写入 `pendingDeltaRef`；若当前无待执行 `requestAnimationFrame`，注册一帧回调集中将累积 delta 合入 React state；组件卸载、停止或切换 `matterRef` 时立即 `cancelAnimationFrame`。
   - **空闲零帧约束**：非 `thinking`/`streaming` 阶段绝不注册任何 `requestAnimationFrame` 或 `setInterval`。

### 4.2 `MarkdownText` 流式增强规格（[markdown.tsx](../../apps/sage-shell/src/product/app/markdown.tsx)）

1. **代码块语言头**：`CodeBlockPre` 从子元素 `code.props.className` 提取 `language-<lang>` 并在顶栏左侧展示只读小号语言标签（如 `python`、`sql`、`json`，无语言时不显示），右侧保留「复制代码 / 已复制」按钮。
2. **内联代码行高修复**：`.reply-body code` 设为 `padding: 0 4px; font-size: 12px; line-height: inherit; vertical-align: baseline`，禁止 `padding-top/bottom: 4px` 导致中文行距错乱。
3. **表格稳定性**：`.md-table-wrap` 加 `border: 1px solid var(--sage-border-tertiary); border-radius: 10px`，表格开启 `font-variant-numeric: tabular-nums`，最小列宽自适应避免流式到达时列宽剧烈跳变。
4. **段落引用与外链**：保持 `CiteStrip` 段落级 `[1] 来源` 胶囊与 `onOpenExternal` 安全按钮拦截，外观升级为 Level 1 轻胶囊。

### 4.3 W3 实时提示帧（Phase C · B1）

- `main/index.ts` `sessionStream` 在 `followLive` 收到 tool/call、tool/result、approval/ask、clarification/ask 事件时，额外写入：
  - `{ event: 'tool', callId: string, name: string, state: 'running' | 'done' | 'failed' }`
  - `{ event: 'attention', kind: 'approval' | 'clarification', requestId: string }`
- `session-transport.ts` 解析 `event` 帧并在 250ms 节流窗内触发一次 `refreshNow()`。**提示帧只负责加速拉取 `/.sage/state`，不直接修改 `ConversationNode` 数据，也不改变 C2 耐久真相语义。**

---

## 5. 统一节点模型 `ConversationNode` v2 与卡片注册表

扩展现有 [session-assembly.ts](../../apps/sage-shell/src/product/app/desktop/session/session-assembly.ts)（不破坏既有 `X-C05` 节点测试），补齐主列业务卡所需 `kind` 联合：

```ts
export type ConversationNodeKind =
  | 'user'                 // 用户消息（纯净正文 + 附件标签，悬停操作：编辑/复制/标为重要）
  | 'turn-status'          // 轮次状态条（运行中/完成/等你确认/未完成 + 折叠步骤含思考过程与工具详情）
  | 'answer'               // 助手答案（MarkdownText + 流式/Settling 状态 + 操作条）
  | 'artifact'             // 成果卡（类型图标/标题/大小与预检状态/预览/打开；>3 折叠）
  | 'parallel-subruns'     // 并行协作子任务卡（团队成员角色 + 状态 + 可展开输出）
  | 'delivery-acceptance'  // 交付验收 8 态 + 存为可复用流程 4 态（含预留交付物契约齐备度槽）
  | 'review-report'        // 内容审核结果卡 5 态（问题分组 + 一键全部改写 + 核对对比 + 单条撤销）
  | 'model-queue'          // 模型队列与退避重试提示卡（卖家语，不露 provider/failureCode 原文）
  | 'receipt'              // 审批/澄清/验收确认单行回执（含可撤回按钮，不露 requestId）
  | 'failure'              // 唯一回合失败卡（C3/C4 受控动作 + 折叠技术详情）
  | 'suggestions'          // 回合完成后 2–3 条下一步建议胶囊
  | 'command-result'       // 斜杠命令结果卡（紧凑 Level 1 提示块）
  | 'history-gap'          // 12 轮视口上限外的历史分页装载条与折叠历史轮次
```

- **Key 稳定性不变量**：所有节点 `key` 必须基于持久标识（`u:${requestId}`、`turn-status:${runSeq}:${turn}`、`answer:${runSeq}:${turn}:${seq}`、`a:${artifactRef}`、`r:${requestId}`、`review:${reportId}`、`accept:${matterRef}`、`subruns:${sessionId}`），同一轮询周期与流式切换不发生 React 重挂载。
- **卡片注册表契约（[session-card-registry.tsx](../../apps/sage-shell/src/product/app/desktop/session/session-card-registry.tsx)）**：`session-main-column.tsx` 只允许通过 `renderNode(node, ctx)` 渲染；未登记 `kind` 返回 `null` 并在 dev 构建打印一次告警，禁止输出原始 JSON。

---

## 6. 15 类动态组件全维度规格（含 `BR-08` 45 帧覆盖）

| # | 动态组件 / 区域 | 对应原型帧 | 形态与层级 | 触发动作与交互规则 | 工程细节去向 |
| --- | --- | --- | --- | --- | --- |
| 1 | **会话顶栏与状态条** | `633:2`, `684:2` | 顶栏：可编辑标题（1–60 字，Enter 存 / Esc 退）+ 主责专家胶囊（`MGT-*` 标注「顾问 · 决策由您本人作出」）+ 简洁状态词 + 右栏开关（闭态有新成果/资料亮提示点）；**移除六阶段导轨** | 点击标题行内编辑；点击右栏开关切换面板 | 编排快捷入口移入右栏进度底部；原 `session-header-actions` `协作流程` 按钮退场 |
| 2 | **用户消息气泡** | `633:2`, `684:2` | Level 1 轻底气泡（`--sage-bubble` + `--sage-ink`），右对齐最大宽 `82%`；纯净剥离 `<sage_context_bar>` 后的用户正文 + 附件名标签；版本切换 `‹ 原文 / v2 ›` 与编辑态仅在多版本或点击时展开 | 悬停/聚焦显示「编辑」「复制」「标为重要」轻量按钮；编辑保存产新版本不覆盖原文（C12） | `有效上下文指纹`、`ecHash`、`memory:`、`unsent` 英文标记全部移入消息「技术详情」 |
| 3 | **轮次状态条 (`turn-status`)** | `681:2`, `684:2` | Level 1 单行胶囊条（高 32px，圆角 10px）：运行中带呼吸点 + 最新业务动词 + 实时秒表；完成态带对勾 + `已完成 · 用时 X · 查阅 N 份资料 · 生成 M 份成果`；等你确认态带琥珀左色条 + 「等你确认：… ↓」；失败态红色提示 | 点击展开垂直时间线步骤列表：第 0 项可为折叠「思考过程」，其后为每步业务动词 + basename/域名 + 耗时；点击「等你确认」自动滚动并聚焦 Action Dock | 每步可再点开 `[data-tech-detail]` 查看原始工具名、diff hunk（`+N −M`）、参数与 `resultText` |
| 4 | **答案正文与操作条 (`answer`)** | `633:2`, `681:2` | Level 0 开放列 `MarkdownText`；代码块带语言名与复制反馈；底部操作条（最后一轮常显，历史轮悬停/聚焦显示）：`复制`、`有用`、`没用`、`更多 ⋯`（`引用追问`、`存为知识卡`、`标为重要`、`从这里另开任务`、`侧聊`） | `有用`/`没用` 发 `/.sage/feedback`，仅 `accepted` 才展示「已记录，感谢反馈」；「存为知识卡」改走后台整理或清晰填入，不在可见提示说 `/dream` | `feedbackRequestId` 仅存于 `data-*` 或技术详情 |
| 5 | **主列成果卡 (`artifact`)** | `633:2`, `2037:2` | Level 1 水平卡：32px 彩色类型图标区（表格/文档/图片/代码/网页/PDF）+ 标题 + 类型名词 + 大小/预检摘要 + `预览`（主按钮）+ `打开`；>3 张时折叠为「本轮共生成 N 份成果 · 查看全部」 | 点击 `预览` 打开并聚焦右栏预览；`absent` 显示「文件已不在工作区」并禁用打开；`unconfirmed` 显示「正在确认文件」 | 原始绝对路径、hash 不外露 |
| 6 | **并行协作子任务卡** | `680:2` | Level 2 轻边界卡（`brand` 左色条）：标题「团队协同分工 · N 项」，列出专家岗位名 + 任务摘要 + 运行状态（进行中 / 已完成 / 没成功），状态与 `turn-status` 同源 | 点击「查看输出」展开该成员阶段汇报；或跳右栏「参与者」 | `toolCallId`、`sessionId` 移入 `data-*` 与技术详情 |
| 7 | **交付验收 8 态 & 存为 Playbook 4 态** | `714:2`, `2038:2`, `2089:*`, `2239:*`, `687:2`, `2039:2` | Level 2 语义卡（`success`/`brand` 左色条）：标题「待您验收的成果」，列出候选产物 + **交付物契约齐备度预留区** + `验收通过`（`.primary-button`） / `退回修改`（必填原因校验）；验收锁定后原位出现「存为可复用流程」表单（4 态） | 仅用户显式点击触发 `/.sage/acceptance/decide` 或 `/.sage/playbook`；退回原因空值禁提并标必填提示 | `artifactVersion` / 锁定态详情进技术详情或精简副文案 |
| 8 | **内容审核结果卡 5 态** | `679:2`, `2294:757..1965`, `2297:14` | Level 2 语义卡（`brand` 左色条）：标题「内容合规审核」+ 风险分类胶囊（高/中/低）+ 发现明细（原文引用 + 改写建议 + 依据）+ `应用全部改写`（4 阶段：起点 → 正在生成改写版本 → 改写版本已生成 → 改写版本核对对比 + 逐条撤销） | 全部使用线性图标与清晰对比排版；导出报告保留 Markdown 导出 | `report.artifactId` 与 findingId 移入 `data-*` |
| 9 | **底部 Action Dock（审批 + 估算 9 态 + 澄清 + 额度）** | `672:2`, `2736:*`, `2777:*`, `3311:4118`, `761:2`, `2687:*` | 替换输入框位置的 Level 2 强决策卡（`warning` 3px 左色条 + `var(--sage-shadow)`）：显示「第 `i / n` 项」、标题「需要你确认：{业务动词}{目标}」、三行表（`将要做什么`、`会影响什么`、`有效范围`）、主按钮 `允许这一次`、次按钮 `不允许`；折叠区承载 `#scope`（本任务/本工作区/有效期/连接器授权）与 `2736:*` 用量估算 9 态；澄清卡展示问题与字母选项 + `.primary-button` `发送答案`；失效卡仅显示「这项请求已失效」+ `知道了`；额度耗尽展示友好停机与前往账单入口 | 草稿 text 与光标上移保活；审批永排澄清前；`Esc` 不关闭 Dock；长期授权不替代 `allowed-once` 主语义（C8） | 原始 `toolName`、token 原始计数、参数 JSON 全部收进 Dock 底部「技术详情 ▸」 |
| 10 | **确认回执行 (`receipt`)** | `2687:43/531` | Level 0 单行静默记录：`✓ 你允许了修改 listing-us.csv（仅这一次）· 14:02` 或 `✕ 你拒绝了处理数据 · 14:03` | 仅当后端仍允许撤回时在右侧显示轻量 `撤回` 按钮 | `requestId` 只存 `data-request-id`，绝不拼接进可见文本 |
| 11 | **失败卡 (`failure`) & 模型排队卡** | — | 失败卡：Level 2（`danger` 左色条），每回合最多 1 张，使用 `session-copy.ts` `failureCopy(code)` 给出一句人话与合法动作（C3 `unknown` 仅 `核对一下`；C4 `reply.actions` 含 retry 才给 `重试`；模型类给 `去设置模型`）。模型排队卡合并进运行中状态区或 Dock 上方轻提示（「模型响应较慢，正在自动重连第 N 次…」） | 点击动作执行重试/核对/跳转设置 | 原始 `endError.message`、`provider`、`failureCode` 进卡底「技术详情 ▸」 |
| 12 | **后续建议胶囊 (`suggestions`)** | `681:2`, `2273:2` | Level 1 水平可折行胶囊（圆角 `999px`，`1px solid var(--sage-border)`）：2–3 条 ≤ 24 字业务下一步建议 | 点击填入输入框草稿（不覆盖已有非空文本，不自动发送）；`incomplete` 回合、关闭偏好或请求失败时静默不显示 | — |
| 13 | **底部精简输入舱 + 排队条 + 条件提示条** | `633:2`, `684:2` | 常规仅展示：`输入框` + `专家`（仅首轮可选，锁定后只读）+ `资料` + `附件(含数量角标)` + 发送四态（发送/加入队列/停止/继续，运行输入时副按钮 `插话`）；输入舱上方紧贴紧凑排队/待继续条（支持行内编辑/移除）与单行条件提示条（容量 ≥ 80% / 暂停带附件 / 超长 / 本机 token 上限告警）；右下 `⋯` 打开「高级」弹层收容模型、上下文环、缓存、压缩读数 | `/` 呼出双分组斜杠指令菜单；拖拽/粘贴文件走既有 `adopt -> upload -> stored` 链；`Enter` / `⌘Enter` 遵守中文输入法组字锁 | 模型名、KV 缓存命中率、压缩释放量全部留在「高级」弹层内 |
| 14 | **右栏 6-Tab 工作区 + 侧聊覆层** | `683:2`, `653:2` | 右栏几何沿用现行实现；侧聊承载宽度与交互以 [§3.2.2](#322-gui-06-a-侧聊生命周期与覆层增量2026-12-05) 的局部修订为准。Tab 严格 ≤ 6：`进度`、`成果`、`资料`、`参与者`（有真实参与者才出）、`浏览器`（opt-in 才出）、`当前打开成果预览`；`进度` 顶部显示跨轮状态条，底部折叠 `技术详情 ▸`（终端 / 后台任务 / 运行档案 / 协作流程）；侧聊 (`653:2`) 为从消息「更多 → 侧聊」或右栏呼出的覆层抽屉，不占 Tab 槽位 | 会话首次出现 `ready` 成果自动打开预览一次；侧聊内支持新建、多轮对话与显式「带回主会话」（C6） | 终端、任务、档案、编排均保留真实只读入口，但默认折叠 |
| 15 | **空态模板卡 & 长会话分页 & 侧栏等你处理** | — | 空态：时间问候语 + 副标题 + 3–6 张按主责专家派生（或首页亲和）场景模板卡 + 输入舱；长会话：首屏完整挂载最近 12 轮，更早轮次默认只挂折叠标题，滚到顶部自动分页加载并补偿 `scrollTop`；侧栏顶部固定「等你处理 (n)`」（审批→澄清→失败），任务行带语义胶囊徽标 | 点击模板卡填入输入框；点击「等你处理」或 OS 通知深链（`matterRef + requestId`）直达任务与 Action Dock；n=0 时隐藏入口 | — |

---

## 7. 业务用语单一事实源与扩展禁词门禁

- **分工边界（P-07 防双家）**：
  - 跨页通用文案（通用操作、首页、专家、扩展、设置等）归 [copy-catalog.ts](../../apps/sage-shell/src/product/app/desktop/ui/copy-catalog.ts)（`DESKTOP_COPY`）。
  - 会话动态面专用词典（工具动词、目标截断、状态词、授权范围、产物类型名词、失败解释、`Action Dock` 三行说明模板、排队/回执人话模板）唯一归 [session-copy.ts](../../apps/sage-shell/src/product/app/desktop/session/session-copy.ts)。
- **新增漏网工程词清零项（扩展 `session-copy-voice-gate.spec.tsx`）**：
  - 原禁词继续保留：`\bbash\b`、`\bapply_patch\b`、`\btool\b`、`\btokens?\b`、`\bKV\b`、`\bCache\b`、`\bsessionId\b`、`\bcallId\b`、`\brunSeq\b`、`遥测`、`KV Cache`、`缓存命中`、`会话 ?ID`、`/dream`。
  - 本规格新增拦截（默认视图 `[data-tech-detail]` 之外不得出现）：`requestId`、`有效上下文指纹`、`候选产物`、`\bunsent\b`、`toolCallId`、`\bprovider\b`、`回执\s+[a-z0-9:-]{6,}`。

---

## 8. 架构约束、兼容契约与 `Sanbao#1` 补验边界

### 8.1 兼容契约 C1–C12（全部保持，破坏即阻断）

| 编号 | 契约原文要求 | 本规格落点 |
| --- | --- | --- |
| C1 | 「执行中」只以 `execution === 'executing'` 判定 | `NodeStatus.running` 与流式态唯一触发源 |
| C2 | 流式文本只用于展示，回合结束用轮询耐久结果替换 | Settling Bridge 在收到新耐久 `turns` 后才卸缓冲 |
| C3 | 结果未知只显示「核对」 | `incomplete.unknown` 与提交未知只展示核对动作 |
| C4 | 只有 `reply.actions` 含 `retry` 才显示「重试」 | `SessionFailureCard` 严格受 `actions` 白名单控制 |
| C5 | 请求体 ≤ 16384 字符 / ≤ 4096 字节；附件先暂存；暂停带附件被拒 | 输入舱条件提示条与 `submitDesktopSession` 守卫 |
| C6 | 会话身份由 `matterRef` 决定，前端不生成；侧聊是独立子会话 | 侧聊覆层抽屉与主会话带回动作 |
| C7 | 暂停显示「待继续」列表；队列项三类位置 | 输入舱上方紧凑排队条（保留编辑/移除与截断锁） |
| C8 | 审批只有允许一次 / 拒绝；长期授权只走 grant 台账；失效显示「已失效」 | `Action Dock` 审批卡与 `receipt` 节点 |
| C9 | 工具 part 三态；文件只显示 basename | `toolTarget` 与 `StepItem` |
| C10 | `streamBroken` 退回扁平 transcript；字段缺失显示「未知」或省略，不写 0 | 装配层 `null` 语义与降级分支 |
| C11 | 专家在首次创建时确定，不能中途切换 | `B6` 首轮 `agentPreset` 参数；已创建会话专家锁为只读 |
| C12 | 编辑生成新版本，不就地修改 | `UserMessageItem` 版本历史条 |

### 8.2 模块目录、行数上限与单 writer 锁点

- 遵守 [ADR-0560](../adr/ADR-0560.md) `MODULE_ROSTERS`：renderer 新文件只能落入 `desktop/session/`、`desktop/composer/`、`desktop/ui/`；`main` 层新扩展只能落入 `main/main-session-ux-wiring.ts`（或 `main/session/`）。
- 严格遵守行数上限：`styles.ts < 800`（现 793）、`session-view.tsx < 800`（现 790）、`desktop-composer.tsx < 800`（现 762）、`page.tsx < 800`（现 795）、`main/index.ts < 1680`（现 1616）。
- **包体预算策略**：先在 Phase B 删除旧版 4 处重复过程块与冗余内联样式回收体积；仅当 `build-renderer.mjs` 实测触碰 `5,430,000` 字节时，按 [ADR-0547](../adr/ADR-0547.md) 先例独立立预算 ADR 上调至 `5,460,000` 字节，禁止提前虚增预算或靠裁剪正当功能/注释降体积。

### 8.3 `Sanbao#1` 缺陷停验边界

`2026-11-28` 协调记录确认审批应答链存在组合级缺陷（`activeAttemptId` 单例撞 `active-attempt` 导致 `protected-effect-unavailable`，[协调票据](../plans/2026-11-28-chat-ux-coordination-tickets.md) §0.3）。因此：
- Phase A/B 期间，`Action Dock` 审批交互必须跑通组件级 mock、键盘焦点、草稿保活与禁词单测；
- 真机 Electron 端到端「点击允许一次 → Host 续跑闭环」在 `Sanbao#1` 修复合入前不得宣称真机验收通过，须在对应票据明确标注「真机审批闭环待 `Sanbao#1` 修复后补验」。

---

## 9. 验收矩阵与门禁命令（真实可执行口径）

- 单包类型检查与构建：`pnpm --dir apps/sage-shell typecheck && pnpm --dir apps/sage-shell build`
- 定向单测：`cd apps/sage-shell && node scripts/test.mjs run <spec-path>`
- 电子隔离跑测：`pnpm --dir apps/sage-shell test:electron`
- 仓根快速门禁（提交前）：`pnpm run gate`
- 仓根全量门禁（推送前，含 `sage-idle-render` 与工作树检查）：`pnpm run gate:full`
- 视觉全矩阵验收：Phase B 收口时对隔离实例截图覆盖 `5 核心状态 + 验收/审核/并行/估算扩展态 × 6 套风格 × 亮暗双模式 × 880/1024/1440px`，零横向溢出（`scrollWidth === innerWidth`），空闲 60s `productFrames <= 2`。
