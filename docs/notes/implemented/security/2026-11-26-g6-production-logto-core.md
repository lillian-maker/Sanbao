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
- v2 部署后生产站 `https://sagegogo.com` 200；`sage-preview` app/web/egress 均为 `g6-candidate-20261126-v2`；`/api/auth/session` 返回 `legacy_login=true, oidc_login=true`；`payments.py`/`wechat.py`/`billing_rules.py` 哈希与 6130 一致。
- 生产 OIDC：auth 页点击“使用 Sage 账号登录”进入 `https://auth.sagegogo.com/sign-in`（生产 web client）；首次失败因生产 egress 白名单缺 `auth.sagegogo.com`，加入并重建 egress 后通过。
- 生产 OIDC 真实登录已通过：管理 API 创建测试用户 `g6_smoke`；首次登录创建 Django user 1、`ExternalIdentity=1`、`AuditEvent=auth.oidc_registered`；登出 `provider_signout=true` 后二次登录仍映射 user 1，审计新增 `auth.oidc_verified`，会话 2、撤销 2。测试用户仅用于 G6 冒烟，凭据在本机 0600。`oidc_registration=false`（条款未发布）；观察窗与书面切换批准未定。
- 冒烟后生产 Logto DB 备份 `/root/backup/sage-logto-prod-smoke-20261126T035215Z.sql.gz`（32 KB，0400，gzip 通过）；生产站 `https://sagegogo.com` 200；`sage-preview` app/web/egress 均为 v2 healthy。
- 生产切换前备份 `/root/backup/sage-preview-g6-20261126T025951Z.sql.gz`，gzip 通过；旧镜像 `sage-app:6130…`、`sage-web:6130…` 保留可回滚。
- 生产 compose 已写入 OIDC 配置与 `auth_credentials` secret；`legacy=1`、`OIDC=1`。修改前 compose 已备份 `/root/backup/sage-preview-compose-oidc-pre-20261126T034401Z.yaml`。
- v2 部署前备份 `/root/backup/sage-preview-v2-pre-20261126T033335Z.sql.gz`；v2 部署后备份 `/root/backup/sage-preview-v2-post-20261126T033440Z.sql.gz`，gzip 通过。
- 生产 Django：冒烟前 0 用户、0 LoginIdentity、0 会话；冒烟后 1 个测试用户 `g6_smoke`，无存量迁移。
- staging 回滚演练：`SAGE_AUTH_LEGACY_LOGIN_ENABLED=1` 后 `legacy_login=true`，旧入口不再 503；恢复 0 后 `legacy_login=false`，`oidc_login=true`。
- **2026-11-26 部署事故与回滚**：v1 候选曾部署到 `sage-preview`，随后发现它用当前分支 backend 覆盖 `6130`，`git diff 6130..HEAD -- backend` 含大量删除（alipay/wechat/billing 等）。已立即回滚到 `6130b066…`，恢复生产 compose 基线；生产站 200，容器 healthy，0 用户未受影响。迁移 `0016_external_identity` 已应用，旧镜像不使用该表。v1 镜像已删除；v2 从 6130 + G2/G4 重建并通过文件哈希与 154 项后端测试。
- App 打包配置注入已落：`Resources/oidc-config.json` 由 `packaging-sage/scripts/write-oidc-config.mjs` 在 assemble 时写入；运行时 `app.isPackaged` 只读该文件并 fail closed。
- App 代码：全量单测 372 文件、3989 passed、1 skipped；`pnpm run typecheck` 通过。
- 候选 `packaging-sage/staging/Sage.app` 已在未设置 `SAGE_OIDC_*` 的情况下启动，登录打开 `https://auth.sagegogo.com/sign-in`，使用生产 desktop client。
- 候选已用本机 Developer ID 证书签名（SHA-256 `9de5a8e6…5d62e9`），生成 `packaging-sage/release/Sage-0.2.2-internal-arm64.dmg`（599 MB）；`accept-dmg` 返回 `sage.packaged-acceptance.v1 passed=true`。未 promote、未发布。

## Alternatives considered

- 复用 staging Logto：生产/ staging 数据与密钥混用，否决。
- Logto Cloud：数据驻留与自定义 subject 不满足 ADR-0541，否决。
- 立即切官网/App：无书面切换批准、无生产网站新镜像/App 包、观察窗未定，否决。

## Consequences

- 生产 Logto 核心与邮件 connector 已就绪；生产官网已部署 v2 候选（6130 backend + G2/G4），OIDC 开启、legacy=1；App 未安装；SMS connector 未配（2026-11-26 时点状态）。
- 未完成（2026-11-26 时点状态）：生产 OIDC 真实用户登录/观察窗/书面切换批准、短信 connector、G3-SMS（生产电话登录当前关闭）、App 发布/安装、生产镜像回滚演练。
- **2026-12-06 现场核实更新（只读，[MCP-PROD-09](../../../plans/2026-12-06-mcp-connector-prod-readiness-tickets.md#mcp-prod-09--登录链收口与手机策略核实)）**：生产已部署短信通道（见 [0.2.3 发布与官网修复复盘](../process/2026-12-05-release-and-site-retrospective.md)）；只读查询 `https://auth.sagegogo.com/api/.well-known/sign-in-exp` 证实 `signIn.methods` 包含 `phone`（验证码），`signUp.secondaryIdentifiers` 为 `[{"identifier":"phone","verify":true}]`。此前观测到的「绑定手机」强制步骤源于 Logto 生产 Sign-in Experience（未绑手机账号被要求补绑），并非官网 account center；已完成绑定或有效会话的账号（如 2026-12-06 `/Applications/Sage.app` `0.2.4` 登录）跳过该步。按用户裁决保持生产 Logto 现状不改；本条仅更正 SMS/手机状态事实，G6 观察窗与书面切换总结仍待单独收口。
- 回滚：`docker compose -f /opt/sage-logto-prod/compose.logto.prod.yaml down`（保留卷）；删除 `/etc/nginx/conf.d/auth.sagegogo.com.conf` 并 reload；不得 `down -v`。
