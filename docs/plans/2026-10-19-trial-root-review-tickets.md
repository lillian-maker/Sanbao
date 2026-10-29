---
title: trial 根边界对抗复核遗留票（六条，2026-10-19 登记）
doc_type: workflow
module: sage-shell
topic: trial-root-review-tickets
status: draft
created: 2026-10-19
updated: 2026-10-19
owner: self
source: human+ai
---

# trial 根边界对抗复核遗留票（六条）

- 来源：sage-ec 对 `6e1d716b`（trial 根边界）、`364e972d`（canonical 复检）、`140e61fc`（驱动）的四维度对抗复核，24 条总 finding；sage-71 于 2026-10-19 triage 裁定为「延后开票」的部分。
- 已闭合、不在此列：#7、#10、#11 由 `b1357c25` 修复；#9 前半已随同日提交修复（驱动入口 `root-not-fresh` 前置断言）；#12 已在 ADR-0371 机器面、README 与 `decisions.json` 订正。
- 票面状态由本文件承载；执行进度以各票的验证命令输出为准，不以本文文字为准（[ADR-0009](../adr/ADR-0009.md)）。

## TRT-1 · trial policy 的路径级 I/O 不绑定被验证的 inode（#1）

- **状态（2026-10-29）**：**已落地**（`308237b9` + `prepareTrialRoot` 补齐）。`provisionTrialPolicy` 与 `prepareTrialRoot` 均改用 `plainFileKind`（`lstatSync` 不跟随符号链接）与 `readPlainFile` / `writePlainFile`（`O_NOFOLLOW` 描述符读写），`test/trial-mode.spec.ts` 覆盖 symlink 与非普通文件拒绝。
- **前提**：能往 `$SAGE_ROOT` 写入 symlink。该根 0700、属主为运行用户，因此攻击者已拥有该根完整写权；本票不新增攻击面，只消除「检查与使用之间路径可被换面」的不一致。
- **后果**：`provisionTrialPolicy` 的 `existsSync`/`readFileSync`/`writeFileSync` 与 `prepareTrialRoot` 的 `existsSync`/`readFileSync`/`renameSync` 都是路径级调用；symlink 换面可把一次写入导出数据根。marker 侧（`trial-root-marker.ts:42`）已做 `lstat`，policy 侧是同一根上唯一不做的一处。
- **最小改法**：policy 三处读写打开前先 `lstatSync` 判类型，非普通文件一律拒绝；写入走 `openSync(path, 'wx'|'r+', …, O_NOFOLLOW)` + fd 写。
- **落点**：`apps/sage-shell/src/main/trial-mode.ts:278-299`、`:427-448`。

## TRT-2 · marker 原子写的临时文件可被 symlink 劫持（#4）

- **状态（2026-10-20）**：**已落地**（`308237b9`）。临时名改用 `randomUUID()`，写入用 `O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW`（`0o600`），见 `test/trial-root-marker.spec.ts`（7 条用例）。
- **前提**：同 TRT-1，需根内写权。
- **后果**：临时名 `${path}.${process.pid}.tmp` 可预测，`writeFileSync` 默认 `w` 模式跟随 symlink；预置链接可把一次写入重定向。reader 的 `lstat` 与 `readFileSync` 也是两次路径解析。实际危害有限：`renameSync` 搬走的是链接本身，marker 路径变 symlink 后读取判 `invalid`，启动 fail closed。
- **最小改法**：临时名加高熵随机后缀，写入用 `flag: 'wx'` 独占创建。
- **落点**：`apps/sage-shell/src/main/trial-root-marker.ts:84-86`。

## TRT-3 · bundle 预检失败早于根模式判定与 Electron 路径配置（#6）

- **状态（2026-10-20）**：**已落地**。`apps/sage-shell/src/main/index.ts:1945-1952` 已将 `configureElectronPaths(paths)` 移到 `assertDesktopBundleAvailable()` 之前。
- **前提**：dev 构建缺 renderer bundle（`SAGE_DESKTOP_BUNDLE` 为空）。打包产物恒有 bundle，不触发。
- **后果**：`assertDesktopBundleAvailable()` 在 `decideTrialRoot` 与 `configureElectronPaths` 之前抛出；catch 等待 `app.whenReady()`，Chromium 以默认 `userData`（`~/Library/Application Support/Sage`，与默认数据根同址）初始化并可能写入。缺陷先于 `6e1d716b`（`13c33fdd` 引入）。
- **最小改法**：把 `configureElectronPaths(paths)` 移到 `assertDesktopBundleAvailable()` 之前；失败分支因此写进配置后的 `electron/` 子树。
- **落点**：`apps/sage-shell/src/main/index.ts:1667-1695`。

