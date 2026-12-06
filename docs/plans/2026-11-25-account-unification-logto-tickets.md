---
title: 账号统一 G1–G7 实施票据（自建 Logto）
doc_type: workflow
module: security
topic: account-unification-logto-tickets
status: draft
created: 2026-11-25
updated: 2026-11-25
owner: self
source: human+ai
---

# 账号统一 G1–G7 实施票据（自建 Logto）

- 日期：2026-11-25
- 状态：`draft`。G0 已完成；G1–G7 未开始。
- 决策：[ADR-0541](../adr/ADR-0541.md)
- 跨仓契约：[账号与身份契约](../specs/2026-11-25-account-identity-contract.md)
- 决策记录：[ADR-0541 Note](../notes/proposed/architecture/2026-11-25-account-unification-logto.md)
- 执行仓：Sage 产品仓（本仓）与 Sage-2.0 官网/账号后端仓
- G0 证据：提交 `711b2086`（ADR、Note、契约、索引、账本）；提交前 `pnpm run gate` 61/61。

## 0. 执行规则

1. **契约是唯一规范面。** 本票据只安排实施，不重述契约。Issuer、client、redirect、audience、绑定规则、授权边界或删除传播发生变化，先修订 ADR-0541 或新增 ADR。
2. **一个共享文件只有一个 writer。** 跨票据触碰同一文件时串行。开工前核对 `git status`、diff、owner 与在途变更。
3. **每票必须给 Red 与 Green。** Red 是可复现的失败证据；Green 是真实命令输出、退出码与日期。未跑写「未运行」。
4. **凭证不落仓库、日志、模型上下文或工单。** Logto 管理凭据、`SECRET_VAULT_KEK`、数据库口令、SMS/SES/Google secret 只经 Docker secrets 或仓外 env 文件。
5. **staging 不用生产数据。** G6 前只允许测试账号与脱敏样本。生产用户导入单独在 G6 执行。
6. **失败即拒绝。** IdP、JWKS、连接器、Django 映射、账号状态任一不可用，登录与受保护 API fail closed。不得用 fixture、假 provider、缓存 assertion 或本地试用身份冒充。
7. **旧认证保留到 G7。** G7 前不得删除旧登录入口、`LoginIdentity` 或密码哈希。
8. **不改计费与组织授权。** 套餐、Credits、发票、多用户、Organization Policy Provider 不在本票据射程。App 仍以本地 `organization-policy.json` 为唯一授权权威。
9. **门禁。** Sage 仓提交前 `pnpm run gate`，推送前 `gate:full`。Sage-2.0 仓按自身测试与审计约定执行；不把 Sage gate 结果当该仓证据。跨仓契约检查在 G4/G5 落地前为人工核对。
10. **证据脱敏。** 截图、日志与命令输出不得含 token、cookie、验证码、手机号、邮箱、密钥或完整 claims。

## 1. 串行锁点与依赖

| 锁点 | 内容 | 约束 |
| --- | --- | --- |
| L1 | Logto 实例、issuer、client、API resource | G1 独占；G2–G5 只读 |
| L2 | Django 身份 schema、迁移、绑定服务 | G2 独占；G4 只消费 |
| L3 | 官网登录路由与会话 | G4 独占 |
| L4 | App OIDC 配置、token vault、登出撤销 | G5 独占 |
| L5 | 生产部署、DNS/TLS、数据导入 | G6 独占；G7 只清退 |

```text
G0 ─> G1 ─┬─> G2 ─> G4 ─┐
          ├─> G3 ──────┤
          └─> G5 ──────┤
                       ▼
                      G6 ─> G7
```

## 2. 票据总表

| ID | 阶段 | 仓 | 依赖 | 优先级 | 状态 |
| --- | --- | --- | --- | --- | --- |
| G1 | 自建 Logto staging 与 OIDC 客户端 | Sage-2.0 | G0 | P0 | completed（2026-11-25） |
| G2 | `ExternalIdentity`、账号绑定与旧用户导入 | Sage-2.0 | G1 | P0 | completed（2026-11-25） |
| G3 | 腾讯短信、SES 邮件、Google 登录连接器 | Sage-2.0 | G1 | P0 | completed（2026-11-25：SES 邮件已验收；SMS 拆分至 G3-SMS；Google 按用户决定不启用） |
| G3-SMS | 腾讯云短信连接器与四类模板 | Sage-2.0 | G1 | P1 | pending（blocked：SMS 凭据、模板与测试手机号） |
| G4 | 官网 OIDC RP 与旧登录回退开关 | Sage-2.0 | G2、G3 | P0 | completed（2026-11-26：voc staging 真实登录/登出；旧入口关闭） |
| G5 | App 新 issuer、API audience、登出撤销 | Sage | G1、G2 | P0 | completed（2026-11-26：staging 实机登录/刷新/撤销；打包 env 留 G6） |
| G6 | 生产切换、数据迁移、观察窗与回滚 | 两仓 + 运维 | G3-SMS、G4、G5 | P0 | in_progress（2026-11-26：生产 Logto/邮件 connector；v2 官网 + OIDC 已开，legacy 保留） |
| G7 | 旧认证清退、哈希清除与合规收尾 | Sage-2.0 + Sage | G6 + 观察窗 | P1 | pending |

