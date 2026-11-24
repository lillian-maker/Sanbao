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
- 状态：`draft`——N1 凭据已完成并验证；D1–D5 已裁决（见 §3）；下一步补 ADR-0539 再动代码
- 上游裁决：[ADR-0538](../adr/ADR-0538.md)（Developer ID 签名、`notarized=false`、公证显式推迟）、[ADR-0271](../adr/ADR-0271.md)（内测 DMG 链边界）、[自动更新路线](2026-09-13-auto-update-route.md) §1（公证链原始设计）、[发布阻塞计划](2026-11-05-release-blocking-execution-plan.md) §6.3/§13.2（公开发布链清单）
- 现状基线：`Sage-0.2.0-internal-arm64.dmg` 已 Developer ID 签名 + secure timestamp + hardened runtime，**未公证**；`gate:strict` 63/63 绿（`bc27e921`）

## 1. 目标与边界

目标：产出一份经 `notarytool` 公证、`stapler` 装订的 Sage DMG（0.2.1 批次），使 Gatekeeper 评估从 `rejected`（未公证）转为 `accepted`（Notarized Developer ID），产品文案与验收断言如实反映新事实。

边界（按 D4 裁决修订）：本批次做**公证链 + `distribution` 升 `release`**。自动更新 feed、分发渠道与版本号策略属 [自动更新路线](2026-09-13-auto-update-route.md) 与发布阻塞计划 §6.3 的独立批次，不在此立项。`release` 语义落地到包内声明与文案层，不等于上架 App Store 或建立公开分发面。

## 2. 凭据（N1 已完成）

- App Store Connect API key：Key ID `LUWU95HCW6`、Issuer `b1b3c432-1739-4970-a870-aa988282178a`、`.p8` 存仓外 `developID/`（不入库）
- `xcrun notarytool store-credentials sage-notary` 已执行：Apple 侧 validated，profile 存 login keychain；`notarytool history` 连通、无历史提交
- 后续命令统一 `--keychain-profile sage-notary`，仓内零凭据材料

## 3. 裁决记录（2026-11-24，用户裁定）

| # | 决策 | 裁决 |
| --- | --- | --- |
| D1 | 凭据形态 | **API key**（已落地，N1） |
| D2 | 公证覆盖面 | **app + DMG 双公证**：先 `ditto` 打 app zip → notarytool → staple app → 装 DMG → notarytool → staple DMG；离线 Gatekeeper 亦稳 |
| D3 | 版本号 | **`0.2.1`/`1`**；`lib.mjs` 版本硬钉同步放开 |
| D4 | distribution/trialBuild | **升 `release`**：`distribution:'release'`、`trialBuild:false`（对齐发布阻塞计划 §6.3「产物字段」行）；连带触发 §4.4 语义面改动 |
| D5 | 验收判据 | **三者同时成立**：`spctl -a -vv` → `accepted`/`source=Notarized Developer ID` + `stapler validate` 通过 + `accept-dmg` 全绿（含干净用户态双击启动无拦截截图） |

## 4. 技术改动面清单

### 4.1 配置与装载钉

- `packaging-sage/product.json`：`version`→`0.2.1`、`build`→`1`；`distribution`→`'release'`；`trialBuild`→`false`；`signing.notarized`→`true`；`dmg.volumeName`/`fileName` 去 `internal` 字样（如 `Sage-0.2.1-arm64.dmg`，具体命名实现时定）
- `packaging-sage/scripts/lib.mjs` `loadConfig`：放开版本硬钉（现 `!== '0.2.0'`/`!== '1'`，约 :99）、`distribution !== 'internal'` 硬钉（:101）、`notarized !== false` 硬钉（:108-109）；新增一致性规则——`notarized:true` 要求 `developer-id` + `hardenedRuntime:true`（公证硬性前提，已满足）；`release` 语义下 `trialBuild:false` 的组合须显式表达而非推导

