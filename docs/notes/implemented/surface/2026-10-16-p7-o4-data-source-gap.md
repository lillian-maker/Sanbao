---
title: P7-O4 首屏模型 label——已批数据源不携带模型名的实测记录
doc_type: architecture
module: product
topic: p7-o4-data-source-gap
status: stable
created: 2026-10-16
updated: 2026-10-16
owner: self
source: human+ai
---

## Problem

ADR-0354 D4 把 P7-O4 阻塞在一个产品语义裁定上：首屏三态 label 的数据源。用户于 2026-10-16 裁定用「既有的 state/bootstrap 投影」（ADR-0354 D4 候选方向 1）。

落地前核对该投影是否真携带默认模型名——结论是**不携带**。

### 逐项实测

| 候选源 | 读数 | 结论 |
|---|---|---|
| `DesktopRead`（`client.ts:4-28`） | `grep -c modelConfig` = 0 | 无模型槽 |
| `DesktopBootstrapRead`（`client.ts:597-607`） | 字段为 `runtime` / `auth` / `theme` / `density` | 无模型槽 |
| `ModelConfigStatus`（`contracts.ts:103-111`） | `source` / `state` / `reason` / `writable` / `hasDocument` / `namespaces` / `connectivityTest` | 无 selection |
| `settings/describe` 的 `value` | `settings-readout.ts` 模块头声明「never a value, never a secret」；`model-config-projection.spec.ts:67` 断言 `serialized` 不含 `apiKey` | 故意丢弃且有测试锁定 |

### 唯一真源

`catalog()`：`model-routes.ts:263` → `POST /.sage/model-config {action:'catalog'}`（`model-config.ts:257-262`）→ `modelConfig/catalog` 桥调用（`bridge-endpoints.ts:1512`）→ `readCatalog`（`model-config.ts:133`）→ `readSelection(value.default)`（`:123-130`）得到 `{provider, model, reasoningEffort?}`。

`composer 的 ModelSelector` 在 `model-selector.tsx:50-56` 由 `refresh()` 触发该调用，只在开菜单时发生。**挂载期调用它违反 ADR-0340 D4。**

## Decision

ADR-0360 确立四项决定：

- D1：登记为「裁定已做、落地受阻」——阻塞点从缺裁定变为缺数据通路。
- D2：不实现，直到出现满足 ADR-0340 D4 的通路；三条候选各需动 ADR 或公开契约。
- D3：不得用 `settings/describe` 的 `value`（never-a-value 规则 + 测试锁定）。
- D4：`catalogDefault` 保持 partial（ADR-0354 D5）。

## 三条候选通路

任一都需用户批准后才实现：

1. **主进程加只读面**（如 `GET /.sage/model-default`），返回最小具名 DTO。属新增 route，需准入登记。
2. **默认模型名并入既有 state 投影**，随 `readState` 一起返回。改动 `DesktopRead` 契约与 main 侧装配。
3. **放宽 ADR-0340 D4**，允许 composer 挂载期读一次 `catalog()`。这是对已接受 ADR 的修订。

**没有一条是 renderer 内的小改。** P7-O4 的票面描述「composer 首屏三态 label」严重低估了工作量。

## 为什么不选另两条

- **挂载期读 `catalog()`**：违反 ADR-0340 D4 的 no-mount-time-fetch。
- **从 `settings/describe.value` 取**：该 fixture 的 `llm.value` 就含 `apiKey`（`model-config-projection.spec.ts:25`）。整体放行 `value` 会连带暴露敏感字段；若扩展须做**字段级白名单**（只放行 `default` 选择），不是整体放行。

## 验证

本票未改任何 production 代码。读数均来自既有文件的静态核对（`grep` / 读源码），已在上表逐项记录。

未运行：无（无改动可验）。

## Consequences

- P7-O4 的阻塞点重定性：**缺数据通路**，不是缺裁定。
- `catalogDefault` 保持 partial。
- 三条候选通路各需动 ADR-0340 或公开契约。
- 本 ADR 同时修正 ADR-0354 D4 段的过期措辞（「在裁定前不得实现」）。
