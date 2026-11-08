/** R17-A (ADR-0317 之后壳批延续): the observed settings-page structures, reproduced as data.
 *
 * Q3-22/Q3-23 (ADR-0442): a structure stays only when it has a wired control or a real fact
 * behind it. 常规 keeps the five rows `GENERAL_TOGGLE_DEFAULTS` can actually toggle; 模式配置 and
 * the placeholder pages with no path to a fact were deleted together with their `PANES` entries
 * and their navigation items. The deletion ledger is the batch-2 ticket list
 * (docs/plans/2026-11-08-sage-mece-cleanup-batch-2-tickets.md).
 *
 * Records for the surviving panes live at docs/research/qoder/batch16-capture.md (QB16-01),
 * batch17-capture.md (QB17-01) and batch20-capture.md (QB20-*); the records were vendored into
 * this repo on 2026-10-21.
 *
 * The structures are read-only reproductions: a row with no Sage machinery renders its observed
 * label and description with an honest 未接线 state — no fabricated values, no action entry.
 * Write paths land in their own named batches (T13 sub-batches).
 */

export interface SettingsObservedRow {
  readonly label: string
  readonly note: string
}

/** VF-2 (ADR-0337 D6): the per-group icon tile. The Qoder live settings give every row a
 *  26×26 tinted tile with a line icon; per-row semantic icons are a content decision still
 *  pending capture, so each group carries one representative icon for its whole block. */
export type SettingsGroupIcon = 'bolt' | 'chat' | 'panel' | 'monitor' | 'grid' | 'settings' | 'file' | 'clock'

export interface SettingsObservedGroup {
  readonly group: string
  readonly icon: SettingsGroupIcon
  readonly rows: readonly SettingsObservedRow[]
}

/** QB15-01 · 常规默认页. Q3-22: only the five rows `GENERAL_TOGGLE_DEFAULTS`
 *  (session-window-bag.ts) can toggle survive; a row whose label is absent there renders no
 *  switch at all (`generalToggleValue` returns null), so keeping it would be a 未接线 placeholder. */
export const GENERAL_GROUPS: readonly SettingsObservedGroup[] = [
  {
    group: '任务与工具', icon: 'bolt',
    rows: [
      { label: '提示建议', note: 'Agent 完成回复后显示可继续追问的建议。' },
      { label: '新消息保持在阅读起点', note: '发送后将新一轮定位到视口顶部，内容填满后继续贴底追随；关闭后发送新消息时直接定位到底部。' },
      { label: '显示工具调用次数', note: '在折叠的处理过程前显示这一段里的工具调用数量。' },
      { label: '默认展开工具调用', note: '工具调用卡片默认显示输入与响应详情。' },
      { label: '折叠回复过程', note: '回复成功完成后，将最终正文前的过程文本、思考和工具调用收进活动详情。' },
    ],
  },
]

/** QB16-01 · 任务监控默认页（五组十四行；任务回顾另有设置按钮）。 */
export const TASK_MONITOR_GROUPS: readonly SettingsObservedGroup[] = [
  {
    group: '展示方式', icon: 'panel',
    rows: [
      { label: '任务监控形式', note: '选择任务监控以浮层打开，或固定在任务右侧。' },
      { label: '固定模式默认展示', note: '选择进入任务时是否自动展示固定任务监控；隐藏时需要手动点击打开。' },
    ],
  },
  {
    group: '进度与上下文', icon: 'clock',
    rows: [
      { label: '任务回顾', note: '在任务监控中生成简短回顾。设置入口见右侧按钮。' },
      { label: '任务目标', note: '显示当前任务正在追踪的目标。' },
      { label: '计划', note: '显示当前任务的计划入口。' },
    ],
  },
  {
    group: '执行活动', icon: 'bolt',
    rows: [
      { label: '子智能体', note: '显示后台子智能体的运行状态和入口。' },
      { label: '后台进程', note: '显示后台命令和长时间运行进程。' },
      { label: '侧边聊天', note: '显示从当前任务分出的侧边聊天。' },
      { label: 'Skill 与 MCP', note: '显示任务使用的 Skill、MCP 和其他运行时能力。' },
    ],
  },
  {
    group: '结果与来源', icon: 'file',
    rows: [
      { label: '产出', note: '显示任务产生的文件和其他结果。' },
      { label: '网页查阅', note: '显示任务过程中打开的网页。' },
      { label: '来源', note: '显示任务引用的文件和链接，以及添加来源的入口。' },
    ],
  },
  {
    group: '辅助入口', icon: 'settings',
    rows: [
      { label: '记忆更新', note: '记忆发生更新时，显示前往记忆设置的入口。' },
      { label: '演示画面', note: '在固定模式中显示演示画面的显隐控制。' },
    ],
  },
]

