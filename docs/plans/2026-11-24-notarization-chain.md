---
title: Sage DMG 公证链路立项（notarization chain）
doc_type: workflow
module: packaging-sage
topic: notarization-chain
status: draft
created: 2026-11-24
updated: 2026-11-24
owner: self
source: human+ai
---

# Sage DMG 公证链路立项

- 日期：2026-11-24
- 状态：`draft`——硬前置凭据未到位，且 §3 决策点未裁决；裁决后须补 ADR（预计 ADR-0539）再动代码
- 上游裁决：[ADR-0538](../adr/ADR-0538.md)（Developer ID 签名、`notarized=false`、公证显式推迟）、[ADR-0271](../adr/ADR-0271.md)（内测 DMG 链边界）、[自动更新路线](2026-09-13-auto-update-route.md) §1（公证链原始设计）
- 现状基线：`Sage-0.2.0-internal-arm64.dmg` 已 Developer ID 签名 + secure timestamp + hardened runtime，**未公证**；`gate:strict` 63/63 绿（`bc27e921`）

## 1. 目标与边界

目标：产出一份经 `notarytool` 公证、`stapler` 装订的 Sage DMG，使 Gatekeeper 评估从 `rejected`（未公证）转为 `accepted`（Notarized Developer ID），产品文案与验收断言如实反映新事实。

边界：本批次只做**公证链本身**。自动更新 feed、`distribution` 变更、公开分发渠道属 [自动更新路线](2026-09-13-auto-update-route.md) 与发布阻塞计划 §6.3 的独立批次，不在此立项。

## 2. 硬前置：App Store Connect 凭据（唯一外部阻塞）

`notarytool` 提交需要 Apple 侧凭据，二选一：

| 方式 | 材料 | 评价 |
| --- | --- | --- |
| **App Store Connect API key（推荐）** | `.p8` 私钥文件 + Key ID + Issuer ID | 团队账号内任意 Admin/App Manager 可签发；适合脚本化与后续 CI；不落仓库，经 `xcrun notarytool store-credentials` 存入 login keychain |
| Apple ID + app-specific password | Apple ID + 16 位专用密码 | 个人凭据、不可委派、轮换麻烦；仅作应急备选 |

签发路径：App Store Connect → Users and Access → Integrations → App Store Connect API → Team Keys（或 Individual Keys）→ 生成并下载 `.p8`（**只能下载一次**），记录 Issuer ID / Key ID。该权限在深圳中邈智门科技（TeamID `KUCMBTLGS8`）的团队账号内，预计需李梁或团队管理员操作——与 Developer ID 证书同一信任链。

凭据一旦到位，本机执行一次：

```bash
xcrun notarytool store-credentials sage-notary \
  --key /path/to/AuthKey_<KEYID>.p8 --key-id <KEYID> --issuer <ISSUERID>
```

profile 名 `sage-notary` 存入 login keychain；后续 `notarytool submit --keychain-profile sage-notary` 不接触明文凭据。`.p8` 文件存放于仓外（如 `~/private-keys/`），**严禁入库**。

## 3. 决策点（裁决前不动代码）

| # | 决策 | 选项 | 倾向 |
| --- | --- | --- | --- |
| D1 | 凭据形态 | API key（推荐）/ Apple ID 密码 | API key |
| D2 | 公证覆盖面 | A：仅 DMG 一次提交 + staple DMG（app 依赖 Gatekeeper 在线评估）；B：先公证 app(zip) → staple app → 再公证 DMG → staple DMG（两次提交，离线 Gatekeeper 亦稳） | B 更稳；A 对持续内测已够用，苹果审核等待减半 |
| D3 | 版本号 | `0.2.1/1` 或 `0.3.0/1`；`lib.mjs` 现硬钉 `0.2.0/1` 必须同步放开 | 建议 `0.2.1/1`——公证不改变内测属性，小版本即可 |
| D4 | `distribution`/`trialBuild` | 保持 `internal`+`true`（公证≠公开发布） | 保持；与 ADR-0538 D1 同口径 |
| D5 | 验收判据 | `stapler validate` 通过 + `spctl -a -vv` 返回 `accepted`/`source=Notarized Developer ID` + accept-dmg 全流程复跑 | 三者同时成立才算公证生效 |

## 4. 技术改动面清单（裁决后按此执行）

### 4.1 配置与装载钉

- `packaging-sage/product.json`：`version`/`build` 升版；`signing.notarized: true`
- `packaging-sage/scripts/lib.mjs` `loadConfig`：现硬钉 `version!=='0.2.0'||build!=='1'`（约 :99）与 `notarized!==false` 即抛（:108-109）——须改为按批次放开，且 `notarized:true` 时要求 `developer-id` 模式与 `hardenedRuntime:true` 前置成立（hardened runtime 是公证硬性前提，已满足）

### 4.2 公证流水线（新增）

