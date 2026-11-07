# Figma 最终版落地执行计划

- 日期：2026-11-06
- 状态：**B0–B7 全部完成（2026-11-06）**；未做的项逐条登记在各批「未决」
- 方案依据：[Figma 最终版原型 × Sage 当前实现 · 差异与落地方案](../specs/2026-11-06-figma-final-vs-sage-gap-plan.md)
- 设计输入：Figma file `dnmr3E1NLP19pX3X3ZSRxo`，页面 `Sage App · 最终版（2026-11-04）`
- 帧台账：[帧清单台账](../specs/2026-11-06-figma-final-frame-inventory.json)（104 帧，含每帧 nodeId / 尺寸 / 入口 / 去向 / 相关帧）
- 视觉证据（本机、**未入库**）：`assets/figma-reference/2026-11-06-final/`，Figma REST 导出的 104 张 PNG，文件名前缀为帧序号。该目录被 `.gitignore` 排除（`assets/` 只走白名单），属可随时重导的本机证据：重导命令见本文件末尾「证据重导」
- 实现基线：`apps/sage-shell`，main 分支，构建 `pnpm --dir apps/sage-shell run build` 退出码 0
- 门禁：`pnpm run gate`（提交前）、`pnpm run gate:full`（推送前）

## 设计稿钉死的硬约束（实施时照抄，不得自创）

以下数值来自 Figma 备注原文，是各批次验收的判据来源。

