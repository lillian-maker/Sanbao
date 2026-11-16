---
title: DMG 卷根第五项 Gatekeeper 指引——合同升 v3，卷图标实测后延后，关于 Sage 面板落地
doc_type: other
module: packaging-sage
topic: dmg-gatekeeper-guide
status: implemented
created: 2026-11-16
updated: 2026-11-16
owner: self
source: human+ai
---

# DMG 卷根第五项 Gatekeeper 指引（合同 v3）与关于 Sage 面板

- ADR：[ADR-0492](../../../adr/ADR-0492.md) D6、D7。
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 的批次 B5。
- 打包链边界：[ADR-0271](../../../adr/ADR-0271.md)。本记录不改变「本机自签、未公证、仅内测」的事实。

## Problem

内测 DMG 的首次打开体验有两个断点：

1. macOS 对自签名未公证应用弹「无法验证开发者」。用户没有任何随包说明，必须自己去搜方法一/方法二。
2. 应用内没有任何地方回答「这是什么版本、什么签名状态、数据在哪」。诊断页有运行时读数，但没有产品身份。

ADR-0492 D5 已经规定：未实测的首开指引不得写进背景图。指引需要一个不进图片的载体。

## Decision

1. **指引走卷根独立文件**：`packaging-sage/dmg-window/打开 Sage 前请阅读.txt`（UTF-8，815 字节）随 payload 进入卷根，成为第五个根条目。内容只写已核实的事实：自签名未公证内测版、方法一（右键打开）、方法二（隐私与安全性仍要打开）、数据本机保存、诊断包入口。
2. **合同升 v3，旧形状继续可验**：卷根恰为 `.DS_Store`、`.background/`、`打开 Sage 前请阅读.txt`、`Applications`、`Sage.app` 五项；新映像写 `sage.dmg-volume-inventory.v3` 与 `sage.dmg-receipt.v3`。`accept-dmg` 与 `verify-candidate` 继续接受 v1（两项卷根）与 v2（四项卷根）回执，供已出货的 0.1.6/0.1.7 映像复验。
3. **v2 版式常量冻结**：窗口 640×440、两图标行、`background-v2.png` 保留入库，`inspectDmgWindowLayout` 可按 v2 参数复算旧映像的 `.DS_Store` 与背景图字节。v3 窗口加高到 580 pt，指引文件图标落在 [320, 360]。
4. **关于 Sage 面板只摆可证事实**：`ReadoutDiagnostics` 增加 `appVersion`（`app.getVersion()`）与 `build`（`sage-build.json` 的 distribution/trialBuild/signingMode/notarized，缺戳为 null）。设置页新增「关于 Sage」pane：版本、构建（内测试用版/内测版/开发构建）、签名（本机自签名，未公证/已公证）、数据位置。诊断导出包不携带签名姿态声明（`build: null`），因为导出物不是构建证明。
5. **卷图标延后采纳**：见下「卷图标实测」。

## 卷图标实测（B5c）

有界实验在临时 UDRW 映像上完成，未触碰产品链：

1. `hdiutil create -format UDRW` 产出可写中间映像，挂载后放入 `.VolumeIcon.icns`。
2. `SetFile -a C <mountpoint>` 写入卷根 FinderInfo 自定义图标位（attributes 串出现 `C`）。
3. `hdiutil detach` → `hdiutil convert -format UDZO` → 只读重挂：`GetFileInfo -a` 仍显示 `C` 位，`.VolumeIcon.icns` 字节完好。

结论：机制可行，但采纳需要 dmg.sh 增加「UDRW → 可写挂载 → SetFile → UDZO 转换」阶段，违反 ADR-0492 D1 的「一次只读 `hdiutil create`」约束，且 `SetFile` 依赖 Command Line Tools。内测 DMG 的收益不抵链复杂度；公开发布链评估时连同公证一起重估（ADR-0492 D7）。

## Verification

- 已验证：`pnpm run test:packaging-sage` 纯契约套件 PASS（13/18 执行项）。
- 已验证：`dmg.sh --execute` 真实构建 v3 DMG（staging 已签名 0.1.7 app 载荷，`PACKAGING_RELEASE_ROOT` 指向临时目录，不触碰已晋升的 0.1.7 发布件）。`hdiutil verify` VALID；`verify-dmg-volume` 输出 `sage.dmg-volume-inventory.v3` 五项；回执 `sage.dmg-receipt.v3`；`assertDmgReceipt` 通过。
- 已验证：挂载卷根精确五项；指引文件 sha256 `c6b42b81…` 与入库字节一致；Finder 窗口截图显示背景图、「安装 Sage / 把 Sage 拖进 Applications 文件夹」、Sage.app、Applications、「打开 Sage 前请阅读.txt」图标与状态栏「3 个项目」。证据：[evidence/2026-11-16-dmg-v3/](evidence/2026-11-16-dmg-v3/)（Finder 截图、v3 卷清单、v3 回执）。
- 已验证：`tsc --noEmit` 退出码 0；build-stamp/settings/readout 相关 6 个 spec、110 项测试通过。
- 未验证：`accept-dmg` 全链——它只接受 `packaging-sage/release/` 内的最终 DMG（D4 目录守卫），测试映像在临时目录故未跑安装启动相；该相留待 0.1.8 正式映像执行。Finder 截图经 OCR 核对文字与图标，未做像素级美学复核。

## Consequences

- 已出货映像不受影响：0.1.6 保持 v1、0.1.7 保持 v2，验收端双向兼容。
- 卷根第五项使 Finder 状态栏显示「3 个项目」（两个隐藏条目不计），符合预期。
- 「关于 Sage」面板在开发构建（无 `sage-build.json`）下显示「开发构建」，不猜签名姿态。
- 0.1.8 映像仍需人工签名信任门；本批不含新映像。
