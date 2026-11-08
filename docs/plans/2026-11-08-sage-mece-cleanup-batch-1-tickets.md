---
title: Sage MECE 收敛第 1 批执行票据：B1 + B2 + R1–R4
doc_type: workflow
module: sage-shell
topic: mece-cleanup-batch-1
status: stable
created: 2026-11-08
updated: 2026-11-08
owner: self
source: human+ai
---

# 第 1 批执行票据（B1 + B2 + R1–R4）

- 决策：[ADR-0442](../adr/ADR-0442.md)
- 规格：[MECE 收敛规格](../specs/2026-11-08-sage-mece-gap-cleanup-spec.md)
- 基线提交：`f0839e79`
- 目标：清除 20 处噪音（B1 8 项 + B2 12 项），接线 4 项能力（R1–R4），使手册可写路径从 23 条提升到 27 条。

## 0. 执行纪律

1. **单 writer 分区**：按文件集切分，同一文件同一时刻只有一个执行者。
2. **每项先红后绿**：改动前跑一次对应 spec 记录基线，改完再跑。
3. **不放开判据换绿灯**：无法通过的项标「未完成」并写明原因。
4. **行数红线**：所有 `desktop/*.ts(x)` 保持 < 800 行；`styles.ts` 已 799 行，新增样式一律进 `styles-lifecycle.ts`。
5. **一个提交**：本批全部完成后单次提交，附 Note。不拆成 24 个提交，避免历史噪音。

## 1. 文件所有权分区（避免双 writer）

| 分区 | 独占文件 | 票据 |
| --- | --- | --- |
| A 会话区 | `session-view.tsx`、`session-control-sections.tsx`、`session-artifact-rail.tsx` | Q3-13、Q3-14、Q3-25 |
| B 页面族 | `observed-pages.tsx`、`automation-form.tsx`、`mcp-form.tsx`、`orchestration-page.tsx`、`collaboration-page.tsx` | Q3-08、Q3-11、Q3-12、Q3-19、Q3-28（页面侧）、Q3-15（标题侧） |
| C 列表族 | `matter-partition-page.tsx`、`notification-center-page.tsx`、`monitor-and-search-pages.tsx` | Q3-17、Q3-29 |
| D 壳层 | `page.tsx`、`desktop-home-content.tsx`、`desktop-sidebar-shell.tsx`、`desktop-composer.tsx`、`icons.tsx`、`styles-lifecycle.ts` | Q3-03、Q3-05、Q3-06、Q3-07、Q3-15（侧栏侧）、Q3-16、Q3-24、Q3-26、Q3-27、R1 |
| E 数据面 | `contracts.ts`、`composition.ts`、`route-skeleton.ts`、`route-authority-matrix.json`、`main/app-service.ts`、`main/preferences.ts`、`main/workspace-mutations.ts`、`main/matter-list.ts`、`client*.ts` | R2、R3、R4 |

分区 A/B/C 可并行；D 与 E 必须串行（E → D，因为 D 消费 E 的新字段）。

## 2. B1 票据（8 项，文案与语义修正）

| 票据 | 内容 | 文件 | 验收 | 状态 |
| --- | --- | --- | --- | --- |
| B1-01 (Q3-11) | MCP「添加 MCP」→「登记本机草稿」，降为次按钮 | `mcp-form.tsx` | 主按钮文案与样式变化；`desktop-mcp-form.spec.tsx` 绿 | 待办 |
| B1-02 (Q3-12) | 自动化「创建」→「存为本机草稿」并降级；删「保持设备唤醒」整行 | `automation-form.tsx`、`observed-pages.tsx` | 文案变化；整行消失；`desktop-stage4-loops.spec.tsx`、`desktop-page.spec.tsx` 绿 | 待办 |
| B1-03 (Q3-17) | 统一时间格式为相对时间；原始值只进 `title` | `notification-center-page.tsx`、`matter-partition-page.tsx`、`monitor-and-search-pages.tsx` | 三处一致；ISO 串不在正文 | 待办 |
| B1-04 (Q3-18) | 「移除登记」→「移除工作区」，保留「磁盘文件不删除」 | `workspace-and-matter-pages.tsx` | 文案与说明并存 | 待办 |
| B1-05 (Q3-19) | 删「（帧 22 → 59）」「WakerFlow 七要素草稿」 | `orchestration-page.tsx` | 全文无该字样 | 待办 |
| B1-06 (Q3-24) | 「工作区未接入」原因集中到 composer 下一行 `role=status` | `desktop-composer.tsx`、`desktop-home-content.tsx` | 唯一原因行；首页卡与底部重复句消失 | 待办 |
| B1-07 (Q3-26) | 通知入口 ⓘ → 铃铛 | `page.tsx`、`icons.tsx` | 图标变化；`aria-label` 不变 | 待办 |
| B1-08 (Q3-28) | 每个 disabled 主按钮补 `title` + 行内原因 | `new-matter.tsx`、`collaboration-page.tsx`、`observed-pages.tsx`、`matter-admin-actions.ts` | 逐个可见原因 | 待办 |

## 3. B2 票据（12 项，单控件与重复入口删除）

