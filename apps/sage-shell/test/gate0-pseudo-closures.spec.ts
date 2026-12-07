import { gzipSync } from 'node:zlib'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  isAllowedEmbeddingBaseUrl,
  resolveRuntimeEmbeddingClient,
} from '../src/main/knowledge/embedding-client.js'
import { appendKnowledgeEntry, createKnowledgeBase } from '../src/main/knowledge/knowledge-store.js'
import { recallHybrid, syncMissingRecallVectorsAsync } from '../src/main/memory/memory-recall.js'
import { createBridgeDistillInvoker, resolveDistillModelChoice } from '../src/main/memory/memory-candidates.js'
import {
  FEISHU_PB_METHOD_CONTROL,
  FEISHU_PB_METHOD_DATA,
  buildFeishuPbPingFrame,
  createFeishuWsManager,
  decodeFeishuPbFrame,
  encodeFeishuPbFrame,
  type FeishuWsClientLike,
} from '../src/main/inbox/inbox-provider-feishu-ws.js'
import { mutateInboxChannels, readInboxChannels } from '../src/main/inbox/inbox-channel-store.js'
import { mutateInboxMessages, readInboxMessages } from '../src/main/inbox/inbox-message-store.js'
import { createDomainAutomationWiring } from '../src/main/main-domain-wiring.js'
import { launchAgentPlistPath, parseAutomationWakeArgv } from '../src/main/domain/launch-agent.js'
import { resolveSagePaths } from '../src/profile/paths.js'
import { FEATURE_GATES, isFeatureWired } from '../src/product/feature-gate.js'

const cleanups: Array<() => void> = []
afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()!()
  }
})

function tempRoot(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

describe('Gate 0 · Closure 1: runtime embedding client & automatic vector indexing', () => {
  it('validates allowed embedding endpoints and syncs missing vectors into recall_vectors for hybrid RRF recall', async () => {
    expect(isAllowedEmbeddingBaseUrl('https://api.openai.com/v1')).toBe(true)
    expect(isAllowedEmbeddingBaseUrl('http://127.0.0.1:11434/v1')).toBe(true)
    expect(isAllowedEmbeddingBaseUrl('http://localhost:8080/v1')).toBe(true)
    expect(isAllowedEmbeddingBaseUrl('http://remote.example.com/v1')).toBe(false)
    expect(isAllowedEmbeddingBaseUrl('https://user:secret@api.openai.com/v1')).toBe(false)

    const root = tempRoot('sage-gate0-embed-')
    const createdKb = createKnowledgeBase(root, {
      kind: 'base-create',
      name: '跨境物流库',
      scope: 'user',
      workspaceRefs: [],
    })
    expect(createdKb.state).toBe('saved')
    const baseId = (createdKb as { baseId: string }).baseId
    expect(appendKnowledgeEntry(root, {
      baseId,
      title: '美森快船赔偿标准',
      content: '延误超 3 个自然日按运费单价退赔',
    }).state).toBe('saved')

    const embedCalls: string[] = []
    const client = resolveRuntimeEmbeddingClient(
      {
        SAGE_EMBEDDING_BASE_URL: 'https://embed.example.com/v1',
        SAGE_EMBEDDING_API_KEY: 'sk-test',
        SAGE_EMBEDDING_MODEL: 'bge-m3',
      },
      async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}')) as { input?: string }
        embedCalls.push(body.input ?? '')
        const vec = (body.input ?? '').includes('退赔') || (body.input ?? '').includes('索赔')
          ? [0.95, 0.05, 0.0]
          : [0.0, 1.0, 0.0]
        return Response.json({ data: [{ embedding: vec }] })
      },
    )
    expect(client).not.toBeNull()

    const indexed = await syncMissingRecallVectorsAsync(root, client!)
    expect(indexed).toBeGreaterThanOrEqual(1)
    expect(await syncMissingRecallVectorsAsync(root, client!)).toBe(0)

    // Semantic query without exact keyword overlap still recalls via vector cosine similarity!
    const hybrid = await recallHybrid(root, '海运晚点怎么索赔', 5, {
      embedQuery: (q) => client!.embed(q),
      embedModel: client!.model,
    })
    expect(hybrid.state).toBe('ok')
    if (hybrid.state === 'ok') {
      expect(hybrid.hits.some((h) => h.body.includes('退赔'))).toBe(true)
    }
    expect(embedCalls.length).toBeGreaterThanOrEqual(2)
  })
})