## 3. G0 · 决策与契约（已完成）

- **证据**：`711b2086`。ADR-0541、Note、契约、ADR 索引、`decisions.json`、`docs/README.md`、`AGENTS.md` 已提交。
- **门禁**：提交前 `pnpm run gate` 61/61。
- **未做**：代码、Logto、连接器、OIDC 回调、App 联调均未开始。

## 4. G1 · 自建 Logto staging 与 OIDC 客户端

**Repo**：Sage-2.0。**依赖**：G0。**状态**：completed（2026-11-25；部署记录见 [G1 Note](../notes/implemented/security/2026-11-25-logto-staging-g1.md)）。

部署主机：生产主机 `81.68.192.59` 混部，用户已明确接受风险；独立 stack、独立库、独立卷与回环端口。

staging issuer 是测试环境值（`https://auth.staging.sagegogo.com/oidc`），不是生产契约 issuer；生产 issuer 固定 `https://auth.sagegogo.com/oidc`。

**Allowed files**：

- `drafts/restricted-deploy/compose.logto.yaml`（独立 staging stack）
- `drafts/restricted-deploy/logto-staging-nginx.conf`（宿主 nginx vhost 片段）
- `drafts/restricted-deploy/staging-logto.env.example`（env 模板，不含 secret）
- `drafts/restricted-deploy/logto-staging-runbook.md`（操作单）
- `drafts/restricted-deploy/README.md`（文件集与入口）
- staging 证据目录（仓外或 `tmp/`）

**目标**：在 staging 起一个自建 Logto，issuer 固定 `https://auth.staging.sagegogo.com/oidc`；管理台不公开；客户端与 API resource 可被官网与 App 使用。

**实施步骤**：

1. 新建 `compose.logto.yaml`：固定 Logto 镜像 digest；独立 PostgreSQL 16 容器与卷；`logto_backend` internal 与 `logto_edge` 仅回环发布；不复用生产 `backend`/`frontend`/`edge`；资源上限与日志轮转。
2. 配置 `ENDPOINT`、`ADMIN_ENDPOINT`、`TRUST_PROXY_HEADER=1`、`DB_URL`、`SECRET_VAULT_KEK`、`NODE_ENV=production`。密钥只经 Docker secrets 或仓外 env。
3. 执行 `logto db seed`（离线环境按 Logto CLI 关闭 HIBP 检查）；备份数据库与 KEK。
4. nginx 增加 `auth.staging.sagegogo.com`；管理台只经 SSH 隧道访问，不发布公网 vhost。
5. 创建 client：`sage-web-staging`（Traditional Web, confidential）、`sage-desktop-staging`（Native, public + PKCE）；创建 API resource `https://api.staging.sagegogo.com`。
6. 验证 discovery、JWKS、登录页、回调、登出端点；记录 issuer、client ID、redirect、scope。

**Red**：

- 管理台可从公网访问。
- 镜像使用 `latest` 或未固定 digest。
- `SECRET_VAULT_KEK` 缺失、写入仓库或日志。
- Logto 使用 `sage_preview` 数据库或共享 role。
- discovery 的 issuer 与配置不一致。
- TLS 证书不覆盖 staging 域名。

**Green**：

- `curl` discovery 返回精确 issuer；JWKS 可取。
- 登录页可打开；测试用户可完成一次登录。
- 管理台只在回环/SSH 隧道可达。
- 数据库与 KEK 备份成功，恢复演练成功。
- `docker compose config` 无语法错误；资源与网络符合基线。

**证据**：discovery/JWKS 输出、登录截图、`docker compose config`、备份与恢复日志（脱敏）。

**回滚**：销毁 staging 栈；不改生产 compose 与 DNS。

**停止条件**：需要改生产主机、公开管理台、或把 secret 写入仓库。

## 5. G2 · `ExternalIdentity`、账号绑定与旧用户导入

**Repo**：Sage-2.0。**依赖**：G1。**状态**：completed（2026-11-25）。

证据：G2 新增 21 项测试（绑定 12、导入 9）；相关既有 authentication/google/deletion 132 项、account/invitation/auth-readiness/security 121 项通过；`makemigrations --check` 无变化。导入命令默认 dry-run，实际导入留 G6。

**Allowed files**：