/** QB17-01 + QB18 快捷键页：五组十六行；搜索为真实本地交互（观测覆盖 search.voice/empty）。 */
export const SHORTCUT_GROUPS: readonly SettingsObservedGroup[] = [
  {
    group: '输入', icon: 'bolt',
    rows: [
      { label: '发送消息', note: '聊天输入框使用 ⌘ Enter 换行，也可用 Shift Enter。运行中支持插话时，⌘ Enter 仍用于插话。' },
    ],
  },
  {
    group: '导航', icon: 'grid',
    rows: [
      { label: '设置', note: '打开设置。' },
      { label: '返回', note: '在工作台导航历史中返回上一页。' },
      { label: '前进', note: '在工作台导航历史中前进到下一页。' },
      { label: '切换工作模式', note: '在编程模式和通用模式之间切换。' },
      { label: '切换任务', note: '搜索并切换到另一个任务。' },
      { label: '打开或关闭左侧栏', note: '切换工作台左侧导航栏的展开状态。' },
    ],
  },
  {
    group: '任务', icon: 'file',
    rows: [
      { label: '新任务', note: '从当前工作台打开新的 Chat 输入页。' },
      { label: '搜索当前任务', note: '在当前可见的 ChatSession 中打开任务搜索。' },
      { label: '打开或关闭右侧栏', note: '切换当前任务或新任务的右侧工作区栏。' },
    ],
  },
  {
    group: '语音', icon: 'chat',
    rows: [
      { label: '开始或停止语音输入', note: '在当前聚焦的消息输入框中切换语音输入。' },
      { label: '实时语音快捷键', note: '在当前聚焦的 Chat 输入框中开始实时语音，或结束正在进行的实时语音。' },
      { label: '静音或恢复实时语音播报', note: '不切换当前焦点，静音或恢复正在进行的实时语音播报。' },
      { label: '启用或禁用实时语音麦克风', note: '不切换当前焦点，启用或禁用正在进行的实时语音麦克风。' },
    ],
  },
  {
    group: '系统', icon: 'monitor',
    rows: [
      { label: '新建窗口', note: '在桌面端打开一个新的窗口。' },
      { label: '问题反馈', note: '打开问题反馈窗口并自动附带当前截图。' },
    ],
  },
]