describe('Gate 0 · Closure 2: Feishu pbbp2 binary Protobuf frame, Gzip, fragmentation & binary ACK/Ping', () => {
  it('decodes gzipped multi-part pbbp2 DATA frames and answers binary pbbp2 ACK & CONTROL ping frames', async () => {
    const pingBytes = buildFeishuPbPingFrame(42)
    const decodedPing = decodeFeishuPbFrame(pingBytes)
    expect(decodedPing).toMatchObject({
      seqId: 0n,
      logId: 0n,
      service: 42,
      method: FEISHU_PB_METHOD_CONTROL,
      headers: [{ key: 'type', value: 'ping' }],
    })

    const root = tempRoot('sage-gate0-feishu-')
    const created = mutateInboxChannels(root, {
      kind: 'channel-create',
      type: 'feishu',
      source: 'platform',
      name: '飞书生产二进制群',
      credentialsRef: 'FEISHU_PB_CRED',
      wakePolicy: { mode: 'websocket', intervalSec: 60 },
      deliveryMode: 'realtime',
    })
    expect(created.state).toBe('saved')

    const listeners = new Map<string, Array<(ev?: unknown) => void>>()
    const sentPayloads: Array<string | Uint8Array> = []
    const fakeSocket: FeishuWsClientLike = {
      addEventListener: (type, fn) => {
        const list = listeners.get(type) ?? []
        list.push(fn as (ev?: unknown) => void)
        listeners.set(type, list)
      },
      send: (d) => { sentPayloads.push(d) },
      close: () => {},
    }

    const mgr = createFeishuWsManager({
      channels: () => readInboxChannels(root),
      resolveCredential: async () => ({
        state: 'resolved',
        value: JSON.stringify({ appId: 'cli_pb', appSecret: 'sec_pb' }),
        source: 'file',
      }),
      recordPoll: () => {},
      recordMessage: (ch, msg) => {
        const res = mutateInboxMessages(root, {
          kind: 'message-record',
          channelId: ch.channelId,
          channelType: ch.type,
          externalId: msg.externalId,
          senderName: msg.senderName,
          text: msg.text,
          ...(msg.receivedAt ? { receivedAt: msg.receivedAt } : {}),
        }, {
          knownChannel: () => 'feishu',
          knownMatter: () => true,
        })
        return res.state === 'saved' && !res.deduplicated
      },
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          code: 0,
          data: {
            URL: 'wss://msg-frontier.feishu.cn/ws/v2?service_id=7788',
            ClientConfig: { PingInterval: 30 },
          },
        }),
      }),
      createWebSocket: () => fakeSocket,
    })

    mgr.start()
    await new Promise((r) => setTimeout(r, 20))
    for (const fn of listeners.get('open') ?? []) fn()

    const eventJson = JSON.stringify({
      header: { event_id: 'evt_pb_1', event_type: 'im.message.receive_v1' },
      event: {
        sender: { sender_id: { open_id: 'ou_bob' } },
        message: {
          message_id: 'om_pb_gzip_frag_1',
          message_type: 'text',
          create_time: '1765100000000',
          content: JSON.stringify({ text: '二进制分片压缩消息抵达' }),
        },
      },
    })
    const compressed = gzipSync(Buffer.from(eventJson, 'utf8'))
    const mid = Math.floor(compressed.byteLength / 2)
    const part0 = encodeFeishuPbFrame({
      seqId: 101n,
      logId: 9001n,
      service: 7788,
      method: FEISHU_PB_METHOD_DATA,
      headers: [
        { key: 'type', value: 'event' },
        { key: 'message_id', value: 'frag_msg_1' },
        { key: 'sum', value: '2' },
        { key: 'seq', value: '0' },
        { key: 'compress', value: 'gzip' },
      ],
      payload: compressed.subarray(0, mid),
    })
    const part1 = encodeFeishuPbFrame({
      seqId: 102n,
      logId: 9002n,
      service: 7788,
      method: FEISHU_PB_METHOD_DATA,
      headers: [
        { key: 'type', value: 'event' },
        { key: 'message_id', value: 'frag_msg_1' },
        { key: 'sum', value: '2' },
        { key: 'seq', value: '1' },
        { key: 'compress', value: 'gzip' },
      ],
      payload: compressed.subarray(mid),
    })

    for (const fn of listeners.get('message') ?? []) fn({ data: part0 })
    for (const fn of listeners.get('message') ?? []) fn({ data: part1 })
    mgr.stop()

    const stored = readInboxMessages(root)
    expect(stored.state).toBe('read')
    if (stored.state === 'read') {
      expect(stored.messages).toHaveLength(1)
      expect(stored.messages[0]?.text).toBe('二进制分片压缩消息抵达')
    }
    expect(sentPayloads).toHaveLength(2)
    for (const ack of sentPayloads) {
      expect(ack).toBeInstanceOf(Uint8Array)
      const parsedAck = decodeFeishuPbFrame(ack as Uint8Array)
      expect(parsedAck?.service).toBe(7788)
      expect(parsedAck?.method).toBe(FEISHU_PB_METHOD_DATA)
      expect(Buffer.from(parsedAck?.payload ?? []).toString('utf8')).toBe('{"code":200}')
    }
  })
})