- `backend/models.py`、`backend/migrations/*`
- `backend/identity_link.py`（新增；绑定、查找、删除传播）
- `backend/account.py`（个人账号供给与注销传播）
- `backend/management/commands/import_logto_users.py`（新增）
- `backend/*tests.py`（绑定、导入、删除）

**目标**：实现契约第 3 与第 6 节。一个 `(issuer, subject)` 只映射一个 Django user；绑定只认已验证标识；旧 Django 用户可用原password登录 Logto。

**实施步骤**：

1. 新增 `ExternalIdentity(issuer, subject, user, linked_at)`；唯一约束 `(issuer, subject)`；索引 `user`；迁移可回滚。
2. 新增绑定服务：
   - 先按 `(issuer, subject)` 查。
   - 未命中时只允许已验证邮箱/手机匹配；唯一匹配才绑定；多重匹配/未验证/已删除 fail closed。
   - 无匹配创建 Django user 与个人 `BillingAccount`。
   - 绑定后不再按邮箱重绑。
3. 条款同意：新增记录（模型或现有 profile 字段），保存版本、时间与来源；正文仍指向官网法律页。
4. 导入命令：读取 Django 用户与 `LoginIdentity`；用 Django user UUID 作为 Logto 自定义 user ID；PBKDF2 哈希转 Logto `Legacy` 格式（base64 → hex，salt/iterations/keylen/digest 对齐）；逐条限速；输出成功/失败/跳过计数。
5. 删除传播：注销账号时删除 Logto user、`ExternalIdentity`、Django session；计费数据按法务保留规则处理。
6. 测试：新用户、存量用户、歧义用户、未验证邮箱、错误password、重复 subject、注销、迁移往返。

**Red**：

- 未验证邮箱可绑定。
- 多重匹配自动选一个。
- 同一 subject 绑定两个 user。
- 绑定后按邮箱重新绑定。
- 用户没有个人 `BillingAccount`。
- 原始 subject 进入审计、日志或 artifact。
- 密码哈希或明文进入日志。

**Green**：

- 四种登录路径有测试。
- 测试用户用原密码登录成功；错误密码被拒。
- 迁移 forward/backward 通过。
- 删除传播后无孤儿映射。
- 日志只含计数与脱敏 ID。

**证据**：Django 测试输出、迁移往返、测试用户登录截图、导入计数、脱敏日志。

**回滚**：回滚迁移；保留旧 `LoginIdentity` 与密码哈希；不导入生产数据。

**停止条件**：需要导入生产用户、删除旧哈希、或改计费模型。

## 6. G3 · 腾讯短信、SES 邮件、Google 登录连接器

**Repo**：Sage-2.0。**依赖**：G1。**状态**：completed（2026-11-25：SES 邮件已验收；SMS 拆分至 G3-SMS；Google 按用户决定不启用。操作单在 Sage-2.0 `drafts/restricted-deploy/logto-staging-connectors.md`）。

已完成证据：

- SMTP 连接器：`smtp.qcloudmail.com:465`、secure、user/from 均为 `noreply@notify.sagegogo.com`；`connectors.config.auth.pass` 已落库。
- 登录方式：`email` + verification code 首位，保留 `username` + password。
- 真实登录触发：`POST /api/experience/verification/verification-code` 200，433ms；页面显示验证码已发送至 `noreply@notify.sagegogo.com`；无 SMTP 错误日志。
- 未证明：该邮箱收件箱可见性；SMS 任一路径；Google。

**Allowed files**：

- Logto 管理台配置（不在仓库）
- `drafts/restricted-deploy/compose.logto.yaml`（连接器 env 注入）
- `drafts/restricted-deploy/README.md`（操作与审批记录）
- `drafts/restricted-deploy/logto-staging-connectors.md`（G3 连接器操作单）
- 测试账号与脱敏证据

**目标**：邮件登录在 staging 真实可用；SMS 在 G3-SMS 完成前保持关闭；Google 按用户决定不启用。

**实施步骤**：

1. SES SMTP：已配置并通过真实登录验证码发送。
2. Google：用户决定无中转不启用；不创建 connector，不改生产 egress。
3. CAPTCHA/Passkey：先用 Logto 自带限流与验证码；腾讯验证码与 Passkey 不在本票门槛，另立记录。
4. 关闭所有未验证连接器；生产凭据不进入 staging。

**Red**：

- Google 直连失败但未告警。
- 连接器 secret 出现在仓库、日志或截图。
- 邮件错误正文含验证码。

**Green**：

- 邮件完成一次真实发送。
- 未配置连接器返回具名不可用，不静默降级。
- 发送失败有告警与限流。
- 日志脱敏。

**证据**：脱敏送达日志、登录截图、失败路径输出。

**回滚**：关闭 connector；邮件回退到 staging 测试通道；不影响 G1。

