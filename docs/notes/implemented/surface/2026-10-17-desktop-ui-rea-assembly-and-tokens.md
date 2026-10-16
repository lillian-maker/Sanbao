---
title: 桌面 UI 产品化装配与 REA 语义 Token 扩阶（WP-1 / WP-2 / WP-3 / WP-4 / WP-5）
doc_type: architecture
module: sage-shell
topic: desktop-ui-rea-assembly-and-token-expansion
status: stable
created: 2026-10-17
updated: 2026-10-17
owner: self
source: human+ai
---

# 桌面 UI 产品化装配与 REA 语义 Token 扩阶（ADR-0362）

- 对应决策：[ADR-0362](../../../adr/ADR-0362.md)
- 关联决策：[ADR-0257](../../../adr/ADR-0257.md)、[ADR-0283](../../../adr/ADR-0283.md)、[ADR-0336](../../../adr/ADR-0336.md)、[ADR-0337](../../../adr/ADR-0337.md)
- 截图索引：`assets/qoder-reference/screenshots-index.json`

## Problem

1. **REA 语义阶梯缺失**：Qoder 0.4.4 真机 CSS（`assets/qoder-reference/re-0.4.4/`）使用 4 级文字阶梯（`text` / `secondary` / `tertiary` / `quaternary`）、4 级边框阶梯与 5 级背景（含 `bg-highlight`），而 `apps/sage-shell/src/product/theme-tokens.ts` 仅有 21 个 token（17 色槽），缺少 `quaternary`、`border-tertiary`、`brand-border`、`highlight` 四个语义角色。
2. **首屏与全站工程审计腔外溢**：`apps/sage-shell/src/product/app/desktop/page.tsx` 在首屏将事项管理与事项分组的高密度治理读数平铺展示，缺少 `QDR.P01.home.workspace` 的可用工作区芯片行，且全站包含大量内部工程批号话术（如 `能力治理链未建立（T10）`、`凭证写入路径独立成批`、`本页复刻观测结构（QB15-01）`、`设备权威值`）。
3. **搜索与会话工作台缺件**：`P02` 搜索页缺少 `sanbao_ui` `879f1f14` 的键盘上下键漫游（`ArrowUp/Down/Home/End`、`aria-selected`、`.search-result-active`）与焦点恢复；会话页（`desktop/session-view.tsx`）未解析 `/.sage/state` 已提供的 `sessionClarifications` 槽（Ticket-034），且右栏仅有单一产出列表，缺少 REA 三栏会话的 **任务脉络 / 环境信息 / 产出 / 来源** 四区结构。
4. **真机截图缺 `stateId` 索引**：`assets/qoder-reference/screenshots/` 下 44 张 Qoder 0.4.4 截图缺少 `sha256` 与 `sourceStateId` 映射索引文件。

## Decision

按 [ADR-0362](../../../adr/ADR-0362.md) 落地五个工作包：

1. **WP-4 · 语义 Token 扩阶（修订 ADR-0336 D1）**：
   - `SAGE_THEME_TOKEN_NAMES` 从 21 项扩为 25 项（色槽 17 → 21），新增 Qoder 0.4.4 实测色槽：
     - `highlight`：light `#080807` / dark `#ffffff`（`--q769866`）
     - `quaternary`：light `#aaa9a8` / dark `#585853`（`--q26c568`）
     - `border-tertiary`：light `#e6e6e6` / dark `#292926`（`--q041c05`）
     - `brand-border`：light `#d5dbd8` / dark `#335942`（`--q4be894`）
   - `apps/sage-shell/test/theme-tokens.spec.ts` 同步更新 21×2 锚定值与偏离集合精确计数（light `30 → 45`，dark `15 → 30`）。
   - 外观页四主题卡（森林/薄荷/蜜蜂/羊皮纸）维持 [ADR-0283](../../../adr/ADR-0283.md) D1 门控（需新 DTO + 主进程第 9 偏好键 + 新矩阵行），不在本批混入。
