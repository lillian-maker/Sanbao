---
title: "本机技能文件夹导入：picker 读包、files 载荷走 install-extension 治理写"
date: 2026-11-21
status: implemented
adr: ["ADR-0517"]
---

## Problem

W9-B-2 之后，「添加本机技能」表单仍是纯声明路径： name/id 两个输入框写一条 `install-extension` 声明回执，但没有文件入口——声明行留在已安装视图，运行时 roster 按 `SKILL.md` 存在性过滤后永远不会出现。用户以为装了技能，实际没有本体。

## Decision

1. **新模块 `local-skill-import.ts`**：`readPickedSkillBundle(files)` 读 picker 给出的 `File.webkitRelativePath`，剥掉被选根目录名得到包内相对路径，逐文件 `text()` 读取。复用 A06 先例（知识库导入：renderer 只负责 pick+read，main 负责治理写），不新增路由。
2. **契约镜像前置**：路径必须过 `SKILL_INSTALL_PATH`（与 wire 同一正则，import 自 `contracts.ts`），禁 `..`/空段；单文件 ≤64K 字符、总量 ≤256K、≤16 文件——全部用 wire 同一常量。越界条目进 `skipped` 名单并在 UI 明示数量；SKILL.md 本体越界则整体具名拒绝。
3. **根 SKILL.md 是硬门槛**：缺失/为空 → `skill-manifest-missing`；超限 → `skill-manifest-too-large`。没有 SKILL.md 的文件夹不是技能包，不产生任何写。
4. **frontmatter 预填**：`name:`/`version:` 提取后预填 id（slug 化，失败回退目录名 slug，再失败留空由用户手填）与 version；displayName 恒为所选目录名。字段仍可编辑。
5. **UI**：技能表单内新增「选择技能文件夹」（`<input type="file" webkitdirectory>`，ref 回调设属性避开 React 未知 prop）；无 bundle 时「保存到本机」禁用并带具名原因；菜单提示从「导入 ZIP 或 SKILL.md」改为「选择包含 SKILL.md 的技能文件夹」——ZIP 从未被支持，不再声称。
6. **写路径不变**：保存仍走 `addLocalItem` → `install-extension`（files 载荷），物化、roster 过滤、具名拒绝全部复用 W9-B-2。

## Alternatives considered

- **新增 `/.sage/` pick 路由由 main 读目录**：多一条受管路由与 matrix 记录，换来的是 main 侧对话框；renderer `webkitdirectory` + `file.text()` 已是仓内 A06 先例，更简单且不跨边界传文件内容之外的新事实。
- **保留纯声明路径并标注「仅登记」**：声明行对运行时零效果，保留只会继续制造「已安装」假象；改为必须带文件包。
- **静默跳过不合规文件**：会丢用户内容且不告知；改为 `skipped` 名单 + UI 明示数量。

## Consequences

- 技能「添加本机」从声明-only 变为真实安装：文件物化进 `<harnessHome>/skills/<id>/`，roster 在快照刷新后出现。
- 插件表单不变（无安装链，声明语义照旧）；「通过 Qoder 创建」仍打开同一表单但技能保存现在强制要求文件夹。
- 已知边界：`addLocalItem` 先写 session bag 再等 wire 回执，wire 拒绝时 bag 行残留为可删除的会话内声明行（既有乐观 UI 行为，市场安装同此）；`webkitdirectory` 是 Chromium 私有属性，Electron renderer 支持，jsdom 测试经 `defineProperty` 注入。
- 运行时发现时延（文件落盘 → snapshot 可见）属 harness watch 行为，留待 DMG 实机测量，不在本切片声称。

## Verification

- `test/local-skill-import.spec.ts` 8 用例：路径剥离、不可表示路径跳过、缺/空/超限 manifest、文件数与总量上限、非 manifest 越界文件跳过、id 回退、空选择。
- `desktop-extensions.spec.tsx` 新增 3 用例：完整 pick→保存→wire files 载荷（含 skipped 明示与 frontmatter 预填）、缺 SKILL.md 具名拒绝且禁用保存零写、插件表单无 picker。
- `pnpm run gate`（quick）结果见提交说明。

