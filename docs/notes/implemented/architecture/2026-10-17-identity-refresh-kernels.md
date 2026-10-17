# 身份自动刷新内核：vault flow/CAS、refresh 协议与单飞 manager

- 日期：2026-10-17
- 状态：kernels implemented locally；**消费者接线未实施**
- 对应决策：[ADR-0367](../../../adr/ADR-0367.md)
- 范围：`src/main/token-vault.ts`、`src/main/oidc-adapter.ts`、`src/main/identity-session-manager.ts`、`src/security/oidc/refresh-continuity.ts`

## Problem

OIDC 授权窗口过期后，Sage 没有自动恢复路径：`TokenVault` 只保存 access/id token，`oidc-adapter` 的授权码响应忽略 `refresh_token`，任何过期都只能重新登录。直接补一条“过期就刷新”的网络调用还不够，三个边界必须同时成立：

1. **flow identity**：登录回调必须属于当前 pending flow；旧回调不能消费登出后新开的 flow。
2. **协议正确性**：refresh 响应可以不含 `id_token`（OIDC §12.2）；含有时必须与原始认证连续；`refresh_token` 可轮换也可省略，显式 null/空串是畸形而非“保留”。
3. **并发与失效**：并发受保护请求只能触发一次 refresh；成功必须 mint 新 `sessionRef` 并撤销旧 context/ledger；迟到 refresh 不能覆盖登出或新登录后的会话；失败必须清除会话并给出非秘密具名 code。

## Decision

### D1 · vault 的 flow ref 与 epoch/ref CAS

`beginPending()` 返回 opaque flow ref；`signIn(flowRef, session)` 只在 flow 匹配时接受。每次 sign-in / refresh commit / sign-out 递增内部 epoch。`sessionLease()` 暴露 `{sessionRef, epoch}`；`commitRefresh(lease, next)` 与 `clearIfCurrent(lease)` 只在 lease 仍指向当前会话时生效。`refreshToken`、`verifiedClaims`（含 subject）只经 `refreshMaterial()` 在 main 内可见；`snapshot()`/`identitySession()` 永不携带。

### D2 · refresh 协议 kernel 与 adapter

`refresh-continuity.ts` 校验 refresh 响应中的可选 `id_token`：JWS、`iss`/`aud`/`azp`、`exp`/`nbf`/`iat`，再校验 §12.2 连续性——`sub` 精确相同、`aud` 集合相同、`azp` 连续、`auth_time` 出现时必须等于原值、`nonce` 出现时必须等于原值（缺失可接受）。adapter 每次 refresh 重新验证 discovery；请求只发 `grant_type=refresh_token`、`refresh_token`、`client_id`；响应限 64 KiB，`access_token` 非空、`expires_in` 正整数；`refresh_token` 省略=保留、非空字符串=轮换、其他=拒绝；无 refresh token 或网络失败=`identity-refresh-unavailable`，grant/响应/连续性失败=`identity-refresh-rejected`。

### D3 · IdentitySessionManager 唯一单飞与失效

`now >= expiresAt` 是唯一触发；并发调用共享一个 in-flight promise。成功后 `commitRefresh` 递增 epoch、mint 新 `sessionRef`、调用一次 boundary invalidator（撤销 active context 与 read ledger）、清空 sticky failure。失败时用 `clearIfCurrent` 清会话并记录非秘密 code；若 lease 已失效（登出/新登录），回答 `identity-refresh-superseded` 且不记录 failure。新 id token 解析出不同 identity handle 视为拒绝。无新 id token 时保留原 id token，authority window 取 `now + expires_in`。

## Alternatives considered

- **在 `identitySession()` 内同步刷新**：拒绝，getter 不能变成网络入口，且会放大并发。
- **后台定时预刷新**：拒绝，用户裁定只在过期后的首个请求触发。
- **保留旧 sessionRef、只更新 expiry**：拒绝，旧 context/ledger 会继承到新窗口。
- **无条件要求每次 refresh 返回新 id_token**：拒绝，与 OIDC/Logto 事实冲突。
- **runtime 直接持久化 refresh token**：拒绝，用户裁定纯内存，重启 signed-out。

## Consequences

- 内核与协议可独立验证（`token-vault` 12、`oidc-refresh` 5、`identity-session-manager` 7 用例）。
- **产品行为未改变**：`/Applications/Sage.app` 当前路径仍无自动刷新；消费者接线（projection read / protected effect / bootstrap notice / renderer 重登录入口）未实施，属于下一批。
- `ADR-0164` 的 OS-backed vault 目标仍未进入本批；纯内存是用户裁定的当前取舍。
- 过期会话在接线完成前仍表现为需要重新登录，不会自动恢复。

