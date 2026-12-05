---
title: 0.2.3 发布与官网修复复盘
doc_type: knowledge
module: process
topic: release-retrospective
status: stable
created: 2026-12-05
updated: 2026-12-05
owner: self
source: human+ai
---

# 0.2.3 发布与官网修复复盘

## Problem

一次完整发布跨越桌面打包、公证、安装验收、官网登录与下载页、多仓同步。过程中反复踩同类坑：回执哈希链断裂、版本钉两处、证据未跟踪、门禁负载假红、浏览器自动化误判。需要把经验固化为可复用流程，避免下个版本重复试错。

## Decision

1. 发布流程固化为技能 `~/.claude/skills/sage-release-dmg/SKILL.md`，含九步流水线与失败恢复表。
2. 本条记录保存**坑点与参数**，技能保存**可执行步骤**；两者不重复。
3. 官网修复落 `Sage-2.0` 仓库提交 `c14c0c2`，主机补丁仅作过渡。

## 坑点（按代价排序）

1. **版本钉有两处**：`packaging-sage/product.json` 与 `packaging-sage/scripts/lib.mjs:100`。只改前者，`produce-inputs` 立即失败。
2. **脏树产物不能用**：构建记录 `relevantTrackedWorktreeClean=false`，晋级被拒。必须先提交版本改动再构建。
3. **手工 staple 破坏回执链**：`dmg.sh` 报 `signed app tree does not match the signing receipt`。staple 必须由 `notarize.sh` 做。
4. **残留 staged app 也会破坏回执**：`stapled app tree does not match the notarization receipt`。重建前删 `staging/Sage.app*`。
5. **发布构建缺 OIDC 配置**：0.2.2 因此打包登录 fail closed。已加 `assemble.sh` 门禁：`distribution=release` 且缺 `SAGE_OIDC_ISSUER` 直接失败。
6. **公证上传吃代理**：`notarytool` 经 `127.0.0.1:7890` 传 640MB 会 `connectTimeout`；重试可过，脚本失败会删日志，须当轮手工提交取证。
7. **staple Error 68**：Apple 侧瞬时故障，60s 退避重试，本批第 2 次成功。
8. **门禁要求证据已被 git 跟踪**：`sage-release-evidence` 用 `git ls-files --error-unmatch`，先 `git add` 再跑 gate。
9. **门禁负载假红**：`sage-gate-scope-selftest` 单跑 215s（上限 120s）、`sage-shell-quality` 在 load 20 下失败；单跑通过即仪器问题，等 `load1 < 3` 重跑。
10. **后台任务退出码不可信**：通知 exit 0 可能是 `echo` 的退出码；一律读 `gate_exit=` 与 `^fail` 计数。
11. **票号是硬契约**：`billing-desktop-reuse-admission.mjs:85` 要求 BR-01–78 连续唯一，新增 BR-79 直接判红；缺陷走独立票文件。
12. **官网 OIDC 缺 client secret**：`sage-preview-app` 未配 `SAGE_OIDC_CLIENT_SECRET`，回调换码失败显示「身份验证未通过」。
13. **手机号无 `+`**：Logto 返回 `{{PHONE_*}}`（13 位，无加号），`identity_link.py` 的 `^\+[0-9]{7,20}$` 拒绝；需在 callback 补 `+`。
14. **默认浏览器误判**：默认是 Chrome，不是 ego lite；AppleScript 统计标签页不可靠（多实例/权限），导致误判「浏览器没打开」。以截图与 CDP 为准。
15. **登录失败静默**：`callback-invalid` 等错误码原先只进日志不进 UI，界面停在「登录中」5 分钟。已补提示与超时文案。
16. **静态页缓存**：改 `auth.js` 必须同步升 `?v=` 查询串，否则浏览器旧缓存。

## 参数清单

| 参数 | 值 |
| --- | --- |
| 版本 | 0.2.3 / build 1 |
| DMG | `packaging-sage/release/Sage-0.2.3-arm64.dmg`，sha256 `b911b373…279ba6`，640,376,994 B |
| 证据目录 | `docs/notes/implemented/packaging/evidence/b911b373…-5d2ee6af…/` |
| 矩阵引用 | 27 处，替换为新批次前缀 |
| 签名身份 | Developer ID Application … (KUCMBTLGS8)，证书 sha256 `9de5a8e6…5d62e9` |
| 公证钥匙串 profile | `sage-notary` |
| App 公证 | submission `30029475-d244-4745-8e0d-f841cfc485d4` |
| DMG 公证 | submission `c3476342-80ac-43eb-b2b2-c91af0185755` |
| OIDC issuer / client | `https://auth.sagegogo.com/oidc` / `4vbx77q3uad757gpcl9oj` |
| 服务器 | `81.68.192.59`，`root`，密钥 `developID/key_20261027.pem` |
| 短信 webhook | 容器 `sage-sms-webhook`，网络 `sage-logto-production_logto_edge`，端口 3210，日志 `/opt/sage-sms-webhook/requests.jsonl` |
| 腾讯短信 | SDKAppID `1401210115`，签名 `深圳市众妙之门`(735321)，模板 2795596/7/8/9 |
| Logto 管理台 | SSH 隧道 `127.0.0.1:3202`，凭据 `~/.sage/production-logto-admin.txt` |

