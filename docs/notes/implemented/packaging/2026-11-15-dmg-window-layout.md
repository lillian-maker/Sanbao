---
title: DMG 安装窗口版式——纯函数生成 .DS_Store，卷内容合同升到 v2
doc_type: other
module: packaging-sage
topic: dmg-window-layout
status: implemented
created: 2026-11-15
updated: 2026-11-15
owner: self
source: human+ai
---

# DMG 安装窗口版式

- ADR：[ADR-0492](../../../adr/ADR-0492.md)。
- 计划：[Sage 产品壳与桌面端 UI/UX 深度改良](../../../plans/2026-11-15-sage-shell-uiux-overhaul-plan.md) 的批次 B5。
- 打包链边界：[ADR-0271](../../../adr/ADR-0271.md)。本记录不改变「本机自签、未公证、仅内测」的事实。

## Problem

用户打开 `Sage-0.1.6-internal-arm64.dmg` 时，Finder 给出一个默认列表窗口：两个条目，没有说明，没有指向。
这是用户接触产品的第一个画面，它没有说明下一步做什么。

打包链对卷内容有精确合同：卷根只允许 `Applications` 与 `Sage.app`。
常见做法是把映像挂成可写卷，用 AppleScript 或 dmgbuild 让 Finder 写 `.DS_Store`。
这条路在本仓有三个问题：

1. 它要求一次可写挂载。现有流程是一次 `hdiutil create` 直接产出只读映像。
2. Finder 写出的 `.DS_Store` 不可预测，校验器无法断言它的内容。
3. macOS 26.2 起 AppleScript 设置背景返回 -10006；dmgbuild 1.6.7 之前写出的映像在 26.2+ 上背景空白。

## Decision

1. **`.DS_Store` 是纯函数**。`packaging-sage/scripts/dmg-window-layout.mjs` 由卷名和版式常量算出全部字节。它不读挂载卷，不联网，不依赖 Python。编码器是 `ds-store 1.3.1` + `mac-alias 2.2.2` 写入逻辑的窄移植。
2. **背景图入库**。`packaging-sage/dmg-window/background.png` 是 1280 × 960、144 dpi 的 PNG。`render-dmg-window-background.mjs` 用 macOS `sips` 从版式常量重新绘制它。箭头位置由图标坐标推出。
3. **卷根四项**：`.DS_Store`、`.background/`（只含 `background.png`）、`Applications`、`Sage.app`。`dmg.sh` 在 `hdiutil create` 之前把前两项写进 payload，新增步骤名 `window-layout`。
4. **校验是精确的**。`inspectDmgWindowLayout` 重算 `.DS_Store` 并逐字节比较；背景图必须等于入库字节；`.background` 不得有第二个文件。
5. **合同升版**。新映像写 `sage.dmg-volume-inventory.v2` 与 `sage.dmg-receipt.v2`，卷清单 4 项。`accept-dmg.mjs` 与 `verify-candidate.mjs` 继续接受 v1 回执和两项卷根，因为已出货的 0.1.6 映像是这个形状。
6. **未验证的话不上出货面**。背景图只写「安装 Sage」和「把 Sage 拖进 Applications 文件夹」。首次打开被拦截时的处理办法没有在隔离属性下实测，所以不写进图里。

### 实测事实（macOS 26.5.2，2026-11-15）

| # | 事实 | 实测方法 |
| --- | --- | --- |
| 1 | `.DS_Store` 含 `pBBk` 书签记录时背景空白，图标位置仍生效 | 同一版式，带与不带 `pBBk` 各建一个映像并打开 |
| 2 | 别名里的卷名必须等于实际卷名；不等则背景空白 | 用卷名 A 的 `.DS_Store` 建卷名 B 的映像 |
| 3 | 别名里的文件 ID 与日期不被读取 | 用固定值合成的别名建映像，背景正常 |
| 4 | 图标坐标是图标中心，原点在内容区左上 | 背景图画刻度线对照 |
| 5 | 144 dpi 的 PNG 按半像素尺寸绘制 | 1280 × 960 的图铺满 640 宽内容区且清晰 |
| 6 | 标签页栏、路径栏、状态栏跟随用户自己的 Finder 设置 | `.DS_Store` 里写了关闭，本机三者仍显示 |
| 7 | 同名卷已挂载、新卷落到 `/Volumes/… 1` 时背景仍显示 | 同时挂载两个同名映像并打开第二个 |

事实 6 决定了窗口高度：三条栏全显示时内容区约 316 pt，图标标签最低到约 290 pt。

### 验证

- Node 移植与参照库逐字节一致：三个卷名各比较一次，`cmp` 无差异。
- 黄金摘要 `bb1b1661…2f4576`（卷名 `Sage 0.1.6 Internal`）在三处相同：参照库输出、测试常量、Finder 实际打开过的映像内的文件。
- `pnpm run test:packaging-sage`：13 个 pure 合同通过（共登记 18 个）。
- 用已签名的 `staging/Sage.app` 副本在隔离根执行 `dmg.sh --execute`：退出码 0，回执 `sage.dmg-receipt.v2`，卷清单 4 项。
- 对该映像执行 `accept-dmg.mjs`：`sage.packaged-acceptance.v1`，`passed: true`。
- 对该映像执行 `verify-candidate.mjs`（cold-start、refusal）：`passed: true`，11 条断言。
- 对已出货的 v1 映像（SHA-256 `326e4835…`）执行新版 `accept-dmg.mjs`：`passed: true`，卷根两项。
- Finder 截图：[签名映像的安装窗口](evidence/2026-11-15-dmg-window-layout-finder.png)。

隔离根位于仓库外的临时目录。`packaging-sage/release/` 与 `packaging-sage/staging/` 的既有内容没有被改写。

## Alternatives considered

- **可写挂载 + AppleScript**：否决。macOS 26 上返回 -10006；并且需要图形会话。
- **构建时调用 dmgbuild（uv + PyPI）**：否决。签名链会依赖网络和 Python；它仍要可写挂载；输出含挂载时刻的文件 ID，校验器无法重算。
- **入库一个 `.DS_Store` 二进制**：否决。事实 2 说明它与卷名绑定，而卷名带版本号，每次升版都要重新制作。
- **多分辨率 TIFF**：否决。`tiffutil` 的输出每次不同，无法用摘要钉住；144 dpi PNG 实测等效。
- **卷清单保持 v1、只放宽条目数**：否决。回执形状变了却不升版，旧校验器与新回执会互相误判。
- **顺手加卷图标**：未做。它需要给卷根写 FinderInfo，一次 `hdiutil create -srcfolder` 做不到。

## Consequences

- 没有产出新的发布映像。已出货的 0.1.6 映像仍是无版式的 v1 形状。下一次按完整链打包时自动带上版式。
- 今天的界面改动（ADR-0491）不在任何已签名映像里。签名步骤需要人工通过 SecurityAgent 信任门，本记录没有执行它。
- `sage-build.json` 的 packaging definition 摘要覆盖整个 `packaging-sage/`，所以下一次构建的该摘要会变化。
- 升级卷名（版本号）不需要任何人工步骤：`.DS_Store` 随卷名重算。
- 改版式常量或文案时要做三件事：重新渲染背景图、在 Finder 里打开一次新映像、更新测试里的两个摘要。
- 未验证：深色模式下的实际观感（标签对比度已由测试计算钉住，未截图）；macOS 26.5.2 之外的系统版本；非 Retina 显示器。
