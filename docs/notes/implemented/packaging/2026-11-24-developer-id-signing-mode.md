---
title: Developer ID 签名模式接入 packaging-sage（0.2.0 批次）
doc_type: architecture
module: packaging-sage
topic: developer-id-signing
status: stable
created: 2026-11-24
updated: 2026-11-24
owner: self
source: human+ai
---

# Developer ID 签名模式接入 packaging-sage

## Problem

ADR-0271 把 Developer ID 与公证推迟到单独决策。用户已持有 Apple Developer 账号，要求产出「发布版 DMG」，裁决范围为仅 Developer ID 签名、不公证、版本 0.2.0 build 1、distribution 保持 internal。

现有 packaging-sage 链把 `local-self-signed` 当成唯一合法模式：`loadConfig` 钉死 `0.1.16/1` 与自签身份，签名回执 schema、timestamp/hardened-runtime 断言、证书策略全部硬编码自签语义。Developer ID 证书是 Apple CA 签发、签名带 secure timestamp 与 hardened runtime，与旧断言逐条冲突。

## Decision

按 [ADR-0538](../../../adr/ADR-0538.md) 执行：

- `product.json` 切到 `signing.mode: "developer-id"`、`hardenedRuntime: true`、版本 `0.2.0`；`identityCommonName` 已回填真实 CN `Developer ID Application: Shenzhen Zhongmiao Zhimen Technology Co., Ltd. (KUCMBTLGS8)`。
- `lib.mjs` 新增 `signingReceiptSchemaFor`/`signingTimestampFor` 两个 mode 派生助手，receipt 全链（write/verify/dmg-receipt/accept-dmg）统一取值。
- `certificate-policy.mjs` 新增 `assertDeveloperIdApplicationCertificate`（CN 模式、非自签、有效期、EKU、`security verify-cert -p codeSign` 链验证）；`resolve-signing-identity.mjs` 加 mode 参数分派。
- `sign.sh` developer-id 分支：`--timestamp` + `--options runtime` + `entitlements.plist`（Electron 三件套）；`--keychain` 变可选。
- `verify-signing-receipt` 逐 target 断言反转为 mode 期望（runtime flag、Timestamp=；App Sandbox 仍禁止）。entitlement 三元组按签名计划 kind 与 Mach-O filetype 分级：`app`/`helper` 目录与 `mach-o` 中 `MH_EXECUTE` 必须携带，`MH_DYLIB`/`MH_BUNDLE` 不要求——实测 codesign 只把 `--entitlements` 嵌入 EXECUTE 与 bundle 主程序，DYLIB/BUNDLE 静默丢弃。
- 产品文案：`PRODUCT_CLAIMS.developerIdDisclosure` 新增，`gatekeeperReason` 去自签绑定，关于页按 `signingMode` 分派；`first-run-copy.json` 与 DMG 指南 txt 重新渲染。

## Alternatives considered

- 单值硬改断言：会丢 self-signed 契约表达，回退成本高。
- 顺手公证：用户明确不公证；notarytool 凭证链属另一决策。
- distribution 改 release：签名方式不改变内测分发边界。

## Consequences

- 证书安装前 `product.json` 的 `identityCommonName` 为占位值：`loadConfig` 通过模式校验，但 `resolve-signing-identity` 找不到该 CN 的证书，签名 fail closed，不会误签。
- 0.2.0 DMG 产出后仍是未公证软件，Gatekeeper 拦截路径不变，指引文案如实。
- `sage.developer-id-signing-receipt.v1` 与 v2 schema 并存，由 config.mode 判定；历史回执不向后兼容属预期。
- 全链已跑通：`sign.sh --execute` 41 个 plan target 全部以 Developer ID + secure timestamp + hardened runtime 签名，receipt 校验通过；`dmg.sh --execute --replace` 产出 `packaging-sage/release/Sage-0.2.0-internal-arm64.dmg`（601MB，hdiutil CRC 与只读卷清单校验通过）。`accept-dmg.mjs` DMG-06 验收 **passed=true**（`sage.packaged-acceptance.v1`，绑定 `0194edac`，fresh-root 首启 + 同根重启 + 知识库流 + 三档截图 + 进程组清理全绿），证据 `packaging-sage/staging/dmg-06-acceptance-0-2-0-developer-id/`。
- 证书经 `.p12`（含私钥）导入登录钥匙串，G2 中间证书与 Apple Root CA 一并导入后 `codesign` 链验证通过；私钥授权依赖本机 SecurityAgent 既有授权，未新增 trust 设置。
