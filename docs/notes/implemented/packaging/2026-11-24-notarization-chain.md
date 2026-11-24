---
title: 公证链路接入 packaging-sage（0.2.1 release 批次）
doc_type: architecture
module: packaging-sage
topic: notarization-chain
status: stable
created: 2026-11-24
updated: 2026-11-24
owner: self
source: human+ai
---

# 公证链路接入 packaging-sage

## Problem

ADR-0538 的 0.2.0 DMG 完成 Developer ID 签名但未公证：Gatekeeper 仍拦截，用户需要绕行指引。用户提供 App Store Connect API key 后裁决建立公证链路，首个公证批次升 `release` 通道。

公证的核心约束：`stapler staple` 改写 bundle/DMG 字节，签名时冻结的树摘要随即失效——证据链必须区分「签名时事实」与「staple 后当前字节」。

## Decision

按 [ADR-0539](../../../adr/ADR-0539.md) 执行：

- 凭据：`.p8`（`AuthKey_LUWU95HCW6.p8`）+ Key ID `LUWU95HCW6` + Issuer `b1b3c432-1739-4970-a870-aa988282178a`，存仓外；`notarytool store-credentials` 写入 keychain profile `sage-notary`。
- `notarize.sh` 双段流水线：app（ditto zip → submit --wait → staple → validate → receipt）→ DMG（submit → staple → validate → 重写 manifest → receipt）。`--plan` 只打印计划。
- 新 schema `sage.notarization-receipt.v1`（`notarization-evidence.mjs` 唯一 schema 家）：app 记 post-staple `artifactTreeDigest`，dmg 记 post-staple 文件 sha256，均绑 submissionId/Accepted/keychainProfile/stapledAt。
- `verify-signing-receipt.mjs` 可选第 3 参公证回执：staple 后以公证摘要为树引用，其余签名事实照旧。
- `write-dmg-receipt.mjs` 可选第 7 参 app 公证回执：notarized 时三处树摘要必须等于 post-staple 摘要。
- `accept-dmg.mjs` notarized 分支：stapler validate ×2、`spctl -a -vv` accepted + Notarized Developer ID、`open` LaunchServices 全新用户态启动到 CDG 产品页 + 截图 + 精确清理。
- `promote-evidence.mjs` + `sage-release-evidence` 门禁：晋升 `dmg-notarization-receipt.json` 与 `gatekeeper/first-launch.png`，manifest 增 `notarizationRef`；非公证批次断言公证字段缺席。
- 文案：`releaseChannel`/`notarizedDisclosure` 双 claim 同步（`product-claims.ts` ↔ `first-run-copy.json` 由 spec 钉住）；DMG 指南重渲染删除绕行步骤；关于页 notarized 分支隐藏 Gatekeeper 提示。

## Alternatives considered

- 仅公证 DMG：ticket 不覆盖解包后的 app bundle，双击仍被拦——拒绝。
- 回写签名回执摘要：破坏「签名时刻事实」语义——改由公证回执承载 post-staple 摘要。
- `open -a`/`pkill` 验证启动：源扫描禁令与误杀风险——用 `open` + debug-port pid 清理。

## Consequences

- N2 代码面完成：契约套件 14/19 pure PASS（含新增 `notarization-evidence-test`）、promote-evidence 17/17、相关 vitest 31/31、typecheck 绿。
- N3 待执行：`produce-inputs → assemble → sign.sh → notarize.sh（app）→ dmg.sh → notarize.sh --dmg → accept-dmg` 全链真实出包。
- N4 待执行：`promote-evidence --replace`、sanbao 矩阵重指、`gate:strict`。
- `.p8` 与 keychain profile 属密件面；notarytool 提交有速率与审核延迟，`notarize.sh` 内置 submit 看门狗超时。