**停止条件**：生产短信模板未审批、需要绕过出口代理、或把 secret 写入仓库。

## 6a. G3-SMS · 腾讯云短信连接器（2026-12-06 现场核实已生效）

**Repo**：Sage-2.0。**依赖**：G1。**状态**：2026-12-06 现场只读复核生产已配置并生效（历史 staging 阻塞口径见下方 2026-11-26 记录；生产配置保持现状，后续任何调整需另立授权）。

**2026-12-06 生产只读核实与策略收口（MCP-PROD-09）**：

- `curl -sS https://auth.sagegogo.com/api/.well-known/sign-in-exp` 实测确认生产 Logto Sign-in Experience 已启用 `phone`（`verificationCode: true, isPasswordPrimary: true`）、`email`（`verificationCode: true`）、`username`（`password: true`），`forgotPassword` 启用 `phone: true`，且 `signUp.secondaryIdentifiers` 包含 `[{"identifier": "phone", "verify": true}]`。
- 与 [0.2.3 发布与官网修复复盘](../notes/implemented/process/2026-12-05-release-and-site-retrospective.md) 对账一致：生产已运行 `sage-sms-webhook` 与腾讯短信（`SDKAppID 1401210115`，模板 `2795596/7/8/9`），消除了 2026-11-26 文档中“SMS connector 未配 / 生产电话登录当前关闭”的过期冲突描述。
- **「绑定手机」强制步骤来源**：该步骤来自 **Logto 生产 Sign-in Experience**（`signUp.secondaryIdentifiers: phone, verify: true`），并非官网 account center。未绑定已验证手机号的账号在 OIDC 授权流中会被 Logto 强制要求补绑；已完成绑定的账号或有效会话则直接完成授权回调（`0.2.4` 打包实机 2026-12-06 登录直接进入 `http://127.0.0.1:3000/callback`）。
- **生效策略决定**：按用户 2026-12-06 裁决，保持生产 Logto 现状不改；若后续需要关闭或放宽手机强绑定策略，须另行单独授权与变更。

**待办原因（2026-11-26 历史记录）**：G3 已关闭邮件路径；短信不影响 G4/G5 开工，但 G6 生产切换前必须完成，或明确关闭手机登录。

**Allowed files**：

- Logto 管理台配置（不在仓库）
- 主机 `/etc/sage/logto/connectors.env`（0400）
- `drafts/restricted-deploy/logto-staging-connectors.md`
- `drafts/restricted-deploy/README.md`

**需要输入**：

1. `SMS_SECRET_ID`、`SMS_SECRET_KEY`（建议子账号，仅 `QcloudSMSFullAccess`）
2. `SMS_SDK_APP_ID`
3. `SMS_SIGN`（已审核签名）
4. `SMS_REGION`（默认 `ap-guangzhou`）
5. `SMS_TEMPLATE_REGISTER`、`SMS_TEMPLATE_SIGNIN`、`SMS_TEMPLATE_FORGOT`、`SMS_TEMPLATE_GENERIC`（每个模板只含一个变量 `{1}`）
6. `TEST_PHONE`（能收短信；测试模板需在白名单）

**实施步骤**：

1. 把 6 类值写入主机 `connectors.env`（0400）；不进入仓库、聊天或日志。
2. Logto Console → Connectors → SMS → Tencent Cloud SMS，填写 AccessKey、SDKAppID、签名、Region 与四类模板。
3. 启用 `phone` + verification code 登录；保留 email 与 username。
4. 冒烟：注册、登录、找回密码、通用验证码各一次；错误模板返回具名错误，不静默回退。
5. 检查日志不含验证码、手机号、Secret；确认限流生效。

**Red**：多占位符模板被当作可用；未审批模板被启用；错误模板静默回退；Secret 出现在仓库/日志/截图。

**Green**：四类用途各一次真实送达；错误路径具名失败；日志脱敏。

**证据**：脱敏送达日志、登录截图、失败路径输出、主机文件权限输出。

**回滚**：删除 SMS connector；关闭 phone 登录；email 与 username 不受影响。

**停止条件**：模板未审批、需要绕过地域/限流、或要求把 Secret 写入仓库。

## 7. G4 · 官网 OIDC RP 与旧登录回退开关

**Repo**：Sage-2.0。**依赖**：G2、G3。**状态**：completed（2026-11-26：voc staging 真实登录/登出；旧入口 503；`auth-config-audit` 未跑）。 部署记录见 [G4 staging 部署](../notes/implemented/security/2026-11-26-g4-staging-oidc-deployment.md)。

**Allowed files**：

