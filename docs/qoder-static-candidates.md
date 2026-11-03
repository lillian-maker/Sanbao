# Qoder 编译资源中的界面与状态候选

检查日期：2026-09-21（Asia/Shanghai）。用途：给实际界面采集查漏；不是已完成的界面验收清单。

> **证据已按当前安装重取（2026-11-04）**：本机 `app.asar` 为 `136531039` 字节（mtime 2026-10-09）；renderer 主 bundle 为 `out/renderer/assets/index-nRmb_3VI.js`（`20777438` 字节），SHA-256 为 `6b6f99666e24125b12280b86a649b1d559c1c9c5a2c514985f1620dab326fb38`。本次只读解析归档索引并在内存扫描主 bundle 字符串，未执行归档内 JavaScript。对刷新前记录的全部反引号 token 抽查 255 项：239 项在 B1 命中；16 项未命中中 11 项是归档路径／元信息词，5 项是 P08、P10 的锚点（已在该行标注）。静态命中只证明字符串存在，不证入口可达。

## 证据边界

- **事实／高把握**：只读解析本机 `app.asar` 索引，并在内存读取 renderer 主 bundle 的静态字符串、命名函数和 JSX 标记；没有执行其中的 JavaScript。
- **推断／中把握**：这些名称提示产品可能包含相应界面或状态，可以作为后续走查候选。遗留代码、实验入口、账号权限、平台条件和服务端开关都可能使候选不可达。
- **不确定**：当前账号能否进入、真实呈现是否与名称一致、是否属于引导演示或失活代码，均需实际界面验证。本文件所有条目初始状态均为 `static-only`，不能直接升级成“已实测”。
- 没有读取 `Application Support` 用户数据、数据库、会话、`.env` 或凭证；没有调用外部服务、操作共享 UI、修改 Qoder 或执行安装包代码。
- 工作目录不是 Git 仓库；本次只新增本文件。`AGENTS.md`、`CONTEXT.md`、`docs/qoder-dsh-discovery.md` 已在开始前读取；共享文件由主 Agent 维护。

## 可复查来源

归档路径：`/Applications/Qoder.app/Contents/Resources/app.asar`，本次检查大小为 `136531039` 字节（2026-11-04 复核；mtime 2026-10-09）。

| 编号 | 归档内原始路径 | 本次证据 |
| --- | --- | --- |
| B1 | `out/renderer/assets/index-nRmb_3VI.js` | 主 bundle；本文件候选的字符串／函数／选择器来源；大小 `20777438` 字节 |
| B2 | `out/renderer/assets/index-CO9JoLwe.css` | 索引确认样式资源存在；未在本次进行完整 token 提取；大小 `494724` 字节 |
| B3 | `out/renderer/index.html` | 索引确认 renderer 入口存在；大小 `6399` 字节 |
| B4 | `out/renderer/assets/presentation-render.worker-BMzy6MuF.js`、`out/renderer/assets/presentation-render.worker-CrC8SYzJ.js` | 索引确认演示文稿相关 worker 存在；不据此认定所有文稿格式可预览 |
| B5 | `out/renderer/office-render-worker.js`、`out/renderer/office-reader/_framework/dotnet.runtime.js` | 索引确认 Office 渲染相关资源存在；没有执行或测试格式支持 |

B1 的 SHA-256：`6b6f99666e24125b12280b86a649b1d559c1c9c5a2c514985f1620dab326fb38`。

复核方法（2026-11-04）：只读解析 `app.asar` 索引；按索引偏移读取 B1 字节流并计算 SHA-256；在 B1 文本中检索刷新前记录的全部反引号 token（255 项；239 项命中；16 项未命中中 11 项为归档路径／元信息词，5 项为 P08、P10 锚点）。未执行归档内 JavaScript，未读取用户数据。P08、P10 两行的未命中项已在该行标注。

下表的“定位锚点”均是在 B1 中直接发现的原样字符串或函数名，可重新读取归档后精确搜索。编译 bundle 不使用人工行号；升级版本后须重新核对哈希与锚点。路径中的 `:id` 等为本文对动态参数的概括，不是实际对象 ID。

## 页面与工作区候选