## Follow-up · 真机 FileList 修复（同日 DMG 走查发现）

- **缺陷**：`onChange` 先取 `event.currentTarget.files` 再置 `value=''`。Chromium 的 FileList 是活引用，清空 value 会**原地**清空已捕获列表——`pickSkillFolder` 收到 length 0 静默 return，表单无任何反馈。jsdom 的 files 是静态注入数组，37 个 spec 无法复现。
- **修复**：`Array.from(...)` 在清空前快照为数组；`pickSkillFolder` 形参改为 `readonly PickedFileLike[]`。`observed-pages.tsx` 的单文件导入取 `files?.[0]` 得到的是 File 对象快照，不受影响，未改。
- **回归 spec**：desktop-extensions 新增用例用 getter + `live.length = 0` 仿真原地清空语义——旧实现下该用例红、新实现绿。
- **教训归类**：P-06（把平台行为当常量）——jsdom 语义被当成了 Chromium 语义；picker 类交互的验收必须过真机。

## Follow-up 2 · 真机 ref 未接线修复（同日第二轮 DMG 走查发现）

- **缺陷**：`<input>` 的 ref 回调只 `setAttribute('webkitdirectory')`，从未给 `skillDirInputRef.current` 赋值——「选择技能文件夹」按钮的 `?.click()` 恒为 no-op，**任何构建下按钮都打不开选择器**。上一轮走查里用户看到的对话框来自 CDP 直点 input 的旁路，不是按钮路径；spec 全部直接 `dispatchEvent` 绕过按钮→ref→click 链。
- **修复**：ref 回调内补 `skillDirInputRef.current = element`。
- **回归 spec**：spy `input.click` 后点击按钮断言恰好一次——旧实现下为 0 次。
- **教训归类**：P-06 同族的另一面——测试注入点（dispatchEvent）与真实入口（按钮）之间的接缝没有被任何 spec 覆盖；UI 入口类修复必须有一条「点击真实控件」的用例。

## Follow-up 3 · DMG 实机运行时发现验证（dmg06-w9c 安装产物）

- **编译产物核对**：运行中 DMG 的 `desktop-bundle.js` 同时含回调 ref 赋值与 `Array.from` 快照——两处 picker 修复均在出货面。
- **运行时发现已证**：会话日志显示 `skill` 工具以 `walkthrough-probe` 解析成功，`tool/result` 的 base directory 为 `<harnessHome>/skills/walkthrough-probe`；同一日志含「available skill catalog changed」系统提醒，证明 watcher→会话的目录刷新链路工作。该技能无 `skills.json` 声明仍被模型调用——声明层只影响 picker 可见性，不影响运行时发现。
- **picker 可见性边界（诚实记录）**：`skills/snapshot` 桥端点以空 scope 调 `ctx.skills.snapshot({})`，只收集 global 层；skill-filesystem 挂在 preset 层，其 user-dsh/user-agents 技能不进该快照。picker 中的运行时技能实际来自两部分——global 层（本走查为 skill-office 7 条 bundled）+ Sage roster（声明行∩文件存在，91 preset + 2 user）。无声明的文件系统技能对模型可用但不进 picker 列表（少报方向，诚实安全）。
- **时延未实测**：watcher 默认 200ms 稳定阈值 / 100ms 轮询；本走查根的 session/send 被 `matrix-pair-not-found` 拒绝（版本与运行时发布不匹配告警），新写入技能的调用时延未能在真机会话中测得。
- **picker 原生对话框**：ref 修复后的真机点击链路（按钮→input.click→系统对话框→change）尚无成功走查记录；编译产物正确性已证，交互验收待下一轮实机。