describe('Gate 0 · Closure 3: LaunchAgent install/uninstall & --automation-wake dispatch', () => {
  it('installs/uninstalls LaunchAgent plist on automation save/disable/delete and triggers wake from argv', async () => {
    expect(parseAutomationWakeArgv(['/Applications/Sage.app/Contents/MacOS/Sage', '--automation-wake', 'automation-123'])).toBe('automation-123')
    expect(parseAutomationWakeArgv(['Sage', '--automation-wake=automation-abc'])).toBe('automation-abc')
    expect(parseAutomationWakeArgv(['Sage', '--automation-wake', '../bad'])).toBeNull()

    const root = tempRoot('sage-gate0-auto-root-')
    const home = tempRoot('sage-gate0-auto-home-')
    const paths = resolveSagePaths({ home, platform: 'darwin', root })
    const launchctlCalls: string[][] = []
    const executedPlaybooks: string[] = []

    const wiring = createDomainAutomationWiring({
      paths,
      notify: () => {},
      send: async () => ({ state: 'refused', code: 'session-unavailable' }),
      callBridge: async () => ({ ok: false, code: 'bridge-unavailable' }),
      execute: async (pb) => {
        executedPlaybooks.push(pb)
        return { ok: true, runRef: 'run-wake-1' }
      },
      launchAgentHost: {
        enabled: true,
        homeDir: home,
        executablePath: '/Applications/Sage.app/Contents/MacOS/Sage',
        runLaunchctl: async (args) => {
          launchctlCalls.push([...args])
          return true
        },
      },
    })
    cleanups.push(() => wiring.stop())

    const saved = wiring.providers.automationWrite({
      operation: 'save',
      definition: {
        name: '早间 ACOS 唤醒巡检',
        schedule: { kind: 'daily', time: '08:30' },
        playbookRef: 'pb-acos-1',
        enabled: true,
        wakeWhenClosed: true,
      },
    })
    expect(saved.state).toBe('saved')
    const defId = (saved as { definition: { definitionId: string } }).definition.definitionId
    await new Promise((r) => setTimeout(r, 20))

    const plistFile = launchAgentPlistPath(home, defId)!
    expect(existsSync(plistFile)).toBe(true)
    expect(readFileSync(plistFile, 'utf8')).toContain('--automation-wake')
    expect(launchctlCalls.some((c) => c[0] === 'load')).toBe(true)

    expect(wiring.dispatchWakeArgv(['Sage', '--automation-wake', defId])).toBe(true)
    await new Promise((r) => setTimeout(r, 20))
    expect(executedPlaybooks).toEqual(['pb-acos-1'])

    wiring.providers.automationWrite({ operation: 'disable', definitionId: defId })
    await new Promise((r) => setTimeout(r, 20))
    expect(existsSync(plistFile)).toBe(false)
    expect(launchctlCalls.some((c) => c[0] === 'unload')).toBe(true)
  })
})