- `backend/oidc_rp.py`（新增）
- `backend/views.py`、`backend/urls.py`、`backend/settings.py`
- 登录/回调相关模板与前端脚本（`src/pages/auth.html`、`src/pages/auth-oidc.js`、`src/pages/site-shell.js`、`src/pages/billing.js`、`src/pages/profile.js`；`pages/` 为生成物）
- `backend/*tests.py`（回调、绑定、会话、登出）
- `drafts/restricted-deploy/compose.staging.yaml`、`docker-init-staging.sql`、`nginx-voc-staging.conf`（staging 部署）

**目标**：官网登录改为 Logto OIDC RP；回调后建立既有 Django session；旧登录入口保留开关。

已完成：

- `backend/oidc_rp.py`：state/nonce/PKCE、discovery/JWKS、RSA/ES256/ES384 验签、verified email/phone 绑定、Django session 轮换、end session 跳转。
- `backend/oidc_rp_tests.py` 18 项；与 `authentication`、`google_auth`、`identity_link`、`identity_import` 合跑 154 项通过。
- 前端 `auth-oidc.js` 提供统一登录按钮与 `?oidc=` 错误回显；`legacy_login=false` 时隐藏旧表单。
- 全局账户菜单、billing、profile 的 Google 重登路径均消费 `logout_url`，登出后跳到 Logto end session。
- staging 接线：`compose.auth.yaml`、`docker-entrypoint.py`、`compose.staging.yaml`、`nginx-voc-staging.conf` 已落；staging 官网已部署到 `voc.sagegogo.com`。
- ADR-0541 D12 与契约 §4 已写明官网 scope 为 `openid profile email phone`，不使用 `offline_access`。
- 部署顺序：`SAGE_AUTH_LEGACY_LOGIN_ENABLED` 默认 0；staging 上线时先显式设 1，OIDC 验收后再设 0。默认 0 是安全姿态，不表示可直接上线。

staging 证据（2026-11-26）：

- `https://voc.sagegogo.com/` 200；`/pages/auth.html` 200；`/api/auth/session` 返回 `oidc_login=true`。
- 真实浏览器 OIDC 登录建立 Django session；DB `users=1`、`ExternalIdentity=1`、`BillingAccount=1`、`AuditEvent=auth.oidc_registered`。
- 登出返回 `provider_signout=true`，跳 Logto end session 后回落站内；本地 session 失效；再次登录重新要求 Logto 凭据；`AccountSession.revoked=1`。
- 旧登录入口：页面表单隐藏；`POST /api/auth/password-login` 返回 503 `LEGACY_AUTH_DISABLED`。
- 生产 `https://sagegogo.com` 200；`sage-preview` 四容器 healthy；`nginx -t` 通过。
- staging DB 备份 `/root/backup/sage-staging-20261125T165522Z.sql.gz`，gzip 校验通过；恢复演练已通过（scratch 72 表、1 用户、69 迁移，migrate --check=0，scratch 已删除）。

剩余：

- `tests/auth-config-audit.py` 未运行：本机 Docker daemon 不可用；部署已由真实 staging 栈代替。
- 生产切换、观察窗与回滚演练属于 G6。

**实施步骤**：

1. 新增 `/api/auth/oidc/start`、`/api/auth/oidc/callback`、`/api/auth/oidc/logout`。
2. start：生成 state、nonce、PKCE；存入 Django session；跳转 Logto。
3. callback：一次性消费 state；校验 nonce、PKCE、ID token；按 `(iss, sub)` 绑定或创建账号；调用 Django `login()`；记录条款同意。
4. logout：清 Django session；调用 Logto end session / revocation；设置回跳。
5. 旧邮箱/手机/Google 登录入口加开关，默认关闭；保留回退。
6. 防开放重定向：return_to 只允许站内相对路径。
7. 测试：新用户、存量用户、歧义用户、未验证邮箱、session fixation、CSRF、登出、旧入口回退。

**Red**：

- 回调缺 state/nonce/PKCE 仍成功。
- 未验证邮箱自动绑定。
- 开放重定向。
- 登录后未轮换 session ID。
- 旧登录入口仍可绕过开关。
- 登出不撤销 Logto 会话。
- 错误页泄露 token 或 claims。

**Green**：

- 四条用户路径有测试。
- session cookie 为 HttpOnly/Secure/SameSite=Lax。
- 登出后旧 session 失效。
- 旧入口开关可回退。
- 日志脱敏。

**证据**：浏览器 E2E、Django 测试、cookie 标志截图、登出前后会话输出。

**回滚**：打开旧登录开关；保留旧路由与哈希。

**停止条件**：删除旧认证、改计费、或把 Logto 会话当 Django session。

## 8. G5 · App 新 issuer、API audience 与登出撤销

**Repo**：Sage。**依赖**：G1、G2。**状态**：completed（2026-11-26：staging Electron 登录/登出、access token aud、refresh rotation 与 revocation 已验证；打包 env 注入留 G6）。

staging 证据：

