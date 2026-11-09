---
title: Sage.app × Figma 最终版 MECE 排查对比方案
doc_type: workflow
module: sage-shell
topic: figma-final-mece-audit
status: stable
created: 2026-11-09
updated: 2026-11-09
owner: self
source: human+ai
---

# Sage.app × Figma 最终版 MECE 排查对比方案

- 基线：`main` @ `c51c1aa0`（Sage 0.1.1 内测 DMG，DMG-06 验收已晋升）。
- 证据：`tmp/debug/figma-20261109/`（Figma 全量导出 `file-full.json`、104 帧文字 `frame-texts.json`、157 面分区 `mece-partition.json`、6 组只读侦察 `scout-results.json`）。
- 本方案只定范围、口径、顺序和验收。第 4 节裁决于 2026-11-09 完成；决策登记在 [ADR-0448](../adr/ADR-0448.md)，批 0 落地记录在 [批 0 Note](../notes/implemented/surface/2026-11-09-figma-alignment-batch-0-gate.md)。

## 1. 已核实的事实

1. 用户点名的三组文字在 HEAD 仍在渲染：
   - 侧栏「编程 / 通用」mode-tabs：`desktop-sidebar-shell.tsx:291-294`。
   - 侧栏底部「站点 / 运行模式」：`desktop-sidebar-shell.tsx:308-309`。
   - 输入舱下方三枚 chip「工作区待接入 / 运行模式未知 / 模型凭据未配置 · 去设置」：`desktop-composer.tsx:617-622`。
   - 首页就绪条件条 + 工作区摘要卡「模型凭据：未配置」「工作区待接入 / 绑定状态未知」：`desktop-home-content.tsx:40-60`。
2. 这些文字在 Figma 最终版 104 个设计帧中全部 0 命中（208 帧含备注帧同样 0 命中）。
3. ADR-0438 D3/D4 已于 2026-11-06 批准移除「运行模式」入口与 mode-tabs。`git log -S mode-tabs` 无删除提交。
4. 测试把这些噪音钉成契约：
   - `desktop-page.spec.tsx:175`（侧栏必含 编程/通用/站点/运行模式）、`:1167-1170`（pressed pair）、`:901/914/933`（必含「工作区待接入」）、`:1413-1468`（模型凭据 chip 文案）。
   - `all-pages-sweep.spec.ts:62-63` EXPECTED_PAGES 含 通用/站点/运行模式；`all-pages-sweep-probe.mjs:227-237` 为 `.mode-tabs` 写了专用查找器。
   - 这些测试属于 `sage-shell-quality` 门禁（`scripts/gate.mjs:442`）。删噪音 = 先让门禁红。
5. 此前的「逐页实测」（2026-11-07/08）对象是 dev 预览实例，判据只有几何项，不含文字级对照。该轮已过期（之后 main 又合入 ADR-0442 三批）。
6. 2026-11-07 审计 26 条 P0/P1：已关闭 3、部分关闭 10、未关闭 13、回退 0。
7. 扩展 → 技能页读 `<data-root>/extensions/skills.json`（`main/extensions.ts:89-95`）。全新数据根上为空。市场页是 Qoder 0.4.4 硬编码观测样本（`extensions-market.tsx:32-62`），与真实技能零重叠。
8. 真实技能资产：53 位专家（50 AGT + 3 MGT，8 个业务组）、300 条技能引用、251 个去重技能、202 条 SOP brief、240 个有中文名。`MAX_SKILLS=100` 把 361 条预置技能静默切掉 261 条（`input-selections.ts:29,108-113`）。
9. AI 首条消息链路存在，前置条件 7 道（登录 → 接入工作区 → 新建事项三必填 → 关联并设默认 → 选事项 → 有 `DEEPSEEK_API_KEY` → 发送）。Figma 帧 03 没有这 7 道中的任何一道。
10. Figma 导出 0 个 INSTANCE、components 为空。组件级对照只能按帧名 + 几何 + 文字 token，不能按 Figma 组件名。

## 2. 噪音「一直解决不了」的根因