| ID | 候选界面 | 定位锚点 | 后续核对重点 |
| --- | --- | --- | --- |
| P01 | 新任务、任务列表、指定任务 | `workbenchRouteToHash`；`#/chats`；`#/chat/`；`data-new-chat-welcome-dashboard` | 空态、已选工作区、指定 Agent、搜索命中定位；不同模式是否改变布局 |
| P02 | 搜索及工作区会话搜索 | `WorkspaceSessionSearchDialog`；`section:"search"` | 搜索输入、结果、空结果、跨任务定位；普通搜索在路由解析中被标作 placeholder，不能认定完整页面已实现 |
| P03 | 自动化列表、编辑及运行记录 | `#/automation`；`AutomationTaskDialog`；`RunLogDialog` | 列表／空态、编辑弹层、日志；与主 Agent 当前结构证据核对 |
| P04 | 扩展市场与已安装内容 | `#/extensions`；`InstalledExtensionsSettings`；`data-extension-connector-tools` | Skill、Plugin、Connector、Subagent 的列表／详情／空态与筛选 |
| P05 | 应用插件页面与插件设置页 | `#/app-plugins/`；`#/settings/app-plugins/`；`AppPluginTextDocumentDialog` | 插件可贡献页面；不能只盘点固定侧栏 |
| P06 | 设置总入口及子页 | `#/settings?`；`workbenchRouteScope` | 具体分组见下表；路由支持搜索、已安装种类／详情、导入来源、模型编辑器参数 |
| P07 | 项目、项目详情及 Issue | `#/projects/`；`#/issues/`；`CreateProjectDialog`；`CreateIssueDialog`；`ProjectSettingsDialog` | 可能受账号／产品模式控制；项目视图包含 `active`、`backlog`、`review`、`done` 的解析线索 |
| P08 | 讨论及参与者、状态 | `#/discussion/`；`DiscussionCreateDialog`；`DiscussionStatusDialog`；`DiscussionParticipantsDialog`（2026-11-04 未命中，仅剩 i18n 键与 `presentDiscussionParticipants` 辅助函数） | 列表、讨论详情、参与者与状态弹层；尚未观察入口 |
| P09 | 我的工作、待处理、澄清、动态 | `#/my-work?`；`#/needs?`；`#/clarifications/`；`#/updates` | 决策／指派、动态收件箱／归档；`needs` 被解析到 `my-work`，应去重而非多算页面 |
| P10 | Agent 与 Squad 配置 | `AgentSettings`；`SquadSettings`；`squad-create`（路由在 `#/settings?` 上用 URLSearchParams 组装 `section=squads&squad=new`）；原 `#/agents/*`、`#/squads/*` 路由于 2026-11-04 未命中 | 本地／云端执行目标、导入、编辑；存在不等于当前可创建 |
| P11 | Runtime 配置与环境创建 | `#/runtimes/profiles`；`#/runtimes/environments/new`；`RuntimeSettings` | Runtime、环境与模型关联；需核实是否为当前开放能力 |
| P12 | 产物独立预览窗口 | `#/artifact-preview/`；`data-artifact-preview-window` | 主任务内预览与独立窗口分别采集，共用产物组件 |
| P13 | 工作区管理与远端工作区 | `WorkspaceCreationDialog`；`WorkspaceEditorDialog`；`RemoteWorkspaceEditorDialog`；`WorkspaceArchiveDialog` | 新建／编辑／归档确认、路径失效；本次没有创建或修改工作区 |
| P14 | 会话工作台与可切换侧面板 | `data-chat-session-workbench`；`data-chat-session-workspace-kind-tabs`；`data-chat-session-workspace-fullscreen` | 文件、浏览器、终端及自定义面板的标签、全屏、关闭／溢出状态 |
| P15 | 会话多窗格与侧聊 | `data-chat-session-pane-split`；`data-chat-session-pane-orientation`；`data-side-chat-inherited-context`；`SideChatCloseConfirmationDialog` | 分割方向、拖放预览、关闭、继承上下文、侧聊过期／不可用 |
| P16 | 任务监控面板 | `data-task-monitor-fixed-panel`；`data-task-monitor-pinned-panel`；`data-task-monitor-background-agents`；`data-task-monitor-background-processes` | 固定／浮动、目标、计划、记忆、便签、后台 Agent／进程；展开态与布局变化 |
| P17 | QQQ／实验游乐场及新手引导 | `#/playground`；`OnboardingLoginFlowDialog`；`data-onboarding-preview-scene` | 引导中的计划／生成预览是演示线索，不能作为真实任务产物证据 |

### 设置子页：命名实现线索

以下是 B1 中明确的命名函数，按领域合并以便与已经实测的设置导航核对；不把每个函数当成一个独立屏幕。

