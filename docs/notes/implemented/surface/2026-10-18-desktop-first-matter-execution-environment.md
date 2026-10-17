# 桌面首个事项的执行环境绑定（P1-T3）

- 日期：2026-10-18
- 状态：implemented locally；真实运行验收未运行
- 对应决策：[ADR-0369](../../../adr/ADR-0369.md)
- 范围：`apps/sage-shell/src/product/app/desktop/page.tsx`（MatterSection）

## Problem

P1-T2 创建事项后，用户仍要手动完成“关联工作区 → 设默认 → 选择上下文”，否则 `parseDesktopSession` 不成立：它要求 active context 的 workspace 恰好存在、且该事项在该工作区有唯一 default link。缺任何一项，Composer 都不是可用发送面。失败分散在三处且没有统一下一步提示。

## Decision

- 把既有 `link + set-default + select` 动作抽成单一 `linkAndSelect(matterRef, workspaceRef)`；按钮与自动流程复用同一条路径，不新增路由。
- 创建成功回调携带 `matterRef`：恰好一个可用工作区时自动执行绑定；成功提示“执行环境已就绪”。
- 零个工作区：不静默，提示先到「工作区」页接入；多个工作区：预填事项并等待用户选择工作区。两者都保留现有 link 行。
- 每步失败显示具名 code 并标注“可重试”；未确认成功前不显示就绪。
- 设置页凭据与默认模型：静态核对已有接线（`createInstanceCredentialController`、`createModelRoutesController`、`ModelSelector`、`/.sage/credentials`、`/.sage/model-config`），本票不改后端与设置组件。

## Alternatives considered

- 创建后由 renderer 直接拼 active context：拒绝，context 只能由 main-owned select 路由产生。
- 零工作区时自动 adopt 仓库外目录：拒绝，目录选择必须由用户经原生 picker。
- 把模型凭据内联进新建面板：拒绝，凭据写入有独立设置面与控制器。

## Consequences

- 单工作区场景下，创建一次即完成环境绑定；其余场景有具名下一步。
- 自动流程只在 `activeContext=inactive` 时运行；已有活跃上下文不会被替换。
- 验收依赖运行中的 app 与真实身份；未运行项必须如实记录。

## Verification

- `pnpm --dir apps/sage-shell run typecheck`：exit 0。
- 目标 UI spec：`desktop-page` / `desktop-session-view` / `desktop-session`：106 passed。
- 未运行：真实登录后创建并自动绑定、`activeContext.state='active'` 与 default link 的真实读数、`/.sage/model-config` 运行读取、一次真实模型回合。