describe('Gate 0 · Closure 4 & 5: distillModel forwarding and honest FeatureGate states', () => {
  it('routes non-default distillModel through session/select-model and marks i18n.english-pack deferred', async () => {
    expect(resolveDistillModelChoice('sage-standard')).toBeNull()
    expect(resolveDistillModelChoice('deepseek-chat')).toEqual({ provider: 'deepseek', model: 'deepseek-chat' })
    expect(resolveDistillModelChoice('gpt-5.4-mini')).toEqual({ provider: 'openai', model: 'gpt-5.4-mini' })
    expect(resolveDistillModelChoice('claude-3-5-haiku')).toEqual({ provider: 'anthropic', model: 'claude-3-5-haiku' })
    expect(resolveDistillModelChoice('openrouter/deepseek-v3')).toEqual({ provider: 'openrouter', model: 'deepseek-v3' })

    const calls: Array<{ endpoint: string; payload: unknown }> = []
    const scratch = tempRoot('sage-gate0-distill-')
    const invoker = createBridgeDistillInvoker({
      scratchDir: scratch,
      pollMs: 5,
      callBridge: async (endpoint, payload) => {
        calls.push({ endpoint, payload })
        if (endpoint === 'session/create') return { ok: true, result: { sessionId: 'sess-d1' } }
        if (endpoint === 'session/select-model') return { ok: true, result: { selected: true } }
        if (endpoint === 'session/prompt') return { ok: true, result: { accepted: true } }
        if (endpoint === 'session/page') {
          const records = [
            { type: 'event', event: { seq: 1, type: 'turn/start', data: { turn: 1 } } },
            { type: 'event', event: { seq: 2, type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '[{"category":"lessons","content":"广告日预算调整单次幅度不超过百分之二十"}]' }] } } } },
            { type: 'event', event: { seq: 3, type: 'turn/end', data: { reason: { kind: 'completed' } } } },
          ]
          return {
            ok: true,
            result: {
              records,
              hasMore: false,
              resolvedThroughSeq: 3,
              sourceRef: 'a'.repeat(43),
            },
          }
        }
        return { ok: true, result: {} }
      },
    })

    const out = await invoker({ model: 'gpt-5.4-mini', prompt: 'extract', timeoutMs: 500 })
    expect(out).toContain('广告日预算')
    expect(calls.map((c) => c.endpoint)).toEqual([
      'session/create',
      'session/select-model',
      'session/prompt',
      'session/page',
    ])
    expect(calls[1]?.payload).toEqual([{ sessionId: 'sess-d1', provider: 'openai', model: 'gpt-5.4-mini' }])

    expect(isFeatureWired('i18n.english-pack')).toBe(false)
    expect(FEATURE_GATES['i18n.english-pack'].state).toBe('deferred')
    expect(FEATURE_GATES['auth.oidc-cloud'].honestSummary).toContain('OIDC 登录')
  })
})
