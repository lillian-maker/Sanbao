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

## 15:3x 第 5 批复验完成（dmg b38624de）。事故：accept-gateB 旧副本劫持 LaunchServices 解析，drive.py 已改 pid 过滤+直接 exec。issues 20：F-012/F-014/F-020 修复复验；F-010/F-017 不成立。audit-check PASS。待提交。

## 2026-11-10 批次：F-019 + F-004 残留 + 搜索落点 + F-021（提交前）

- F-019：ToolResultFieldView text 字段 >3 行/>200 字符折叠为原生 details「原始输出 · N 行」。dmg 0ae68218 复验通过。
- F-004 残留关闭：工作区页两 select 选中值/弹层 menuitem 均可读；残余 None=Chromium 平台限制。
- 搜索「打开事项」：page.tsx onOpenMatter 统一走 openMatterFromRoster（删自有 navigate('工作区') 分支）；命中行删 <code>{matterRef}</code>（真机推翻 Note 初稿），aria-label=标题+命中字段中文名，data-matter-ref 留标识。dmg 7d549e43 复验：命中→任务脉络+「已打开事项」+无 matter:。
- F-021（新）：无活动事项时 search.query 投影读准入失败 {state:unavailable/denied/stale} → classifySearchOutcome 压成 search-result-unrecognised。修：透传真实 code。dmg 7d549e43 复验：显示 projection-read-unavailable。遗留：无事项搜索能力属准入架构，另行立项。
- 测试：product-app 525 passed；gate 59/59；audit-check PASS（issues 21）。
- 签名事故：一次 180s 超时残留用户信任项 B8CCC78A…，export→PlistBuddy 删 trustList 项→import（用户批准）后重签通过。dmg sha256 7d549e431fce7742… 已装 /Applications。

## 2026-11-11 批 7（F-013 + F-021 + F-011 定性）
- 用户裁决：F-013 选 A（新开事项）、F-021 选 A（session-scoped 搜索）。
- 代码：page.tsx onStartChat setComposeNew(true)；app-service.ts search.query 并入 admitDeviceAggregateRead（仅 snapshot()===null）；projection-read-admission.ts 文档同步；route-authority 门禁同步两操作事实（mjs+test.mjs 反例）。
- gate 59/59（首跑 57/59：route-authority 钉住旧事实，按 ADR-0456 更新真值矩阵后复跑全绿）。
- 打包：produce-inputs→assemble→sign-local→dmg 全链。签名事故：两次 180s 超时（SecurityAgent 弹窗不可见，window visible:false），各留一条 Sage Local Code Signing 用户信任项（29D7A202…），export→PlistBuddy→import 清除后第三次签名通过（用户当场批准两次）。
- dmg sha256 见 release/；已装 /Applications/Sage.app。
- 真机复验（verify-f013-f021.py + 手工补发）：
  - F-013 ✓ 与天時对话→新任务表面（无会话转录）+专家chip+prompt在草稿+quick-start提示；发送→开工确认卡→开始执行→任务脉络会话。shots/f013-*.png
  - F-021 ✓ 无事项搜索「差评」→事项命中2条真实结果，无 unrecognised/unavailable；会话段 typed 失败。shots/f021-search-nomatter.png
  - 新发现 F-022 P3：会话搜索失败括号内直出 bridge-provider-failed（monitor-and-search-pages.tsx:30），待排期。
  - F-011 不成立（测量误报，几何证据）。F-015 保持待确认（用户禁止再断网）。
- audit-check PASS：issues 22，pending 1（F-015）。

## 第 6 批（ADR-0457）真机复验完成，待提交
- dmg 安装 /Applications/Sage.app；bundle 解码核对：重新接入/已移除工作区/会话搜索失败/暂不可用/cursor:pointer 全在包；startup-failure.js+startup-data-root.js 在包。
- F-023 专家卡正文点击 ✓：headed --xy 500,700 点天時卡使命文本 → 详情页（首席执行官 CEO/负责事项/岗位 Preset/工作方式）+面包屑员工资料；与 X 对话不被吞→新任务表面。
- F-001 启动框 ✓：非法 SAGE_ROOT → alert surface 可快照（dialog 警告+退出+打开数据目录）；点打开数据目录→Finder 前置 tmp→进程退出。注：window 快照对 NSAlert 超时，须 --surface alert。
- 控件尺寸：6 页 259 按钮，<20px 共 20=18 原生窗口钮+2 隐藏重读钮，产品控件 0 违规 → 54 格清零。
- F-022/工作区文案：bundle 字符串级复验；审计根无登记工作区、会话失败未触发，live 渲染未验（诚实标注）。
- verify-p7.py 的 find '职责' 误报（卡面无此文本）→ 手工坐标点击完成；verify-p7.json 已回填人工结果。
- audit-check PASS：issues 23（P1 5：F-023 新增已修复复验；pending 仅 F-015）。
- 遗留：F-015 明天断网窗口；内容区右键菜单=ADR-0457 独立待决项。

