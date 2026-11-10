# 桌面端状态机审计 · 进度（自动保存，供会话中断后续作）

更新：2026-11-10 00:2x

## 已完成
- 第 0 步 1–2：agent-desktop 1.2.0；permissions：accessibility granted / screen_recording granted / automation unknown。skills 已读并存为 skill-desktop.md / skill-macos.md。
- 仓库基线：main @ e37e621b（批 0/1/2a/3 已提交；.scratch/** 在 .gitignore 白名单内 → 永远不要 git add 本目录）。

## 进行中：第 0 步 3（构建 dmg 并安装）
打包链（packaging-sage/README.md「Commands」）：
1. `pnpm --dir apps/sage-shell build`
2. `bash packaging-sage/produce-inputs.sh --replace`
3. `bash packaging-sage/assemble.sh --app-runtime packaging-sage/staging/input/app-runtime --profile-template packaging-sage/staging/input/profile-template`
4. `bash packaging-sage/sign-local.sh --app packaging-sage/staging/Sage.app --execute`
5. `bash packaging-sage/dmg.sh --app packaging-sage/staging/Sage.app --execute` → `packaging-sage/release/Sage-0.1.1-internal-arm64.dmg`
6. `node packaging-sage/scripts/accept-dmg.mjs --dmg <dmg> --evidence packaging-sage/staging/dmg-06-acceptance-<run> --expect-source-commit <HEAD 40 位>`
7. 安装：hdiutil attach → cp -R Sage.app /Applications（覆盖已有 /Applications/Sage.app，这是 0.1.1 旧构建）→ detach
8. `agent-desktop list-apps` 取 Bundle ID；之后统一 `launch <bundleId>`
9. 记录环境：macOS 版本（sw_vers）、芯片（uname -m）、应用版本（Info.plist CFBundleShortVersionString + 批次提交）
10. 自检：snapshot / click / type / screenshot 各一次

用户已知悉：打包走现有链不改配置，无需再问；改配置、签名、提交、推送才要问。

## 之后
- 第 1 步：枚举 apps/sage-shell/src/product/app/desktop/*.tsx 的 useState/条件渲染 → state-machines.csv（每变量一行归一个状态机）、matrix.csv（状态×事件）、combos.csv；每个状态机 Mermaid 图；写 audit-check（node 脚本，非零退出），先用故意缺行台账验证报错。
- 第 2 步：实测台账 transitions.csv（snapshot_id、截图路径、六维结论、macOS 习惯、无障碍）。
- 第 3 步：cards.csv / visual.csv（卡片类型从代码枚举；飞书卡片为第三方渲染）。
- 严重度 P0–P3，根因 文件:行；第 4 步修 P0/P1 → 重打包复验；第 5 步独立复核子 Agent；第 6 步 plan.md / report.md（数字只引用 audit-check 输出）。

## 台账文件约定（本目录）
state-machines.csv / matrix.csv / combos.csv / transitions.csv / cards.csv / visual.csv / issues.csv；shots/ 存截图；snapshots/ 存 snapshot JSON；audit-check.mjs。

## 事故记录（2026-11-10 00:4x）
- 第二次 assemble 链仍在运行时，我误判其已结束（读到的是第一次失败链残留的 exit 1），并删除了 `.packaging-input.lock`。assemble 本体已完成（日志：next step is an explicit signing plan），但在释放锁时因锁目录不存在报错退出，sign/dmg 未跑。处置：不重跑 assemble，直接对已装配的 staging/Sage.app 跑 sign-local → dmg；若 sign/dmg 自检拒绝该 bundle，则 --replace 重新装配。教训：判断后台链是否结束只能看进程，不能看日志尾。

## 第 0 步 3 进度（2026-11-10 00:45）
- 已完成：build → produce-inputs → assemble → sign-local → dmg。产物：packaging-sage/release/Sage-0.1.1-internal-arm64.dmg（379243066 B，00:45，含批 0–3 改动，源提交 e37e621b）。
- 下一步：hdiutil attach 该 dmg → 覆盖安装到 /Applications/Sage.app → detach → `agent-desktop list-apps` 取 Bundle ID → 记录环境（sw_vers / uname -m / Info.plist 版本）→ 自检（snapshot/click/type/screenshot）。
- 可选：accept-dmg.mjs --expect-source-commit $(git rev-parse HEAD) 作为 DMG-06 证据（非审计必需）。

## 第 0 步 完成（2026-11-10 01:05）
- 安装：/Applications/Sage.app = 0.1.1 (com.lute.sage)，来自新 dmg（sha256 9a379153e6ab97f4…）。旧 0.1.0 备份在 backup/Sage-0.1.0-prev.app。
- 环境：environment.txt（macOS 26.5.2 / Apple M2 arm64 / 0.1.1 / Retina 2560x1600 / Light）。
- **启动坑 1（工具侧）**：Devin 终端带 `ELECTRON_RUN_AS_NODE=1`。直接跑二进制或 agent-desktop launch 都要 `env -u ELECTRON_RUN_AS_NODE`。
- **发现 F-001（产品，P1 候选）**：默认数据根 `~/Library/Application Support/Sage` 已有非试用 policy → 试用构建启动即弹原生对话框「Sage 启动失败 / sage shell: trial mode refused — foreign-policy-present」，点「好」退出。原始内部码直出、无出路、对话框 AX 不可达（list-windows accessible=false，snapshot WINDOW_NOT_FOUND）。截图 shots/s0-launch-refused.png。根因待定位：main/index.ts bootstrap → claimAndProvisionTrialRootSync。
- 审计启动方式（避开 F-001，等价于 accept-dmg 的做法）：`env -u ELECTRON_RUN_AS_NODE agent-desktop launch com.lute.sage --env SAGE_ROOT=/private/tmp/sage-audit-root-20261110`。主窗口 w-27906（1280x840），pid 44278。
- **工具坑 2**：app 会 spawn 同一二进制的 harness 子进程（pid 44633），`--app Sage` 报 AMBIGUOUS_TARGET。统一用 `--window-id w-27906`（窗口 id 随窗口生命周期变，重启后重取）。
- **工具坑 3**：Sage 不在前台时 AX 树不可读（accessible=false / ACTION_NOT_SUPPORTED）。每次 snapshot 前 `osascript -e 'tell application id "com.lute.sage" to activate'`（focus-window 不接受 w-id 参数，用法待查）。
- **工具坑 4**：`type` 在任务输入 textarea 上 ACTION_FAILED（AXSelectedText 不生效）；用 `set-value` 写全文，`get` 读回验证。
- 自检：snapshot ✓(s1p7bpndat8cim) click ✓(扩展→扩展管理) set-value ✓(读回一致) screenshot ✓(shots/selftest-*.png)。
- UI 源：apps/sage-shell/src/product/app/desktop/*.tsx 46 个 + product/app/*.tsx 1 个；useState 358 处。

## 第 1 步 完成（01:10）
- 脚本：gen-inventory.mjs（枚举）/ classify-machines.mjs（12 状态代码判定）/ gen-combos.mjs / classify-matrix.mjs（矩阵格判定 + diagrams + transitions 骨架）/ audit-check.mjs（--dir 可指向副本；负测试通过）。
- 计数：见 audit-check-step1.json；report.md 已写第 1 步段。
- 下一步（第 2/3 步前置）：gen-cards.mjs 从代码枚举卡片类型 → cards.csv；再写 drive.py（agent-desktop 驱动器：activate → snapshot → 操作 → snapshot → screenshot → 立即写 CSV）。

## 第 2 步 进行中（01:25）
- drive.py 三阶段：`pages`（已完成，pages.json 19 页）→ `events`（后台运行中，events.json；每页 Esc/⌘Z/重复触发/纯键盘/右键/最小尺寸/最小化恢复/全屏/切换窗口 + 全局 ⌘,/菜单栏/红绿灯/⌘W/关闭重开/⌘Q 重开）→ `scenarios`（待跑：quick-start 链路 + 每页按钮探索 + 设置/用量/通知）。
- 早期读数：最小窗口 880x600（resize 400x300 被钳制）；⌃⌘F 全屏未生效（bounds 不变，待核对红绿灯 Full Screen 按钮）；工作区页 2 个无名 menuitem（原生 select 空选项，a11y）；右键无菜单（ACTION_FAILED）。
- 之后：fill-ledgers.py 把 pages/events/scenarios 写入 transitions.csv / matrix.csv / combos.csv；再 cards（第 3 步）：对卡片截图裁剪 + visual.csv + 对比度脚本。

## 第 2/3 步 进行中（01:55）
- events.json 完成（含 events-fix 修正 Esc/⌘Z/重复触发 的页面错位：根因是 goto 里第二次 snapshot 作废了 refs；已改为先全量后交互）。
- scenarios 后台运行中（drive-scenarios.out）。quick-start 链路在安装包上走通：空草稿禁用 → set-value → 开工确认卡（取消开工/开始执行）→ 会话 → 回合失败「这次调用没有可用的凭证」→ 前往模型设置。
- 已写：fill-ledgers.py（证据→台账）、png.py（纯 Python PNG 裁剪/拼接/对比度）、cards-capture.py（卡片裁剪，亮/暗 × 常用/最小）。scenarios 结束后依次跑：fill-ledgers.py → cards-capture.py → 生成 visual.csv（判定脚本 + 人工看拼图）。
- 不能并发跑两个驱动器（同一个 app）。

## 03:0x 状态
- scenarios.json 207 条；fill-ledgers 已跑一次：transitions 151 已测/212 阻塞；matrix 534 已测/786 阻塞（其中 _global 事件与右键因 after 为空被误判阻塞 → 需放宽 fill 规则：有 before+verdict 即已测；设置/用量/通知三页 130 行需补跑 events-overlay）。
- cards-capture 第二轮运行中（cards-capture2.out）：已修 radiobutton tab、候选宽度、明暗模式 combobox(select dark/light)。完成后：gen-visual.py → 看 shots/compare/*.png 填 visual-manual.json → 再 gen-visual.py。
- 待办：events-overlay（账号与设置/用量/通知中心）+ 新任务 explore（取消开工）；issues.csv；fill 放宽；report/plan。

## 发现登记（待写 issues.csv）
- F-002 P1：侧栏「新任务 ⌘N」在已有活动事项时渲染会话页而非首页输入（page.tsx:457 `session === undefined ? <HomeContent> : <DesktopSessionView>`）；无「开始新任务」出路。证据：pages.json 新任务(初次) vs cards 捕获「新任务-默认」含「缺少凭证/任务脉络」。
- F-003 P2：原始错误码直出 UI：用量弹层「用量读数未接通（usage-provider-unavailable）」、通知中心「notification-store-unavailable」、扩展市场「extensions-home-absent」、会话「MISSING_CREDENTIAL · llm-deepseek…」。帧 83 规定错误码只在帮助与诊断。
- F-004 P2(a11y)：设置「明暗模式」原生 select 选项为 light/dark/system 英文原值；工作区页 2 个无名 menuitem（原生 select 空选项）。
- F-005 P2：右键无上下文菜单（11 页 right-click 均 ACTION_FAILED/无菜单），而代码有 desktop-context-menu。
- F-006 P2：⌃⌘F 全屏快捷键无效（bounds 不变）；红绿灯 Full Screen 按钮待核。
- F-001 P1：启动即「trial mode refused — foreign-policy-present」原生对话框，内部码直出、无出路、AX 不可达。
- 其他：菜单栏只有 Apple/Sage/File/Edit/View/Window，无 Help；Sage 菜单项英文（About Sage/Hide Sage/Quit Sage）夹一个中文「退出并保留窗口」；⌘, 有变化（待核是否打开设置）。

## 04:1x 第 2/3 步台账完成；audit-check 仅剩 3 条 P1 未修（F-001/F-002/F-003）
- 第 4 步计划：F-003 去掉 UI 内原始码（session-view.tsx:506 turn-failure-raw、:292 EffectiveContext sha、desktop-sidebar-shell.tsx:74、notification-center-page.tsx:165、usage-billing-page.tsx:49/110/150/162）；F-002 page.tsx 新任务导航强制首页（forceHome）+ quick-start 在有活动上下文时也可开新事项；F-001 main/index.ts 启动拒绝改为中文可操作对话框。
- 修完：pnpm typecheck + 相关 spec → 重打包（build→produce-inputs --replace→assemble --replace→sign-local→dmg --replace，看进程判断结束！）→ 覆盖安装 → 复验脚本 → issues.csv 状态「已修复并复验」→ audit-check PASS → report.md/plan.md → 独立复核子 Agent。

## 04:4x 第 4 步 修复中
- 代码改动（未提交）：page.tsx composeNew（F-002）；session-view.tsx 去 turn-failure-raw 与 EffectiveContext sha（F-003）；sidebar/notification/usage-billing 原因码改 data-reason（F-003，测试同步改）；main/index.ts 启动拒绝中文可操作文案（F-001）。tsc 0 错；test/product-app 520 passed。
- 打包链后台运行（/tmp/sage-pkg2-*.log，结束标志 /tmp/sage-pkg2-done.log）。完成后：覆盖安装 → verify-fixes.py（F-001 不带 SAGE_ROOT 启动读对话框文字；F-002 goto 新任务 应为首页；F-003 会话错误卡无 MISSING_CREDENTIAL、用量弹层无 usage-provider-unavailable）。
- 独立复核子 Agent 已启动（id 472ef3e2）。

## 05:0x 完成：audit-check PASS；report.md / plan.md 已写；代码改动未提交（等待用户确认提交）。

## 05:4x 提交前
- 补测完成（supp.json）；audit-check PASS；report.md 第 7 节已写。
- Note docs/notes/implemented/surface/2026-11-10-desktop-audit-p1-fixes.md + ADR-0450 + README 行 + decisions.json 已生成。
- 门禁首跑 58/59：main/index.ts 行预算 1683≥1680 → 文案移入 trial-mode.ts#describeTrialRefusal（index.ts 1678 行）+ 单测。门禁复跑中 /tmp/sage-gate-p1b.log。
- 提交范围：8 个源/测试文件 + trial-mode.ts + trial-mode.spec.ts + Note + ADR-0450 + docs/adr/README.md + decisions.json。不含 .scratch/。

## 06:0x 已提交 20dc57bd（gate 59/59）。工作树只剩 .scratch/desktop-audit（不入库）。未 push。

## 11:0x 状态（上下文将尽，供续作）
- 已装 dmg sha256 685795ba…（含 app-menu + composing）。verify-p2.json：菜单 ✓ 全屏 ✓；帮助项 ✗→ 已改（page.tsx 帮助分支前置、app-menu 回放 '?'），未打包；F-016 已改（taskSurface 守卫），未打包。
- 工作树未提交：app-menu.ts(新)、window.ts、page.tsx、test/app-menu.spec.ts(新)、Note p2-app-menu、ADR-0451、README、decisions.json。tsc 0 错；test/product-app + app-menu 523 passed。未跑 pnpm run gate。
- 下一步：pnpm run gate → 重打包（签名会弹授权，需用户批准 1–2 次）→ 安装 → 复验帮助项/F-016 → 在会话页（进行中→事项→任务脉络）重发一条消息读回复、捕获处理中/成功态与控制卡 → 回填 transitions（加载/成功）与 cards → 更新 Note 复验读数 → 征得同意后提交。
- 用户 API Key 已写入安装包凭据文件（本机），不在仓库/台账中。

## 12:0x 已提交 P2-1（见 git log）。audit-check PASS。F-018（打开事项无响应，P1 待确认）为下一轮首项。

## 13:0x 已提交 ADR-0452 批（F-018/F-008/F-004）。audit-check PASS。下一项：plan.md 第 4 项（F-009 工作区行破坏性操作原位确认+撤销）。

## 14:0x 已提交 ADR-0453 批（F-009/F-007/F-005）。audit-check PASS。plan.md 剩余：F-013 对话落点(待确认)、F-011 新建专家卡裁切(待确认)、F-010 标签位置、控件尺寸 54 格、F-012 取消开工文案、F-001 残留 a11y、F-014/F-015/F-017/F-019、工作区 select 无名选项、搜索页打开事项落点、移除撤销、内容右键菜单。
