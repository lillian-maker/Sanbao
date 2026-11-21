import type { DesktopMcpWriteRequest } from './lifecycle-actions.js'

/** W9-B-3 / ADR-0517 D5: the market catalog schema. Every entry declares its install
 *  payload up front — `install` absent means the entry stays visibly unconnected and
 *  grows no install affordance. Payload kinds map one-to-one onto governed write ports:
 *  `skill-files` → `install-extension` (files materialize under the runtime skills
 *  root), `mcp-save` → `/.sage/extensions/mcp` save. */
export type MarketInstallPayload =
  | {
    readonly kind: 'skill-files'
    readonly id: string
    readonly displayName: string
    readonly version: string
    readonly files: readonly { readonly path: string, readonly content: string }[]
  }
  | {
    readonly kind: 'mcp-save'
    readonly save: DesktopMcpWriteRequest
  }

export type MarketDetailId = 'deep-research' | 'github'

export interface MarketEntry {
  readonly name: string
  readonly summary: string
  /** Present only when a real detail page exists; the detail view still requires
   *  `install` for the 获取 action — a detail without payload stays read-only. */
  readonly detail?: MarketDetailId
  readonly install?: MarketInstallPayload
}

export const SKILLS_DEFAULT: readonly MarketEntry[] = [
  {
    name: '深入研究',
    summary: '围绕研究主题梳理资料与结论。',
    detail: 'deep-research',
    install: {
      kind: 'skill-files',
      id: 'deep-research',
      displayName: '深入研究',
      version: '1.0.0',
      files: [{
        path: 'SKILL.md',
        content: [
          '---',
          'name: deep-research',
          'description: 围绕研究主题收集资料，验证来源并进行交叉比对，整理为有引用支持的研究报告。',
          '---',
          '',
          '# Deep Research',
          '',
          '## Decision Tree',
          '',
          '```',
          'Research question',
          '├─ Define scope and evidence needs',
          '├─ Gather and cross-check sources',
          '└─ Synthesize findings with citations',
          '```',
          '',
          '## Report Template',
          '',
          '```',
          '# Research report',
          '',
          '## Question and scope',
          '## Findings and supporting evidence',
          '```',
          '',
        ].join('\n'),
      }],
    },
  },
  { name: '技术图表生成', summary: '将技术思路整理为图表。' },
  { name: '智能小Q-数据分析', summary: '分析数据并组织可读报告。' },
  { name: '前端设计', summary: '构思界面布局与前端呈现。' },
]

export const SKILLS_FEATURED: readonly MarketEntry[] = [
  { name: '创建计划', summary: '围绕创建计划整理任务与工作内容。' },
  { name: '代码分析', summary: '围绕代码分析整理任务与工作内容。' },
  { name: '前端开发专家', summary: '围绕前端开发专家整理任务与工作内容。' },
  { name: '调试助手', summary: '围绕调试助手整理任务与工作内容。' },
]

export const SKILLS_LATEST: readonly MarketEntry[] = [
  { name: '夸克｜图片转 Excel', summary: '围绕夸克｜图片转 Excel 组织资料与操作指引。' },
  { name: '夸克｜图文解析识别', summary: '围绕夸克｜图文解析识别组织资料与操作指引。' },
  { name: 'DB操作', summary: '围绕 DB操作整理资料与操作指引。' },
  { name: 'SKILL 审查', summary: '围绕 SKILL 审查整理资料与操作指引。' },
]

export const CONNECTOR_ENTRIES: readonly MarketEntry[] = [
  {
    name: 'GitHub',
    summary: '通过 MCP 获取仓库、议题、Pull Request 与研发上下文。',
    detail: 'github',
    install: {
      kind: 'mcp-save',
      save: {
        action: 'save',
        serverName: 'github',
        transport: 'streamable-http',
        url: 'https://api.githubcopilot.com/mcp/',
      },
    },
  },
  { name: 'Context7', summary: '检索匹配版本的技术文档与示例。' },
]
