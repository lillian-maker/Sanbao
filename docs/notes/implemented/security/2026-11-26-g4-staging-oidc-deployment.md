---
title: G4 staging 官网 OIDC 部署记录（voc.sagegogo.com）
doc_type: architecture
module: security
topic: g4-staging-oidc-deployment
status: implemented
created: 2026-11-26
updated: 2026-11-26
owner: self
source: human+ai
---

# G4 staging 官网 OIDC 部署记录

- 日期：2026-11-26
- 状态：implemented（staging 可用；生产未切换）
- 决策：[ADR-0541](../../../adr/ADR-0541.md)
- 契约：[账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md)
- 票据：[G4](../../../plans/2026-11-25-account-unification-logto-tickets.md)
- 域名：`voc.sagegogo.com`（`staging.sagegogo.com` 无 A 记录，用户选择 voc）

## Problem

G4 代码与配置需要真实 staging 站点验证：Django OIDC RP、Logto web client 回调、Django session、登出撤销与旧登录开关。主机已有 `sage-preview` 生产栈、Logto staging，但没有官网 staging 栈或 `voc` 证书。

## Decision

在 `81.68.192.59` 建独立 staging 栈 `sage-staging`：

- 应用镜像 `sage-app:staging-voc-20261126`：以生产 `sage-app:6130b066…` 为基础，只叠加当前 `backend`、`manage.py`、`billing-catalog.json` 与 deploy 文件；不重新安装依赖。
- 独立 PostgreSQL 16 容器/卷 `sage_staging`、独立 internal `backend` 网络；应用只发布 `127.0.0.1:8001`。
- 宿主 nginx 终止 `voc.sagegogo.com` TLS（Let's Encrypt，至 2027-02-23），静态站点 `/srv/sage-staging/dist`，`/api/` 与 `/health/` 反代 `127.0.0.1:8001`；`/static/` 来自生产 web 镜像的 admin 静态文件。
- Logto web client `sage-web-staging` 回调改为 `https://voc.sagegogo.com/api/auth/oidc/callback`，post logout `https://voc.sagegogo.com/`。
- `SAGE_AUTH_LEGACY_LOGIN_ENABLED=0`；旧登录入口保留代码，返回 `LEGACY_AUTH_DISABLED`。

## Evidence

- `https://voc.sagegogo.com/` 200；`/pages/auth.html` 200；`/api/auth/session` 返回 `oidc_login=true, legacy_login=false`。
- 真实浏览器：OIDC 登录成功，Django 会话建立；DB `users=1`、`ExternalIdentity=1`、`BillingAccount=1`、`AuditEvent=auth.oidc_registered`。
- 登出：`/api/auth/logout` 返回 `provider_signout=true`；浏览器跳 Logto end session 后回到 `https://voc.sagegogo.com/`；本地 session 无效；再次登录需要重新输入 Logto 凭据。
- 登出后 `AccountSession.revoked=1`；旧登录 `POST /api/auth/password-login` 返回 503 `LEGACY_AUTH_DISABLED`；旧表单隐藏。
- 修复：Logto staging ID token 使用 **ES384**，`oidc_rp` 已支持 RSA/ES256/ES384 JWK 验签。
- 生产：`https://sagegogo.com` 200；`sage-preview` 四个容器仍 healthy；`nginx -t` 通过。
- 备份：`/root/backup/sage-staging-20261125T165522Z.sql.gz`，gzip 校验通过。
- 恢复演练：在独立 `sage_staging_restore` 库导入备份，72 张表、1 用户、1 ExternalIdentity、4 会话、4 审计、69 条迁移；`migrate --check` 退出 0；scratch 已删除；原 staging `/health/ready` 仍 200。
- 未跑：`tests/auth-config-audit.py`（本机 Docker daemon 未运行）；生产切换与 G6 观察窗。

## Alternatives considered

- 使用 `staging.sagegogo.com`：无 DNS A 记录，TLS 与回调无法验证；改用户选择的 `voc.sagegogo.com`。
- 复用 `sage-preview` 栈：会污染生产数据库/配置；否决。
- 只用生产镜像：不含 G4 代码；基于生产镜像叠加当前代码构建 staging 镜像。
- 公网开放 app 端口：否决；只发布回环并由宿主 nginx 终止 TLS。

## Consequences

- staging 官网与 Logto staging 已连通；G4 后端、前端、真实登录/登出与旧入口关闭有证据。
- 新增独立 staging 容器、卷、nginx vhost 与证书；生产栈未改。
- 回滚：`docker compose -f /opt/sage-staging/compose.staging.yaml down`（保留卷）；删除 `/etc/nginx/conf.d/voc.sagegogo.com.conf` 并 reload；把 Logto 回调恢复为上一地址。不得 `down -v`，除非明确放弃 staging 数据。
- 未完成：认证配置审计、生产切换；不得把本记录当作 G6 完成。