### 4.2 公证流水线（新增，D2=B 双提交）

顺序：`produce-inputs` → `assemble` → `sign.sh` → **app 公证** → `dmg.sh` → **DMG 公证** → `accept-dmg`

- 新增 `packaging-sage/notarize.sh`（或拆 `notarize-app.sh`/`notarize-dmg.sh`，实现时定）：
  1. app：`ditto -c -k --keepParent Sage.app sage-app.zip` → `xcrun notarytool submit sage-app.zip --keychain-profile sage-notary --wait` → `xcrun stapler staple Sage.app` → `xcrun stapler validate Sage.app` → 删 zip
  2. DMG：`xcrun notarytool submit <dmg> --keychain-profile sage-notary --wait` → `xcrun stapler staple <dmg>` → `xcrun stapler validate <dmg>`
- 超时与取证：`--wait` 设显式 timeout（建议 30min/次）；失败时 `xcrun notarytool log <id>` 输出落 staging 诊断文件
- staple app 必须在 `dmg.sh` **之前**完成（staple 不改签名面，但 DMG 内 app 需已带票据）

### 4.3 回执与验收演进

- `write-signing-receipt.mjs` / `write-dmg-receipt.mjs` / `write-build-metadata.mjs`：`notarized` 已从 config 透传；receipt schema 演进补公证证据（submission id、status、staple 结果）——v1→v2 或新增 `sage.notarized-dmg-receipt.v1`，实现时定
- `verify-signing-receipt.mjs`：`notarized:true` 追加 stapled ticket 断言（`stapler validate`）
- `accept-dmg.mjs`：`notarized=true` 分支追加 D5 判据；`spctl`/`stapler` 在**干净用户态**执行并如实记录执行身份
- `distribution` 进入 receipt `exactKeys`（发布阻塞计划 §6.3 要求，当前核对是否已覆盖）

### 4.4 `release` 语义面（D4 连带）

- `settings-view.tsx` AboutPane `buildLabel`：现仅 `internal` 有映射，其余直出原始串——`release` 需映射为正式版文案（如「正式版」）
- `first-run-copy.json` `claims.*` + `product-claims.ts` 镜像：`internalChannel`（内测版）与公证态披露语重写；`developerIdDisclosure`→已公证表述；`gatekeeperWarning`/`gatekeeperReason` 在公证批次不适用
- `render-dmg-guide.mjs` 重渲染 `dmg-window/打开 Sage 前请阅读.txt`：公证后删除「右键打开/系统设置放行」绕行，只留「拖入 Applications → 双击打开」
- `docs/sop/dmg-release.md`、`packaging-sage/README.md`（现写 `notarization: disabled`）、`AGENTS.md`「仅签名不公证」、内测 DMG 记录 `docs/notes/implemented/packaging/2026-10-05-sage-internal-dmg.md` 边界表述按新事实更新
- `trialBuild:false` 对 AboutPane `buildLabel` 的「内测试用版/内测版」分支影响：release+非 trial 应走新文案分支

### 4.5 契约、门禁与证据链

- `packaging-sage/tests/dmg-contract-test.mjs`、`scripts/accept-dmg.test.mjs`、fixture（`tests/support/release-evidence-fixture.mjs`）：断言面随 schema/配置演进，补 `notarized=true`+`release` 正反例
- `scripts/gates/sage-packaging-contracts*` pure 层、`sage-release-evidence`：核对 distribution/trialBuild 断言面
- 产品侧 spec：`desktop-first-run-copy.spec.ts`、`desktop-settings-entries.spec.tsx`、`sage-readout.spec.ts`、`build-stamp.spec.ts` 随文案/分支更新
- 证据链：新 DMG `accept-dmg` 通过 → `promote-evidence.mjs` → 状态矩阵 acceptance-result 引用重指（`bc27e921` 同款）→ `gate:strict` 复绿
- ADR-0539 + 决策 Note（`docs/notes/implemented/packaging/`）+ `decisions.json` 重生成

