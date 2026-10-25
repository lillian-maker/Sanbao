---
title: DMG-06 内测安装包验收通过（v21，2026-10-24 真实往返）
doc_type: workflow
module: sage-packaging
topic: dmg06-v21-acceptance
status: stable
created: 2026-10-25
updated: 2026-10-25
owner: self
source: human+ai
---

# DMG-06 内测安装包验收通过（v21）

- 决策：[ADR-0271](../../../adr/ADR-0271.md)（Sage 本机自签内测 DMG，非公开发布证据）
- 总链记录：[Sage 0.1.0 本机自签内测 DMG](2026-10-05-sage-internal-dmg.md)
- 证据：[2026-10-24-dmg06-v21-acceptance-result.json](evidence/2026-10-24-dmg06-v21-acceptance-result.json)

## Problem

DMG-06 要求「安装副本以 fresh root 首启，再以同一 root 重启」，并同时覆盖设备偏好 exact DTO、八项设置、写后 GET、restart persistence、三档 reflow、Host 与异常面。

此前唯一记录是 [DMG-06 验收被身份门禁阻断](2026-10-21-dmg06-acceptance-blocked-by-identity-gate.md)：`POST /.sage/preferences` 返回 200 但 body 是 `identity-refresh-unavailable`，设备偏好未落盘。那次失败已由 `identity-route-gate.ts` 的豁免集修订解决。

2026-10-24 02:53 的完整往返真实通过，但读数落在 gitignore 的 `packaging-sage/staging/` 下，未入库。没有 tracked 读数就无法作为 DMG-06 通过证据。

## Decision

把该次运行的 `acceptance-result.json` 原样落为 tracked 证据，仅做机器路径脱敏（`<EVIDENCE>` / `<REPO>` / `<HOME>`），不改任何读数值。

落库前逐项核对，确认它确实是一次**通过**的运行：

| 判据 | 读数 |
| --- | --- |
| `kind` | `sage.packaged-acceptance.v1` |
| `passed` | `true` |
| DMG sha256 | `18dc93d68b79d5c179069d6789397e5f6d54317af274e05b8b69e1ae154b2b44` |
| DMG bytes | 387857794 |
| installed tree sha256 | `ee9b21c6e7ee409fe760dbb9a018e125c9867c9d800855247a7bf2d070900bfe` |
| mounted tree sha256 | 与 installed 相同（复制无损） |
| `codesignVerified` | `true` |
| `bundleVerified` | `true` |
| `relocatable` | `true` |
| `architecture` | `arm64` |
| signer | `Sage Local Code Signing`，证书 SHA-256 `62452abde36bcb9541dcf723538f976f81afccf7c26d5b46450de251d5886e0f` |
| 首启 `ready` | `hostReady: true`，`profileMarker: sage shell: bundled profile installed`（fresh root 物化） |
| 重启 `ready` | `hostReady: true`，`profileMarker: sage shell: bundled profile existing`（复用同一 root） |
| `restart.preferencesEqual` | `true` |
| `restart.savedAtEqual` | `true` |
| 截图 | 首启 3 张 + 重启 3 张 + voice 3 张 + knowledge 3 张，共 12 张（1440 / 660 / 320 三档） |
| `dmgDetached` | `true` |
| 全部 CDP 端口关闭 | `true`（首启 / 重启 / voice / knowledge 四项） |

## Alternatives considered

| 方案 | 为什么不采用 |
| --- | --- |
| 重跑一次 accept-dmg 取新读数 | DMG 产物未变，重跑只会得到同 sha256 的第二份读数；但重跑需要 SecurityAgent 人工批准临时信任链，非本轮可无人执行的动作 |
| 把 staging 目录整体入库 | `packaging-sage/.gitignore` 明确排除 `/staging/`；该目录含 387MB DMG 与完整 Sage.app，不适合入库 |
| 只摘录摘要字段 | 摘录会丢失 `firstLaunch` / `restart` / `voice` / `knowledge` 的逐项读数，无法复验 |

## Consequences

- DMG-06 有了 tracked 通过证据。DMG-INTERNAL 的 DMG-00 至 DMG-06 全部完成。
- **该证据只证明当次安装包与核心路径。** 它不提升 206 行矩阵的任何一行（ADR-0271：DMG 与功能矩阵正交），也不是公开发布资格：无 Developer ID、无公证、无 hardened runtime、无 Gatekeeper 信任。
- **一处必须如实记录的边界**：`cleanup.firstProcessGroupEmpty` 为 `false`，原因是首启进程组 leader（pid 13204）在采样时仍是 zombie（`state: "Z"`, `defunct: true`）——它已经退出，只是尚未被父进程回收。同组其余进程已不在列表中，且 `firstCdpPortClosed: true` 证明端口已释放。重启 / voice / knowledge 三项进程组检查均为 `true`。这一条不改变 `passed=true`，但不得被读成「进程组干净」。
- DMG 产物与 manifest 仍在 `packaging-sage/release/`（gitignore），入库的只有读数。要复验字节，需按 `2026-10-05-sage-internal-dmg.md` 的链重跑。