2. **WP-1 & WP-2 · 首页 `QDR.P01.home.workspace` 重塑与去工程审计风**：
   - `MatterSection` 的事项管理卡（`page.tsx:269-292`）与事项分组卡（`page.tsx:293-343`）包裹进默认收起的原生 `<details className="matter-drawer">`（省略受控 `open`，保留全部 DOM 节点使 `desktop-matter-admin.spec.tsx` 零改动通过）。
   - `HomeContent` 在 `.workspace-summary` 之后新增兄弟节点 `<div className="workspace-chips" aria-label="可用工作区">`，展示已读取的工作区芯片（绑定项标记 `aria-current="true"`，点击导航至工作区页，不制造第二选择权威）。
   - 清理 `page.tsx`、`settings-view.tsx`、`mcp-form.tsx`、`experts.tsx`、`extensions-market.tsx` 中未锁定的工程批号黑话，并为 `[data-desktop-read="read"]` 横幅与 `settings-observed-state` 徽标应用 `quaternary` / `divider-hairline` 视觉降噪。
3. **WP-3b/c/d/e · 搜索键盘漫游与会话三栏工作台装配**：
   - `SearchPage` 支持 `ArrowDown` / `ArrowUp` / `Home` / `End` 在事项与会话命中行间循环漫游（`role="listbox"` + `role="option"` + `aria-selected` + `.search-result-active`），进入搜索聚焦输入框，离开恢复侧栏「搜索」触发按钮焦点。
   - `session.ts` 新增 `parseClarifications` 解析 `sessionClarifications`；`session-controls.ts` 新增 `answerDesktopClarification` 调用 `POST /.sage/session/clarification-answer`；`session-view.tsx` 渲染 `ClarificationsSection`（「需要你的选择」卡片、选项与自定义答案、回执与拒绝态）。
   - `TurnProcessFooter` 支持运行态（`lastTurnEnd === null` 时显示 `正在执行` 与 `data-turn-process="running"`）与头部图标折叠。
   - 右栏 `ArtifactRail` 升级为 **任务脉络 / 环境信息 / 产出 / 来源** 四区工作台，宽屏默认展开，窄屏（`≤950px`）初始收起为覆盖式抽屉。
4. **WP-5 · 44 张真机截图 `stateId` 索引入库**：
   - `assets/qoder-reference/screenshots-index.json` 落盘，记录 44 张 PNG 的 `sha256`、字节数、1 对重复文件标记（`market-plugins-installed`）及 49/206 行 `sourceStateId` 映射。
5. **WP-6 · 全站 MECE 遗漏页面补齐与对抗性 UI/UX 调性统一**：
   - **遗漏页面与浮层补齐**：
     - `AutomationPage`（`QDR.P03.list.empty`）：替换死端占位为完整结构化页（标题、保持设备唤醒横幅、自动化/模板/执行记录三页签、全部/本地/云端筛选、最新创建徽标、诚实未接通空态卡片与新建入口）。
     - `MobilePage`（`apps/sage-shell/src/product/app/desktop/mobile-page.tsx`，`QDR.P06.settings.mobile.entry`）：独立页面模块，同时服务首页「下载移动端」入口与设置「移动端」子页（下载说明卡 + 启用远程控制两行禁用开关）。
     - `UsageEntry`（`QDR.OBS01.usage.open`）：侧栏底部新增「用量」入口与套餐额度/资源包浮层（支持 `Escape` 关闭与焦点恢复，输出 `usage-provider-unavailable` 诚实读数，零伪造数字）。
     - 设置侧栏 24 项 5 组补齐（`settings-observed.ts` `SETTINGS_MISSING_PAGES` + `settings-view.tsx`）：将 `PANES` 扩为个人（11）/ 集成（4）/ 编码（5）/ 归档管理（1）/ 其他（3）共 24 项，补齐桌面宠物、记忆、数据导入、扩展管理、钩子、电脑操控、移动端、Git、Worktrees、工作区索引、连接、安全、已归档、实验功能、网络、QQQ 游乐场 16 个子页结构。
     - 通用模式归一与死枚举清理：`page === '通用'` 与 `'新任务'` 共用任务面（对齐原型 `App.tsx:725-733`），移除不可达的 `Page` 联合成员 `'模型'`，并将 `<Composer>` 与 `home-top` 收窄至任务/工作区面，消除在设置/专家/知识/站点/扩展/自动化页面的底部输入框悬挂。
   - **全站 VF-2 调性与组件专业度统一**：
     - 首页 `.activity-card`、`.workspace-summary`、`.welcome-prompts button` 升级为 VF-2 白卡无边框 + `shadow`；`.composer-context` 移出 `.composer` 卡片外作为无底色芯片行；`.send-button` 改为 `8px` 圆角方；会话页右栏展开时 `.home-composer` 自动与转录列同轴居中。
     - `AppearancePane`（默认设置首屏）去除 `28px` 标题与 `1px` 灰框 `fieldset`，统一为 `24px` 标题 + VF-2 白卡 + 发丝分隔线；`ModelsPane` 补齐全部 17 个 `.settings-models-*` 样式类、下拉浮层与遮罩定位，并将「添加模型」主按钮移至页头右侧（`.primary-button`）；`ProfilePane` 三组升级为 `.settings-observed-card` 白卡。
     - `ExtensionsPage`、`ExtensionsMarketView`、`KnowledgePage`、`SitesPage`、`MonitorPage`、`SearchPage` 统一 `24px` 页标题、居中内容列、顶栏左右分组、观测类别 chips、`CreateKnowledgeDialog` 模态遮罩浮层与 `SearchPage` `Escape` 退出。
