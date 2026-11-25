---
title: G5 App OIDC 配置化、API audience 与登出撤销
doc_type: architecture
module: security
topic: app-oidc-audience-logout-g5
status: implemented
created: 2026-11-25
updated: 2026-11-26
owner: self
source: human+ai
---

# G5 App OIDC 配置化、API audience 与登出撤销

- 日期：2026-11-25
- 状态：implemented（代码、单测与 staging 实机；打包 env 注入留 G6）
- 决策：[ADR-0541](../../../adr/ADR-0541.md)
- 契约：[账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md)
- 票据：[G5](../../../plans/2026-11-25-account-unification-logto-tickets.md)

## Problem

App 的 OIDC 配置硬编码在开发 tenant；access token 未校验；登出只清本地会话，未撤销 refresh token；`oidc-runtime.ts` 与 `app-service.ts` 不在原 G5 allowed files 内。Finder 启动的打包 app 没有 shell env，配置注入通道未定。

## Decision

- `oidc-config.ts` 只从 `SAGE_OIDC_*` 解析配置；打包与未打包都不回退到开发 client；缺失或非法值返回具名 missing，登录返回 `login-unconfigured`。
- 授权请求携带 `resource=<API resource>` 与 `prompt=consent`；授权码与 refresh grant 同样携带 resource。
- access token 必须通过 JWS 验签，并校验 `iss`、`aud=resource`、`sub` 与 ID token / 原会话一致、`exp` 未过期；失败不签入 vault。
- 登出先 best-effort POST revocation（5 秒超时），无论撤销成功、失败或超时都清本地会话并返回 signed-out。
- refresh token 继续只存 main 内存；重启即 signed-out。若要求重启后保持登录，按 ADR-0164 另立 OS-backed vault 票据。
- 打包 env 注入通道留给 G6：G5 只交付 fail-closed 解析与显式 env；不在本票硬编码生产值。

## Alternatives considered

- 保留开发 tenant 作为 fallback：会让未配置的打包 app 连到测试 client，否决。
- 不校验 access token：无法满足 aud=resource，否决。
- 登出只清本地：refresh token 仍可换取新 token，否决。
- 把 token 持久化到磁盘：超出 G5，需 ADR-0164。
- 在 renderer 读写 token：违反 ADR-0541 D4，否决。

## Consequences

- 单测：`node scripts/test.mjs run` 372 文件、3987 通过、1 skipped；`pnpm run typecheck` 通过；Sage 门禁 61/61。首次并发全量运行时曾出现 1 个瞬时失败，复跑与门禁重跑均绿。
- 新增 `oidc-config.ts`、`oidc-revocation.spec.ts`、`oidc-config.spec.ts`；更新 adapter、runtime、index、app-service、登录 fixture 与相关 spec。
- staging 实机（2026-11-26，`voc` 同租户）：
  - Electron dev 真窗以 `SAGE_OIDC_*` 启动；系统浏览器完成 Logto 登录，App 显示“登录成功”“已登录”。
  - App 退出登录显示“已退出登录”；Logto `POST /oidc/token/revocation` 返回 200。
  - 适配器探针：登录 `ok`；access token `aud=https://api.staging.sagegogo.com`、`iss=https://auth.staging.sagegogo.com/oidc`、`sub` 存在；refresh token 存在；refresh `ok` 且 rotation；撤销 `ok`。
- 未运行：打包 app 的 env 注入；生产 issuer/client；生产切换。不得当作 G6 已就绪。