| 领域 | 定位锚点 |
| --- | --- |
| 通用、外观、快捷键 | `GeneralSettings`、`AppearanceSettings`、`KeyboardShortcutSettings`、`ShortcutEditorDialog` |
| 模式与任务监控 | `ModeConfigurationSettings`、`TaskMonitorSettings`、`ThinkingStatusMessagesDialog` |
| 模型、Agent、Runtime、Squad | `ModelsSettings`、`ModelsEditorDialog`、`AgentSettings`、`RuntimeSettings`、`SquadSettings` |
| 桌面宠物、记忆、钩子 | `PetSettings`、`MemorySettings`、`HooksSettings` |
| 数据导入与归档 | `ImportSettings`、`ImportSourceSettings`、`ArchivedChatsSettings` |
| 扩展、MCP、Subagent | `InstalledExtensionsSettings`、`InstalledCustomMcpSettings`、`SubagentsSettings` |
| 语音与移动端 | `VoiceSettings`、`VoiceInputRecognitionSettings`、`LiveVoiceVoiceprintSettings`、`MobileIntegrationSettings` |
| 浏览器／电脑控制 | `BrowserControlSettings`、`BrowserConnectorDetailsDialog` |
| Git、Worktrees、SSH、云账户 | `GitSettings`、`WorktreesSettings`、`RemoteSshSettings`、`QoderCloudAccountSettings` |
| 网络与隐私、实验 | `NetworkProxySettings`、`NetworkDiagnosticsSettings`、`DataPrivacySettings`、`ExperimentsSettings`、`DeveloperRuntimeDebugSettings` |
| 个人资料相关弹层 | `ProfileAvatarEditorDialog`、`ProfileShareDialog`、`ProfileWorkRoleDialog`、`AccountCarrierDialog` |

`MobileIntegrationSettings` 邻近存在 `data-mobile-phone-preview`、`data-mobile-phone-task-list` 和 `data-mobile-thinking-duck`。这只能证明桌面设置中的手机示意内容线索，不能代替 iOS App 实测。

## 弹层、菜单与操作候选

| ID | 候选 | 定位锚点 | 核对方式与边界 |
| --- | --- | --- | --- |
| O01 | 上下文建议、详情及来源 | `data-chat-input-suggestion-menu`、`data-chat-input-suggestion-detail-source` | 菜单、键盘选择、详情、空搜索；与主界面分开记录状态 |
| O02 | 输入区目标、权限、站点、文件、插件、技能、模型 | `data-chat-composer-goal-mode`、`data-chat-composer-permission-mode`、`data-chat-composer-site-panel`、`data-chat-composer-workspace-files-menu`、`data-chat-composer-plugin-menu`、`data-chat-composer-skill-menu`、`data-chat-model-selector-menu` | 打开／关闭和已选标签；不通过切换权限来强造审批 |
| O03 | 输入区调整大小、规格模式、语音与录音便签 | `data-chat-composer-resize-handle`、`data-chat-composer-spec-mode`、`data-chat-composer-live-voice-error`、`data-chat-composer-recording-note` | 拖动、错误态与状态提示；需麦克风／会话条件的状态另列 |
| O04 | 任务操作、批量操作、分组、归档、重命名 | `ArchiveChatDialog`、`RenameChatDialog`、`ChatSessionSidebarGroupDialog`、`data-sidebar-session-bulk-actions` | 保存／删除等副作用不因发现入口而获授权；先观察菜单／确认界面 |
| O05 | 文件夹与全部访问权限 | `FullAccessPermissionDialog`；`访问权限`；`此权限适用于该目录中的全部文件和子目录。` | 权限文案与动作范围；只作候选，不改全局设置 |
| O06 | SSH 连接／认证与任务交接 | `RemoteSshConnectionDialog`、`RemoteSshAuthenticationDialog`、`AuthenticationRequestDialog`、`ChatSessionHandoffDialog` | 授权连接前不能用真实目标强造；不要采集或保留认证秘密 |
| O07 | Git 分支与发布 | `GitBranchChangeConfirmationDialog`、`GitBranchCreateDialog`、`GitPublishDialog`、`WorkspaceGitPublishDialog` | 分支搜索／空态／创建弹层；发现发布界面不授权实际发布 |
| O08 | MCP 表单／JSON、替换、未保存修改 | `McpManagementDialog`、`McpDiscardChangesDialog`、`McpDeepLinkAddDialog` | 配置形式、预览、校验错误、替换确认；不填入真实凭据或安装 |
| O09 | 扩展深链安装确认 | `ExtensionInstallDeepLinkDialog`；`关闭扩展安装确认` | 外部入口触发弹层候选；本次未打开深链 |
| O10 | 图片预览、生成图、批注 | `ImagePreviewDialog`、`ChatImagePreviewDialog`、`GeneratedImagePreviewDialog`、`data-image-annotation-toolbar` | 前后切换、缩放、适配、复制／保存入口与批注工具 |
| O11 | Mermaid 全屏与链接预览 | `MermaidFullscreenDialog`、`data-markdown-mermaid-toolbar-actions`、`正在加载链接预览...`、`无法读取链接预览` | 图表工具栏／全屏；链接加载／失败属于独立异步状态 |
| O12 | 编辑重发、Issue 执行记录 | `EditResendConfirmationDialog`、`IssueRunTranscriptDialog` | 编辑重发的确认与上下文影响；不自动真实重发 |
| O13 | 登录、组织域名、反馈、关于、架构提示 | `AccessDomainDialog`、`LoginNetworkSettingsDialog`、`FeedbackDialog`、`AboutDialog`、`ArchitectureMismatchDialog` | 不登出、不更改域名、不真实发送反馈；登录仅静态候选 |
| O14 | 退出／更新时的运行与未保存提示 | `停止任务并退出 Qoder？`、`保存文件并退出 Qoder？`、`停止并更新` | 需要活动任务或未保存条件；不为采集退出／更新原产品 |

