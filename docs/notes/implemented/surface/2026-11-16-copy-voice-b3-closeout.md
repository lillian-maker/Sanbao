---
title: 桌面端话术收口（B3）
doc_type: other
module: sage-shell
topic: copy-voice-b3-closeout
status: stable
created: 2026-11-16
updated: 2026-11-16
owner: self
source: ai
---

# 桌面端话术收口（B3）

计划批次 B3 的收尾记录。前置批次已完成原因码不进入可见句子（`explainRefusal` /
`data-reason` / `recordRefusal` 三件套），本批完成剩余四项：五页任务叙述、空态补齐、
引导常用起点、禁用术语门禁。

## 改动

### 五页任务叙述

- 自动化：「按计划自动启动 Agent 工作」→「按计划自动执行任务，并集中查看每次运行结果。」
- 扩展：「候选与声明，本版本不装载」→「市场里的候选项本版本还不能安装。」
- 知识中心：新增页级说明「集中管理知识库，任务对话可按需引用其中内容。」
- 收件渠道：`inbox-channels-section.tsx` 复核，原有说明已是任务叙述，未改。
- 用量与账单：「这里显示套餐额度与资源包的用量」→「查看套餐额度与资源包的用量；账单明细本版本暂未开放。」

### 空态补齐

- 知识库空列表：`暂无知识库` → StatePanel（tone=empty，icon=book），主按钮「创建知识库」
  直接打开既有创建对话框；`knowledgeBasesView` 新增 `onCreate` 透传。
- 筛选空态文案补下一步：「没有匹配的知识库——换个关键词试试。」
  「当前筛选下没有知识库——换个工作区或清除筛选试试。」
- 其余空态复核结论：通知中心、专家页、事项三页、工作区页此前已是 StatePanel 或
  自带动作的 sg-empty；协作页与自动化页的空态是筛选/未接通的如实说明，保留。

### 引导常用起点

- `onboarding-page.tsx` 第 2 步顶部新增「常用起点」一组三个预设 chip
  （亚马逊·美国·家电 / 独立站·欧洲·个护 / TikTok Shop·东南亚·3C），
  点击把三张选项表一次填满，之后仍可逐项调整；虚线边框与选中态区分。
- `styles-shell.ts` 新增 `.onboarding-chip.is-preset` 与 `.onboarding-presets` 三条规则。

### 禁用术语门禁

- 用户面禁用：Host / Matter / Issue / Token。替换为「本机 / 事项 / 工单 / 用量」。
- 豁免：MCP / Agent / Harness / Profile / Playbook（产品或协议术语，用户确认）。
- 替换落点：schedule-panel（Host→本机、Matter→事项、Session→会话）、
  collaboration-page（Issue→工单，17 处可见文案）、all-tasks-page、
  extensions-market（Issue→议题）、usage-billing（Token→用量）、
  settings-models-pane（Token plan→套餐额度）。
- 棘轮：`desktop-copy-voice.spec.ts` 新增术语扫描——只匹配引号字面量与 JSX 文本中的
  整词，camelCase 标识符天然不命中；模型面目录（skill-sop-catalog-*）、
  relay-hub-engine 的 prompt 标签与生成文件 skill-display-titles 豁免并注明理由。
- 已知残留：`skill-display-titles.ts`（生成文件）含「上下文Token压缩」，源头在
  `assets/experts/skill-map.json`，需走生成链修正，本批不手改生成产物。

## 验证

- `pnpm exec tsc --noEmit` — 退出码 0。
- `node scripts/test.mjs run` — 315 个文件，3579 项通过，1 项跳过，0 失败。
- `pnpm run gate`（quick）— 61/61 通过，objects 1150/1150。
- 过程中一次门禁失败：`desktop-governance.spec.tsx` 三处旧 Issue 断言，已更新后复跑通过。

## 边界

- 「Session」一词在 schedule-panel 同批改为「会话」；其他页面若再出现同类内部词，
  由术语棘轮按需扩充禁用表。
- Playbook 保留为功能名；若日后改名需同步 orchestration-page 与全部引用。