## Consequences

1. 下个版本按技能执行，预计节省 2–3 小时试错。
2. 主机补丁（`/opt/sage-patch`：`oidc_rp.py`、`auth.html`、`auth.js`、`index*.html`、`download*.html`、`site-shell.js`，`/opt/sage-downloads` DMG）在镜像重建后必须删除；未删除前换镜像会回退修复。
3. 门禁负载假红仍可能在其它机器复发，需单列仪表治理票。
4. 下一步任务（已同意）：把 `/opt/sage-patch` 与 `/opt/sage-downloads` 的内容并入 `sage-app` / `sage-web` 镜像，部署后删除挂载点，消除主机补丁漂移。

## 根因分类（比单条坑更重要）

坑点归成五类，每类有统一判据与统一动作。

1. **哈希链/回执链断裂**。系统用内容哈希做一致性（sign → notarize → dmg、produce-inputs stamp、git-tracked evidence）。任何绕过官方入口的手工修补都会断链。
   动作：失败先问「我是否改动了被哈希的树」；只走脚本入口。
2. **双源真值漂移**。同一事实存在两处来源：版本钉两处、OIDC 配置 dev env vs packaged 文件、主机补丁 vs 镜像、Logto UI vs `/.well-known/sign-in-exp`。
   动作：改一处前列全部落点；判定以服务端真值为准。
3. **静默失败**。失败被吞或放错层：登录错误码不进 UI、`notarize.sh` 删日志、腾讯业务错误在 200 体内、管道接 `tail` 丢契约名。
   动作：失败必须有具名出口；200 与 exit 0 都不等于成功。
4. **仪器读数被当作事实**。AppleScript 标签为空 → 误判「浏览器没打开」；后台通知 exit 0 → 误判成功；AX `ok:true` 但输入未送达。
   动作：任何关键结论需第二条独立证据；GUI 通道优先让位给 CDP/日志。
5. **外部负载与并发污染**。门禁假红、测试失败、公证上传超时，均被测时环境决定。
   动作：先 `uptime` 与 `ps` 归因，再判断代码；红灯不提交，不自行放宽判据。

## 决策复盘（当时该怎么做）

1. **GUI 当默认通道**：登录验证反复用页面点击，耗时最长。正确顺序是 CDP → 截图 → AX 点击。CDP 一次就把 202 signed-in 拿到了。
2. **先下结论再取证**：曾断言 `api.sagegogo.com` 缺 DNS 是登录根因，实际是实例 API Key 未保存。正确做法是先写一条可证伪的最小检查，再下结论。
3. **公证失败后才找日志**：脚本清理临时目录，只能手工重提。正确做法是首次失败即手工 `notarytool submit` 取真实错误。
4. **主机补丁当交付手段**：站点修复落在挂载文件而非镜像，形成新的漂移源。正确做法是修复与镜像化同一批完成。
5. **无参数台账**：版本、哈希、提交号散落在多处，靠记忆拼接。正确做法是发布开始就建立一张参数表（本记录已补）。

## 效率账（近似）

| 环节 | 额外耗时 | 主因 |
| --- | --- | --- |
| 发布链回执返工 | ~2 h | 手工 staple、残留回执、版本双钉 |
| 公证上传重试 | ~1.5 h | 代理下大文件上传超时 |
| 站点登录排查 | ~2 h | 缺 client secret、手机号格式、DNS 误判 |
| 浏览器自动化 | ~2 h | 默认浏览器误判、AX 不稳定 |
| 门禁假红 | ~1 h | 外部负载，三次重跑 |
| 压缩服务失败重试 | ~20 次调用 | 25s 超时，配置不变仍重试 |

## 记忆与技能修订

1. 技能 `sage-release-dmg`：九步流水线 + 失败恢复表，已注册。
2. 记忆 `sage-release-receipt-chain`：回执链与版本双钉。
3. 记忆 `sage-site-oidc-login-gotchas`：client secret、手机号加号点、UI 静默、浏览器取证。
4. 待补记忆：GUI 自动化通道优先级（CDP > 截图 > AX 点击）。
