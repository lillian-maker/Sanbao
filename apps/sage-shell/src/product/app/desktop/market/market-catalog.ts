import type { DesktopMcpWriteRequest } from '../lifecycle-actions.js'
import { MARKET_SKILL_INSTALL_PAYLOADS } from '../../../market-install-payloads.js'

/** W9-B-3 / ADR-0517 D5 + Wave 3 F06 (ADR-0521): the market catalog schema.
 *  Every entry with a detail page carries a governed install payload:
 *  - `skill-files` → `install-extension` (materializes SKILL.md under `<harnessHome>/skills/<id>/`)
 *    BR-65: bundle bytes live in `market-install-payloads.ts` (single home shared with
 *    main's `catalogRef` resolution); installs go on the wire as `catalogRef`, not bytes.
 *  - `mcp-save` → `/.sage/extensions/mcp` save (with optional Frame 46 inline Bearer credential)
 *  Entries without a payload (`install: undefined`) stay visibly unconnected with zero phantom CTA. */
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
    readonly save: Extract<DesktopMcpWriteRequest, { readonly action: 'save' }>
    readonly authMode?: 'bearer-optional' | 'bearer-recommended'
    readonly authHint?: string
  }

export type MarketDetailId =
  | 'deep-research'
  | 'tech-diagram'
  | 'data-analyst-q'
  | 'frontend-design'
  | 'create-plan'
  | 'code-analysis'
  | 'frontend-expert'
  | 'debug-helper'
  | 'image-to-excel'
  | 'doc-ocr-parse'
  | 'db-operations'
  | 'skill-audit'
  | 'github'
  | 'context7'

export interface MarketEntry {
  readonly name: string
  readonly summary: string
  readonly detail?: MarketDetailId
  readonly install?: MarketInstallPayload
}

function curatedInstall(id: MarketDetailId) {
  const payload = MARKET_SKILL_INSTALL_PAYLOADS[id]
  return payload === undefined ? {} : {
    install: {
      kind: 'skill-files' as const,
      id: payload.id,
      displayName: payload.displayName,
      version: payload.version,
      files: payload.files,
    },
  }
}

function makeCuratedSkill(input: {
  readonly id: MarketDetailId
  readonly name: string
  readonly summary: string
}): MarketEntry {
  return {
    name: input.name,
    summary: input.summary,
    detail: input.id,
    ...curatedInstall(input.id),
  }
}

export const SKILLS_DEFAULT: readonly MarketEntry[] = [
  {
    name: '深入研究',
    summary: '围绕研究主题梳理资料与结论。',
    detail: 'deep-research',
    ...curatedInstall('deep-research'),
  },
  makeCuratedSkill({
    id: 'tech-diagram',
    name: '技术图表生成',
    summary: '将技术思路与业务链路整理为清晰的 Mermaid 或结构化架构图。',
  }),
  makeCuratedSkill({
    id: 'data-analyst-q',
    name: '智能小Q-数据分析',
    summary: '分析销售、广告与退货表格数据并组织可执行诊断报告。',
  }),
  makeCuratedSkill({
    id: 'frontend-design',
    name: '前端设计',
    summary: '构思高可读界面布局、响应式栅格与组件交互状态。',
  }),
]

export const SKILLS_FEATURED: readonly MarketEntry[] = [
  makeCuratedSkill({
    id: 'create-plan',
    name: '创建计划',
    summary: '将复杂目标拆解为带验收判据与依赖顺序的分步执行计划。',
  }),
  makeCuratedSkill({
    id: 'code-analysis',
    name: '代码分析',
    summary: '梳理模块调用链、复杂度瓶颈与潜在边界缺陷。',
  }),
  makeCuratedSkill({
    id: 'frontend-expert',
    name: '前端开发专家',
    summary: '基于严格类型与无障碍规范实现可维护的前端组件。',
  }),
  makeCuratedSkill({
    id: 'debug-helper',
    name: '调试助手',
    summary: '按复现、缩小范围、定位根因、回归验证四步排查故障。',
  }),
]

export const SKILLS_LATEST: readonly MarketEntry[] = [
  makeCuratedSkill({
    id: 'image-to-excel',
    name: '夸克｜图片转 Excel',
    summary: '从报价单或装箱单截图中提取行列结构并整理为标准 CSV/表格。',
  }),
  makeCuratedSkill({
    id: 'doc-ocr-parse',
    name: '夸克｜图文解析识别',
    summary: '解析长图、说明书与合规证书关键条目并输出结构化摘要。',
  }),
  makeCuratedSkill({
    id: 'db-operations',
    name: 'DB操作',
    summary: '编写带执行计划说明、只读优先且可回滚的 SQL 查询与迁移方案。',
  }),
  makeCuratedSkill({
    id: 'skill-audit',
    name: 'SKILL 审查',
    summary: '审查本地 SKILL.md 的触发描述、步骤闭环与越权指令风险。',
  }),
  { name: '跨仓私有工作流（即将开放）', summary: '连接企业私有技能仓库同步团队规范，本版本尚未开放安装载荷。' },
]

export const CONNECTOR_ENTRIES: readonly MarketEntry[] = [
  {
    name: 'GitHub',
    summary: '通过 MCP 获取仓库、议题、Pull Request 与研发上下文。',
    detail: 'github',
    install: {
      kind: 'mcp-save',
      authMode: 'bearer-recommended',
      authHint: '可在此直接填入 GitHub 访问密钥（以 Bearer 请求头写入本机 0600 配置），或留空仅保存地址。',
      save: {
        action: 'save',
        serverName: 'github',
        transport: 'streamable-http',
        url: 'https://api.githubcopilot.com/mcp/',
      },
    },
  },
  {
    name: 'Context7',
    summary: '检索匹配版本的技术文档与示例。',
    detail: 'context7',
    install: {
      kind: 'mcp-save',
      authMode: 'bearer-optional',
      authHint: '公开文档可直接连接；如有 Context7 API Key 可在此一并填入。',
      save: {
        action: 'save',
        serverName: 'context7',
        transport: 'streamable-http',
        url: 'https://mcp.context7.com/mcp',
      },
    },
  },
  { name: '企业网盘同步（即将开放）', summary: '同步企业共享云盘目录至工作区引用，本版本尚未开放安装载荷。' },
]
