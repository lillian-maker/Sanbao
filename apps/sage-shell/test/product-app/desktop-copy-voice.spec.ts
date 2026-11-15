import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { describeReasonFamily, explainRefusal, recentRefusals } from '../../src/product/app/desktop/reason-copy.js'

/** B3 (2026-11-15): page copy speaks the user's language. A machine reason code must not be
 *  interpolated into a visible sentence (`…（${x.code}）`); it goes through `explainRefusal`
 *  and is read in 设置 › 帮助与诊断.
 *
 *  The ceiling below is a ratchet, not a licence. These files had unfinished edits from other
 *  tasks when B3 ran, so their sites were left for the next batch; each number is the count
 *  measured that day and may only go down. A file not listed here has a ceiling of 0. */
const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'product', 'app', 'desktop')
// Three shapes: a bracket that opens with the code, 「原因码 ${…}」, and 「（原因 ${…}」. The first
// version required the bracket to close right after the expression and missed `（${code} · …）`.
const CODE_IN_COPY = /[（(]\$\{[^}]*(?:code|reason)|原因码 ?\$\{|（原因 \$\{/gu
const PENDING_CEILING: Readonly<Record<string, number>> = {
  'session-rail-sections.tsx': 10,
  'observed-pages.tsx': 8,
  'desktop-composer.tsx': 8,
  // These 5 move to session-message-items.tsx in an uncommitted change elsewhere; the view's
  // own sites are done. Remove this row when that change lands.
  'session-view.tsx': 5,
  'page.tsx': 5,
  'session-message-items.tsx': 5,
  'notification-center-page.tsx': 3,
  'mcp-form.tsx': 3,
  'monitor-and-search-pages.tsx': 2,
  'schedule-panel.tsx': 2,
  'session-controller.ts': 1,
  'plugin-market.tsx': 1,
  'domain-tickets-panel.tsx': 1,
}

describe('desktop copy voice (B3)', () => {
  it('keeps reason codes out of visible sentences, file by file', () => {
    const over: string[] = []
    for (const name of readdirSync(desktopDir).filter((file) => /\.tsx?$/u.test(file))) {
      const count = readFileSync(join(desktopDir, name), 'utf8').match(CODE_IN_COPY)?.length ?? 0
      const ceiling = PENDING_CEILING[name] ?? 0
      if (count > ceiling) over.push(`${name}: ${String(count)} > ${String(ceiling)}`)
    }
    expect(over, 'use explainRefusal(what, code) instead of interpolating the code').toEqual([])
  })

  it('names the cause by family and never echoes the code', () => {
    expect(describeReasonFamily('identity-refresh-unavailable')).toBe('需要先登录')
    expect(describeReasonFamily('matter-link-access-denied')).toBe('当前账号没有这个操作的权限')
    expect(describeReasonFamily('active-context-stale')).toBe('页面内容已过期，请重新读取后再试')
    expect(describeReasonFamily('duplicate-id')).toBe('已存在相同的内容，请换一个名称或编号')
    expect(describeReasonFamily('something-never-seen')).toBe('系统没有受理这次操作，请重试')
    const sentence = explainRefusal('保存被拒绝', 'collaboration-store-unavailable', '——列表未改变。')
    expect(sentence).toBe('保存被拒绝：服务暂时不可用，请稍后重试。列表未改变。')
    expect(sentence).not.toContain('collaboration-store-unavailable')
  })

  it('records the code for diagnostics, newest first, without duplicating a repeated render', () => {
    explainRefusal('探针甲', 'probe-code-a')
    explainRefusal('探针甲', 'probe-code-a')
    explainRefusal('探针乙', null)
    const log = recentRefusals()
    expect(log[0]).toMatchObject({ what: '探针乙', code: 'unknown' })
    expect(log[1]).toMatchObject({ what: '探针甲', code: 'probe-code-a' })
    expect(log.filter((item) => item.code === 'probe-code-a')).toHaveLength(1)
    expect(log.length).toBeLessThanOrEqual(50)
  })
})
