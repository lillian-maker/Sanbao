---
title: G6 生产 Logto 核心部署（未切流量）
doc_type: architecture
module: security
topic: g6-production-logto-core
status: implemented
created: 2026-11-26
updated: 2026-11-26
owner: self
source: human+ai
---

# G6 生产 Logto 核心部署

- 日期：2026-11-26
- 状态：implemented（生产 Logto 核心可用；官网/App 未切换）
- 决策：[ADR-0541](../../../adr/ADR-0541.md)
- 契约：[账号与身份契约](../../../specs/2026-11-25-account-identity-contract.md)
- 票据：[G6](../../../plans/2026-11-25-account-unification-logto-tickets.md)

## Problem

G6 需要生产 issuer `https://auth.sagegogo.com/oidc`。此前 DNS 无记录、生产 Logto 未部署；生产 Django 当前 0 用户，生产站仍运行旧镜像，未含 G4/G5。

## Decision

在 `81.68.192.59` 部署独立生产 Logto 栈 `sage-logto-production`：

- 独立 PostgreSQL 16 容器/卷/网络；镜像固定 `svhd/logto@sha256:d5e208…`。
- 公网只经宿主 nginx `auth.sagegogo.com` 443；核心 `127.0.0.1:3201`，管理台 `127.0.0.1:3202`。
- 公网 vhost 显式 `return 404` 阻断 `/console`；管理台只经 SSH 隧道。
- OIDC：`sage-web`（Traditional，redirect `https://sagegogo.com/api/auth/oidc/callback`，post logout `https://sagegogo.com/`）、`sage-desktop`（Native，redirect `http://127.0.0.1:3000/callback`）、API resource `https://api.sagegogo.com`。
- 管理员、生产 web client secret、desktop client ID 只存本机 0600 文件；DB/KEK 备份在主机 `/root/backup` 0400。
- 本批不改生产 compose、生产网站登录、App 登录或 DNS 之外的流量；不切流量。

## Evidence

- DNS `auth.sagegogo.com` → `81.68.192.59`；Let's Encrypt 证书有效期至 2027-02-24。
- discovery `issuer=https://auth.sagegogo.com/oidc`。
- `https://auth.sagegogo.com/console` 与 `https://auth.staging.sagegogo.com/console` 均 404；3201/3202 仅监听 `127.0.0.1`。
- `sage-web`/`sage-desktop` redirect 与 API resource 已核对。
- 生产 SMTP connector `simple-mail-transfer-protocol`（`sage-production`）：SES SMTP，`auth.pass` 已保存；配置测试 204；邮箱验证码接口 200，页面显示已发送至 `noreply@notify.sagegogo.com`；登录方式已启用 email code + username/password。
- 生产 DB 备份 `/root/backup/sage-logto-prod-20261126T020230Z.sql.gz`（含 connector/sign-in 配置），gzip 校验通过；env/KEK 同目录 0400。
- 生产站 `https://sagegogo.com` 200；staging `auth.staging` discovery 正常。
- 生产 Django：0 用户、0 LoginIdentity、0 会话；无存量迁移。

## Alternatives considered

- 复用 staging Logto：生产/ staging 数据与密钥混用，否决。
- Logto Cloud：数据驻留与自定义 subject 不满足 ADR-0541，否决。
- 立即切官网/App：无书面切换批准、无生产网站新镜像/App 包、观察窗未定，否决。

## Consequences

- 生产 Logto 核心与邮件 connector 已就绪；尚未接入生产官网/App；SMS connector 未配。
- 未完成：短信 connector、G3-SMS（生产电话登录当前关闭）、G4 生产镜像部署、G5 打包 App env 注入、观察窗与书面切换批准。
- 回滚：`docker compose -f /opt/sage-logto-prod/compose.logto.prod.yaml down`（保留卷）；删除 `/etc/nginx/conf.d/auth.sagegogo.com.conf` 并 reload；不得 `down -v`。
