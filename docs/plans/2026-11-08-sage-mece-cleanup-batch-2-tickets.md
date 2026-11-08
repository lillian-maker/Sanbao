---
title: Sage MECE 收敛第 2 批执行票据：B3 + R5–R9
doc_type: workflow
module: sage-shell
topic: mece-cleanup-batch-2
status: stable
created: 2026-11-08
updated: 2026-11-09
owner: self
source: human+ai
---

# 第 2 批执行票据（B3 + R5–R9）

- 决策：[ADR-0442](../adr/ADR-0442.md)
- 规格：[MECE 收敛规格](../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 前批：[第 1 批票据](2026-11-08-sage-mece-cleanup-batch-1-tickets.md)、[第 1 批 Note](../notes/implemented/surface/2026-11-08-mece-cleanup-batch-1.md)
- 基线提交：`66d4becf`
- 目标：B3 删除 5 项数据源条目（设置导航收口），R5–R9 接线 5 项能力。

## 0. 前置裁决（Q3-21 已裁决：驳回）

| 项 | 问题 | 状态 |
| --- | --- | --- |
| Q3-21 | 新建专家 7 步表单降级为只读说明页？降级后用户将无法填写任何专家草稿 | **已裁决：驳回** |

驳回理由：向导不是假功能。七步可走、输入进内存、右侧实时预览、上一步/下一步均真实可用。不能保存专家来自构建期硬约束：`scripts/experts/renderer-assets.mjs:107` 要求每条记录 `designStatus === 'design_only'` 且 `productionAuthorized === false`，注册表 53 项全部如此。真正的缺陷是同一事实重复五处（违反 ADR-0442 D2），改为文案收口，已在 `0ca4c274` 完成。其余 4 项 B3 与 R5–R9 正常执行。

## 1. 执行纪律

1. **单 writer 分区**：按文件集切分，同一文件同一时刻只有一个执行者。
2. **每项先红后绿**：改动前跑一次对应 spec 记录基线，改完再跑。
3. **不放开判据换绿灯**：无法通过的项标「未完成」并写明原因。
4. **行数红线**：所有 `desktop/*.ts(x)` 保持 < 800 行；新增样式只进 `styles-lifecycle.ts`；`main/index.ts` < 1680 行。
5. **一个提交**：本批全部完成后单次提交，附 Note。
6. **ADR 修订**：B3 删除设置导航项若触及 ADR-0438（导航契约），同批修订并在 Note 中登记。**ADR-0317/0332/0337 与游乐场无关**（分别为审批写路径、root profile 升级、设置几何），前序文档中的该归属是错的。
7. **tracked 矩阵只改 delivery 不删行**：`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` 的 `sourceStateId` 集合与两处行摘要被 `PIN` 钉死，删行判 `state-id-set-drift`；`delivery` 不在摘要覆盖面内。

## 2. 文件所有权分区

| 分区 | 独占文件 | 票据 |
| --- | --- | --- |
| A 设置面 | `settings-view.tsx`、`settings-observed.ts`、`settings-models-pane.tsx` | Q3-01、Q3-20、Q3-22、Q3-23 |
| B 验收面 | `delivery-acceptance-card.tsx`、`session-view.tsx`、`session-artifact-rail.tsx` | R5 |
| C 数据面 | `contracts.ts`、`composition.ts`、`route-skeleton.ts`、`route-authority-matrix.json`、`main/app-service.ts`、`main/*`（新增 store/端口）、`client*.ts` | R5、R6、R7、R8、R9 |
| D 页面面 | `monitor-and-search-pages.tsx`（搜索）、`observed-pages.tsx`（知识中心）、`session-rail-sections.tsx`、`desktop-home-content.tsx` | R7、R8 |
| E 任务总表 | `matter-partition-page.tsx` 或新建 `all-tasks-page.tsx`、`page.tsx` | R4 收尾（第 1 批遗留） |
| F 设置 spec 收口 | `test/product-app/desktop-settings-r17.spec.tsx`、`test/product-app/settings-controller-general.spec.tsx` | B3-01/04/05 的断言联动（主会话执行，不委派） |
| G 快捷键 UI 收口 | `settings-voice-and-shortcuts.tsx` | R6 UI 半段（主会话执行，不委派） |

**F 分区存在的理由**：`desktop-settings-r17.spec.tsx` 断言 `li button` 为 30 且点击「设置项 安全」验渲染；`settings-controller-general.spec.tsx` 用 `supplementalLabels` 的 15 个零控件 pane 做参数化读取。两处都写死了 B3 要删的项，且都不在 A 分区所有权内——不修就会红。

**G 分区存在的理由（R6 实证缺陷）**：`settings-voice-and-shortcuts.tsx:146` 的 `saveCustomShortcut` 调 `writeLocalJsonMap('shortcuts', next)`，落到 `session-window-bag.ts:109` 的 `shortcutSessionCustom` + `flushToWindowName()`，即 `window.name`。同一文件页头文案（`:154`）写得却是「修改后保存在本设备」。数据层已就绪真正的 `POST /.sage/settings` `shortcuts` family（`contracts.ts` `ShortcutSettingsValues{bindings}`、`main/settings.ts` 合并写入）。若不接通，则同一事实有两个家，且 `window.name` 里的绑定在窗口重建后丢失。

顺序：C（数据面）→ A/D/E（并行）→ B（验收，依赖 C 的契约）。

## 3. B3 票据（5 项，设置导航收口）

| 票据 | 内容 | 文件 | 验收 | 状态 |
| --- | --- | --- | --- | --- |
| B3-01 (Q3-01) | 删设置「QQQ 游乐场」pane 与 `settings-observed` 规格；矩阵行 `delivery` 改 `not-applicable`（**不删行**） | `settings-view.tsx`、`settings-observed.ts`、`docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json` | 设置导航无该项；`grep -r "QQQ"` 在 src 零命中；门禁 `sage-sanbao-state-matrix` 仍绿 | 待办 |
| B3-02 (Q3-20) | 模型供应商删未映射的 12 个无动作项，保留 5 个可用 | `settings-models-pane.tsx` | 供应商列表只余可用项；选择后能真实生效或明确不可用 | 待办 |
| B3-03 (Q3-21) | 新建专家 7 步表单降级为只读说明页——**驳回**：不是假功能，改为文案收口（`0ca4c274`） | `new-expert-wizard-page.tsx`、`experts.tsx` | 页头 `role=status` 为唯一可见说明；`落盘路径不存在` 在源码零命中（spec 保留负断言） | **已裁决：驳回** |
| B3-04 (Q3-22) | 设置·常规删 14 行未接线项与「模式配置」pane，保留 5 个可切换行 | `settings-view.tsx`、`settings-observed.ts` | 常规页只剩已接线的 5 行；模式配置 pane 从导航消失 | 待办 |
| B3-05 (Q3-23) | 删 **15** 个零控件 pane 的 `PANES` 注册与 `SETTINGS_MISSING_PAGES` 规格（原写 12，普查实测 15） | `settings-view.tsx`、`settings-observed.ts` | `PANES` 由 30 降到 15，余下每项都有真实渲染；`SETTINGS_MISSING_PAGES` 常量删除或清空 | 待办 |

## 4. R5–R9 票据（接线）

| 票据 | 内容 | 五段链 | 验收 | 状态 |
| --- | --- | --- | --- | --- |
| R5 | 验收语义 | `AcceptanceDecision{outcome:accepted\|returned, reason, artifactVersion}` + `AcceptanceLock` → `POST /.sage/acceptance/decide`、`GET /.sage/acceptance` → acceptance 端口 → `acceptance-decisions.json` → UI 通过/退回（原因必填）/锁版本 | 退回必须写原因；锁版本后拒绝新验收；不得用「回复结束」冒充通过 | 待办 |
| R6 | 快捷键自定义持久化 | 先验证 16 个按钮是否落盘；无写路径则 `ShortcutBinding{command,keys}` → `POST /.sage/settings`（shortcuts family）→ settings store → 冲突校验 | 重启回读一致；否则按钮 disabled 或标「仅预览」 | 待办 |
| R7 | 消息分叉为新任务 | `ForkSource{sessionId,turn}` → `POST /.sage/session/fork-matter`（或复用 `/.sage/draft/convert` + 消息引用）→ main 复用 draft/matter 端口 → 回复菜单 ⑂ | 分叉后的新事项含来源引用 | 待办 |
| R8 | 知识库详情 | 复用 `KnowledgeBase`（`/.sage/knowledge/bases` 已存在）→ 资料库详情/资料详情 | 能创建并打开知识库详情；无资料时不显示图谱入口 | 待办 |
| R9 | 用量 plan/resources 读数 | `UsageSnapshot{plan,resources,readAt}` 随 `GET /.sage/state` 返回 → main usage 端口 → 额度源 → UI 浮层 + 账单页 | 额度源未定前不显示估算数字；文案不用原因码 | 待办 |
| R4 收尾 | 任务总表表格 UI | 字段已在第 1 批就绪（`workspaceRef`/`workspaceTitle`）→ UI 列：任务/工作区/状态/更新 + 筛选 | 至少 1 条真实事项可列出并筛选；空态无假计数 | 待办 |

## 5. R9 特别约束

`UsageStatus.plan/resources` 没有 provider。本批**只接通投影链路**，不改 UI 语义：

- 若额度源不存在，`plan`/`resources` 保持 `unavailable` 加原因码，页面文案需改为用户语言（不是 `usage-provider-unavailable`）。
- 不得显示估算数字、进度条或百分比。
- tokens（`usageTokens`）已接通，与 plan 类型分离，不得相加或相除。

若评估后确认无额度源可接，R9 降级为「文案修正 + 保持诚实空态」，并在 Note 中标注为「部分完成」。

## 6. 验证命令

```bash
# 包根
cd /Users/pray/project/Sage_hub/Sage/apps/sage-shell
npx tsc --noEmit
npm run build
node scripts/test.mjs run            # 全量
node scripts/test.mjs run test/paper-tiger-census.spec.ts
npm run test:electron

# 仓库根
cd /Users/pray/project/Sage_hub/Sage
node scripts/gate.mjs --scope sage --mode quick
```

## 7. 飞书同步（每批完成后）

按 [进度同步 SOP](../sop/progress-sync.md)：

1. 先提交本批。
2. 写多维表格「真机实战与BUG台账」（`tblrwAqNbNqFrJwl`）。
3. 推群（`oc_bae1d3b75e27e5952895e7d86e81effd`）。
4. 回读核对。

凭证只从 `FEISHU_APP_ID` / `FEISHU_APP_SECRET` 环境变量读，不落仓库。

## 8. 完成判据

| 判据 | 目标 |
| --- | --- |
| 设置导航收口 | `PANES` 30→15，零控件 pane 15→0；余下每项都有真实渲染 |
| 能力接线 | R5–R9 各有一条真机回执或明确的「无数据源」降级说明 |
| R4 收尾 | 全部任务页出现真实表格与筛选 |
| 测试 | 全量 0 失败 |
| 门禁 | 57/57 |
| 行数 | 全部 < 800；`main/index.ts` < 1680 |
| 手册可写路径 | 27 → 32 |

## 9. 停止条件

1. 删除某项会打断已验收状态或 `Page` 联合穷尽性。
2. 接线需要新领域且超出 M 成本估计。
3. 门禁判红且修复需要放宽判据。