- Electron dev 真窗以 staging env 启动；系统浏览器登录后 App 显示“登录成功”“已登录”。
- App 登出显示“已退出登录”；Logto `POST /oidc/token/revocation` 200。
- 适配器探针：access token `aud=https://api.staging.sagegogo.com`、`iss=https://auth.staging.sagegogo.com/oidc`、`sub` 存在；refresh `ok` 且 rotated；revoke `ok`。
- 未验证：打包 app 的 env 注入、生产 issuer/client；属于 G6。

**Allowed files**：

- `apps/sage-shell/src/main/oidc-config.ts`
- `apps/sage-shell/src/main/oidc-adapter.ts`
- `apps/sage-shell/src/main/token-vault.ts`
- `apps/sage-shell/src/main/identity-session-manager.ts`
- `apps/sage-shell/src/main/oidc-runtime.ts`（扩票：配置注入）
- `apps/sage-shell/src/main/app-service.ts`（扩票：登出撤销编排）
- `apps/sage-shell/src/security/oidc/access-token.ts`（扩票：access token 校验；或在 adapter 内联）
- `apps/sage-shell/src/main/index.ts`（仅接线）
- `apps/sage-shell/test/oidc-*.spec.ts`、`identity-*.spec.ts`、`token-vault.spec.ts`、`app-service-wiring.spec.ts`、`test/fixtures/oidc-config.ts`
- 不修改 renderer、`organization-policy.json`、billing、route matrix（除非另立票据）

**已完成（2026-11-25）**：

- `oidc-config.ts` 改为 `SAGE_OIDC_*` 解析；缺失/非法值 fail closed；不再编译 dev client。
- 授权 URL 带 `resource` 与 `prompt=consent`；授权码与 refresh grant 带 resource；access token 校验 `iss/aud/sub/exp`。
- `app-service.ts` 登出先 best-effort 撤销 refresh token，再清本地；撤销失败仍 signed-out。
- 证据：`pnpm run typecheck` 通过；`node scripts/test.mjs run` 372 文件、3987 passed、1 skipped；Sage 门禁 61/61；G5 Note 已落。

**梳理结论（2026-11-25）**：

- 现有 `oidc-config.ts` 硬编码 dev tenant；`oidc-adapter.ts` 只校验 ID token，access token 未校验；`token-vault.ts` 为纯内存；`app-service.ts` 登出只清本地。
- 必须扩票才能正确落点：`oidc-runtime.ts`（配置注入）、`app-service.ts`（登出撤销）、access token 校验文件与 `app-service-wiring.spec.ts`。
- packaged app 从 Finder 启动没有 shell env；env 注入通道（资源文件 / 数据根配置 / Info.plist）需在 G6 前定稿。G5 先做 fail-closed 解析与显式 env。
- 真实 token 形状与 Logto revocation 响应需在 staging 采样；未采样前不固化数组 aud 或 revocation 兼容分支。
- refresh token 继续只存 main 内存；重启即 signed-out；若产品要求持久登录，另立 ADR-0164 票据。

**目标**：App 登录改用生产/ staging issuer；请求 access token 带 API audience；登出撤销 refresh token；token 不进入 renderer。

**实施步骤**：

1. `oidc-config.ts` 改为环境化配置：issuer、client ID、redirect、scopes、API resource。生产与 staging 分开；不把测试 client 带入生产。
2. 授权请求增加 `resource=https://api.sagegogo.com` 与 `prompt=consent`；access token 的 `aud` 必须等于该 resource。Logto 1.46 实测：只有 `offline_access` 而无 `prompt=consent` 时不签发 refresh token。
3. 登录/刷新保持现有 main 内存 vault 与 CAS；验证 issuer、audience、nonce、exp、identity 连续性。
4. 登出：调用 Logto revocation/end session；撤销失败仍清空本地并显示 signed-out。
5. 账号删除/refresh 拒绝/issuer 或 audience 不匹配：清会话、废弃运行时授权与投影读账本。
6. 评估 refresh token 持久化：若产品要求重启后仍登录，按 ADR-0164 落 OS-backed vault；否则明确每次重启重新登录。
7. 是否增加账号/权益读取 API：本票只做身份；如需 API，另立桌面 API 票据，audience 与 scope 单独验收。

**Red**：

- token 出现在 renderer、日志、artifact 或错误响应。
- 接受错误 audience 或 issuer。
- 登出不撤销 refresh token。
- refresh 后 identityHandle 改变仍继续。
- 账号删除后仍能执行受保护效果。
- 用本地试用身份降级执行受保护效果。

**Green**：

- 登录、刷新、登出、过期、错误 audience、错误 issuer 全绿。
- 登出后 refresh token 失效。
- renderer 无 token 访问路径。
- 本地试用身份行为不变。

**证据**：spec 输出、Electron 真窗登录/登出截图、脱敏网络记录、token vault 测试。