| # | 机制 | 证据 |
| --- | --- | --- |
| M1 | 决策写进 ADR 就按完成记录，代码没改 | ADR-0438 D4 accepted；`desktop-sidebar-shell.tsx:291-294` 仍在；票据 B5-4 范围被改写后标「完成」 |
| M2 | 测试把缺陷钉成契约，删即门禁红 | 第 1 节第 4 条 |
| M3 | 仪器与被测对象同源 | `all-pages-sweep` 的页面清单来自当前实现，只能证「能渲染」不能证「应该有」；全仓 `scripts/` 对 figma 0 命中，没有 Figma 对齐门禁 |
| M4 | 「诚实 fallback」没有退出条件 | ADR-0356/0359 论证了 fallback 不是写死，但全新安装上「未读出」是常态，fallback 永久占屏 |
| M5 | 症状层修复替代根除 | `66d4becf` 只删了 `small>尚未读取`，三处「工作区待接入」原样保留 |
| M6 | 两套设计轨并行未合流 | Figma 导航契约与 model-credential 可发现性设计同日产出，后者在首页加了 Figma 没有的 chip（ADR-0433） |

结论：这不是文案问题。不先拆 M2 + M3（判据与仪器），任何一轮删除都会被下一轮门禁或下一次补丁复辟。

## 3. MECE 分区

### 3.1 对象轴（互斥、穷尽）

157 个用户可达界面面，按 `mece-partition.json` 归入 22 个工作包 WP01–WP22。WP01–WP21 一一对应 Figma 104 帧的 21 个章节；WP22 = Sage 有、Figma 没有的 24 项（站点、运行模式、编程/通用、设置常规/任务监控/语音/工作区索引/连接/已归档/审计与账本、设备草案、事项分组、行动项/需求更正/项目归属、站点模板、会话档案等）。

| 类别 | 项数 | 含义 |
| --- | --- | --- |
| A 顶层页面 | 22 | `Page` 联合类型的全部值 |
| B 侧栏 | 23 | 品牌、导航行、工作区行、用量、账号菜单 |
| C 设置 | 29 | 18 pane + 导航/搜索 + 9 弹层 |
| D 页面内子视图 | 37 | tabs、筛选、分组 |
| E 页面级弹层 | 22 | 新建/编辑/授权/确认 |
| F 首页与输入舱 | 24 | 问候、建议、chips、composer |

### 3.2 判据轴（每项 5 个维度，逐维打分）

1. 存在性：Figma 有 / Sage 有 / 两者都有。
2. 结构：子元素集合与顺序是否一致（按几何 + aria 树）。
3. 文字：每个可见文本 token 是否与帧文字一致（含标点、数字格式）。
4. 状态：空态 / 加载 / 错误 / 成功四态是否按帧 83「错误码只在帮助与诊断」收口。
5. 数据真实性：显示值来自真实读取、固定 fallback、还是硬编码样本。

### 3.3 处置轴（每项只落一格）

| 处置 | 规则 |
| --- | --- |
| 删除 | Sage 有、Figma 没有、且无 ADR 要求保留 |
| 改文案 | 两者都有、文字 token 不同 |
| 改结构 | 两者都有、结构不同 |
| 补 | Figma 有、Sage 没有、且当前架构能承载 |
| 挂起 | Figma 有、Sage 没有、需要新数据模型或新 ADR |
| 保留并迁移 | Sage 有、Figma 没有、但 ADR 已决定「移入设置」 |

## 4. 需要用户裁决的口径冲突（方案开工前必须回答）