| 票据 | 内容 | 文件 | 验收 | 状态 |
| --- | --- | --- | --- | --- |
| B2-01 (Q3-03) | 删顶栏「终端」按钮 | `page.tsx` | 顶栏无终端；会话区折叠块仍在 | 待办 |
| B2-02 (Q3-05) | 删用量浮层「刷新」 | `desktop-sidebar-shell.tsx` | 浮层无刷新按钮 | 待办 |
| B2-03 (Q3-06) | 删关于 Sage「检查更新」 | `desktop-sidebar-shell.tsx` | 无该按钮 | 待办 |
| B2-04 (Q3-07) | 删首页活动概览 tab 与槽位 | `desktop-home-content.tsx` | 无「会话/Credits」tab | 待办 |
| B2-05 (Q3-08) | 删站点「添加站点」「共享给我的」 | `observed-pages.tsx` | 两处消失；模板目录保留 | 待办 |
| B2-06 (Q3-13) | 删回复菜单「回复操作 · 待采集」 | `session-view.tsx` | 菜单无该项 | 待办 |
| B2-07 (Q3-14) | 删审批卡「范围」span | `session-control-sections.tsx` | 无该 span | 待办 |
| B2-08 (Q3-15) | 删侧栏「协作」入口；页面标题改「项目与 Issue」 | `desktop-sidebar-shell.tsx`、`page.tsx` | 侧栏单入口；标题一致 | 待办 |
| B2-09 (Q3-16) | 删侧栏「新建工作区」纯 + 图标 | `desktop-sidebar-shell.tsx` | 无该入口 | 待办 |
| B2-10 (Q3-25) | 删右栏「环境信息」「来源」tab | `session-artifact-rail.tsx` | 只剩两个 tab | 待办 |
| B2-11 (Q3-27) | 首页工作区卡去掉 `role=button` | `desktop-home-content.tsx` | 不再可点；「重新读取」保留 | 待办 |
| B2-12 (Q3-29) | 删收件「@ 与指派」筛选 | `matter-partition-page.tsx` | 只剩两项筛选 | 待办 |

## 4. R1–R4 票据（接线）

| 票据 | 内容 | 五段链 | 验收 | 状态 |
| --- | --- | --- | --- | --- |
| R1 | Playbook 运行可用态 | 无新契约；`page.tsx` 启用条件 + 可见原因 | 选中 Playbook 后按钮可点；点击得到真实回执或具名拒绝 | 待办 |
| R2 | 常规设置开关持久化 | `GeneralPreference` → `POST /.sage/settings`（general）→ settings store → UI 徽章 | 重启回读一致；否则徽章改「本次会话有效」并写明 | 待办 |
| R3 | 工作区元数据保存 | `WorkspaceMeta` → `POST /.sage/workspace/mutate` + meta action → workspace store → UI 保存回读 | 名称/图标/颜色重启后一致；列表显示名，不用绝对路径 | 待办 |
| R4 | 任务总表 | 复用 `MatterListItem` → 扩展 `state.matterList` 或 `GET /.sage/matters?scope=all` → matter store → UI 表 | 至少 1 条真实事项可列出并筛选；空态无假计数 | 待办 |

## 5. 验证命令

```bash
# 包根
cd /Users/pray/project/Sage_hub/Sage/apps/sage-shell
npx tsc --noEmit
npm run build
node scripts/test.mjs run test/product-app test/desktop-client.spec.ts test/paper-tiger-census.spec.ts
node scripts/test.mjs run            # 全量
npm run test:electron

# 仓库根
cd /Users/pray/project/Sage_hub/Sage
node scripts/gate.mjs --scope sage --mode quick
```

真机复验：

```bash
env -u ELECTRON_RUN_AS_NODE SAGE_TRIAL_MODE=1 SAGE_CDP_PORT=9463 \
  node apps/sage-shell/scripts/preview.mjs
# agent-desktop snapshot --window-id <id> --force-electron-a11y -i --compact
```

## 6. 飞书同步（每批完成后）

按 [进度同步 SOP](../sop/progress-sync.md)：

1. 先提交本批（权威源落盘）。
2. 写多维表格：`FEISHU_APP_ID=... FEISHU_APP_SECRET=... node scripts/sync-feishu-progress.mjs`
3. 推群：`FEISHU_APP_ID=... FEISHU_APP_SECRET=... FEISHU_CHAT_ID=... node scripts/notify-feishu-progress.mjs`
4. 回读核对。

凭证只从环境变量读，不落仓库、不落提交信息、不落证据文件。

## 7. 完成判据

| 判据 | 目标 |
| --- | --- |
| 噪音清除 | 20 处（B1 8 + B2 12）全部消失或改文案 |
| 能力接线 | R1–R4 各有一条真机回执 |
| 测试 | 全量 0 失败 |
| 门禁 | 57/57 |
| 行数 | 全部 < 800 |
| 手册可写路径 | 23 → 27 |

## 8. 停止条件

遇到下列任一情况停止并上报：

1. 删除某项会打断已验收的 179 条状态或 `Page` 联合穷尽性。
2. 接线需要新领域模型且超出 S/M 成本估计。
3. 门禁判红且修复需要放宽判据。
4. 飞书推送缺少必需凭证（标「未执行」，不伪造）。
