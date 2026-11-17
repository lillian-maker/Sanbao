---
title: A09（第二部分）——把专家物化成可运行的 agent preset
doc_type: architecture
module: sage-shell
topic: expert-preset-materialization
status: stable
created: 2026-11-18
updated: 2026-11-18
owner: self
source: human+ai
---

# A09（第二部分）：把专家物化成可运行的 agent preset（ADR-0493 D20）

- 日期：2026-11-18
- 状态：implemented
- 决策记录：[ADR-0493](../../../adr/ADR-0493.md) D20
- 票据：[Agent 模块缺口票据](../../../plans/2026-11-17-agent-module-gap-tickets.md) A09

## Problem

专家网络列了 53 位专家，但没有一位能在运行时以自身身份发起会话：profiles 里只有上游自带的 `standard` / `ptc` / `minimal` / `cordis` 四个 preset。A09 第一部分已经让未知 preset 具名拒绝，但那只是把「静默退化」换成「明确拒绝」——专家仍然不可用。

## Decision

1. **授权事实单独一处**：新增 `assets/experts/runtime-authorization.json`（`sage.expert-runtime-authorization.v1`），记录 2026-11-18 用户明确授权 53 位专家在本机运行时以自身身份发起会话。
   **不改 `expert-registry.json`**：该文件头写着「仓库外设计资产的只读投影，不承载生产授权」，其 `designStatus: 'design_only'` 也由生成器与门禁双重钉住。运行授权是 Sage 自己的事实，与设计态投影分家。
2. **生成器**：新增 `scripts/experts/build-expert-presets.mjs`，读注册表（人格）＋授权清单（谁可运行）＋上游 `standard` preset（插件清单），产出 `apps/sage-shell/config/sage-expert-presets.patch.yml`：每位专家一条 `@deepseek-ai/dsh-agent-preset` insert 行。
   - 插件清单从 `vendor/dsh-desktop/.../web-app/presets/standard.patch.yml` **逐字复制**，只替换 persona 前缀；上游改工具面时重跑生成器即可，不需要手工同步 53 份。
   - persona 前缀只由注册表已有字段拼成：`你是「别名」，岗位是「岗位」。使命。工作原则：…`。不 invent 人格。
   - `order` 从 101 起，避开上游 1–4。
3. **门禁**：`expert-registry-bundles` 新增对生成物的 `--check`——手改生成文件即判红。
4. **物化与装配**：`planMaterialize` 把生成物复制到 `<profile>/sage-host/sage-expert-presets.patch.yml`；launcher 在 shell overlay 之后、实例本地补丁之前加载它，所以本地补丁仍可按 id 覆盖。文件缺失时该层跳过（旧 generation 不会因此启动失败）。
5. **工具面**：与 `standard` 完全一致（含 bash 与写文件）。这是 2026-11-18 授权时的明确取舍，记录在此。

## Alternatives considered

- **改写注册表的 `productionAuthorized`**：否决。该文件是外部设计资产的只读投影，文件头明说不承载生产授权；在投影里写授权等于伪造设计事实。授权放在 Sage 自己的文件里，两个事实各自诚实。
- **只物化 pilot 的 2 位**：未采纳。用户明确选择全部 53 位。
- **为每位专家裁剪工具面**：本票不做。需要逐岗位 allowlist（角色、技能、工具三者对齐），是另一张票的工作量；当前统一沿用 `standard`。
- **手写 53 条 preset**：否决。6630 行手写必然漂移。

## Consequences

- 每个新 generation 多约 349 KB 的 patch 文件。
- **启动成本是实测的**：同一 generation 下，host 启动 53 个 preset 时 smoke 全程 3.06 s，1 个 preset 时 1.23 s——多出约 1.8 s（约 35 ms/个）。这是真实代价，不是估值。如果这个数字不可接受，唯一的上游手段是让 preset 共享插件声明，本轮没有该能力。
- roster 从 4 个 preset 变成 57 个（4 上游 + 3 MGT + 50 AGT）。「关于」与能力面里凡是列 preset 的地方都会看到它们。
- 53 位专家共享 `standard` 的工具面：他们的差别只在人格，不在能力。要按岗位收窄能力，需要另一票做工具面 allowlist。
- 上游 `standard` 变更后必须重跑生成器，否则该门禁会红（这是设计）。

## 验证

- `node scripts/experts/build-expert-presets.mjs --check`：生成物与生成器一致。
- 隔离根真实启动：`SAGE_ROOT=/tmp/sage-a09-verify node scripts/materialize.mjs`（exit 0，generation `6c40d336…`）→ `SAGE_ROOT=/tmp/sage-a09-verify node scripts/smoke.mjs`（`sage shell smoke: PASS`）。ready 事件携带的 runtime-effective roster 为：
  `["standard","ptc","minimal","cordis","mgt-001","mgt-002","mgt-003","agt-001" … "agt-050"]`，default 仍是 `standard`，无 broken 行。
- 全量 `node scripts/test.mjs run`：323 文件 / 3675 项通过（1 项跳过）。物化与 bundled-profile 的测试夹具已补上新的必需输入。
- `pnpm run typecheck` 与 `pnpm run build` 通过。
- 仪器修正：`all-pages-sweep` 的孤儿进程断言原本在固定 300 ms 后采样一次，等于把「host 300 ms 内退完」写死。53 个 preset 让 host 多花约 1.8 s 启动，健康产品因此被判成孤儿。改为有界等待（15 s 内轮询，超时仍判红）——断言的含义不变，只把「多久算完」从固定窗口换成有限期限。对照实验：同一负载下，改动前该 spec 通过、改动后失败，确认是本次改动带来的时序变化，不是环境抖动。
