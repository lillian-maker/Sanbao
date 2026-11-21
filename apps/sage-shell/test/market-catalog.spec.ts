/** W9-B-3 / ADR-0517 D5: the market catalog schema — every install affordance must be
 *  backed by a typed payload that maps onto a governed write port; entries without a
 *  payload stay visibly unconnected. */
import { describe, expect, it } from 'vitest'

import {
  CONNECTOR_ENTRIES,
  SKILLS_DEFAULT,
  SKILLS_FEATURED,
  SKILLS_LATEST,
  type MarketEntry,
} from '../src/product/app/desktop/market-catalog.js'

const ALL_SKILL_ENTRIES: readonly MarketEntry[] = [...SKILLS_DEFAULT, ...SKILLS_FEATURED, ...SKILLS_LATEST]
const ALL_ENTRIES: readonly MarketEntry[] = [...ALL_SKILL_ENTRIES, ...CONNECTOR_ENTRIES]

describe('market catalog install payloads (W9-B-3 / ADR-0517 D5)', () => {
  it('every entry with a detail page also carries an install payload', () => {
    for (const entry of ALL_ENTRIES) {
      if (entry.detail !== undefined) {
        expect(entry.install, `${entry.name} has a detail page but no install payload`).toBeDefined()
      }
    }
  })

  it('payload kinds are closed and carry the fields their write port needs', () => {
    for (const entry of ALL_ENTRIES) {
      const payload = entry.install
      if (payload === undefined) continue
      if (payload.kind === 'skill-files') {
        expect(payload.id).toMatch(/^[a-z0-9][a-z0-9-]{0,62}$/u)
        expect(payload.files.length).toBeGreaterThan(0)
        expect(payload.files.some((file) => file.path === 'SKILL.md')).toBe(true)
      } else {
        expect(payload.kind).toBe('mcp-save')
        expect(payload.save.action).toBe('save')
      }
    }
  })

  it('entries without payloads exist and stay unconnected — no phantom installs', () => {
    const payloadLess = ALL_ENTRIES.filter((entry) => entry.install === undefined)
    expect(payloadLess.length).toBeGreaterThan(0)
    for (const entry of payloadLess) {
      expect(entry.detail, `${entry.name} must not expose a detail page without payload`).toBeUndefined()
    }
    // Named representatives: Context7 and the observed-only skill snapshots.
    expect(CONNECTOR_ENTRIES.find((entry) => entry.name === 'Context7')?.install).toBeUndefined()
    expect(ALL_SKILL_ENTRIES.filter((entry) => entry.install === undefined).length).toBe(ALL_SKILL_ENTRIES.length - 1)
  })

  it('exactly two governed installs exist: deep-research skill-files and github mcp-save', () => {
    const installs = ALL_ENTRIES.filter((entry) => entry.install !== undefined)
    expect(installs.map((entry) => [entry.name, entry.install?.kind])).toEqual([
      ['深入研究', 'skill-files'],
      ['GitHub', 'mcp-save'],
    ])
  })
})
