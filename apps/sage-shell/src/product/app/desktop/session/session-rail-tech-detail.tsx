import type { ReactNode } from 'react'

import { Icon } from '../ui/icons.js'
import type { ArtifactRailThreadSection } from './session-artifact-rail.js'

/**
 * CUX-07 (ADR-0585 §6 #14): secondary collapsed container in the right rail's Progress panel
 * housing engineering/diagnostic sections (terminal, background jobs, run archive, orchestration).
 */

export interface SessionRailTechDetailProps {
  readonly sections: readonly ArtifactRailThreadSection[]
  readonly defaultOpen?: boolean
}

export function SessionRailTechDetail({
  sections,
  defaultOpen = false,
}: SessionRailTechDetailProps): ReactNode {
  if (sections.length === 0) return null

  return <details className="rail-thread-tool sage-tech-detail"
    data-tech-detail="true"
    {...(defaultOpen ? { open: true } : {})}>
    <summary><Icon name="right" size={12} /> {`技术详情（${String(sections.length)}）`}</summary>
    {sections.map((section) => <details key={section.id} className="rail-thread-tool">
      <summary>{section.label}</summary>
      {section.content}
    </details>)}
  </details>
}