## 2026-11-11 内容区右键菜单（F-005 剩余）终局
- 用户选方案 A（renderer 层 DOM 菜单）。实现 ContentContextMenuLayer + 测试（532 passed）+ ADR-0458 草案 + Note，gate 59/59，打包签名通过。
- 真机证实：DOM「上下文操作>复制」确实弹出（0.15s 快照抓到），但与主进程原生「拷贝」触发条件 100% 重叠（非编辑目标+非空选区，app-menu.ts hasSelection→copy 是 ADR-0453 就有的路径）。同一手势双菜单。
- 用户同意回退。已删组件/测试/样式/挂载/ADR-0458/Note，decisions.json 重生成（457 篇）。工作树=6cab4369 提交态。
- 插曲：git status 出现非本任务改动 docs/plans/2026-10-05-sanbao-in-sage-integration-tickets.md（+1/-1，ADR-0379 D5 链接），归属不明，不动不提交。
- gate 复跑 59/59。重新打包：produce-inputs --replace → assemble --replace → sign-local（用户批准 2 次弹窗）→ dmg --replace。dmg sha256 749194c44ea29917… 已装 /Applications/Sage.app（0.1.1, com.lute.sage）。
- 终验三条路径（verify-p8r*.json）：选区右键→原生[拷贝]无DOM菜单；输入框语义右键→原生6项；空白右键→无菜单。bundle grep content-context-menu/上下文操作=0。
- 仪器教训：snap() 首步 activate() 会收起原生 NSMenu → 假阴性。验证原生菜单必须直接 ad('snapshot') 不走 activate。已记入 issues.csv F-005。
- F-005 → 已修复并复验。issues 23：P1 5 全关，pending 仅 F-015（明天断网窗口）。无代码提交（净改动为零）。

## 2026-11-11 新问题登记 F-024/F-025（用户反馈驱动）
- 用户三问：侧聊/集成终端/会话档案为何在输出面板而非右侧导航；输出为何不自动滚到最新；有无计划。
- 查证结论：
  - F-024（P2，待排期）：session-view.tsx:655/698/701 三区块挂在 .conversation 滚动列 transcriptEnd 之下；ArtifactRail 仅 任务脉络/产出 两 tab（session-artifact-rail.tsx RAIL_TABS 上限 6）。设计票 043:9 明确「终端只在工作台侧面板内提供」→ 终端落点与设计票不符；侧聊/档案无独立位置规格；session-rail-sections.tsx 命名与挂载点不符。真机证据 s2qthcmid6vyct + shots/f24-sections-expanded.png（集成终端展开示 bridge-provider-unavailable、会话档案展开示历史运行/技能插件引用，均在会话列内）。
  - F-025（P2，待确认）：session-view.tsx:647 transcriptEnd 锚点在消息流末尾、观测区块之上；follow 仅在 [streaming, messages.length] 变化与 scroller/.message-scroll Resize 时评估（399-434），兄弟区块变高不触发；跟随目标永远是 transcriptEnd 而非 .conversation 内容底。ADR-0298 有意为之（观测卡不追）与用户预期冲突 → 需用户裁决：贴底跟随 vs 消息流跟随+新区块提示。
- 仪器记录：账号菜单开着时点击导航按钮只关菜单不导航（菜单态吞点击）；find_ref 须用 contains= 做前缀匹配；snap() 每次新建 snapshot session，refs 跨 snap 失效须当次使用。
- 孤儿产物清理：删除 shots/cards/ 下 12 张未完成的 hover/pressed 探索截图（cards-capture 半成品，无 visual.csv 行）。
- audit-check PASS：issues 25（P1 5 全关；pending 2 = F-015 断网 + F-025 滚动裁决；F-024 待排期）。

## 2026-11-11 F-024/F-025 修复与真机复验（ADR-0458）
- Figma 比对（file dnmr3E1NLP19pX3X3ZSRxo）：帧09 侧聊=右栏专用面板（带回主线+侧聊输入框），主区仅内联标记；帧13 右栏 tab=进度/成果/资料/预览/编排/侧聊（≤6）；票043 终端只在工作台侧面板；会话档案无帧无票但票009 要求保留只读能力。
- 用户批准方案 3A：三区块全进 ArtifactRail tab，档案保留。F-025 跟随目标改真实内容底。
- 实现：ArtifactRail extraTabs；session-rail-sections 去 details 抽屉 chrome；session-view 包 .conversation-tail、transcriptEnd 移至其末、RO 覆盖 message-scroll+conversation-tail；styles 清理 .session-drawer 死样式。
- 测试：test/product-app 43 文件 528 passed；gate 59/59（提交前复跑中）。
- ADR-0458 + Note + decisions.json（458 篇）已写。
- 打包：sign-local 用户批准 → DMG 生成校验通过 → 装 /Applications/Sage.app（0.1.1）。
- 真机复验（w-36891，AX+截图+macOS Vision OCR）：
  - rail tablist=任务脉络/产出/侧聊/终端/档案；侧聊 tab=侧聊输入/发送到侧聊/带回主对话/单独回看/新建侧聊；终端 tab=集成终端+「终端不可用（bridge-provider-unavailable）」诚实态；档案 tab=会话档案/历史运行/读取历史运行（显式读取）/技能插件引用。
  - 主区 AX 树不再含三区块 group；bundle 含 conversation-tail。
  - F-025 实测：发 120 行清单→完成后视口底见第120条+已完成；发 3000 字长文→流式中 wheel 上滚→完成后停在文章/产出卡区未回底（手动意图保留）；再 wheel 到底→工具结果 原始输出 53/13/5 行尾部卡片可见（真实内容底）。截图 /tmp/f025-shots/。
- 测试副作用：审计用任务 matter 被追加 2 轮真实会话（120 行清单、3000 字长文），属审计用途数据。
- issues.csv：F-024/F-025 → 已修复并复验；issues 25（pending 仅 F-015 断网窗口）。
- 仪器：screenshot 须只传 --window-id（--app 遇 helper 进程歧义）；macOS Vision OCR（/tmp/ocr-bottom.swift）可判读 Electron 内容；窗口失可见时 open /Applications/Sage.app 恢复；React 受控 textarea 不吃 AX set-value/type，须 pbcopy+press cmd+v。