## 接线第一批（2026-10-17，紧接内核提交）

- `SageAppServiceOptions.identityFreshness`：可选；缺省时保持 pre-A3 行为。
- `createProjectionReadRunner` 在 fixture 分支之后、所有 read admission（含 inactive device aggregate）之前调用 freshness；signed-out 直接返回具名失败：`code = identity-refresh-*`、`stage = 'identity'`、`retryable = false`。
- `ProjectionReadAdmissionStage` 增加 `'identity'`；失败联合增加 identity 变体；`route-skeleton` 的 typed-failure 守卫接受这三个具名码；renderer `READ_DENIALS` 同步，产品面显示 blocked（原因码）而不是通用不可用。
- main 组合：`createIdentitySessionManager({ vault, refresh: adapter.refreshSession, now, invalidate: invalidateActiveMatterContext })`；read-policy ledger 以 `sessionRef` 为键，新 ref 令旧条目不可达并在下次检查时剪除。
- 保护性 effects（commands / protected-effect routes）仍走旧路径，**尚未接 freshness**；这是下一批，不能把本批读作“过期会话在所有入口都被拦截”。

## 接线第二批（2026-10-17）

- `appservice/identity-route-gate.ts`：纯函数 `shouldGateIdentity(pathname)`；只有 `/.sage/login`、`/.sage/logout`、`/.sage/bootstrap`、`/.sage/device-preferences` 豁免。login/logout 用于恢复身份；bootstrap/device-preferences 是本地投影，renderer 轮询它们，绝不能被变成网络刷新循环。
- `main/index.ts` 的 `protocol.handle` 分支在 `handleSageServiceRequest` 之前统一调用 `identitySessions.ensureFresh()`；失败直接返回 `{code: identity-refresh-*, stage:'identity', retryable:false, correlation}`。读路由在 runner 内还会再查一次，manager 单飞使其在已 fresh 时为零网络。
- 覆盖范围：所有 `/.sage/*` 产品命令与读路由（含 protected-effect 家族、SSE）。
- 仍未接线：`/.sage/bootstrap` 的 `lastIdentityFailure` 字段与 renderer 的“重新登录”提示文案；失败时产品目前显示 blocked 原因码。

## 接线第三批（2026-10-17）

- `LocalSystemBootstrapState` 增加 `identityFailure: 'identity-refresh-unavailable' | 'identity-refresh-rejected' | null`；validator 使用 exact keys，值域闭集。
- bootstrap 只读 manager 的本地 sticky failure，**不发网络**；login/logout/bootstrap/device-preferences 仍豁免 freshness gate。
- renderer：`classifyBootstrapState` 解析该字段（未知值整份置为 unavailable）；账号菜单在 signed-out 且 failure 非空时显示“会话自动续期失败，请重新登录。”，登录按钮沿用既有入口。
- 剩余边界：`desktop-experts-window.spec.ts` 与两个 Electron caller-binding 探针在高并发全量下会超过 5s 默认超时；单跑通过，属仪器临界超时，非本批文件。

## Verification

- `pnpm --dir apps/sage-shell typecheck`：exit 0。
- `test/token-vault.spec.ts`：12 passed。
- `test/oidc-refresh.spec.ts`：5 passed（请求字段、rotation、畸形响应、§12.2 连续性与不可达分类）。
- `test/identity-session-manager.spec.ts`：7 passed（单飞、新 ref、无 token 清除、拒绝清除、superseded、身份变化、无新 id_token）。
- `test/identity-freshness-gate.spec.ts`：4 passed（拒绝具名码/空 code 回落、fresh 放行、无 freshness 时行为不变）。
- 读路径回归：`read-policy-allowed-path`、`projection-read-production`、`appservice-route-fixture`、desktop session/page：143 passed。
- `test/identity-route-gate.spec.ts`：3 passed（命令/读路由全部 gated；四个豁免；前缀外不误判）。
- `bootstrap-routes` / `desktop-client`：41 passed（closed DTO 含 `identityFailure: null`；未知值→unavailable）。
- 全量（接线第三批后）：`257 files / 2478 passed / 1 skipped`。
- 全量：`2470 passed | 1 failed | 1 skipped`；唯一失败 `desktop-experts-window.spec.ts`（单跑 5580ms 通过，5s 默认超时，高负载 flake，非本批文件）。
- 未运行：真实 Logto 登录与刷新；Electron 产品路径；打包版重启 signed-out。