/** QB18-05 语音页：四组十三行（实时语音快捷键行另挂修改弹窗；常用词纠正行挂本地草稿输入）。 */
export const VOICE_GROUPS: readonly SettingsObservedGroup[] = [
  {
    group: '通用', icon: 'grid',
    rows: [
      { label: '输入设备', note: '选择用于语音输入的麦克风；自动会跟随系统当前设备。' },
    ],
  },
  {
    group: '语音输入', icon: 'chat',
    rows: [
      { label: '语音输入', note: '开启后可在当前 Chat 输入框中使用麦克风、快捷键和 DJI Mic 进行语音输入。' },
      { label: '语音识别润色', note: '自动修正口语停顿、重复和标点，让转写结果更适合直接发送。' },
      { label: '声纹识别', note: '根据本次录音开头的声音特征降低周围人声干扰；下一次录音时生效。' },
      { label: '自动发送', note: '使用 DJI Mic Mini 2 合作套装时，单击开始录音，再次单击结束录音并自动发送。' },
      { label: '常用词纠正', note: '添加专有名词或术语，提升识别准确率。' },
      { label: '暂无语音输入历史', note: '在 Chat 输入框完成语音输入后，记录会显示在这里。' },
    ],
  },
  {
    group: '实时语音', icon: 'chat',
    rows: [
      { label: '实时语音快捷键', note: '在当前聚焦的 Chat 输入框中开始实时语音，或结束正在进行的实时语音。' },
      { label: '播报音色', note: '新实时语音连接使用所选音色。' },
      { label: '播报速度', note: '新实时语音连接使用所选速度。' },
      { label: '声纹识别', note: '新实时语音任务优先识别已保存的声纹；关闭不会删除已有声纹。' },
      { label: '屏幕上下文', note: '当你提到屏幕内容时，允许实时语音将检查请求交给 Backend Agent。' },
    ],
  },
  {
    group: '录音纪要', icon: 'file',
    rows: [
      { label: '录音纪要最长时长', note: '到达上限后自动停止并保存录音和转写。' },
    ],
  },
]

export interface SettingsMissingPageSpec {
  readonly pane: string
  readonly title: string
  readonly note: string
  readonly groups: readonly SettingsObservedGroup[]
}

/** Qoder 0.4.4 其余已观测设置子页（assets/qoder-reference/screenshots/base-20261013/）. */
export const SETTINGS_MISSING_PAGES: readonly SettingsMissingPageSpec[] = [
  {
    pane: 'extensions',
    title: '扩展管理',
    note: '已安装与市场管理位于侧栏「扩展」页；此处只登记设置入口，不重复管理面。',
    groups: [
      {
        group: '扩展与连接器', icon: 'grid',
        rows: [
          { label: '已安装扩展', note: '管理本机已安装的插件、技能、连接器和智能体。' },
        ],
      },
    ],
  },
  {
    pane: 'workspace-index',
    title: '工作区索引',
    note: '管理代码与文档索引范围以加速语义检索。本页只展示结构，不保存任何设置。',
    groups: [
      {
        group: '索引状态', icon: 'file',
        rows: [
          { label: '自动索引工作区文件', note: '打开工作区时建立本地符号与文件结构索引。' },
        ],
      },
    ],
  },
  {
    pane: 'connections',
    title: '连接',
    note: '通过 SSH 连接到远程设备或开发容器。本页只展示结构，不保存任何设置。',
    groups: [
      {
        group: 'SSH 远程连接', icon: 'monitor',
        rows: [
          { label: '通过 SSH 连接到远程设备', note: '配置远程主机并在远端环境中运行工作区任务。' },
        ],
      },
    ],
  },
  {
    pane: 'security',
    title: '安全',
    note: '将安全能力嵌入开发流程，通过三层渐进式扫描让每次代码提交更安全。',
    groups: [
      {
        group: '扫描层级', icon: 'bolt',
        rows: [
          { label: '静态检查（免费）', note: '在提交前执行本地规则与敏感信息静态检查。' },
          { label: '轻量扫描', note: '针对变更代码片段进行快速安全复核。' },
          { label: '深度扫描', note: '结合调用链与数据流进行跨文件安全审计。' },
        ],
      },
    ],
  },
  {
    pane: 'archived-tasks',
    title: '已归档',
    note: '查看和管理已归档的历史事项与会话。本页只展示结构，不保存任何设置。',
    groups: [
      {
        group: '归档列表', icon: 'clock',
        rows: [
          { label: '已归档任务记录', note: '已归档事项可在工作区页的「事项管理」抽屉中查看或恢复。' },
        ],
      },
    ],
  },
]
