---
title: P1-T19 全新根首次运行闭环探针读数——adopt → 创建 → 自动绑定 → send refused
doc_type: analysis
module: sage-shell
topic: first-run-loop-probe
status: draft
created: 2026-10-18
updated: 2026-10-18
owner: self
source: ai
---

# P1-T19 全新根首次运行闭环探针读数

## 探针与命令

- 探针：`apps/sage-shell/test/support/desktop-first-run-probe.mjs`
- 包装：`apps/sage-shell/test/desktop-first-run.spec.ts`
- 命令：`node scripts/test.mjs run test/desktop-first-run.spec.ts`
- 结果：`Test Files 1 passed (1)`、`Tests 1 passed (1)`。
- 唯一 OS seam：`dialog.showOpenDialog` 对 adopt 标题返回临时工作区；adopt 路由、draft 链与 Host 全部为真实实现。

## 结论

首次运行闭环已走通到 `/.sage/session/send`，拿到 determinate 回执：

```json
{"state":"refused","code":"protected-effect-unavailable"}
```

adopt、draft 四步链、自动 link/set-default/select 全部 200。send 的拒绝是产品层结果，不是探针阻塞。

## 七个步骤的原始读数

1. **全新根**：`mkdtemp(realpath(tmpdir()))` + `chmod 700`；spec 断言非 symlink、realpath 相等、mode 0700；materialize exit 0。
2. **启动**：`SAGE_TRIAL_MODE=1`；`SAGE_TRIAL_WORKSPACE` 已设置但未生效（初始 `workspaces.entries=[]`；仓库零引用，依赖 P1-T16）。`bootstrap`：runtime ready、auth signed-in。`activeContext` inactive / generation 0。
3. **renderer ready**：composer 存在，auth signed-in。
4. **adopt**：`POST /.sage/workspace/adopt` → 200：
   ```json
   {"state":"adopted","workspaceId":"c4120aa9-0c78-4a43-97a8-1dea73654b4c","path":"/private/var/folders/.../sage-first-run-workspace-UaaJtE","title":"sage-first-run-workspace-UaaJtE"}
   ```
   adopt 后 `/.sage/state` 投影：`matterList { state:'read', items:[] }`、`workspaces { state:'read', entries:[adopted] }`、`activeContext { state:'inactive', contextGeneration:0 }`。
5. **创建事项（draft 四步链）**：
   - `POST /.sage/draft/create` → 200 `unlocked`
   - `POST /.sage/draft/update` → 200 `unlocked`
   - `POST /.sage/draft/prepare-confirm` → 200 `prepared`
   - `POST /.sage/draft/convert` → 200 `{ state:'converted', matterRef:'matter:fda04d54-2be8-4553-a52c-1b42beeea2ef' }`
6. **自动绑定**：
   - `POST /.sage/matter/link`（action=link）→ 200，links[0].isDefault=false
   - `POST /.sage/matter/link`（action=set-default）→ 200，links[0].isDefault=true
   - `POST /.sage/context/select` → 200，`context { state:'active', matterId, workspaceRef, contextGeneration:1, frameGeneration:1 }`
   - 随后 `/.sage/state`：`activeContext.state=active`、`contextGeneration=1`。
7. **发送**：
   - 请求 `POST /.sage/session/send`，body：
     ```json
     {"matterRef":"matter:fda04d54-2be8-4553-a52c-1b42beeea2ef","workspaceRoot":"/private/var/folders/.../sage-first-run-workspace-UaaJtE","text":"P1-T19 首次运行闭环发送","mode":"queue"}
     ```
   - 响应 200，body：`{"state":"refused","code":"protected-effect-unavailable"}`。
   - UI notice：`本次操作未受理（protected-effect-unavailable），草稿已保留。`

## 已修复的阻断（P1-T21）

adopt 触发 `retry()` 时，`MatterSection` 的第二个 `useEffect` 位于两个提前 return 之后，hook 数量随 read state 变化，React 抛 #300 并卸载整棵树。

- 修复：`bd5b8fcb`，把解构与 effect 上移到提前 return 之前。
- 回归：`test/product-app/desktop-page.spec.tsx` 新增非 read → read 用例，修复前红、修复后绿。
- 修复后本探针 `renderer.errors = null`。

## 探针自身的修正（P1-T21 跟进）

1. 原探针在 adopt 后导航到「新任务」页；`MatterSection` 只在 `WorkspacePage` 内渲染，事项入口因此不可见。已改为留在工作区页，并等待 `.matter-roster` 与可用的「新建事项」。
2. 记录器原先把请求体丢弃，导致 `matter/link` 的 `action` 被误判缺失。已改为同时记录 `requestBody`。
3. `matterList.state !== 'read'` 时会记具名 blocker `matter-list-not-read:<code>`。

## 进程回收

- `cleanup.hostExitRequested = true`、`forceExitUsed = false`。
- spec 在临时根与工作区上检查 `ps`，匹配行数为 0；运行后 `pgrep` 为空；临时目录已删除。

## 未证明

1. `send` 的 `refused` 是 determinate 结果；`accepted` / `deferred` 未取得。`protected-effect-unavailable` 的下一层原因（protected-effect 链的哪一步）未定位。
2. `SAGE_TRIAL_WORKSPACE`（P1-T16）仍未实现。
3. 真实模型回合与回执后的会话状态未验证。
