---
title: 沉睡 dsh-* 能力激活：jobs 只读桥、schedule 挂载、mcp-client 本地 patch 持久化
doc_type: architecture
module: sage-shell
topic: dormant-dsh-capability-activation
status: stable
created: 2026-11-14
updated: 2026-11-14
owner: self
source: human+ai
---

# 沉睡 dsh-* 能力激活：jobs 只读桥、schedule 挂载、mcp-client 本地 patch 持久化

对应 ADR：[ADR-0478](../../../adr/ADR-0478.md)。

## Problem

seed 的 `@deepseek-ai/dsh-*@0.2.0-rc.2` 依赖树里有三组已装未用的能力：`ctx.jobs`（dsh-jobs/jobs-local/tool-jobs 已挂载但无读面）、`ctx.schedule`（dsh-schedule 在依赖树但 overlay 未挂载）、`ctx.mcp-client`（dsh-mcp-client 有直接依赖但零组合行）。目标是把它们挂成可观测、受治理的产品能力——经有效 overlay 挂载、走已审计的 host/app-service 边界、在既有页面渲染、按 owner/session 作用域、不可用时具名回答——且不改动 pin 住的基座资产。

## Decision

1. **T3 jobs 只读桥**：`session/jobs`（list）与 `session/job-read`（保留输出读）两个 bridge 端点只做读，owner 围栏与 JobRegistry 一致，offset 绝对读不推进消费游标，无 start/kill/remove 任何写面。main 侧 `main/jobs.ts` 按 matterRef 作用域过滤，`/.sage/session/job-read` 进 projection-read 准入族（`session.job.read` op），列表随 state 投影走。渲染面是会话 rail 的「任务」tab（`session-rail-sections.tsx` 的 `JobsSection`），不开新顶层页。
2. **T4 schedule 挂载 + 受控读写**：overlay `shell.cordis.patch.yml` 只插 `time-context` 与 `schedule` 两行——上游 `dsh-experimental-schedule-bundle` 的 `ui-schedule` 行刻意不挂，因为它的 webserver 在本组合里被禁，Automation 页是 Sage 自有 UI。bridge 暴露 `schedule/catalog`、`schedule/history` 两读与 `schedule/create`、`schedule/delete` 两写；selector 六选一（after_seconds/at/every_seconds/daily/weekly/cron）逐项校验。main `main/schedule.ts` 从共享 `readSessionBindings` 取绑定、永不信渲染器给的 sessionId、create 用 admitted matter 绑定的 Session、delete 要求 (sessionId,id) 先在 catalog 出现过（否则 `schedule-not-listed`），service 原生码（invalid_prompt/invalid_selector/not_future/schedule_not_found）原样透传。UI 面是 Automation 页内 `schedule-panel.tsx`，catalog 骑 `state.scheduleCatalog` 投影。
3. **T6 mcp-client 本地 patch 持久化**：一个已保存服务器就是 `cordis.local.patch.yml` 里一行 `mcp-client-<serverName>` 插件声明（`@deepseek-ai/dsh-mcp-client`），下次启动即挂载——HMR 关着，所以不存在会话中途连接，列表逐字说明。`main/mcp.ts` 读写该层（stdio 与 streamable-http 两种表单、serverName 语法/上限/重名拒绝：`mcp-input-invalid`/`mcp-name-taken`/`mcp-limit-reached`/`mcp-layer-write-failed`/`mcp-not-listed`/`mcp-layer-unreadable`），挂载态经 `mcp/tools` 读 `ctx.tools.schemas()` 折叠成 `saved`/`mounted`/`saved-no-tools` 三态。路由 `/.sage/extensions/mcp`（GET 读 + POST 写）走 local-system 准入族。`mcp-form.tsx` 从占位表单改成真保存/删除，区分 已保存/已挂载/不可用，SSE 按名拒绝。
4. **接线收拢到 satellites**：jobs/schedule/mcp 的 service port 装配集中在 `main-session-satellites.ts` 的 `capabilityWiring`（与既有 store 创建同一家），`main/index.ts` 只 spread——行数门禁（<1680）由结构承担而不是放宽阈值。

## Alternatives considered

- **jobs 列表走独立路由**：列表是 owner 围栏内的只读投影，独立路由只会多一个准入面；改骑 state 投影与既有 workspace/matterList 槽位一致——否决，输出读因是「带 offset 的具名对象读」才进 projection-read 路由族。
- **挂官方 `dsh-client-ui-schedule`**：其 webserver 在本组合被禁，挂上等于挂一个不可达的半拉 UI——否决，Automation 页承载 Sage 自有 schedule 面板。
- **MCP 配置存独立 JSON 文件**：cordis.local.patch.yml 本身就是实例级 patch 层，写它=插件声明即挂载语义，单一事实家；另建文件会造出「存了但没挂」的第二事实——否决。
- **scheduleDelete 直接信任 renderer 的 (sessionId,id)**：伪造/过期 id 会删掉别人的 reminder——否决，先 catalog 列举再删。
- **放宽行数门禁让 index.ts 过线**：Wave 142/146 是 milestone 硬门，抽取 `capabilityWiring` 是正解——采纳。

## Consequences

- 正面：三组沉睡依赖变成可观测、受治理的产品能力；jobs 无写面、schedule 作用域在 main 侧裁决、MCP 保存态/挂载态分离且工具可见性经真实 `ctx.tools` 判定。真实 Host 探针证实：schedule create→到时投递回原 Session→history 留痕→delete 全通；MCP 假 stdio server 的 `mcp__probe__ping` 出现在模型可见工具表。
- 负面/边界：MCP 保存后在下次启动才挂载（无 HMR 中途生效），UI 已逐字说明；schedule 的 create/delete 写路由按矩阵记为 local-system/protected 语义面，授权粒度与既有写一致；MCP 工具的逐次调用仍走标准批准瀑布，本面不制造独立 grant。
- 遗留：materialize 时观测到的 artifact-set digest 与 `reobs-runtime-inventory.json` 记录值不一致（ADR-0326 流程要求重观测/重发布后才算可出货，本任务不改该记录）；`session.job.read` 已补进 provisioning 样例（grant 82→83）；T6 的 streamable-http 路径只做了 shape/拒绝校验，真实 HTTP server 端到端未验。