## 5. 批次

| 批次 | 内容 | 前置 |
| --- | --- | --- |
| N1 | 凭据到位与连通性验证 | **已完成**（§2） |
| N2 | ADR-0539 + Note → 代码面（§4.1–4.5）→ `pnpm run gate` 绿 | D1–D5 已裁决 |
| N3 | 全链出包：produce-inputs → assemble → sign → notarize(app) → dmg → notarize(DMG) → accept-dmg（含 D5 干净用户态证据） | N2 |
| N4 | 证据晋升 + 矩阵重指 + `gate:strict` + 治理回填 | N3 |

## 6. 验收判据（整项完成的定义）

1. `Sage-0.2.1` DMG 与 app 均经 notarytool Accepted、stapler 装订；`spctl -a -vv` 在干净用户态返回 `accepted` + `source=Notarized Developer ID`。
2. `accept-dmg.mjs` 在 `notarized=true`/`release` 分支全绿，receipt 含公证 submission 证据与 `distribution:'release'`。
3. 全新用户态安装：双击打开**无** Gatekeeper 拦截弹窗（截图证据）。
4. About 页显示「已公证」+ 正式版构建标签；首启与 DMG 指引无绕行步骤；`gate:strict` 全绿。
5. 凭据零入库：`git grep` 无 `.p8`/key-id/issuer 明文；keychain profile `sage-notary` 为唯一凭据面。

## 7. 明确不做

1. 不做自动更新 feed 与更新链消费方（属 auto-update-route 独立批次）。
2. 不做 App Store 上架、分发渠道接入与版本号策略（发布阻塞计划 §6.3 独立项）。
3. 不动 `vendor/` 与基座 pin；不为公证改 Electron/依赖版本。
4. 不处理 Windows/Linux 签名与分发。

## 8. 执行回执表

| 批次 | 状态 | 命令输出摘要 | 完成时间 | 执行人 |
| --- | --- | --- | --- | --- |
| N1 | 已完成、已验证 | `AuthKey_LUWU95HCW6.p8`（仓外 `developID/`）；`store-credentials sage-notary` → Success/validated；`notarytool history` 连通、无历史提交 | 2026-11-24 | pray + Devin |
| N2 | 代码面完成、待 gate 验证 | ADR-0539 + Note 落地；`product.json` 0.2.1/release/notarized；`notarize.sh` 双段流水线；`sage.notarization-receipt.v1` schema + write/verify；`verify-signing-receipt`/`write-dmg-receipt`/`dmg.sh`/`accept-dmg`/`promote-evidence`/`sage-release-evidence` 全链接入；文案面（claims/指南/关于页）已更新；契约套件 14/19 pure PASS、promote 17/17、vitest 31/31、typecheck 绿 | 2026-11-24 | Devin |
| N3 | 已完成、已验证 | `Sage-0.2.1-arm64.dmg`（636,143,234 B，sha256 `3e6cd361…140a`）；app 提交 `6453a3cc` Accepted（约 2h50m）、DMG 提交 `fe709d71` Accepted（约 9min），均 staple+validate；`accept-dmg` passed=true（stapler×2、spctl Notarized Developer ID、`open` LaunchServices 启动 + `gatekeeper/first-launch.png`）。实测修复：S001 登录面验收分支、`open` 调用方环境污染（`ELECTRON_RUN_AS_NODE`）、submit watchdog 1800s→21600s | 2026-11-25 | Devin |
| N4 | 已完成、已验证 | `promote-evidence --replace` → manifest 指向 0.2.1；证据包 `3e6cd361…-eb9a9828…`（18 文件含 notarization receipt + gatekeeper 截图）；sanbao 矩阵 27 处引用重指；`pnpm run gate` 61/61、`pnpm run gate:strict` 63/63（mode=full no-skip，1246 objects，含 worktree-clean 与 idle-render） | 2026-11-25 | Devin |