| # | 冲突 | 选项 A | 选项 B | 影响 |
| --- | --- | --- | --- | --- |
| Q1 | 站点 / 运行模式 / 编程-通用 | 按用户指令「Figma 没有就删除」：删 Page 值、删组件、删页面 | 按 ADR-0438 D3/D4「保留能力、移入设置 diagnostics」 | A 删约 6 个文件的分支；B 需要新 pane 落点（原落点已被 ADR-0442 B3 删除） |
| Q2 | 首页「模型凭据」chip（ADR-0433） | 删除 chip；凭据缺失时在发送动作上报错并给「前往模型设置」 | 保留 chip，仅在 credentialStatus 真读到 unconfigured 时显示，未读出时隐藏 | A 与 Figma 帧 03 一致；B 仍是 Figma 没有的组件 |
| Q3 | 「未读出」状态的呈现 | 隐藏组件（不渲染） | 渲染骨架屏（无文字） | 两者都不再出现固定文案；A 更克制 |
| Q4 | 251 个预置技能的产品口径 | 显示为「预置」并按 8 个业务组分类，标注「用于 N 位专家」 | 扩展页只显示用户安装技能，专家技能另设页 | A 匹配 Figma 43/45「用于 N 位专家」；B 需要新页面 |
| Q5 | 插件 / 智能体两类为空 | 保持空，写一句原因（无安装链） | 把运行时 dsh-* 组件改名展示为插件 | B 是「把声明当安装」，违反诚实底线 |
| Q6 | AI 会话前置 7 道 | 允许「未关联工作区」直接发送（新 ADR，改 active-matter-selection 与 dispatch） | 保留 7 道，首页引导按 Figma 帧 02 做首次引导 | A 才是「打通」；B 只是把门槛画得好看 |
| Q7 | 3 位 MGT 是否展示技能 | 不展示（生成器明确拒绝 MGT 运行时挂载） | 展示 registry 的 4 条 catalogued skills | — |

推荐：Q1-A、Q2-A、Q3-A、Q4-A、Q5-A、Q6-A、Q7-A。理由：与「以 Figma 最终版为主、没有的删除、极度克制」一致。

**裁决（用户，2026-11-09 21:58）**：Q1-A、Q2-A、Q3-A、Q4-A、Q5-A、Q6-A 全部采纳推荐。Q7 未单独提问，按推荐 A 执行（MGT 不展示技能）。

## 5. 批次（按依赖排序，每批一个提交 + 一篇 Note + ADR）

### 批 0：先拆仪器与判据（M2、M3）

- 新增 Figma 对齐门禁 `scripts/gates/figma-alignment.mjs`：读 `docs/specs/2026-11-06-figma-final-frame-inventory.json` + `frame-texts.json`，对渲染出的侧栏导航集合、首页文字 token 集合做双向断言（Sage 多出的 → 红；Figma 要求的 → 红）。禁止从当前实现生成期望值。
- 改 `all-pages-sweep` 的 PAGES/EXPECTED_PAGES 来源：从导航契约读，不从实现读。
- 删除 `desktop-page.spec.tsx:175/1167-1170/901/914/933/1413-1468` 对噪音的正向断言，改为反向断言（不得出现）。
- 验收：批 0 提交后 `pnpm run gate` 必须红，且红的全部是批 1 要删的项。红 = 仪器生效。

### 批 1：首页 / 侧栏 / 输入舱噪音根除（WP02 + WP08 + WP22 子集）

删除 8 项，改文案 6 项，补 7 项。全部位于 `desktop-sidebar-shell.tsx`、`desktop-composer.tsx`、`desktop-home-content.tsx`、`page.tsx`、`styles*.ts`。

删除（8）：
1. 侧栏 mode-tabs（`sidebar-shell:291-294`）+ `Page` 联合中 `'通用'` + `taskMode` 分支（`home-content:13,26,38,83-103`；`page.tsx:414,437`）。
2. 首页就绪条件条（`home-content:40-54`）。
3. 首页工作区摘要卡（`:55-60`）。
4. 首页可用工作区 chips（`:61-68`）。
5. 首页 TreeStamp（`:33`）。
6. 首页「从熟悉的同事开始」（`:110-127`）。
7. composer-context 三按钮（`composer:616-623`）。
8. 侧栏底部 站点 / 运行模式 行（`sidebar-shell:307-309`）；按 Q1 决定是否连 Page 值与页面一起删。

改文案（6）：问候语 → 「{时段}好，{账号显示名}」（Figma 630:2）；其余 5 项见 `scout-results.json[0].items`。

补（7）：侧栏工作区任务树（每工作区最近 3 条）、「试试这些」建议区位于输入舱之上（Figma y=1859 → 1944 → 建议）、状态行徽标等。需要一个「每工作区最近 3 条任务」读模型；若 `matterList` 不携带 workspace 归属，该项转批 2。

