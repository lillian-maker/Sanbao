# Sage.app macOS 桌面端状态机驱动的体验审计 · 报告

> 所有数字引用 `audit-check.mjs` 输出（audit-check-final.json，退出码 0）。台账与证据全部在本目录，不入库。

## 1. 测试环境
- macos_version=26.5.2 build=25F84
- chip=Apple M2 arch=arm64
- app_version=0.1.1 bundle_id=com.lute.sage
- dmg=packaging-sage/release/Sage-0.1.1-internal-arm64.dmg sha256=9a379153e6ab97f4…
- source_commit=e37e621b327458ad92b7a7b956446edc1eb1d660
- agent_desktop=agent-desktop 1.2.0
- display= Display Type: Built-In Retina LCD; Resolution: 2560 x 1600 Retina;
- appearance=Light
- 测试对象：`packaging-sage/release/Sage-0.1.1-internal-arm64.dmg` 安装到 `/Applications/Sage.app`（审计初版 sha256 9a379153…；修复复验版 sha256 4776c456…，构建链 build → produce-inputs → assemble → sign-local → dmg，未改任何打包/签名配置）。
- 启动方式：`agent-desktop launch com.lute.sage --env SAGE_ROOT=/private/tmp/sage-audit-root-20261110`（避开 F-001；与 accept-dmg 一致）。工具约束见 PROGRESS.md「工具坑 1–4」。

## 2. 覆盖率（audit-check 输出）
| 对象 | 全量 | 已测 | 阻塞 | 排除 |
| --- | --- | --- | --- | --- |
| 状态变量（state-vars.csv） | 322 | 全部归入 60 个状态机 | — | — |
| 状态机 × 12 标准状态（machines.csv） | 720 格 | 存在 363 / 缺失 237 / 其余不适用 | — | — |
| 状态 × 事件矩阵（matrix.csv） | 1320 格（缺失格 372） | 974 | 346 | 0 |
| 实测状态到达（transitions.csv） | 363 | 180 | 183 | 0 |
| 变量组合（combos.csv） | 5798（非法 63，全部「待确认」） | — | — | — |
| 卡片类型（cards.csv） | 55（代码枚举 30 + 实测发现容器 25） | 状态格 550 / 变体格 330 全部有判定 | 见 cards.csv note | 3 |
| 卡片截图（visual.csv） | 286 张 = 286 行 | 不通过格 97（控件尺寸口径收紧后重算） | — | — |
| 截图总数 | 963 | | | |

视觉清单逐列：
| 判定项 | 通过 | 不通过 | 不适用 |
| --- | --- | --- | --- |
| 截断有省略号且可见全文 | 0 | 1 | 252 |
| 无重叠不越界 | 246 | 7 | 0 |
| 对齐与间距一致 | 106 | 12 | 135 |
| 单一主操作且顺序一致 | 52 | 66 | 135 |
| 图片不变形且有占位 | 0 | 0 | 253 |
| 空字段无孤立标签 | 253 | 0 | 0 |
| 对比度≥4.5:1 | 253 | 0 | 0 |
| 控件尺寸符合HIG | 134 | 54 | 65 |
| 数字日期单位格式统一 | 120 | 0 | 133 |

## 3. 问题（issues.csv）
P0 0 · P1 3（已全部修复并用重新打包的 dmg 复验） · P2 11 · P3 1 · 待确认 4
| ID | 级别 | 问题 | 根因 | 状态 |
| --- | --- | --- | --- | --- |
| F-001 | P1 | 默认数据根已有非试用 policy 时，试用构建启动即弹原生错误框并退出；内部码直出、无出路、对话框 AX 不可达 | `index.ts:157` | 已修复并复验 |
| F-002 | P1 | 侧栏「新任务 ⌘N」在已有活动事项时渲染当前会话而非新任务输入；无法从侧栏开始第二个任务 | `page.tsx:457` | 已修复并复验 |
| F-003 | P1 | 原始错误码/开发者文案直出用户界面（会话错误卡 MISSING_CREDENTIAL 英文说明、用量 usage-provider-unav… | `session-view.tsx:506` | 已修复并复验 |
| F-004 | P2 | 原生 select 的无障碍名/选项为原值或空：明暗模式选项 light/dark/system（英文原值），工作区页「关联事项/关联工作区… | `settings-view.tsx:210` | 待排期 |
| F-005 | P2 | 右键无上下文菜单（11 页 right-click 均 ACTION_FAILED/无 menu surface） | `desktop-context-menu.tsx:1` | 待排期 |
| F-006 | P2 | 主进程未设置应用菜单：使用 Electron 默认英文菜单（About Sage/Hide Sage/Quit Sage），无「帮助」菜单，… | `index.ts:1676` | 待确认 |
| F-007 | P2 | 事项管理卡 7 个同权重按钮无主操作；说明文案为工程口吻「归档、恢复、批量、重命名与分组均已接通；重命名经本机托管存储裁决并回读生效值」 | `workspace-and-matter-pages.tsx:43` | 待排期 |
| F-008 | P2 | 消息编辑按钮无障碍名含请求 UUID（「编辑消息 req-sage.3853cb06-…」），VoiceOver 朗读噪音 | `session-view.tsx:296` | 待排期 |
| F-009 | P2 | 工作区行「重命名」「移除工作区」同样式并列，破坏性操作无区分、无原位确认 | `workspace-and-matter-pages.tsx:549` | 待排期 |
| F-010 | P2 | 新建事项表单字段标签位于输入框下方（「交付物（必填）」），与上方字段标签位置不一致 | `new-matter.tsx:236` | 待排期 |
| F-011 | P2 | 新建专家卡底部 chip 行被容器裁切（内容超出容器） | `new-expert-wizard-page.tsx:1` | 待确认 |
| F-012 | P3 | 开工确认卡取消按钮文案「取消开工」，帧 04 为「取消」 | `desktop-home-content.tsx:1` | 待排期 |
| F-013 | P2 | 「与 X 对话」从专家页直接落入当前活动事项的会话（含既往失败回合），而非与该专家新开对话 | `experts.tsx:1` | 待确认 |