## 真实任务生命周期与消息候选

| ID | 候选状态／控件 | 直接静态依据 | 注意事项 |
| --- | --- | --- | --- |
| S01 | 流式输出、生成中、过程折叠与思考详情 | `isStreamingActivityPhaseOpen`、`data-chat-timeline-scroll-generating`、`data-thinking-detail`、`thinking_block` | 输出长度与工具类型决定是否呈现；单次长任务不保证覆盖全部 |
| S02 | 澄清问题、待回答、切换模式确认 | `CONFIRMATION_REQUIRED_TOOLS` 中有 `AskQuestion`、`AskUserQuestion`、`SwitchMode`；`isUnansweredUserQuestionPart` | 模型普通文本提问与专用问题卡分开登记 |
| S03 | 权限申请与外部授权等待 | `PermissionCard`、`waiting-permission`、`等待用户在浏览器中授权` | 自然触发时记录；拒绝后不得换入口／重复请求规避 |
| S04 | 计划预览、展开、确认、退出计划及未执行结果 | `data-plan-preview-card`、`data-plan-preview-expanded`、`data-plan-confirmation-card`、`data-exit-plan-artifact`、`data-exit-plan-non-execution` | 计划文本、计划工具卡与确认 UI 是不同证据对象 |
| S05 | 模型排队、重试与就绪 | `ModelQueueSegment` 对 `queued`、`retrying`、`ready` 的分支；`data-model-queue-status`、`modelQueue.estimatedWait` | 自然条件不足就登记未观察；不人为耗尽额度或反复触发限流 |
| S06 | 执行步骤与阻塞步骤 | `ChatStepSegment`、`data-chat-step-details`、`data-chat-step-status`、`isChatStepBlocked` | 可见步骤有 hover 详情；`pending` 可映射成 `blocked` 展示 |
| S07 | 运行时追加输入与队列 | `data-queue-drag-constraints`；`引导当前 Turn`；`排队到下一 Turn`；`尝试合并（取决于 Runtime）` | 上述中文为配置／交互线索，实际引导与合并取决于 Runtime |
| S08 | 失败与中断 | `hasVisibleStatusNote` 对 `interrupted`、`failed` 的分支；`Agent 已完成这一轮回复。`；`这一轮执行失败，请打开任务查看详情。` | 失败、中断、正常完成分别记录，不以输出停止推断成功 |
| S09 | 后台 Agent、后台进程与侧聊 | `SUBAGENT_TOOLS` 中有 `Agent`、`Task`；`isBackgroundSubagentGroup`、`data-task-monitor-background-agent`、`data-task-monitor-background-process` | 不是普通工具卡的重复截图；需要展开与关联入口 |
| S10 | 上下文使用、压缩与侧聊继承 | `data-chat-context-usage-progress`、`contextCompression`、`compacting`、`data-side-chat-inherited-context` | `compacting` 字面量存在；具体过程 UI 尚未证实 |
| S11 | 工作区失效与历史缺失 | `工作区不可用`；`此会话的执行历史文件不存在，暂时无法继续。` | 静态错误候选；不移动真实目录或删除历史来制造 |
| S12 | 额度、模型、许可证、网络错误 | `配额已用尽`；`当前请求受到模型用量或访问频率限制。`；`当前账户未获得可用许可证。`；`当前网络无访问权限` | 错误文案存在，不证明当前发生；也不提供追加计费许可 |
| S13 | 分区错误与局部恢复 | `文件预览没有正常打开`；`这个工具详情没有正常显示`；`只有当前页面受到影响，侧边栏和其他任务仍可使用。` | 页面、消息、工具、预览错误边界须分开，不以同一通用错误替代 |

