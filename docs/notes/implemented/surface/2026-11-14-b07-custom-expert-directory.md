---
title: B07 用户自定义专家核销——存储/准入/交办已交付，声明字段读回补齐
doc_type: other
module: sage-shell
topic: expert-directory
status: implemented
created: 2026-11-14
updated: 2026-11-14
owner: self
source: ai
---

## Problem

TODO-B07 票面：「开放用户自定义专家持久化存储与准入（解除当前 53 席固定 design_only 写盘锁），使 7 步向导创建的专家可保存并被交办」。核查发现票面范围大部分已由 `aca00a62`（专家目录后端域）与 B3 批次交付；真实缺口收窄为：向导第 5/6 步收集的 `tools`/`knowledge` 是**只写字段**——持久化后无任何 UI 读回（`skills` 已在资料页展示，`tools`/`knowledge` 不展示）。

## Decision

**票面核销**。自定义专家闭环已存在：

- 存储：`expert-directory-store.ts` 密封账本（`custom-experts.json`/`teams.json`，0600，原子写，schema 版本化，absent=空、invalid=unavailable）。
- 准入：`/.sage/experts` + `/.sage/teams` 路由走 app-service slice runner（local-system 家族），写请求经 `mutateExpertDirectory` 校验（字段边界、USR-/TEAM- id 铸造、团队成员对内置注册表+自建目录双重校验）。
- 向导：`new-expert-wizard-page.tsx` 七步收集 → POST `action:'create'` → `saved` + `USR-` id。
- 目录：`experts.tsx` 合并内置 53 + 自建，「我创建的 N」筛选，资料页自建身份标识。
- 团队：`expert-teams-page.tsx` 成员可混内置与 USR- 引用。
- 交办：composer 主责选择器合并 USR-；`buildExpertAssignmentPrompt` 对 USR- 产出真实交办文本（title/alias/mission）；专家页「对话」「一键生成三步计划」对自建专家同样可用；`deriveExpertDeliverableWorkflow` 对无 bundle 的 USR- 优雅降级（`general-sop` + 分组兜底）。

**design_only 锁的正确理解**：锁定对象是构建产物 `expert-registry.generated.ts`（内置 53 席，`productionAuthorized:false`，法务/产品边界），不是自定义专家。自定义专家本就不写入该注册表——「解除写盘锁」的诚实实现就是独立账本，已完成。

**本批修正（唯一代码改动）**：自建专家资料页补齐 `tools`/`knowledge` 读回——与 `skills` 并列展示，附注「以上为创建时声明的内容；工具与知识范围不代表已授予的运行时能力」。测试 fixture 与断言同步。

## Alternatives considered

- **把 tools/knowledge 注入交办 prompt**：否决——字段语义是「意向声明」（向导明示「勾选只记录意向，不会建立任何外部连接」），注入会让模型误以为具备未授予的连接/知识能力。
- **删除 tools/knowledge 字段与向导步骤**：否决——帧 32-38 七步是 Figma 终版设计，且用户数据已持久化，删除是破坏性变更且偏离设计稿。
- **给 USR- 专家发 skill bundle / presetId**：否决——bundle 是构建期资产，自建专家无 bundle 事实，chip 已如实不显示 presetId。

## Consequences

- TODO-B07 核销。自定义专家端到端闭环：创建 → 密封存储 → 目录可见 → 资料可读回 → 可选为主责 → 交办文本含真实职责。
- 明确边界：自建专家是**目录条目 + 交办文本载体**，不获得运行时授权（无 bundle、无工具授予、无 preset）。该边界在向导、资料页、chip 三处如实标注。
- 遗留能力缺口（非本票）：自建专家的 skills/tools 若未来要成为真实执行输入，需要运行时授权模型立项——与 B04 parallelBranches、playbook 执行引擎同属「需先有运行时能力」一类。
