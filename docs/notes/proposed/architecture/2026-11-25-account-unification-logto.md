---
title: ADR-0541 账号统一：自建 Logto 单一 IdP 的决策记录
doc_type: architecture
module: security
topic: account-unification-logto
status: proposed
created: 2026-11-25
updated: 2026-11-25
owner: self
source: human+ai
---

# ADR-0541 账号统一：自建 Logto 单一 IdP 的决策记录

- 日期：2026-11-25
- 状态：proposed（决策已接受，实施未开始）
- 决策记录：[ADR-0541](../../../adr/ADR-0541.md)
- 跨仓契约：[账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md)
- 相关：[ADR-0164](../../../adr/ADR-0164.md)、[ADR-0463](../../../adr/ADR-0463.md)、[ADR-0462](../../../adr/ADR-0462.md)

## Problem

Sage.app 与 sagegogo.com 是两套身份系统：

- App 已实现 Logto OIDC：`apps/sage-shell/src/main/oidc-config.ts` 指向 `https://dk7z03.logto.app/oidc`；`oidc-adapter.ts` 走系统浏览器、PKCE、回环回调；`token-vault.ts` 把 token 留在 main 进程；`identity-registry.ts` 只存在内存。
- 官网 Sage-2.0 使用 Django session 与自建邮箱、手机、Google 登录；`backend/models.py` 有 `BillingAccount`、`Membership`、`LoginIdentity`、`AccountSession`；注册开关默认关闭，认证上线执行单未执行。
- 两侧没有共享 issuer、subject、session 或账号模型。App 没有服务端 `BillingAccount`；官网账号不能登录 App；App 用户不能在官网购买或查看权益。
- 继续双轨会产生重复账号、两套找回流程、按邮箱绑定的账号接管风险，以及每次新增账号能力都要复制一次分裂。

决策需要回答四个问题：

1. 谁是唯一 IdP。
2. 账号与计费数据谁是权威。
3. 官网与 App 各自如何建立会话。
4. 统一到什么程度——是否连带统一组织授权、账单与本地数据。

## Decision

[ADR-0541](../../../adr/ADR-0541.md) 确立：

- 自建 Logto 是唯一 IdP，issuer `https://auth.sagegogo.com/oidc`。官网与 App 共用一个 tenant 与用户池；官网是 confidential Web client，App 是 Native public client + PKCE。
- Django 保留账号与计费数据权威：`BillingAccount`、`Membership`、订单、订阅、Credits、发票不迁移。账号 UUID 用 `BillingAccount.id`。新增 `ExternalIdentity(issuer, subject)` → Django user 的唯一映射。
- 官网改为 OIDC Relying Party：回调校验收 state、nonce、PKCE、ID token，再调用 Django `login()` 建立既有 session。旧登录入口保留开关，观察窗后清退。
- App 保持 Native OIDC；调 Django 使用 `aud=https://api.sagegogo.com` 的 access token；不使用 Django session 或 cookie；renderer 不接触 token。
- 统一身份，不统一授权：Logto organization claim 仍是查找线索；App 继续以本地 `organization-policy.json` 为唯一授权权威；Django `Membership` 只作官网计费与商务成员事实。
- 绑定只认已验证邮箱或手机；唯一匹配才绑定；未验证或多重匹配 fail closed；绑定后 subject 是唯一键；注销、撤销、删除传播到 Logto、Django session 与 `ExternalIdentity`。
- `ExternalIdentity` 只存 `issuer`、`subject`、`user`、`linked_at`；原始 subject 不进入 BusinessMatter、AuthorityEvidence、审计、日志、artifact 或导出。
- 自建 Logto 按生产基线部署：固定 digest、独立数据库与 role、管理台不公开、`SECRET_VAULT_KEK` 与数据库备份同等托管、腾讯云短信官方连接器、SES 邮件、Google 经现有出口代理。
- 迁移分 G0–G7。G7 前保留旧登录入口、`LoginIdentity` 与密码哈希；每阶段必须有真实命令输出与回滚开关。
- 套餐与 Credits、第三方账单与发票、多用户/团队、Organization Policy Provider、本地数据按账号分区，全部另立决策。本 ADR 不改变 ADR-0462 的计费现状。
- 契约只有 [账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md) 一个家；Sage-2.0 只链接，不复述。

## Alternatives considered

- **Logto Cloud**：运维最轻，但数据驻留需要法务确认，且 Cloud 不支持自定义 user ID。否决为默认方案。
- **Django 自建 OIDC Provider**：保留单一代码库，但要补齐 discovery、JWKS、authorize、token、PKCE、refresh rotation、revocation、consent 与会话管理，并承担完整安全评审。ADR-0164 已否决首版自建账号或 Identity Broker。否决。
- **双轨登录 + 按邮箱绑定**：改动最小，但保留两套凭证、两套会话与两套找回流程；按邮箱自动绑定有账号接管风险。否决作为目标态，只允许作为迁移窗回退。
- **把 Logto organization claim 当授权**：会让 IdP 直接授予 App 角色，违反 ADR-0164 的单一 IdP/Policy owner 与 fail-closed 边界。否决。
- **继续现状**：账号与权益永远对不上；每新增一个账号类能力都复制分裂。否决。

## Consequences

- 正面：官网与 App 得到同一个登录、同一个 subject、同一个账号 UUID；官网认证代码缩减；App 只需改 issuer、resource 与登出撤销；身份、授权、计费三层边界被契约固定。
- 负面/边界：新增 Logto 服务、数据库、密钥与备份面；登录成为新的单点；旧账号迁移有一次性成本；两仓必须同步变更；G7 前旧认证代码不能删除。
- 安全：绑定只认已验证标识，歧义 fail closed；token 不进 renderer；注销、撤销、删除三处传播；原始 subject 不进入长期事实与审计。
- 未解决：组织授权、套餐与权益、多用户/团队、本地数据按账号分区。它们各自需要 ADR。
- 实施状态：本 Note 与 ADR 只确立决策与契约。代码未改，Logto 未部署，官网与 App 尚未切换到新 issuer。未实现前不得声称账号已统一。

## 证据边界

- 已核对：当前 App 的 OIDC issuer、Native client、PKCE、main 内存 vault、本地 `organization-policy.json`；官网 Django 账号模型、session 登录、注册开关默认关闭；Logto 官方文档中的自建 Docker/PostgreSQL、API resource JWT、PBKDF2 Legacy 导入、自定义 user ID 仅自建、腾讯云 SMS connector。
- 未运行：Logto 自建实例、PBKDF2 导入、腾讯短信/SES/Google 连接器、官网 OIDC 回调、App 新 issuer 联调、账号注销与撤销端到端。
- 上述未运行项必须在 staging 用真实数据验证后，才能进入生产切换。未跑就写「未运行」。
