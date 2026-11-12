---
title: Figma 专家目录域收口——自建专家/团队持久化、目录页合并渲染、向导真实提交
doc_type: architecture
module: sage-shell
topic: figma-expert-directory-persistence
status: stable
created: 2026-11-11
updated: 2026-11-11
owner: self
source: human+ai
---

# Figma 专家目录域收口——自建专家/团队持久化、目录页合并渲染、向导真实提交

- 对应 ADR：[ADR-0471](../../../adr/ADR-0471.md)；前序 [ADR-0469](../../../adr/ADR-0469.md)、[ADR-0470](../../../adr/ADR-0470.md)。
- 用户批准：`questions.md` Q-E2/Q-E3（自建专家/团队持久化、自建专家存储方式推荐采纳）与 `backend-plan.md` 域 1，approval.json 2026-11-10 批准。
- 锁定版本：`2418744910092471861`（`.scratch/figma-sync/version-lock.json`）。

## Problem

1. Figma S027/S030/S032 要求专家目录可新建专家、可组建团队；代码侧 `expert-registry.generated.ts` 是构建产物（53 位、`design_only`、`productionAuthorized:false`），向导提交键长期禁用，自建数据无处落盘。
2. `experts.tsx` 只渲染注册表，`expert-teams-page.tsx` 只渲染注册表经营域分组——两页都没有消费任何持久化数据。
3. 自建专家若混入注册表会破坏「构建产物不可变」约束；若另起一套渲染会复制整页逻辑。

## Decision

1. **存储**：device-local JSON store——`$SAGE_ROOT/experts/custom-experts.json` + `teams.json`，0600 原子写、损坏文件改名隔离、id 铸造 `USR-`/`TEAM-` 前缀避让注册表命名空间。成员引用同时校验内置注册表与 USR- 专家；被团队引用的专家拒绝删除。
2. **路由**：`GET/POST /.sage/experts`、`GET/POST /.sage/teams`，走 `admitLocalSystemRead/Write` 内核（caller→frame→写→新鲜度复查），identity-route-gate 豁免（device-local，与 collaboration/knowledge 同类）；route-authority 矩阵 76→78 路径、local-system 记录 14→18。
3. **目录页**：`experts.tsx` 挂载时 GET `/.sage/experts`，把 USR- 记录映射为 `ExpertRecord` 形状与注册表合并渲染；自建条目标「自建专家」、头像首字兜底（avatar 留空不借形象）、计数「内置专家 N · 自建 M」。注册表本身不被修改。
4. **团队页**：「自建团队」区 GET `/.sage/teams`，支持新建（名称+成员多选，成员可混内置与自建）与删除，POST `action=create/remove`；成员标签跨两族解析。文案明示目录团队不代表运行时协作。
5. **向导**：七步末步必填项齐备才启用提交，POST `action=create`；成功显示持久化 id 并声明「不授予运行时权限」。预览侧栏文案同步修正为「提交前只存内存」的真实语义。
6. **wire 契约唯一家**：渲染端类型与 fetch 助手集中在 `product/app/desktop/expert-directory.ts`；main 端 record 定义在 `main/expert-directory-store.ts`；路由 body 解析在 `route-skeleton.ts`。三者字段一一对应，由 store/route/page 三层测试钉住。

## Alternatives considered

| 方案 | 结论 | 原因 |
| --- | --- | --- |
| 自建专家写进 `expert-registry.generated.ts` | 否 | 该文件由 `scripts/experts/renderer-assets.mjs` 生成并钉死 `design_only`/`productionAuthorized:false`，运行时写入会破坏构建契约与生成器校验 |
| 团队成员只允许内置专家 | 否 | 用户要求「成员是专家（数字员工智能体）」且自建专家是目录条目；混合成员是产品语义的自然结果 |
| 页面经 `page.tsx` props 下发数据 | 否 | 三页各自 GET 已足够，page.tsx 保持零改动，避免共享文件冲突与第二数据通道 |
| 自建专家获得运行时授权/可执行 Preset | 否 | 目录条目≠授权；`EXPERT_PRESET_BUNDLES` 只覆盖内置 AGT，对话回调对 USR- 自然落到无 preset 分支 |
| 协作网络页（S029）纳入自建专家 | 否 | 该页事实源是注册表分组；自建专家无组事实，协作边属知识图谱域后续批次，本屏不虚构 |

## Consequences

- 新增 `expert-directory.ts`（渲染端契约）、`expert-directory-store.ts`（main store）、2 条路由族；authority 矩阵与 gate 同步更新。
- 测试：store 8 例 + routes 7 例 + product-app 新增 5 例（目录合并 1、团队 3、向导提交 1）；product-app 46 文件 547 tests、route-authority 73 例通过。
- 证据：`evidence/S027.json`、`S029.json`、`S030.json`、`S032.json` 四键齐全；preview 实测 POST→落盘→GET 回读→页面渲染闭环（USR-F95694AA、TEAM-2C797B07）。
- 遗留：S029 协作网络的自建专家/协作边待知识图谱域；自建专家的 update/remove UI 未做（路由已支持，页面暂无入口，登记后续）。
