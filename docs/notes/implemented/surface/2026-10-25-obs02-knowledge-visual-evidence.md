---
title: OBS02 知识中心三条行 EA+VA 证据包（owner 签字前，pending-user-review）
doc_type: analysis
module: sage-shell
topic: obs02-knowledge-visual-evidence
status: review
created: 2026-10-25
updated: 2026-10-25
owner: self
source: ai
---

# OBS02 知识中心三条行 EA+VA 证据包

**一句话结论**：`knowledge.entry`、`knowledge.empty`、`knowledge.create.open` 三条行在
真实登录 dev 实例上完成 EA 四项与 VA 七项读数，`14/14` 断言通过，真实重启一次。
其余 9 条工作区依赖行本轮不可达：dev 的 `POST /.sage/workspace/adopt` 返回
`workspace-authority-unavailable`，workspace store 为空。

本文不含 `verified`，也不含 owner 签字。

## 1. 装置与读数来源

- 启动：`node apps/sage-shell/scripts/dev-debug.mjs --no-build --no-materialize`。
  dev root `/Users/pray/Library/Application Support/Sage Dev`。
- 采集：`node apps/sage-shell/scripts/capture-obs02-visual.mjs --port 9222 --inspect-port 9229 --require-login 30`。
- 读数时 `auth.status=200`、`auth.auth=signed-in`、`runtime=ready`。
- 窗口：请求 `1270×919`，实际 `1270×919`，`devicePixelRatio=1`（当前显示器工作区 2560×1472）。
- 运行：`capturedAt=2026-10-24T17:56Z`（页面时钟）；14/14 断言；3/3 行 satisfiable；
  `restart.performed=true`。
- 证据 JSON：`docs/notes/implemented/surface/evidence/2026-10-25-obs02-acceptance-result.json`。
  该文件记录了本次运行加载的 renderer script URL 列表（`build.scripts`）。
- 截图目录：`assets/sage-reference/screenshots/2026-10-25-obs02/`。
- 说明：dev 实例的 source worktree 同时有另一会话的在途改动；本次采集用 `--no-build`
  启动，读数来自当时已构建的 bundle，不声称等于某个 commit。JSON 的 `build.scripts`
  是这次实际加载的 bundle 入口。

## 2. 数据面

- `GET /.sage/state` → `readout.knowledge.state=read`、`bases=0`、`repoWiki.projects=0`。
- `workspaces.state=read`、`entries=0`。
- 页面显示 `暂无知识库`；没有 `知识库服务未接通`。
- 创建弹窗不提交：只打开、读控件、取消；没有调用 `POST /.sage/knowledge/bases`。

## 3. 三条行 EA 四项

| 行 | 输入 | 结果 | 拒绝/失效 | 重启 |
| --- | --- | --- | --- | --- |
| `QDR.OBS02.knowledge.entry` | 真实点击侧栏「知识中心」 | `section[aria-label="知识中心"]`、h1=`知识中心`、tabs=`知识库/Repo Wiki`、刷新/创建按钮存在 | 点「刷新」→ `知识库刷新尚未接通（knowledge-store-unavailable）。` | 重启后 signed-out：页面仍渲染知识中心，`暂无知识库` 变成 `知识库服务未接通（knowledge-store-unavailable）` |
| `QDR.OBS02.knowledge.empty` | 进入知识中心，等状态读取 | `readout.knowledge.state=read`、`bases=0`、DOM=`暂无知识库`；没有 unavailable note | 与 unavailable 文案互斥：本轮 unavailable 为空 | 同上；重启后 signed-out 的 unavailable 是真实拒绝，不是空态 |
| `QDR.OBS02.knowledge.create.open` | 真实点击「创建知识库」 | dialog `创建知识库`；名称占位 `例如：工程手册`；计数 `0/50`；范围 radio `用户/工作区`；创建 disabled；取消/关闭存在 | 空名称保持「创建」disabled | 重启后无 dialog；知识页回到默认视图 |

重启读数：重启前 `signed-in`、`knowledge=read/0`、`workspaces=0`；重启后 `signed-out`、
`knowledge=null`、页面 `知识库服务未接通（knowledge-store-unavailable）`。
重启后未自动恢复登录是 token vault 的既有语义（内存态），不是本行的持久化缺陷。

## 4. VA 七项

| 项 | 读数 | 状态 |
| --- | --- | --- |
| 布局 | pane rect `x=375,y=10,w=740,h=346`；9 个控件全部在 pane 内；`html/body scrollWidth=1270` | 已查 |
| 主题 | `requested=system`、`effective=light`、body `rgb(249,249,249)` | 已查（system→light） |
| density | `data-sage-density=comfortable` | 部分：无行距读数（空列表） |
| 焦点 | 从 pane 内「刷新」起 Tab：问题反馈 → 搜索知识库 → 全部工作区 → 创建知识库 → 卡片 → 列表，6 个 pane 内停点，均有 2px outline；随后离开 pane 到侧栏 | 已查 |
| 键盘 | Tab 可达上述控件；创建弹窗 Escape **不关闭**（无 Escape handler），取消/关闭可关；取消后无显式焦点返回触发器 | 部分：Escape/focus-return 是已知缺口 |
| 320px | `innerWidth/htmlScrollWidth/bodyScrollWidth=320`；pane `x=45,w=230,right=275`；无控件越界 | 已查 |
| 可访问性 | 9 个 pane 控件有可读名；tablist `知识视图`；dialog `创建知识库`；radio `用户/工作区`；create disabled | 部分：未做缺名假控件阴性对照 |

## 5. 工作区依赖行（本轮 blocked）

- `workspaces.entries=0`、`repoWiki.projects=0`。
- dev 实例的 `POST /.sage/workspace/adopt` 返回 `workspace-authority-unavailable`。
  该读数来自 owner 在 UI 上真实点击「接入工作区」后的页面 notice：
  `本次未接入（workspace-authority-unavailable），没有创建或绑定任何工作区。`
- 因此以下 9 行本轮未观测，保持 pending：
  `workspace-filter.open`、`repo-wiki.default`、`repo-wiki.list`、`repo-wiki.setup`、
  `repo-wiki.search.empty`、`knowledge.create.workspace`、`knowledge.create.ready`、
  `repo-wiki.knowledge-cards`、`repo-wiki.knowledge-cards.wide`。
- 不删除、不伪造工作区。没有把 `repoWiki.projects=0` 当成「已生成空态」的证据。

## 6. 已知边界

1. 只覆盖 dev 实例，不覆盖打包版。
2. 截图 `@1x`（当前显示器 dpr=1）。
3. 创建弹窗无 Escape 关闭、无显式焦点返回；取消与关闭可用。这是本批 VA 的已知缺口。
4. 重启后 signed-out；未在重启后重新登录验证 `暂无知识库` 恢复。重启前的 empty 态是
   本行正常态读数，重启后的 unavailable 是真实拒绝态。
5. dev worktree 有另一会话的在途改动；本次 `--no-build` 启动，读数绑定当时 bundle，
   不声称等于某个 commit。
6. 可访问性未做缺名假控件阴性对照。
7. 9 条工作区依赖行不在本证据包签字范围。

## 7. 签字状态

- 3 行 `visualAcceptance` 保持 `pending`，直到 owner 逐行签字（ADR-0379 D3）。
- 本文状态 `review`，结论 `pending-user-review`。
- owner 签字后更新矩阵并 `deriveSummary()` 重算。