**回滚**：恢复旧 issuer/client 配置；保留旧 token vault；用户迁移开始后不能简单回退，需 G6 回滚方案。

**停止条件**：需要 renderer token、Django session、或开启计费/权益。

## 9. G6 · 生产切换、数据迁移、观察窗与回滚

**Repo**：Sage-2.0 + Sage + 运维。**依赖**：G3、G4、G5。**状态**：in_progress（2026-11-26：生产 Logto、clients、API resource、SMTP connector 已部署；官网 v2 已部署，OIDC 已开启且 legacy=1；测试用户冒烟通过；观察窗与书面切换批准未定）。部署记录见 [G6 生产 Logto 核心](../notes/implemented/security/2026-11-26-g6-production-logto-core.md)。

**Allowed files**：生产 compose、env、DNS/TLS、Django 数据迁移命令、App 发布配置；不改产品逻辑。

- `drafts/restricted-deploy/compose.logto.prod.yaml`、`prod-logto.env.example`、`logto-prod-nginx.conf`（生产 Logto）
- `drafts/restricted-deploy/logto-staging-nginx.conf`（仅补公网 `/console` 阻断与证书路径）
- `drafts/restricted-deploy/compose.yaml`、`compose.egress.yaml`（生产 OIDC 开关与 egress 白名单）
- `packaging-sage/scripts/write-oidc-config.mjs`、`packaging-sage/assemble.sh`（打包注入）
- `apps/sage-shell/src/main/oidc-config.ts`、`src/main/index.ts`、`test/oidc-config.spec.ts`（打包读取与测试）

已完成（2026-11-26）：

- `auth.sagegogo.com` DNS 与 Let's Encrypt 证书；独立 `sage-logto-production` stack，DB/卷/网络独立；3201/3202 仅回环。
- 公网 `/console` 404；`sage-web`/`sage-desktop` client 与 `https://api.sagegogo.com` resource 已创建。
- 生产 DB 备份与 KEK 备份；执行生产 OIDC 登录前 Django 0 用户，无存量迁移。
- 生产 SMTP connector `sage-production` 已保存 SES 凭据；配置测试 204；真实邮箱验证码发送 200；email + username 登录方式已启用。
- staging 回滚开关演练通过：legacy=1 时旧入口恢复，legacy=0 后 OIDC 保持可用。
- App 打包配置：`Resources/oidc-config.json` 注入与 fail-closed 读取已实现；全量单测 3989 passed；候选在无 env 下打开生产 Logto。
- 候选已用 Developer ID 签名并生成 internal DMG；`accept-dmg` passed=true。未 promote、未发布。
- v2 生产候选 `sage-app:g6-candidate-20261126-v2`、`sage-web:g6-candidate-20261126-v2` 已从 6130 重建并部署到 `sage-preview`；保留 payments/wechat/billing 哈希，G2/G4 文件存在；站点 200，`legacy_login=true, oidc_login=true`。
- 生产 OIDC 按钮已进入 `auth.sagegogo.com/sign-in`；egress 白名单补 `auth.sagegogo.com`；测试用户 `g6_smoke` 首次/二次登录均映射 Django user 1，登出 provider_signout=true；观察窗未完成。
- **v1 候选部署已回滚**：v1 app 覆盖了 6130 backend，含 alipay/wechat/billing 回退；已恢复 `6130` app/web/egress，生产站 200、0 用户未受影响。迁移 0016 已应用但旧镜像不使用；v1 镜像已删除。v2 已从 6130+G2/G4 重建并部署，生产站 200、legacy=1/OIDC=1；App 未安装；SMTP connector 已配，SMS 未配（该“SMS 未配”状态已被 2026-12-05 复盘与 2026-12-06 只读探针更新，见下方补记）。
- **2026-12-06 现场核实更新（MCP-PROD-09）**：只读查询 `https://auth.sagegogo.com/api/.well-known/sign-in-exp` 证实生产 Logto 已启用 `phone` 验证码登录与 `signUp.secondaryIdentifiers: phone (verify: true)`（与 [0.2.3 发布与官网修复复盘](../notes/implemented/process/2026-12-05-release-and-site-retrospective.md) 腾讯短信参数一致）；`0.2.4` 公证版已安装至 `/Applications/Sage.app` 并完成一次日常根生产 OIDC 正向登录（见 [DEF-AUTH-01](2026-12-04-login-state-not-pushed-ticket.md)）。生产 Logto 配置保持现状不改；观察窗与正式书面切换总结仍待单独收口。

**目标**：生产 Logto 上线；官网与 App 切到同一 issuer；旧账号迁移；观察窗内可回滚。

**实施步骤**：

