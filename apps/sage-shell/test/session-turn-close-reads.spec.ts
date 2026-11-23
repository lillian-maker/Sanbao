import { describe, expect, it, vi } from 'vitest'

import { createSessionPersistedTurnEndRead } from '../src/main/main-session-satellites.js'

const readSessionId = (matterRef: string): string | undefined =>
  matterRef === 'matter-a' ? 'sess-1' : undefined

describe('session persisted turn-end read', () => {
  it('refuses a session id the binding does not name', async () => {
    const bridgeCall = vi.fn()
    const read = createSessionPersistedTurnEndRead({ bridgeCall }, readSessionId)
    await expect(read({
      matterRef: 'matter-a', sessionId: 'sess-OTHER', endSeq: 4, endKind: 'completed',
    })).resolves.toBe(false)
    expect(bridgeCall).not.toHaveBeenCalled()
  })

  it('refuses a matter with no session binding', async () => {
    const bridgeCall = vi.fn()
    const read = createSessionPersistedTurnEndRead({ bridgeCall }, readSessionId)
    await expect(read({
      matterRef: 'matter-b', sessionId: 'sess-1', endSeq: 4, endKind: 'completed',
    })).resolves.toBe(false)
    expect(bridgeCall).not.toHaveBeenCalled()
  })

  it('is true only when durable-end persisted and the binding still holds', async () => {
    const bridgeCall = vi.fn(async () => ({ ok: true, result: { persisted: true } }))
    const read = createSessionPersistedTurnEndRead({ bridgeCall }, readSessionId)
    await expect(read({
      matterRef: 'matter-a', sessionId: 'sess-1', endSeq: 4, endKind: 'completed',
    })).resolves.toBe(true)
    expect(bridgeCall).toHaveBeenCalledWith('session/durable-end', [{
      sessionId: 'sess-1', endSeq: 4, endKind: 'completed',
    }])
  })

  it('is false when the end was not persisted', async () => {
    const bridgeCall = vi.fn(async () => ({ ok: true, result: { persisted: false } }))
    const read = createSessionPersistedTurnEndRead({ bridgeCall }, readSessionId)
    await expect(read({
      matterRef: 'matter-a', sessionId: 'sess-1', endSeq: 4, endKind: 'completed',
    })).resolves.toBe(false)
  })

  it('is false when the bridge call throws', async () => {
    const bridgeCall = vi.fn(async () => { throw new Error('bridge down') })
    const read = createSessionPersistedTurnEndRead({ bridgeCall }, readSessionId)
    await expect(read({
      matterRef: 'matter-a', sessionId: 'sess-1', endSeq: 4, endKind: 'completed',
    })).resolves.toBe(false)
  })
})