同批必须一起改：第 1 节第 4 条列出的全部测试。
验收：`pnpm run gate` 绿；批 0 的 Figma 门禁绿；在已安装的 0.1.1 `Sage.app` 上用 agent-desktop 取首页 a11y 树，文字 token 集合与 Figma 帧 03 的差集为空（侧栏共享 34 条示例文字除外）。

### 批 2：AI 会话打通（WP02 + WP03）

- 按 Q6-A：新 ADR，允许无工作区的事项直接开会话；composer 发送按钮不再因 `!hasSession` 禁用，而是在发送时按需建会话。
- 凭据缺失：回合以 `MISSING_CREDENTIAL` 结束时，会话页内联显示「前往模型设置」；首页不再预先展示。
- 修复 `projection-read-stale` 后无恢复入口（`sidebar-shell:29-31` 指向不存在的事项列表）。
- 原始错误码收口：6 处 `<code>{code}</code>` 统一走一个 `describeFailure()`，错误码只进「帮助与诊断」（Figma 帧 79/83）。
- 验收：全新数据根 + 真实 `DEEPSEEK_API_KEY`，从首页输入一句话到收到回复，不经过任何设置页。录屏 + a11y 树存证。

### 批 3：扩展 → 技能 / 连接器 / 插件 / 智能体（WP12）

- 技能：数据源改为 `EXPERT_PRESET_BUNDLES` + `role-assignments.json`（251 技能），一级分类 = 8 个业务组（100% 覆盖），二级 = 场景（仅 overseas 有）。每张卡显示中文名、「用于 N 位专家」（实时计算）、是否有 SOP。11 个只有英文 id 的技能显示 id。
- 详情页（帧 45）：只填仓内有结构化数据的字段（名称、描述、使用的专家、SOP 摘要）。前置条件 / 需要的资料 / 产出 / 验收条件无数据源 → 不渲染，不占位。
- 删除 `extensions-market.tsx:32-62` 的 Qoder 观测样本。
- 连接器：展示 4 个内置 MCP schema，状态固定「未配置」，不得标已连接。
- 插件 / 智能体：按 Q5-A 空 + 一句原因。
- 去掉 `MAX_SKILLS=100` 静默截断，改分组 + 搜索。
- 一条事实一个家：技能目录只从一处（bundles + role-assignments）读，其余 6 处登记为派生或删除。
- 验收：`desktop-extensions.spec.tsx:62-79` 的「—」断言改为真实计数断言；真实设备上技能 tab 显示 251 项、8 组。

### 批 4：逐页实测 + 组件级/文字级交叉对照（WP01–WP21 全部）

- 对象：已安装的 0.1.1 `Sage.app`（不是 dev 实例）。
- 工具：agent-desktop 取每页 a11y 树 + 截图；脚本按 3.2 的 5 维对 157 面逐项打分，产出 `docs/specs/2026-11-xx-figma-final-vs-sage-surface-matrix.json`（每项：wp / category / 五维 verdict / fileLine / figmaNodeId）。
- 产出下一批方案：按 3.3 处置轴聚合，挂起项逐条写出所需 ADR 或数据模型。
- 已知会进「挂起」的大项：帧 04 开工确认卡（需任务复杂度模型）、帧 12 授权作用域三档（后端只有 allowed-once/rejected）、帧 69 通知设置矩阵、帧 70 记忆、帧 72 模型三档计费映射、帧 80-81 主题矩阵、帧 99-104 窄窗口重排。

## 6. 不做的事

- 不做风格矩阵（帧 84-98）与窄窗口（帧 99-104）的实现，只做对照记录。
- 不把任何「声明」显示为「已安装」，不显示使用次数 / 官方 / 版本。
- 不以放宽判据换绿灯。门禁红就是红。
- 不在同一批里既删噪音又加新能力；删与补分批。

## 7. 待办入口

- 用户回答第 4 节 Q1–Q7。
- 回答后：批 0 开工。批 0 的产出是一次「必须红」的门禁运行结果。