修复复验证据：verify-fixes.json；shots/fix-F001-dialog.png、fix-F002-newtask-home.png、fix-F003-session.png、fix-F003-usage.png。代码改动未提交（等待你确认）。

## 4. 未覆盖的部分（全部在台账中标「阻塞」并写明原因）
- 需要故障注入的状态/事件：请求失败、超时、断网恢复、离线、权限不足（matrix 各 60 格、transitions 对应行）。原因：审计规则要求断网/权限变更先征得同意；本轮未执行。
- 睡眠唤醒（60 格）：需真实睡眠；拖放（60 格）：页面无可拖放目标且未授权 --headed 物理输入。
- 悬停/按下卡片态：需 --headed 物理输入，未授权。
- 会话控制卡（审批/澄清/交付/产出/修改稿回写 7 类）与移动端页：需 Host 回合事件或无入口；无模型凭据的回合直接失败。写入真实 API Key 涉及真实账号，未执行。
- 加载态：本地读取 <1 帧，snapshot 无法捕获。
- 外接非 Retina 显示器：无外接屏，未测；系统强调色/增强对比度/减弱动态效果：涉及系统设置变更，未执行。
- 第三方客户端（飞书）消息卡片：仓内无卡片模板（rg msg_type|interactive 0 命中），不适用。
- 对比度估算取卡片内对比最高的文字（主文字），次级灰字未单独测。

## 5. 独立复核（子 Agent 472ef3e2，只给代码+台账+只读工具）
- 状态机：独立枚举 319 条 vs 台账 318 条，差 1 条 = 修复中新增的 `composeNew`（已重新生成，现 319 条）；无 store/useSyncExternalStore 遗漏。
- 卡片：顶层类型无遗漏；7 个卡片内部子元素类名（*-actions/-title/-meta/-head/-reason）不作为类型。
- transitions 抽样 12 行（≥10%）：snapshot/截图/证据全部一致。
- visual 抽样：文件存在性与尺寸一致；像素级 9 列复判因复核方无图像查看能力未执行 → 残留限制，需具备看图能力的复核方补做。

## 6. 过程记录
- 第 1 步初始 audit-check：audit-check-step1.json；负测试：audit-check-negative-test.txt（删行后 exit=1）。
- 事故：打包锁误删（PROGRESS.md「事故记录」）；events 阶段页面错位已修（events-fix）。

## 7. 用户授权后的补测（2026-11-10 03:0x，supp.json）
- 断网/恢复（Wi-Fi en0 关 → 会话发送 → 首页重读 → 开）：会话回合仍以「凭据缺失」失败，无网络状态提示；恢复后无变化。matrix「断网恢复」新任务/进行中两页 24 格转已测；新增 F-015（待确认）。
- 权限降级（退出登录 → 发送）：具名拒绝但含原始码 identity-refresh-unavailable，无登录引导；⌘Q 重开后试用身份自动恢复。transitions「权限不足」12 行转已测；新增 F-014。
- `--headed` 悬停：suggestion-card / sg-kickoff-card / preset-skill-card 已测（截图 shots/supp-hover-*.png + 裁剪）；expert-card / market-snapshot-card 控件名不匹配未到达（阻塞）。按下/拖放：agent-desktop 无「按住不放」命令、页面无可拖放目标，保持阻塞。
- 系统外观：系统级深色已测（snapshot s12sfh4vapi1qq）；增强对比度 / 减弱动态效果 `defaults write com.apple.universalaccess` 被系统拒写，需手动在系统设置开启，保持阻塞。
- 测试 API Key：未提供真实 key，会话控制卡 7 类与完整回合仍阻塞。
- 补测后 audit-check：PASS（974 / 180 / 问题 15）。

## 8. P2-1 应用菜单与真实回合（2026-11-10 上午，verify-p2.json / verify-p2b.json）
- 应用菜单（ADR-0451）：中文六菜单、⌃⌘F 全屏、帮助菜单项→帮助与诊断，均在 dmg 4593a583… 上复验通过；F-006 关闭。
- F-016（工作区页静默生成草案）已修复并复验；新增 F-017（拒绝文案矛盾）、F-018（打开事项无响应，P1 待确认）、F-019（工具原始输出直出）。
- 真实回合：用户 Key 经安装包 UI 写入后，主流程「输入 → 开工确认卡 → 开始执行 → 回复」走通，处理中/成功态首次有真机证据（transitions 2 行转已测）。
- 当前 audit-check：PASS。问题 20（P0 0；P1 4 全部已修复复验；P2 14；P3 2；待确认 3：F-011/F-013/F-015）；矩阵已测 974/1320；状态到达已测 182/363；卡片截图 286 行 / 281 张卡片截图。
- 2026-11-10 第 5 批（ADR-0454）：F-014 拒绝文案按身份族给路径不直出码（发送通知 + 首页服务状态横幅两段）、F-012 开工卡取消按钮名=可见文字、F-020 chip 移除按钮 24px 命中区，均在 dmg b38624de 复验；F-010/F-017 复核为测量误报，标「不成立」保留行。
- 测量事故记录：staging/accept-gateB/installed/Sage.app（11-02 旧构建）常驻且 LaunchServices 对 com.lute.sage 解析不唯一，曾致三轮复验读到旧渲染。处置：drive.py 改为按 /Applications 进程 pid 过滤窗口 + 直接 exec 二进制启动（start_new_session），activate 按路径。