6. **WP-3a · `vendor/sanbao-prototype` 升级与门禁 `PIN.commit` 登记**：
   - `vendor/sanbao-prototype` 检出 `879f1f14d42f0d704095aa434aca545483541743` 并重建 `_site/`；同步更新 `vendor/sanbao-prototype.pin`、`scripts/gates/sage-sanbao-state-matrix.mjs:14`（`PIN.commit`，此为门禁常量改动，显式登记）、`docs/specs/2026-10-05-sanbao-in-sage-integration-spec.md:30`、`docs/specs/2026-10-06-portable-handoff-cleanup-spec.md:75`，并经 `node scripts/gen-sage-sanbao-state-matrix.mjs --source-root vendor/sanbao-prototype --write` 更新 `docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json:8`（仅 `source.commit` 一行，不触碰 `electronAcceptance` 等交付列）。
   - **异机与宿主爬检标注**：本次在当前机器完成了 `gen --check-source` 与 `pnpm run gate`；全量 206 行 `crawl-sanbao-in-sage.mjs` 宿主爬检与异机复现验证标注为「**待新机验证**」（AGENTS.md 异机交接边界）。
   - **并行会话串行留痕与提交拆分约束**：
     - 本批对 `docs/adr/README.md`、`docs/adr/decisions.json` 与 `docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json:8` 的写入均在并行会话 `sage-3b` 于 `04:04` 进入 `idle` 后串行执行，且 `state-map.json` 仅改第 8 行 `source.commit`，与 `sage-3b` 待执行的 `P0-8a-6`（`electronAcceptance` 字段）无行级冲突（`gen --write` 会自动保留 `delivery` overlay）。
     - 按 [ADR-0008](../../../adr/ADR-0008.md) 与 AGENTS.md 基座红线，提交时**必须将 pin 变更批**（`vendor/sanbao-prototype.pin`、`scripts/gates/sage-sanbao-state-matrix.mjs`、`docs/specs/*`）**与桌面行为变更批**（`apps/sage-shell/*`、`assets/qoder-reference/screenshots-index.json`、`ADR-0362`）**分开提交**，禁止混入同一 commit。

## Alternatives considered

- **用条件渲染或 `hidden` 收起事项管理/分组卡**：否决。会移除或隐藏节点并破坏 `desktop-matter-admin.spec.tsx` 既有断言；原生 `<details>` 默认收起既满足首屏降噪，又保持 DOM 可达。
- **在搜索页直接绑定 `Enter` 打开事项或会话**：否决。当前事项选择需经受控 CAS selection 路径，未接通前绑 `Enter` 会制造死控件，违反 `zero-fabrication`。
- **在本批直接渲染外观页四主题卡**：否决。违反 [ADR-0283](../../../adr/ADR-0283.md) D1 收编门（需独立 DTO 与主进程偏好键扩展）。

## Consequences

- `theme-tokens.ts` 覆盖 Qoder 0.4.4 完整 4 级文字与 4 级边框语义阶梯，`styles.ts` 零字面色合同保持全绿。
- 首页、设置页、搜索页与会话三栏工作台完成去审计腔与交互补齐，全部 45 个 `test/product-app/` 与 `theme-tokens` 测试文件通过。
- `assets/qoder-reference/screenshots-index.json` 为后续 VF-3 `visualAcceptance` 逐行闭合提供可追踪引用。