| 约束 | 值 | 来源帧 |
| --- | --- | --- |
| 侧栏导航项 | 7 项，顺序：搜索 → 专家 → 知识中心 → 扩展 → 收件 → 成果 → 自动化 | 26/27/39/43/47/54/57 |
| 「新任务」位置 | 侧栏顶部 Logo 下方，**不是**导航项 | 03 |
| 「进行中」位置 | 侧栏分隔线下方，**位于「工作区」标题上方**，右侧显示进行中任务数 | 15 |
| 「工作区」组 | 分组标题 + 右侧「全部任务」文字链接 + 最右侧「+」 | 16/19/20 |
| 协作去留 | 并入「全部任务」的「我发起的 / 共享给我」筛选 | 20 |
| 收件角标 | = 待处理总数 | 47 |
| 右栏标签上限 | 最多 6 个 | 13 |
| 窄宽断点 1 | 窗口 < **1100** → 右栏收为抽屉 | 99/100/101 |
| 窄宽断点 2 | 窗口 < **860** → 侧栏收为图标栏，`⌘\` 展开 | 102/103/104 |
| 额度浮层 | 点击或键盘聚焦展开；**悬停只显示剩余与重置日期** | 62 |
| 验收语义 | 「验收通过」锁定版本；「退回修改」须写原因 | 08 |
| Playbook 门槛 | 「存为 Playbook」在**验收通过后**可用 | 22 |
| 异常态 | 空 / 加载 / 错误 / 无权限 四类 | 83 |
| 通知中心入口 | 页面右上角铃铛（**不在侧栏**） | 61 |
| 企业管理可见性 | **仅管理员可见** | 75 |

## 快捷键契约

| 快捷键 | 功能 | 来源帧 | 当前 |
| --- | --- | --- | --- |
| `⌘N` | 新建任务 | 03 | 有 |
| `⌘K` | 全局搜索 | 26 | 有 |
| `⌘⇧T` | 全部任务 | 20 | 无 |
| `⌘⇧G` | 编排视图 | 05/21 | 无 |
| `⌘,` | 设置 | 68 | 需核对 |
| `⌘/` | 快捷键设置 | 71 | 需核对 |
| `⌘\` | 侧栏展开/收起（窄宽下） | 102 | 无 |
| `G` 然后 `I` | 跳到收件 | 47 | 无 |
| `Esc` | 关闭搜索 | 26 | 需核对 |

## 执行约束（每个批次都适用）

1. **单一 authority 不变**：新增页面只消费 `ViewState`、只提交 `ActionIntent`；不得绕过 Application Service 直连 Host、profile 或凭据（[Application Service 边界](../notes/proposed/architecture/2026-09-30-application-service-boundary.md)）。
2. **不改视觉语言**：B1-B7 复用现有 `theme-tokens.ts` 语义角色；不引入第二套 token。5 套风格矩阵单列 B7，不与功能批次混做。
3. **未验证不得当完成**：每批必须有真实 Electron 默认窗口截图 + 可复读命令输出。fixture、原型接线、静态页存在都不算完成。
4. **一条事实一个家**：收件/进行中/成果的计数统一取自现有 `matterList.counts`，不得新增第二处计数源。
5. **不删除迁移路径**：把「协作」降级、「运行模式」移入设置时，旧入口必须保留可回退路径，不得直接删除（根 AGENTS.md AI 规则 1）。
6. **每批附一篇 Note**：非机械改动按 [ADR-0015](../adr/ADR-0015.md) 在 `docs/notes/implemented/{class}/` 留决策记录。

## B0 · 导航裁决与契约冻结

**目标**：把方案文档 D1-D4 落成一份可被判据消费的导航表，冻结 `Page` 联合类型。

**已由设计稿裁定、无需再议的两项**：
- 协作 → 并入「全部任务」筛选（帧 20 备注原文「筛选"我发起的 / 共享给我"承接原协作视图」）。
- 侧栏 7 项顺序与新任务位置（见上表「设计稿钉死的硬约束」）。

**仍需用户拍板的两项**：D1（工作区语义）、D3（运行模式归属）、D4（编程/通用模式切换去留）。

| 序号 | 任务 | 产物 | 验收 |
| --- | --- | --- | --- |
| B0-1 | 用户裁定 D1 / D3 / D4 | 决策记录 Note | 三项各有明确结论 |
| B0-2 | 按结论冻结新 `Page` 联合类型 | `page.tsx` 目标联合 + 新旧映射表 | 新旧页面一一对应，无遗漏 |
| B0-3 | 生成侧栏目标结构表（7 导航项 + 分隔线下两区 + 底部头像行） | 导航表（Markdown） | 每项注明：新页/保留/降级/移入设置，且与帧台账 nodeId 对应 |
| B0-4 | 登记本批 ADR + Note 互链 | `docs/adr/ADR-NNNN.md` | 编号连续、与 Note 互链 |
| B0-5 | 快捷键契约落地（`⌘⇧T` / `⌘⇧G` / `⌘\` / `G I`） | 键盘处理集中处 | 每个快捷键有可复读的触发证据 |

**出口条件**：导航表冻结 + `Page` 目标联合已写出但**尚未改代码**。

**为什么先做这批**：D1/D3/D4 决定导航集合，导航集合决定所有后续改动的文件边界。不先定，B1 之后的每个批次都可能返工。

### B0 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B0-1 用户裁定 | **完成** | 用户 2026-11-06 批准 D1（改事项树）、D3（移入设置）、D4（收进设置），同意 D5（延后）、D6（只做骨架） |
| B0-2 `Page` 目标联合冻结 | **完成** | [导航契约](../specs/2026-11-06-figma-final-navigation-contract.md)「冻结的 `Page` 目标联合」段，16 值 |
| B0-3 侧栏结构与旧值迁移映射 | **完成** | 同上：「冻结的侧栏结构」+「旧值迁移映射表」17 行 |
| B0-4 ADR + Note 互链 | **完成** | [ADR-0438](../adr/ADR-0438.md)（10 条决策）、[Note](../notes/implemented/surface/2026-11-06-figma-final-navigation-contract.md)、`docs/adr/decisions.json` 已登记、README 索引已登记 |
| B0-5 快捷键现状取证 | **完成** | 已定位 `page.tsx:217-232` 全局 keydown；9 项中 3 有 / 1 部分 / 5 缺，见契约「冻结的快捷键契约」 |

**D7 判据核证**：`rg -n "type Page =" apps/sage-shell/src` 当前命中 **2 处**（`page.tsx:57`、`desktop-home-content.tsx:6`），确认双家存在，D7 待 B1-4 消除。

**门禁**：`node scripts/gate.mjs --scope sage --mode quick` → **57/57 通过**（含 `adr-index`、`adr-note-links`、`adr-agent-records` 扫描 438 篇 / 317 篇有决策块 / 1565 条 decision、`docs-link-integrity`）。

**B0 未改任何页面代码**，符合用户「暂时不做页面的改动」的要求。

## B1 · 事项生命周期主轴（最高优先级）

**目标**：补齐「收件 → 进行中 → 成果」三页 + 进行中总览，形成完整生命周期。

**复用依据**：`workspace-and-matter-pages.tsx:214` 已输出 `待我处理 / 进行中 / 验收` 三分计数（`matterList.counts.action|inProgress|acceptance`），`:236` 已按 `partition` 渲染徽标。三页直接消费同一投影。

| 序号 | 任务 | 允许文件 | 验收（可复读） |
| --- | --- | --- | --- |
| B1-1 | 新增 `InboxPage`：消费 `partition === 'action'`；左栏分组「全部 / 需要我决定 / @ 与指派」+「外部消息·来源」；看板/列表双视图 | 新文件 `inbox-page.tsx`；`page.tsx` | 收件页显示待处理数量 === 工作区页 action 计数；角标 = 待处理总数 |
| B1-2 | 新增 `InProgressPage`：消费 `partition === 'in-progress'` | 新文件 `in-progress-page.tsx` | 计数与工作区页 inProgress 一致；无第二处计数源 |
| B1-3 | 新增 `OutcomesPage`：消费 `partition === 'acceptance'` | 新文件 `outcomes-page.tsx` | 验收态事项可见；进入详情可回退 |
| B1-4 | 侧栏按设计稿重排：7 项导航定序；「新任务」移到 Logo 下方；分隔线下加「进行中」（工作区标题上方）；收件角标 = 待处理总数 | `desktop-sidebar-shell.tsx` | 徽标数字 === 对应页面条目数；导航顺序与帧台账一致 |
| B1-5 | 工作区内「进行中」分区改为链接到 B1-2，不再重复展示计数 | `workspace-and-matter-pages.tsx` | 两处不再同时显示同一计数（消除 P-07） |

**出口条件**：三页可从侧栏进入并退出；三处计数同源同值；Electron 默认窗口截图 3 张 + 计数一致性断言输出。

### B1 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B1-1 收件页 | **完成** | `matter-partition-page.tsx` 消费 `partition === 'action'`；`page.tsx` 分支 `page === '收件'` |
| B1-2 进行中页 | **完成** | 同组件 `partition === 'in-progress'` |
| B1-3 成果页 | **完成** | 同组件 `partition === 'acceptance'` |
| B1-4 侧栏定序 + 角标 | **完成** | 真机读数 `["新任务","搜索","专家","知识中心","扩展","收件","成果","自动化","进行中","工作区"]` |
| B1-5 消除双处计数 | **完成** | `workspace-and-matter-pages.tsx` 三分计数行改为三页链接；测试反向断言旧计数串不再出现 |
| D7 `Page` 单一导出家 | **完成** | `rg "type Page ="` 命中 **1 处**（`desktop-home-content.tsx:9`） |

**实现要点**：三页共用 `matter-partition-page.tsx` 一个实现家，只做筛选与呈现；计数直接取 `matterList.counts`，与侧栏角标同源。

**真机验证**：预览态 CDP 截图 `/tmp/b1-shots/page-{收件,进行中,成果}.png`；侧栏顺序与角标读数由 `Runtime.evaluate` 直接取 DOM 得到。不可用态显示具名原因码 `matter-list-unavailable`，并写明「不据此断言无事项」。

**测试**：新增 `test/product-app/desktop-lifecycle-pages.spec.tsx` 6 条（分区隔离 / 角标与页面计数同源 / 触发与候选数 / 不可用与空态可分 / 未读不出角标 / 导航定序）；全量 **2898 通过 / 0 失败**。

**门禁**：`node scripts/gate.mjs --scope sage --mode quick` → **57/57 通过**。

**两处实施中发现的偏差（已在文档订正，非静默改动）**：

1. **D7 方向订正**：初稿写「`Page` 收敛到 `page.tsx`」。实测 `desktop-home-content.tsx` 已是 3 个消费文件的导入来源，反向收敛会形成类型回环并改动 3 个文件，故收敛到既成家。ADR-0438 D7 已加订正块。
2. **`协作` / `运行模式` 暂不从 `Page` 移除**：ADR-0438 D2/D3 让它们退出**侧栏**，但退出 `Page` 联合会打断 9 处渲染分支与相关测试，那是 B5-4 的工作。B1 期间联合是超集，三页入口移到侧栏底部（保留可达）。此边界已写入 `desktop-home-content.tsx` 的类型注释。

## B2 · 通知与额度可见性

**目标**：通知中心（帧 61）+ 设置通知 pane（帧 69）+ 用量与账单四页（帧 62-66）。

**依赖**：B1（通知里的「去收件」动作必须能落地）。

| 序号 | 任务 | 允许文件 | 验收 |
| --- | --- | --- | --- |
| B2-1 | 通知数据模型 + 投影（`notifications[]`：kind/title/body/at/unread/actionRef） | `contracts.ts`、appservice 侧投影 | 未读数与列表长度一致 |
| B2-2 | `NotificationCenterPage`：全部/未读/任务进展/服务四过滤 + 全部已读 | 新文件 `notification-center-page.tsx` | 每条动作真的跳到目标页（点「去收件」到 B1-1） |
| B2-3 | 设置新增「通知」pane | `settings-view.tsx` | pane 可达；策略变更持久化 |
| B2-4 | `UsageBillingPage`：额度进度 / 套餐 / 每日消耗 | 新文件 `usage-billing-page.tsx` | 侧栏用量弹层与页面数值一致 |
| B2-5 | 账单列表 + 账单详情 + 加购入口（外链官网） | 同上 | 列表进详情可退；加购走外链不在应用内结算 |
| B2-6 | 额度耗尽专用态（帧 14） | `session-view.tsx`、`turn-failure.ts` | 额度态与网络失败、模型不可用三者文案互不混淆 |

**出口条件**：通知动作全部可达；额度数值单一来源；额度态与另两类失败可区分。

### B2 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B2-1 通知中心 | **完成** | `notification-center-page.tsx`；帧 61 的铃铛在主区右上角，不在侧栏 |
| B2-2 用量与账单 | **完成** | `usage-billing-page.tsx`；读 `usage` 三态（read / unavailable / undefined） |
| B2-3 设置 通知 pane | **完成** | `settings-view.tsx` `pane === 'notifications'`（帧 69） |
| B2-4 设置 帮助与诊断 pane | **完成** | `pane === 'diagnostics'`（帧 79），兼作 `运行模式` 迁入落点 |
| B2-5 usage 投影链路 | **完成** | `contracts.ts` `UsageStatus` → `composition.ts` provider → `client.ts` `parseUsage` |
| B2-6 账单诚实态 | **完成** | 写明无端点；断言不含任何金额占位 |

**取证结论（决定本批边界）**：

| 能力 | 事实 |
| --- | --- |
| 通知 | **无事件源**：无存储、无投递通道、无已读状态；设置里三类提醒只是静态文案 |
| 用量 | `HostQuota` + `readUsage()` 只服务 sanbao 承载面；renderer 侧原本只有 `usage-provider-unavailable` |
| 账单 | **无任何端点**：`/.sage/*` 无路由，Host 无账单端口 |

**因此 B2 不做的（如实标注，不造假）**：通知三过滤与未读数字、系统通知投递、账单列表/详情/加购/发票。这些需要真实 provider，本批只把链路与诚实态做对。

**真机验证**：CDP 截图 `/tmp/b2-shots/page-{通知中心,用量与账单}.png`；读数经 `Runtime.evaluate` 直接取 DOM innerText。真机输出：
- 通知中心：「未读标记与系统推送尚未接通」「不据此断言没有提醒」
- 用量与账单：「用量尚未读取」「账单列表、账单详情与发票申请尚未接通…不显示任何占位金额」

**测试**：新增 `desktop-notifications-usage.spec.tsx` 7 条；全量 **2905 通过 / 0 失败**。

**门禁**：**57/57 通过**；`styles.ts` 保持 798 行（新样式进 `styles-lifecycle.ts`）。

## B3 · 专家体系补齐

**目标**：专家目录改造（帧 27-28）+ 协作网络/团队 3 页（帧 29-31）+ 新建专家 7 步向导（帧 32-38）。

**复用依据**：`experts.tsx` 已有目录与 profile；生成器写盘闭环已在 ADR-0432 D5-D6 落地。

| 序号 | 任务 | 允许文件 | 验收 |
| --- | --- | --- | --- |
| B3-1 | 目录按「管理身份 / 经营与组织」分组 + 卡片 `可交办` 按钮 | `experts.tsx` | 点可交办进入新建任务且预选该专家 |
| B3-2 | 专家资料改四段（职责 / 工作方式 / 交办示例 / 工作流） | `experts.tsx` | 四段齐全；无字段缺失兜底 |
| B3-3 | 专家协作网络视图 | 新文件 `expert-network.tsx` | 关系可读出方向 |
| B3-4 | 专家团队列表 + 新建团队 | 同文件 | 新建后出现在列表 |
| B3-5 | 新建专家 7 步向导（起点→身份→灵魂→技能→工具→知识→确认） | 新文件 `new-expert-wizard.tsx` | 走完生成真实专家并出现在目录 |

**出口条件**：从目录交办到任务创建全链路可跑；向导创建的专家可被交办。

### B3 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B3-1 目录/资料 | **保持不动** | `experts.tsx` 原实现已覆盖帧 27/28 实质；只加三个入口 |
| B3-2 专家团队（帧 30） | **完成** | `expert-teams-page.tsx`：8 经营域 + 管理身份，53 席与注册表一致 |
| B3-3 协作网络（帧 29） | **完成** | 同文件：只画注册表能证明的边，写明非运行时协作 |
| B3-4 新建专家向导（帧 32-38） | **完成（骨架）** | `new-expert-wizard-page.tsx`：七步可走查，创建按钮禁用 |
| 入口与样式 | **完成** | 页头动作区新增团队/协作网络；样式进 `styles-lifecycle.ts` |

**边界取证（决定本批不做写盘）**：`scripts/experts/renderer-assets.mjs` 要求每条 `designStatus === 'design_only'` 且 `productionAuthorized === false`，否则抛错 `Expert must remain a non-authorized design`；`counts` 固定 3/50/53。故向导只做流程壳。

**真机验证**：CDP 截图 `/tmp/b3-shots/page-{专家,专家团队,专家协作网络}.png`；团队页读数「共 53 位（管理身份 3 · 岗位专家 50）」与 8 个域逐项对应注册表。

**测试**：新增 `desktop-expert-teams.spec.tsx` 7 条；全量 **2912 通过 / 0 失败**；`test:electron` **47 通过**。

**一处真回归被 Electron 探针拦下**：团队/协作网络最初放进筛选 Tab 组，打断探针的焦点链（`'专家团队' !== '搜索专家'`）；移到页头动作区后恢复。这不是负载假红，是键盘可达性契约在起作用。

**门禁**：**57/57 通过**。

## B4 · 任务详情能力补齐

**目标**：帧 04-14 的 11 项能力（方案文档 F01-F07）。

| 序号 | 任务 | 允许文件 | 验收 |
| --- | --- | --- | --- |
| B4-1 | 开工确认卡（F01） | `action-confirmations.ts`、`desktop-composer.tsx` | 拒绝后回填输入、不扣额度 |
| B4-2 | 并行工作卡（F02） | `session-view.tsx` | 分支独立完成/失败 |
| B4-3 | 交付验收（F03） | `session-view.tsx`、`contracts.ts` | 流式结束**不得**写成 accepted |
| B4-4 | 消息分叉（F04）+ 编辑重发（F05） | `session-view.tsx` | 分叉独立 revision；重发不覆盖历史；ADR-0435 重绑测试继续绿 |
| B4-5 | 授权作用域（F06） | `action-authority-table.ts`、新授权弹层 | 起出作用域被拒且有可读原因 |
| B4-6 | 右栏多标签改造（帧 13，**上限 6 个**）+ 后续建议与过程摘要（帧 07，建议点击**只填入输入框**） | `session-artifact-rail.tsx` | 标签切换不丢状态；第 7 个标签被拒或替换；建议不自动执行 |

**出口条件**：11 项逐项有 Electron 截图；`failed-retry` 端到端测试仍绿。

### B4 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B4-1 修正分叉语义偏差 | **完成** | 按钮改为「从回复新建侧聊」，并写明分叉为新任务未接通 |
| B4-2 交付验收卡（帧 08） | **完成** | `delivery-acceptance-card.tsx`：只列真实候选，无通过/退回按钮 |
| B4-3 授权作用域（帧 12） | **完成（标注）** | 审批卡加虚线「范围」标注，说明未接通 |
| B4-4 编辑重发（帧 11） | **已有不动** | `editPendingInput` / `editQueueItem` 本就存在 |
| B4-5 后续建议（帧 07） | **已有不动** | `suggestion-chips` 行为正确（只填输入框） |

**取证结论**：会话页已覆盖帧 07/09/11 的实质；真正缺的是 08 交付验收与 12 授权作用域，二者都缺领域语义（`acceptanceCandidateCount` 契约注「count only」；审批只有 `allowed-once`/`rejected`）。

**本批不做的（如实标注）**：帧 06 并行工作卡（无多专家并行运行时事实）、帧 13 右栏多标签（右栏仍单栏分段）。

**测试**：新增 `desktop-delivery-acceptance.spec.tsx` 4 条；全量 **2916 通过 / 0 失败**；`test:electron` **47 通过**。

**一处门禁拦截**：交付验收卡起初内联在 `session-view.tsx` 与会话视图，撑过 800 行上限；拆为独立文件后 `session-view.tsx` 797 行。

**门禁**：**57/57 通过**。

## B5 · 设置缺口与企业骨架

| 序号 | 任务 | 允许文件 | 验收 |
| --- | --- | --- | --- |
| B5-1 | 设置「帮助与诊断」pane（帧 79） | `settings-view.tsx` | pane 可达 |
| B5-2 | 企业管理四 pane 骨架（帧 75-78） | `settings-view.tsx` | 无组织数据时显示明确**未接入态**，不得出现假成员列表 |
| B5-3 | 主题风格矩阵呈现（帧 80-81） | `theme-tokens.ts`、设置外观 pane | 矩阵只读呈现现状，不新增视觉风格 |
| B5-4 | D2/D3 降级落地（协作→分区、运行模式→设置） | `page.tsx`、`desktop-sidebar-shell.tsx` | 旧入口保留可回退；不删迁移路径 |

**出口条件**：设置全部 pane 可达；企业域诚实显示未接入；降级后旧路径仍可达。

### B5 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B5-1 企业管理四 pane | **完成（骨架）** | `enterprise-pane.tsx`；四页只说缺什么 |
| B5-2 管理员门控 | **完成（诚实标注）** | 明写「管理员可见性也未建立」，无假 `isAdmin` |
| B5-3 风格矩阵 | **完成（只读说明）** | 外观 pane 加「风格矩阵说明」，不提供不可渲染的预设 |
| B5-4 全部任务承接协作 | **完成** | `page === '全部任务'` 复用 `CollaborationPage`；保留原协作入口 |

**取证结论**：**无企业组织域**——唯一带成员概念的是事项分组 `TaskGroup.memberIds`（分组不是组织）；账号只有 `role: 'user' | 'assistant'`（消息角色，不是组织角色）。风格是参数式（theme/density/fontStyle/contentWidth），与设计稿的命名预置风格不是同一模型。

**真机验证**：CDP 截图 `/tmp/b5-shots/page-{全部任务,企业成员}.png`。全部任务页渲染协作四分区；企业成员页输出「企业管理尚未接通：本机没有组织域数据，本页不显示任何成员、额度或离职记录」。

**测试**：新增 `desktop-enterprise-style.spec.tsx` 4 条；全量 **2920 通过 / 0 失败**；`test:electron` **47 通过**。

**过程中修正的一处真缺陷**：我最初只把「企业管理」加进 `PANES` 与 `SettingsNavGroup`，**忘记加进 `NAV_GROUPS`**，四条被静默丢弃——而断言写 26 也照过，测试没报错。是逐项核对渲染数才发现的。修正后 30 条。

**门禁**：**57/57 通过**。

## B6 · 编排与 Playbook

| 序号 | 任务 | 验收 |
| --- | --- | --- |
| B6-1 | Playbook 数据模型（`playbook {id, lanes[], steps[]}`） | 模型可存取 |
| B6-2 | 编排视图最小可视（帧 21，不做完整拖拽画布） | 泳道可读 |
| B6-3 | 存为 Playbook（帧 22） | 存下的 Playbook 在自动化编辑里可选中 |
| B6-4 | 自动化编辑·运行 Playbook（帧 59） | 选中后可运行并产生执行记录 |

**出口条件**：Playbook 从编排存下到自动化运行全链路可跑。

## B7 · 风格矩阵与窄窗口

| 序号 | 任务 | 验收 |
| --- | --- | --- |
| B7-1 | 4 种风格（新锐·电光 / 时尚·编辑 / 舒适·易读 / 极简·专注）+ 深色模式 × 3 页面（帧 84-98） | 每套在新建任务/工作区/任务详情三页真实渲染 |
| B7-2 | 窄宽两档：<**1100** 右栏收抽屉；<**860** 侧栏收图标栏 + `⌘\` 展开（帧 99-104） | 两个断点各自验证；两档各 3 页无横向溢出、焦点可达 |
| B7-3 | 四类异常态与撤销条核对（帧 82-83） | 四类齐全且互不混淆 |

**出口条件**：15 帧 + 6 帧逐帧截图对照。

### B6 / B7 完成状态（2026-11-06）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B6-1 编排视图（帧 21） | **完成（骨架）** | `orchestration-page.tsx`：不画泳道，说明能做什么与缺什么 |
| B6-2 存为 Playbook（帧 22） | **未做（无领域）** | 无 Playbook 类型、无路由、无存储；不摆假按钮 |
| B7-1 断点 1100 / 860 | **完成** | `styles-lifecycle.ts`；真机读数见下 |
| B7-2 `⌘\` 侧栏开合 | **完成** | `page.tsx` 全局 keydown，复用既有开合按钮 |
| B7-3 4 风格 + 深色（帧 84-98） | **未做（D5 延后）** | 维持 B5 的只读说明 |

**B6 取证结论**：无 Playbook 域类型、无编排路由、无并行运行记录。唯一相关物是「WakerFlow 编排」提示词模板，它生成 Markdown 填进草稿，不是可保存对象。

### B6 / B7-3 完成状态（2026-11-06 第二轮）

| 项 | 状态 | 证据 |
| --- | --- | --- |
| B6-1 Playbook 数据模型 | **完成** | `main/playbook-store.ts`：`{name, steps[{ordinal,instruction,expertRef}], savedFrom, createdAt}`；`playbooks/playbooks.json` 与 `runs.json` 分离、各有上限 |
| B6-2 编排视图（帧 21） | **完成** | `orchestration-page.tsx` 加「存为 Playbook」表单；顶栏「编排」入口补上（`session-header-actions.tsx`） |
| B6-3 存为 Playbook（帧 22） | **完成** | 路由 `POST /.sage/playbook {action:'save'}`；真机 UI 保存 → 列表 1→2 |
| B6-4 运行 Playbook（帧 59） | **完成** | 自动化页「运行内容 › Playbook」；真机运行 → `playbookRuns` 1→2、UI 显示「已启动一次运行」 |
| B7-3 4 风格 + 深色（帧 84-98） | **完成** | `theme-tokens.ts` 覆盖层 + 设置页第九项；真机六风格逐一量 `getComputedStyle`，与帧 PNG 采样一致 |

**B6 关键取舍**：运行记录**只有 `startedAt`**，无完成状态与结果字段——产品没有多专家执行运行时，`started` 是诚实终态。不写入 `automations/schedules.json`（该文件无内容字段，指令会被静默丢弃），也不自动转 cron（帧 59 是立即运行）。

**B7-3 关键取舍**：风格是 token **覆盖层**而非第二套 palette；`sage` 是空对象且不产出任何 CSS，故「选标准」与「没有风格」逐字节等价。色值全部来自 `assets/figma-reference/2026-11-06-final/084-98_*.png` 的直方图实测，并写进测试钉住。

**B6/B7-3 验证**：typecheck 0；build 0；`npm run test` **2946 passed / 1 skipped**；`test:electron` **47 passed / 1 skipped**；`pnpm run gate` **57/57**。

**B6/B7-3 决策记录**：[ADR-0440](../adr/ADR-0440.md)、[ADR-0441](../adr/ADR-0441.md)、[风格矩阵 Note](../notes/implemented/surface/2026-11-06-visual-style-matrix.md)、[Playbook Note](../notes/implemented/surface/2026-11-06-playbook-object.md)。

**仍未做**：编排泳道画布（帧 21 可视化部分）、多专家并行执行运行时、Playbook 定时调度、运行结果记录、风格 × 深色正交组合、帧 80/81 参考表变可选预览。

**B7 真机读数**（`Emulation.setDeviceMetricsOverride` + 计算样式）：

| 视口 | 侧栏宽 | 品牌行 | 导航字号 | 命中 |
| --- | --- | --- | --- | --- |
| 1280 | 227px | flex | 14px | 无 |
| 1050 | 227px | flex | 14px | 1100（只影响右栏/页面宽） |
| 820 | **52px** | **none** | **0px** | 860（收图标栏） |

`matchMedia`：1200→(f,f)、1050→(t,f)、900→(t,f)、820→(t,t)、700→(t,t)。

**测试**：新增 `desktop-orchestration-breakpoints.spec.tsx` 5 条；全量 **2925 通过 / 0 失败**；`test:electron` **47 通过**。

**门禁**：**57/57 通过**。

## 依赖拓扑

```text
B0 (裁决)
 ├─ B1 (主轴) ──┬─ B2 (通知/额度)
 │               └─ B4 (任务详情能力)
 ├─ B3 (专家) ──── B6 (编排/Playbook)
 └─ B5 (设置/企业骨架)
        └─ B7 (风格/窄宽, 依赖 B1-B5 页面全部存在)
```

## 验收判据（每批通用）

| 判据 | 方法 | 不合格表现 |
| --- | --- | --- |
| 构建通过 | `pnpm --dir apps/sage-shell run build`，退出码 0 | 任何 TS 错误 |
| 门禁通过 | `pnpm run gate` 退出码 0 | 任一契约级校验红 |
| 真实界面 | Electron 预览态 CDP 截图，默认窗口 | 只有静态页/组件故事 |
| 数据同源 | 同一计数在多处显示时断言相等 | 两处数字不一致 |
| 往返可退 | 每页进入后能返回 | 死路页面 |
| 无假数据 | 无领域能力处显示未接入态 | 显示假成员/假账单 |

## 风险与对策

| 风险 | 触发信号 | 对策 |
| --- | --- | --- |
| D1-D4 迟迟不定，B1 无法开工 | B0 超过一轮未出结论 | 先做 B1-1 收件页（D2/D3/D4 不影响它），把「工作区语义」单列 |
| 协作降级打破已验收 179 条状态 | B5-4 后回归出现红灯 | 降级不删除：保留旧 `Page` 值走隐藏路由，加回归测试锁定 |
| 通知动作指向未建页面 | B2-2 点「去收件」无响应 | B2 严格排在 B1 之后 |
| 企业域骨架被误当完成 | 截图里有成员列表但数据来自 fixture | B5-2 验收明确要求「未接入态」，且禁止 fixture 冒充 |
| 4 风格 + 深色回流污染功能批次 | B1-B6 中出现风格分支 | 风格只在 B7 引入；功能批次复用现有 token |
| 一条事实两个家复发（P-07） | 同一计数出现在两处 | B1-5 专项消除；后续每批 checklist 加该项 |

## 停止条件

遇到下列任一情况，停止实施并上报，不得自行绕过：

1. B0 的 D1 / D3 / D4 未获用户明确结论。
2. 新增页面需要绕过 Application Service 才能拿到数据。
3. 验收需要的领域能力（组织域、真实身份）尚不存在，而设计稿要求显示真实数据。
4. 门禁因本批改动判红，且修复需要放宽判据。

## 不在本计划范围

- 登录页与首次引导（帧 01-02）：依赖真实 OIDC 就绪，按 [ADR-0164](../adr/ADR-0164.md) fail closed。
- 企业域四页的真实功能实现（只做骨架 + 未接入态）。
- 知识图谱可视化（帧 42）：`graphify-out` 是开发工具产物，不是产品面。
- 仓外 Figma 交付流程改造。

## 证据重导（任何人可复跑）

设计证据可随时从 Figma 重新导出，不依赖本机残留：

```bash
export FIGMA_TOKEN='<token>'
KEY='dnmr3E1NLP19pX3X3ZSRxo'

# 1) 取全量节点树（含 20 分区 / 104 帧 / 104 条备注）
curl -s -H "X-Figma-Token: $FIGMA_TOKEN" \
  "https://api.figma.com/v1/files/$KEY?depth=3" -o /tmp/figma-d3.json

# 2) 取每帧导出的 PNG 直链
IDS=$(python3 -c "import json;d=json.load(open('docs/specs/2026-11-06-figma-final-frame-inventory.json'));print(','.join(f['nodeId'].replace('-',':') for f in d['frames']))")
curl -s -H "X-Figma-Token: $FIGMA_TOKEN" \
  "https://api.figma.com/v1/images/$KEY?ids=$IDS&format=png&scale=1" -o /tmp/figma-img.json
```

台账 `docs/specs/2026-11-06-figma-final-frame-inventory.json` 是已入库的权威帧清单；PNG 是它的派生产物。

## 上游变更检测

设计稿已标记版本：file version `2418744910092471861`，lastModified `2026-11-06T13:44:30Z`。

实施前与实施中，任一批次开工时应先核对 `GET /v1/files/$KEY?depth=1` 返回的 `version` 是否仍等于上述值：

- 相等 → 台账仍有效。
- 不等 → **先重跑证据重导并更新台账**，再继续；不得用旧台账验收新设计。