- 新增 `packaging-sage/notarize.sh`（或并入 `dmg.sh` 尾段，裁决时定）：`xcrun notarytool submit <artifact> --keychain-profile sage-notary --wait` → `xcrun stapler staple` → `xcrun stapler validate`
- 超时与重试策略：`--wait` 默认等苹果审核；需显式 timeout（建议 30min）与失败时 `xcrun notarytool log <id>` 取证路径写入 receipt
- D2 选 B 时顺序：`sign.sh` → app zip 公证 → staple app → `dmg.sh` → DMG 公证 → staple DMG；选 A 时仅 DMG 两步

### 4.3 回执与验收演进

- `write-signing-receipt.mjs` / `write-dmg-receipt.mjs` / `write-build-metadata.mjs`：`notarized` 字段已从 config 透传，schema 需补公证 submission id / status / stapler 结果（schema 版本演进，v1→v2 或新增 `sage.notarized-dmg-receipt.v1`，裁决时定）
- `verify-signing-receipt.mjs`：`notarized:true` 时追加 stapled ticket 存在性断言（`stapler validate` 或 `codesign -d --verbose` 见 stapled ticket）
- `accept-dmg.mjs`：DMG-06 验收在 `notarized=true` 分支追加 D5 判据；`spctl` 评估须在**干净用户态**执行（Gatekeeper 上下文敏感，探针需如实记录执行身份）

### 4.4 产品文案面（`notarized` 翻转后）

- `apps/sage-shell/src/product/app/desktop/product-claims.ts`：新增已公证披露语；`gatekeeperReason`/`gatekeeperWarning` 在公证批次不再适用——`first-run-copy.json` `claims.*` 需同步改写
- `packaging-sage/scripts/render-dmg-guide.mjs` 重渲染 `dmg-window/打开 Sage 前请阅读.txt`：删除「右键打开/系统设置放行」绕行指引（[auto-update-route](2026-09-13-auto-update-route.md) §1.5 同一结论）
- `settings-view.tsx` AboutPane 已按 `build.notarized` 分支（显示「已公证」、隐藏 Gatekeeper 警告）——**已验证无需改码**，但 `desktop-first-run-copy.spec.ts` 等钉文案的 spec 需随 copy 更新
- `apps/sage-shell/src/main/build-stamp.ts`：已解析 `notarized` 字段，无改动

### 4.5 契约、门禁与文档

- `packaging-sage/tests/dmg-contract-test.mjs`、`scripts/accept-dmg.test.mjs`：fixture 断言随 schema 演进更新
- `scripts/gates/sage-packaging-contracts*`：pure 层若钉 `notarized=false` 需放开
- `docs/sop/dmg-release.md`、`packaging-sage/README.md`（现写 `notarization: disabled`）、`AGENTS.md`「仅签名不公证」表述、`docs/architecture.md` 门禁契约表按需更新
- 证据链：新 DMG `accept-dmg` 通过 → `promote-evidence.mjs` → 状态矩阵 27 处 acceptance-result 引用重指（`bc27e921` 同款操作）→ `gate:strict` 复绿

## 5. 批次建议

| 批次 | 内容 | 前置 |
| --- | --- | --- |
| N1 | 凭据到位：API key 签发、`.p8` 入仓外路径、`store-credentials` 建 profile、`notarytool history` 连通性验证 | 团队管理员操作（预计李梁） |
| N2 | 裁决 D1–D5 → 补 ADR-0539 → 代码面（§4.1–4.5）→ `pnpm run gate` 绿 | N1 + 用户裁决 |
| N3 | 全链出包：produce-inputs → assemble → sign → notarize → dmg → accept-dmg（含 D5 判据） | N2 |
| N4 | 证据晋升 + 矩阵重指 + `gate:strict` + 治理 Note/ADR 回填 | N3 |

## 6. 验收判据（整项完成的定义）

1. `Sage-<ver>-internal-arm64.dmg` 经 notarytool Accepted、stapler 装订；`spctl -a -vv` 在干净用户态返回 `accepted` + `source=Notarized Developer ID`。
2. `accept-dmg.mjs` 在 `notarized=true` 分支全绿，receipt 含公证 submission 证据。
3. 全新用户态安装：双击打开**无** Gatekeeper 拦截弹窗（截图证据）。
4. About 页与首启/DMG 指引文案与公证事实一致；`gate:strict` 63+ 全绿。
5. 凭据零入库：`git grep` 无 `.p8`/key-id/issuer 明文；keychain profile 为唯一凭据面。

## 7. 明确不做

1. 不做自动更新 feed 与更新链消费方（属 auto-update-route 独立批次）。
2. 不改 `distribution`/`trialBuild` 语义；公证不等于公开发布。
3. 不动 `vendor/` 与基座 pin。
4. 不为公证改 Electron/依赖版本；hardened runtime 三件套 entitlements 已验证满足公证前提。
5. 不处理 Windows/Linux 签名与分发。

## 8. 执行回执表

| 批次 | 状态 | 命令输出摘要 | 完成时间 | 执行人 |
| --- | --- | --- | --- | --- |
| N1 | 未开始（凭据未到位） | — | — | — |
| N2–N4 | 未开始（待 N1 与裁决） | — | — | — |
