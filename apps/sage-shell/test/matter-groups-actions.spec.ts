/** QDR.O04: the client half of group membership.
 *
 *  三条不能折扣的规则，各自带负向对照：
 *  1. `batch` 是成功态——漏掉它会让一次成功的 assign 读成拒绝；
 *  2. 单条与多条走同一条批量写入，没有第二条路径；
 *  3. targets 原样上行，客户端不裁剪也不去重（那是路由的契约，不是 UI 的猜测）。 */
import assert from 'node:assert/strict'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  assignDesktopMatterGroup,
  createDesktopMatterGroup,
  removeDesktopMatterGroup,
  renameDesktopMatterGroup,
} from '../src/product/app/desktop/matter-groups-actions.js'

const reply = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const bodyOf = (call: unknown[]): Record<string, unknown> =>
  JSON.parse(String((call[1] as RequestInit).body)) as Record<string, unknown>

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('matter group membership (QDR.O04)', () => {
  it('reads the membership answer as success, not as a refusal', async () => {
    const fetchMock = vi.fn(async () => reply({ state: 'batch', status: {} }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await assignDesktopMatterGroup('grp-1', 'add', ['m-1'])
    // The load-bearing one: `batch` was missing from the success set, so a landed assign
    // reported `ok: false` while the store had already changed the roster.
    expect(result.ok).toBe(true)
    expect(result.code).toBeNull()
  })

  it('sends one shape for one matter and for many', async () => {
    const fetchMock = vi.fn(async () => reply({ state: 'batch', status: {} }))
    vi.stubGlobal('fetch', fetchMock)
    await assignDesktopMatterGroup('grp-1', 'add', ['m-1'])
    await assignDesktopMatterGroup('grp-1', 'add', ['m-1', 'm-2', 'm-3'])

    const single = bodyOf(fetchMock.mock.calls[0] as unknown[])
    const many = bodyOf(fetchMock.mock.calls[1] as unknown[])
    // Same keys, same action: only the array length differs.
    expect(Object.keys(single).sort()).toEqual(Object.keys(many).sort())
    expect(single.action).toBe('assign')
    expect((single.targets as string[]).length).toBe(1)
    expect((many.targets as string[]).length).toBe(3)
  })

  it('passes add and remove through as the operation the caller asked for', async () => {
    const fetchMock = vi.fn(async () => reply({ state: 'batch', status: {} }))
    vi.stubGlobal('fetch', fetchMock)
    await assignDesktopMatterGroup('grp-1', 'add', ['m-1'])
    await assignDesktopMatterGroup('grp-1', 'remove', ['m-1'])
    expect(bodyOf(fetchMock.mock.calls[0] as unknown[]).operation).toBe('add')
    expect(bodyOf(fetchMock.mock.calls[1] as unknown[]).operation).toBe('remove')
  })

  it('keeps a refusal as a refusal with its named code', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({ state: 'refused', code: 'group-not-found' })))
    const result = await assignDesktopMatterGroup('grp-1', 'add', ['m-1'])
    expect(result.ok).toBe(false)
    expect(result.code).toBe('group-not-found')
  })

  it('does not turn a transport refusal into a generic failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply({}, 413)))
    const result = await assignDesktopMatterGroup('grp-1', 'add', ['m-1'])
    expect(result.ok).toBe(false)
    expect(result.code).toBe('request-too-large')
  })

  it('keeps the three older actions on the same success set', async () => {
    // The success set is shared; adding `batch` must not have dropped the others.
    for (const [run, state] of [
      [() => createDesktopMatterGroup('g'), 'created'],
      [() => renameDesktopMatterGroup('g', 'n'), 'renamed'],
      [() => removeDesktopMatterGroup('g'), 'removed'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => reply({ state, status: {} })))
      assert.equal((await run()).ok, true, state)
    }
  })
})