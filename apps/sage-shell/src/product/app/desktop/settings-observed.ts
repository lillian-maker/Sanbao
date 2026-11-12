/** R17-A (ADR-0317 之后壳批延续): the observed settings-page structures, reproduced as data.
 *
 * ADR-0474 (Figma 最终版对齐): 常规 / 任务监控 / 语音 / 工作区索引 / 连接 / 已归档 / 审计与账本
 * 七个 Figma 外 pane 已整体下线——含其持久化开关、快捷键编辑、领域账本读数与观察页结构。
 * 会话侧 `readGeneralToggle` 五项显示行为自此固定为内置默认值，已存偏好不再生效。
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

/** QB17-01 + QB18 快捷键页：四组十二行；搜索为真实本地交互（观测覆盖 search.voice/empty）。 */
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
    group: '系统', icon: 'monitor',
    rows: [
      { label: '新建窗口', note: '在桌面端打开一个新的窗口。' },
      { label: '问题反馈', note: '打开问题反馈窗口并自动附带当前截图。' },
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
]
