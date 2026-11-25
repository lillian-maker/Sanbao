---
title: G1 Logto staging 部署记录（生产主机混部，用户已接受风险）
doc_type: architecture
module: security
topic: logto-staging-g1
status: implemented
created: 2026-11-25
updated: 2026-11-25
owner: self
source: human+ai
---

# G1 Logto staging 部署记录

- 日期：2026-11-25
- 状态：implemented（staging 实例可用；G3/G4/G5 未开始）
- 决策：[ADR-0541](../../../adr/ADR-0541.md)
- 契约：[账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md)
- 票据：[G1](../../../plans/2026-11-25-account-unification-logto-tickets.md)
- 风险例外：用户明确接受把 staging 放在生产主机 `81.68.192.59`。这不是推荐拓扑；生产隔离仍由独立 Docker stack、独立库、独立卷与回环端口维持。

## Problem

G1 需要一台可用的自建 Logto staging：独立数据库、公网 TLS、Web/Desktop client、API resource、管理台不公开，并给 G3 连接器与 G4/G5 接线提供 issuer。

原计划使用独立 staging CVM。用户 2026-11-25 明确选择把 `auth.staging.sagegogo.com` 指到生产主机，并接受混部风险。生产站与 staging 必须保持运行面隔离。

## Decision

在 `81.68.192.59` 部署独立 stack `sage-logto-staging`：

- Logto `1.46.0`，镜像 `svhd/logto@sha256:d5e208ce705cbcf7c79ddba421216eb65413d0b0531aa658fb22a4ba659be983`。该 digest 与 GHCR `logto-io/logto:1.46.0` 相同；GHCR 直连拉取停滞，改用 Docker Hub 镜像，内容摘要一致。
- 独立 PostgreSQL 16 容器与卷；`logto_backend` internal 网络；`logto_edge` 仅绑定 `127.0.0.1`。
- 核心端口 `127.0.0.1:3101`，管理台 `127.0.0.1:3102`；不对公网发布。
- 宿主 nginx 新增 `auth.staging.sagegogo.com` vhost；HTTP 301；HTTPS 终止后反代 `127.0.0.1:3101`。管理台无公网 vhost。
- Let's Encrypt 证书 `auth.staging.sagegogo.com`，有效期至 2027-02-23；certbot webroot 续期。
- 配置与 secret 只存在仓外：`/opt/sage-logto-staging/compose.logto.yaml`、`/etc/sage/logto/staging-logto.env`（0400）、`/etc/sage/logto/secrets/logto_db_pass`（0400，999:999）。

创建的 OIDC 对象：

| 对象 | 值 |
| --- | --- |
| Issuer | `https://auth.staging.sagegogo.com/oidc` |
| Web client | `sage-web-staging`，`qm3ykssujwpv0jvt14abv`，Traditional Web |
| Web redirect | `https://voc.sagegogo.com/api/auth/oidc/callback`（staging 官网，2026-11-26 部署） |
| Desktop client | `sage-desktop-staging`，`h3z9wxgeo56lpp5wz389l`，Native + PKCE |
| Desktop redirect | `http://127.0.0.1:3000/callback` |
| API resource | `https://api.staging.sagegogo.com` |
| 管理账号 | `sage_admin`（管理台） |
| 测试用户 | `sage_test`（default tenant） |

## Evidence

- discovery：`issuer=https://auth.staging.sagegogo.com/oidc`；JWKS 1 个 key。
- 登录页：`302` 到 unknown-session；HTTP 入口 `301`；HTTPS 证书 SAN 只含 `auth.staging.sagegogo.com`。
- OIDC 授权码 + PKCE：`sage_test` 登录成功；token endpoint `200`；access token `aud=https://api.staging.sagegogo.com`、`iss` 正确。
- Refresh：只带 `offline_access` 不签发 refresh token；加 `prompt=consent` 后签发。refresh grant 返回新 access token 与新 refresh token（rotation 生效）。
- Web client secret：用无效 code 调 token endpoint，返回 `invalid_grant`（说明 client 认证通过；secret 有效）。
- 管理台：仅 `127.0.0.1:3102`，SSH 隧道可登录；公网 `3101/3102` 连接被拒绝。
- 备份：`pg_dump` 37 KB；恢复到 scratch 库成功，public schema 79 张表；scratch 库已删除。KEK 与 env 已复制到 `/root/backup`（0400）。
- 生产：`https://sagegogo.com` `200`；`sage-preview` 四个容器仍 healthy；`nginx -t` 通过；独立 stack 两个容器 healthy。

凭据与证据位置（不记录值）：

- staging 主机：`/etc/sage/logto/staging-logto.env`、`/etc/sage/logto/secrets/logto_db_pass`、`/root/backup/logto-staging-*`、`/etc/nginx/conf.d/auth.staging.sagegogo.com.conf`。
- 本机：`~/.sage/staging-logto-admin.txt`、`~/.sage/staging-logto-test-user.txt`、`~/.sage/staging-logto-web-client.txt`，均为 0600。
- SSH 密钥副本：`~/.ssh/sage_prod_staging_key`，0600。

## Alternatives considered

- 独立 staging CVM：隔离最好；用户选择复用生产主机并接受风险。
- GHCR 直连：能返回 401，但镜像拉取长时间停在 0B；改用 Docker Hub 同名版本，digest 与 GHCR 相同。
- Logto Cloud：数据驻留与自定义 user ID 不满足要求，ADR-0541 已否决。
- 管理台公网白名单：仍增加暴露面；当前只用 SSH 隧道。

## Consequences

- G1 完成：实例、数据库、TLS、client、API resource、登录/刷新、管理台、备份恢复均有真实输出。
- 生产主机多了一个独立 stack 与 nginx vhost；生产站与容器仍 healthy。该混部风险由用户明确接受。
- G3 仍未接通：短信、SES、Google 连接器未配置；G4 官网回调、G5 App issuer/audience 未接线。
- App 授权请求必须带 `prompt=consent` 才能获得 refresh token；只带 `offline_access` 不签发。此项已写入契约与 G5 票据。
- 测试用户、管理员与 web client secret 仅存本机 0600 文件与 staging 主机 0400 文件；未进入仓库、聊天或日志。
- 证书由 certbot 自动续期；需监控续期与 staging 主机磁盘/日志。
- 未运行：G3 真实短信/邮件/Google；G4 官网回调；G5 App 联调；生产切换。不得把本记录当作账号统一完成。