## TRT-4 · 根认领不是根上第一个特权写，也不与其他认领原子（#2/#3/#5/#8 合并）

- **状态（2026-10-29）**：**已落地**（[ADR-0410](../adr/ADR-0410.md)）。`prepareTrialRoot` 在写 `trial-root.json` 前对 `trialOrganizationPolicyFile` 与 `organizationPolicyFile` 均执行 `validateExistingTrialPolicy`（身份与有效期校验，拒绝路径零写），且先写 `trial-root.json` 再执行 `renameSync`；`bootstrap()` 在 `installBundledProfileTemplate` 之前、`main()` 在 `host.start()` 之前调用 `claimAndProvisionTrialRootSync`，`assertBundledProfileAdmissibleSync` 对已持合法 `trial-root.json` 的根放行根级 `trial-root.json` 与 `trial-organization-policy.json` 普通文件；三种中断与拒绝组合均由 `test/trial-mode.spec.ts` 覆盖。
- **前提**：进程在 bootstrap / `main()` 的写序列中途被杀死。
- **后果**（同一根本问题的四种表现）：
  1. #2：marker 晚于 profile 安装（`index.ts:1729` 先于 `:1174`）。中断后根有 profile、无 marker、无 policy。trial 下次判 `production-root-detected`，拒绝自己的根；生产接受该根。无 policy 继承（trial policy 尚未写过）。
  2. #3：marker 晚于 policy rename（`trial-mode.ts:445` 先于 `:447`）。中断后根有 trial policy、无 marker。生产接受但读 `organizationPolicyFile`（已 rename 走），无继承；后果仅是根被两模式先后认领。
  3. #5：#5 与 #8 中的「policy 拒绝发生在 marker 写入与 Host 启动之后」。单独一份 identity 不符的 `trialOrganizationPolicyFile` 不被 `prepareTrialRoot:430-433` 拦截（它只查两路径同时存在）；流程写 marker 后 `provisionTrialPolicy` 拒绝。一次拒绝的启动把该根永久标成 trial，此后生产拒绝该根。
  4. #8：`host.start()` 早于 trial 激活块；拒绝路径不是零写。
- **最小改法**：在 `decideTrialRoot` 接受之后、任何其他根写入之前写 marker；将 `provisionTrialPolicy` 的 foreign/expired 校验前移到同一处，先校验再写 marker。
- **验收必须重跑的三种中断组合**：① profile 安装中；② policy rename 中；③ 单份外来 trial policy（不写 marker 即拒绝）。
- **落点**：`apps/sage-shell/src/main/index.ts:186-188`、`:162-1201`、`:1711-1734`；`apps/sage-shell/src/main/trial-mode.ts:422-448`。

## TRT-5 · marker「三字段精确校验」措辞过强（#13，文档债）

- **状态（2026-10-20）**：**已落地**（`39d45d87`）。`docs/notes/implemented/security/2026-10-19-trial-root-boundary.md:31` 已订正为「三字段**值**精确校验——多余键不判非法（`schemaVersion` 已钉版本，保留前向兼容）」。
- **事实**：`trial-root-marker.ts:50-60` 只校验 `schemaVersion` / `mode` / `createdAt` 三个已知字段的值，不检查对象键集合，多余键被接受；实施 Note `:30` 写「三字段精确校验」。
- **后果**：文档声明的严格度高于实现，后续读者会把「多余键判非法」当成既有保证。无运行时后果。
- **处置**：只改文档。Note 改为「三字段值精确校验，多余键不判非法」并说明理由（`schemaVersion` 已钉版本，保留前向兼容）。

## TRT-6 · 真机与旧构建读数只有 prose 转述（#14，文档债）

- **状态（2026-10-20）**：**已落地**（`39d45d87`）。`docs/notes/implemented/security/2026-10-19-trial-root-boundary.md:64-78` 已补入「一次性读数，无留存」声明及 5 步重跑参数。
- **事实**：trial-root Note `:62-70` 的真机读数、`:110-124` 的旧构建差分「红证据」，全部是文字转述；`git ls-files` 无对应 stdout / stderr / 根快照 / 重放脚本。违反「不接受口头验收」。
- **后果**：任何人无法独立重放这些读数；结论可信度依赖作者陈述。
- **处置**：只改文档，诚实标注「一次性读数，无留存」，并附可重放命令与场景参数（Electron 启动方式、根构造步骤、差分构建的取法）；**不事后伪造证据**。
- **附带标注**：p4 读数的根 `sage-cred-KQkUip` 含 `drifts/`、`harness/` 与 `bundled profile existing`，**根非 fresh**——该批读数（`tmp/outputs/trial-first-run-p4-20261019/packaged-first-run-result.json`）标注「读数有效性待新根复跑确认」。