### 消息／工具类别与产物表现

| ID | 类别 | B1 定位锚点 | 采集用途 |
| --- | --- | --- | --- |
| M01 | 普通文本、Markdown、思考、过程分组 | `data-chat-message-text`、`data-message-kind`、`data-thinking-detail`、`activity-group` | 文本、代码／图表、展开收起与工具过程分组 |
| M02 | 文件修改工具 | `EDITING_TOOLS`：`Write`、`Edit`、`StrReplace`、`EditNotebook`、`Delete`、`ApplyPatch` | 这些是分类集合线索；不要为覆盖逐个执行，尤其不制造删除 |
| M03 | 网络与终端工具 | `WEB_TOOLS`：`WebSearch`、`WebFetch`；`Bash`；`terminalCommands` | 本批禁止联网搜索；先保留静态候选，终端仅按获批示例范围 |
| M04 | 专用结果 UI | `INDEPENDENT_UI_TOOLS`：`ExitPlanMode`、`TaskOutput`、`qoder_show_widget`、`ImageGen`、`Thinking`、`TaskText` | 能否调用与账户能力未验证；不据名称额外安装或生成付费素材 |
| M05 | 工具详情与工具结果图片 | `data-tool-result-details`、`data-tool-result-images`、`ToolResultImages` | 完整／折叠、失败结果、图片画廊与普通文本结果 |
| A01 | 本轮文件变更与 Diff | `FileChangesSegment`、`data-file-changes-preview-root`、`data-file-change-diff-preview`、`data-workspace-diff-split-scrollbars`、`data-review-diff-state` | 文件列表、增删量、差异视图、行与评论锚点、加载／大差异状态 |
| A02 | 输出文件卡与计划文件 | `data-chat-turn-output-files`、`data-chat-output-files-disclosure`、`data-chat-output-plan-file-card`、`data-output-file-preview-hover` | 分组展开、hover 预览、与内联计划去重 |
| A03 | 表格、文档、缩略图及不可用预览 | `data-artifact-preview-kind` 的字面值 `spreadsheet`、`document`、`thumbnail`、`unavailable` | 原样预览种类，不推断具体文件格式已支持 |
| A04 | HTML、文本、工作区文件、图片产物 | `ArtifactHtmlPreviewRuntime`、`ArtifactTextPreviewRuntime`、`ArtifactWorkspaceFileViewport`、`ArtifactImagePreviewRuntime` | 预览／源码、独立窗口与工作台内嵌；HTML 预览有 `viewMode:"source"` 线索 |
| A05 | 产物版本、运行槽、加载／失败／不支持 | `data-artifact-id`、`data-artifact-revision`、`data-artifact-runtime-slot`、`ArtifactPreviewSurface`、`artifact-preview-update-notice` | 同一产物的版本更新与加载状态不能混成不同页面 |
| A06 | 语音讨论摘要与便签 | `VoiceDiscussionSummaryCard`、`data-voice-discussion-summary`、`QuickNoteDeleteDialog`、`QuickNoteImagePreviewDialog` | 只作候选；采集需要语音或示例便签条件，不能读真实个人记录 |

## 如何并入实测清单

1. 候选关联已有页面／状态 ID，优先合并共用组件；路由别名、多个打开入口和同一弹层不重复计数。
2. 记录实际入口、前置条件、截图与 AX 一致性、触发／退出步骤、观察日期和账号／版本条件。只有取得新鲜证据后才标 `observed`。
3. 可见却不能触发、疑似失活、需要额外权限、或只有引导演示的条目分别标注，不抹去缺口，也不把静态字符串当成实际截图。
4. 首批真实提交优先覆盖 S01–S04、S08、A01–A02；剩余候选按试批发现决定后续场景。不能承诺最多 6 次提交覆盖所有专用控件。
5. 以主 Agent 最新记录的 D05 授权边界为准；本静态研究不自行使用任何提交次数、不申请新权限、不改变用量限制。

本次完成标准已满足：定位原始 bundle、提供可重定位锚点、按页面／弹层／任务状态／消息与产物分类、明确未实测边界，并只新增指定文档。未穷举全部第三方语法高亮／图表库资源，未声称静态扫描已实现零遗漏。