1. 生产 Logto：独立实例/数据库/role；`auth.sagegogo.com`；证书与 ICP；管理台不公开；备份与 KEK 托管。
2. 迁移预演：在 staging 用生产数据副本跑导入；统计成功/失败/重复/未验证。
3. 生产切换：备份 Django 与 Logto；导入用户；官网打开 OIDC RP；App 发布新 issuer 配置；旧登录开关保留。App 新包必须走 `packaging-sage` 的 `produce-inputs → assemble → sign → dmg → accept-dmg → promote-evidence` 链；不新开发布链。
4. 观察窗：长度按未决输入 9 确定；未定前不短于 7 天。监控登录成功率、失败码、回调错误、撤销失败、账号删除。
5. 回滚演练：在切换前验证旧登录开关与旧 issuer 配置可恢复；记录恢复时间。
6. 不把 0.2.2 internal DMG 当公开发布；下载页仍按公开发布裁决。
7. 若本批产生新的 packaged 证据，`promote-evidence` 后必须重指状态矩阵的 27 处 `acceptance-result.json` 引用，并让 `sage-sanbao-state-matrix` 与生成器检查 PASS。不得让旧证据目录继续被引用。

**Red**：

- 无备份或未验证恢复。
- 管理台公网可达。
- 旧登录在切换当天删除。
- 未统计迁移失败/重复。
- 无回滚演练。
- 把内测 DMG 当公开下载。

**Green**：

- 官网与 App 生产登录成功；同一 subject 得到同一账号。
- 账号删除、登出撤销、 refresh 失效端到端通过。
- 观察窗指标在阈值内。
- 回滚演练成功。
- 备份与 KEK 可恢复。

**证据**：切换记录、迁移计数、登录/删除/撤销输出、监控截图、回滚演练记录。

**回滚**：打开旧登录开关；App 恢复旧 issuer；保留新映射与 Logto 数据，不删除。

**停止条件**：未获书面切换批准、数据丢失、或无法回滚。

## 10. G7 · 旧认证清退、哈希清除与合规收尾

**Repo**：Sage-2.0 + Sage。**依赖**：G6 + 观察窗。**状态**：pending。

**Allowed files**：旧认证路由、`LoginIdentity` 清理命令、隐私/条款文档、ADR/契约状态更新。

**目标**：旧登录下线；密码哈希与旧会话清除；隐私政策与删除传播收尾。

**实施步骤**：

1. 关闭旧邮箱/手机/Google 登录端点；确认无流量。
2. 导出旧身份映射与审计；备份后删除旧密码哈希与旧 session。
3. 清理 Logto 测试用户、staging 数据与旧 client。
4. 更新隐私政策、处理者清单、账号删除说明与条款版本。
5. 更新 ADR-0541/契约的实施状态；归档本票据。

**Red**：

- 观察窗未满即删除。
- 无导出/备份。
- 删除后仍有旧 session 可用。
- 隐私政策未更新。
- 删除传播未覆盖映射与缓存。

**Green**：

- 旧端点返回 404/410。
- 哈希与旧 session 清零；备份有批准记录。
- 删除传播 e2e 通过。
- 文档与契约状态一致。

**证据**：端点探测、计数 before/after、删除日志、法务/合规批准记录。

**停止条件**：未获删除批准、或删除会破坏计费保留义务。

## 11. 未决输入

以下输入未定，相关票据不得自行填值：

1. 生产域名、DNS、TLS 与 ICP 覆盖范围。
2. Logto 镜像版本与 digest；升级节奏。
3. 腾讯短信四类用途模板的审批与单占位符改写。
4. 腾讯云 SES SMTP/HTTP 接入方式与发件人。
5. Google OAuth client、回调地址与大陆出口代理验证。
6. 存量 Django 用户数量、重复邮箱/手机、未验证账号清单。
7. 隐私政策的数据处理者、保留期与账号删除文案。
8. 管理台访问方式（SSH 隧道或 IP 白名单）。
9. 观察窗长度与监控阈值。
10. App 是否需要重启后保持登录（refresh 持久化）。
11. App 是否在本阶段增加账号/权益 API；若增加，另立票据。

## 12. 完成出口

账号统一只有在以下全部成立后才可称为完成：

1. 官网与 App 使用同一 issuer、同一用户池；同一 subject 得到同一 `BillingAccount`。
2. 绑定只认已验证标识；歧义 fail closed；删除、撤销、登出三处传播通过。
3. 旧认证已清退；旧哈希与旧 session 已按批准流程清除。
4. 隐私政策、条款、处理者清单与数据驻留表述一致。
5. Sage 仓 `pnpm run gate` 与 `gate:full` 有真实输出；Sage-2.0 仓自身测试有真实输出。
6. 组织授权仍未统一；App 仍以本地 `organization-policy.json` 为唯一授权权威。
7. 计费现状未变；未借账号统一开启套餐、Credits、发票或多用户。
