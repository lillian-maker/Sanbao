/** UI navigation, fixtures and the checks themselves for the feature-page acceptance.
 *  Kept apart from the harness entry (file-size rule); every wait predicate is an assertion. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { sleep, waitFor } from './cdp.mjs'
import { compareVersion, parseDropDirectory } from './lib.mjs'

// ---------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------

export function seedPlaybookRuns(sageRoot) {
  const dir = join(sageRoot, 'playbooks')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const step = (ordinal, status, reason, expertRef = null) => ({
    ordinal, instruction: `验收步骤 ${String(ordinal)}`, expertRef, status, outputRef: null, ackRef: null,
    reason, startedAt: '2026-11-20T09:00:00.000Z', endedAt: '2026-11-20T09:05:00.000Z',
  })
  const runs = [
    { runRef: 'run:accept-1', playbookRef: 'book:accept', playbookName: '验收剧本', stepCount: 2, startedAt: '2026-11-20T09:00:00.000Z',
      steps: [step(1, 'failed', 'turn-timeout', 'expert:accept'), step(2, 'skipped', 'previous-step-failed')] },
    { runRef: 'run:accept-2', playbookRef: 'book:accept', playbookName: '验收剧本', stepCount: 2, startedAt: '2026-11-20T10:00:00.000Z',
      steps: [step(1, 'failed', 'turn-timeout', 'expert:accept'), step(2, 'failed', 'expert-not-found')] },
  ]
  writeFileSync(join(dir, 'runs.json'), `${JSON.stringify(runs, null, 2)}\n`, { mode: 0o600 })
}

// ---------------------------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------------------------

const WIZARD_STEP = /第 \d 步，共 3 步/u

async function shellReady(cdp) {
  const hasComposer = await cdp.evaluate(`return document.body !== null && !!document.querySelector('textarea[aria-label="任务输入"]')`).catch(() => false)
  if (hasComposer !== true) return false
  const text = await cdp.evaluate(`return document.body ? document.body.innerText : ''`).catch(() => '')
  return !WIZARD_STEP.test(text)
}

/** Best-effort read of the in-memory refusal log the diagnostics pane shows (B3). The kickoff
 *  notice hides the machine code; this is where it is still readable. */
async function readRecentRefusals(cdp) {
  try {
    if (!(await openSettings(cdp))) return []
    await cdp.clickLabel('设置项 帮助与诊断')
    await cdp.evaluate(`
      const summary = [...document.querySelectorAll('summary')].find((node) => (node.textContent || '').startsWith('技术详情：最近未完成的操作'))
      if (summary !== undefined) summary.click()
    `)
    const rows = await cdp.evaluate(`return [...document.querySelectorAll('.recent-refusals li')].map((li) => li.innerText)`)
    await closeSettings(cdp)
    return Array.isArray(rows) ? rows : []
  } catch { return [] }
}

export async function finishOnboarding(cdp) {
  // The shell (and its composer) can paint before the first-run wizard mounts; a single 'ready'
  // probe would return before the wizard appears and then every later click lands on the wizard.
  // Require the ready state to hold across two probes AND the wizard step text to stay absent.
  let stable = 0
  await waitFor(async () => {
    const ready = await shellReady(cdp)
    stable = ready ? stable + 1 : 0
    if (stable >= 2) return true
    for (const label of ['开始', '跳过', '下一步', '完成', '开始使用', '进入工作台', '进入 Sage']) {
      if (await cdp.clickLabel(label)) break
    }
    await sleep(700)
    return null
  }, { timeoutMs: 120_000, intervalMs: 200, what: 'the main shell after onboarding' })
  const text = await cdp.evaluate(`return document.body ? document.body.innerText : ''`).catch(() => '')
  if (WIZARD_STEP.test(text)) throw new Error('onboarding wizard still visible after the skip loop')
}

async function openSettings(cdp) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await cdp.pressMetaComma()
    const seen = await waitFor(() => cdp.evaluate(`return document.body !== null && document.body.innerText.includes('搜索设置')`), {
      timeoutMs: 7000, what: 'the settings view',
    }).then(() => true).catch(() => false)
    if (seen) return true
  }
  return false
}

async function closeSettings(cdp) {
  const clicked = await cdp.clickLabel('返回应用')
  if (!clicked) return false
  return await waitFor(() => cdp.evaluate(`return document.body !== null && document.body.innerText.includes('新任务')`), { timeoutMs: 15_000, what: 'the main shell' }).then(() => true).catch(() => false)
}

// ---------------------------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------------------------

export async function runChecks(cdp, ctx, results) {
  let id = null
  const record = (checkId, status, detail) => results.push({ id: checkId, status, detail })
  const pass = (detail) => record(id, 'pass', detail)
  const fail = (detail) => record(id, 'fail', detail)

  // A11 tool catalog: a KNOWN tool row must render concrete parameter names, not "参数：无".
  id = 'A11.tool-catalog'
  if (await openSettings(cdp)) {
    await cdp.clickLabel('设置项 工具目录')
    const rowText = await waitFor(async () => {
      return await cdp.evaluate(`
        const rows = [...document.querySelectorAll('[aria-label="工具目录"] li.settings-observed-row')]
        return rows.map((row) => row.innerText).find((text) => text.includes('working_directory')) ?? null
      `)
    }, { timeoutMs: 15_000, what: 'the working_directory catalog row' }).catch(() => null)
    if (rowText !== null && /参数：/u.test(rowText) && !/参数：无/u.test(rowText) && /审批：/u.test(rowText)) pass('known tool row with parameters and approval line')
    else fail(`working_directory row missing parameter/approval facts: ${JSON.stringify(rowText ?? null).slice(0, 200)}`)
  } else fail('settings did not open (Cmd+, twice)')

  // A11 search: must actually narrow the list, and every visible row must match.
  id = 'A11.search'
  const beforeCount = await cdp.evaluate(`return document.querySelectorAll('[aria-label="工具目录"] li.settings-observed-row').length`)
  const typed = await cdp.setInput('搜索工具名或说明', 'working')
  const filtered = await waitFor(async () => {
    const state = await cdp.evaluate(`
      const rows = [...document.querySelectorAll('[aria-label="工具目录"] li.settings-observed-row')].map((row) => row.innerText)
      return { count: rows.length, rows }
    `)
    return state.count >= 1 && state.count < beforeCount ? state : null
  }, { timeoutMs: 8000, what: 'the filtered catalog' }).catch(() => null)
  if (typed !== true || filtered === null || !filtered.rows.every((row) => row.includes('working'))) fail(`search filter unproven (typed=${String(typed)}, rows=${JSON.stringify(filtered?.rows ?? null).slice(0, 220)})`)
  else pass(`filtered to ${String(filtered.count)} row(s), every row matches`)
  await cdp.setInput('搜索工具名或说明', '')
  await cdp.screenshot(join(ctx.outDir, 'a11-tool-catalog.png'), writeFileSync)

  // A17 per-task routing: the section must be backed by a READ routing policy.
  id = 'A17.routing-pane'
  await cdp.clickLabel('设置项 模型')
  const routing = await waitFor(async () => {
    const paneText = await cdp.evaluate(`return document.querySelector('[aria-label="模型"]')?.innerText ?? null`)
    if (paneText === null || !paneText.includes('按任务选模型')) return null
    const state = await cdp.evaluate(`
      const state = await (await fetch('/.sage/state', { cache: 'no-store' })).json()
      return state.modelConfig?.routing ?? null
    `)
    return { paneText, routing: state }
  }, { what: 'the routing section' }).catch(() => null)
  if (routing === null) fail('按任务选模型 section did not render')
  else if (routing.paneText.includes('路由规则读不出来')) fail('routing policy is unreadable in the pane')
  else if (routing.routing?.state !== 'read') fail(`routing state is ${JSON.stringify(routing.routing)}`)
  else pass(`routing read state, ${String(Array.isArray(routing.routing.rules) ? routing.routing.rules.length : 0)} rule(s)`)

  // A14 voice family removed, with a positive control (a regression that rejects every family write
  // must not pass this check).
  id = 'A14.voice-rejected'
  const settingsProbe = await cdp.evaluate(`
    const post = async (body) => {
      const response = await fetch('/.sage/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const payload = await response.json().catch(() => null)
      return { status: response.status, code: payload && payload.code ? payload.code : null, state: payload && payload.state ? payload.state : null }
    }
    return { voice: await post({ family: 'voice', patch: {} }), general: await post({ family: 'general', patch: { promptSuggestions: true } }) }
  `).catch(() => null)
  if (settingsProbe === null) fail('settings probe failed')
  else if (settingsProbe.voice.status !== 400 || settingsProbe.voice.code !== 'invalid-settings-write') fail(`voice write: ${JSON.stringify(settingsProbe.voice)}`)
  else if (settingsProbe.general.status !== 200 || settingsProbe.general.state !== 'saved') fail(`positive control failed: ${JSON.stringify(settingsProbe.general)}`)
  else pass('voice write rejected (invalid-settings-write); general write accepted')

  await closeSettings(cdp)

  // A16 clusters: counts asserted on their own rows.
  id = 'A16.clusters'
  await cdp.clickLabel('自动化')
  const reachedOrchestration = await waitFor(() => cdp.evaluate(`return document.body !== null && document.body.innerText.includes('前往编排视图')`), { what: 'the automation page' }).then(() => true).catch(() => false)
  if (!reachedOrchestration || !(await cdp.clickLabel('前往编排视图'))) fail('orchestration view not reachable')
  else {
    const rows = await waitFor(async () => {
      const value = await cdp.evaluate(`return [...document.querySelectorAll('[aria-label="失败聚类与经验提案"] li')].map((row) => row.innerText)`)
      return value.length >= 2 ? value : null
    }, { what: 'the cluster rows' }).catch(() => null)
    const timeoutRow = rows?.find((row) => row.includes('turn-timeout')) ?? null
    const missingRow = rows?.find((row) => row.includes('expert-not-found')) ?? null
    if (timeoutRow === null || !timeoutRow.includes('2 次')) fail(`turn-timeout row missing or wrong count: ${JSON.stringify(timeoutRow)}`)
    else if (missingRow === null || !missingRow.includes('1 次')) fail(`expert-not-found row missing or wrong count: ${JSON.stringify(missingRow)}`)
    else pass('turn-timeout x2 and expert-not-found x1 rendered on their own rows')
    await cdp.screenshot(join(ctx.outDir, 'a16-clusters.png'), writeFileSync)
  }

  // A16 proposal lifecycle
  id = 'A16.proposal-create'
  const proposalsPath = join(ctx.sageRoot, 'memory', 'proposals.json')
  const draftsOf = () => {
    try { return JSON.parse(readFileSync(proposalsPath, 'utf8')).entries } catch { return [] }
  }
  const before = new Set(draftsOf().map((entry) => entry.proposalId))
  const proposalText = '验收脚本提交的草案：先查网络与模型路由。'
  await cdp.clickLabel('生成提案 turn-timeout')
  await waitFor(() => cdp.evaluate(`return !!document.querySelector('textarea[aria-label="提案内容 turn-timeout"]')`), { what: 'the proposal editor' }).catch(() => null)
  const proposalTyped = await cdp.setInput('提案内容 turn-timeout', proposalText)
  await cdp.clickLabel('保存提案 turn-timeout')
  const draft = await waitFor(() => {
    const fresh = draftsOf().filter((entry) => !before.has(entry.proposalId))
    return fresh.find((entry) => entry.clusterKey === 'turn-timeout' && entry.content.includes(proposalText)) ?? null
  }, { what: 'the new draft on disk' }).catch(() => null)
  if (proposalTyped !== true || draft === null) fail(`no new draft with the edited text (typed=${String(proposalTyped)})`)
  else pass(`draft ${draft.proposalId}`)

  id = 'A16.memory-pane'
  await openSettings(cdp)
  await cdp.clickLabel('设置项 记忆')
  const paneHasDraft = draft === null ? false : await waitFor(async () => {
    const text = await cdp.evaluate(`return document.querySelector('[aria-label="经验提案"]')?.innerText ?? ''`)
    return text.includes(draft.proposalId) || text.includes(proposalText)
  }, { timeoutMs: 10_000, what: 'the draft in the memory pane' }).then(() => true).catch(() => false)
  if (!paneHasDraft) fail('draft not rendered in 设置 › 记忆')
  else pass('draft rendered in the memory pane')

  // A16 promotion gate: prove the SERVER-side refusal, not just a disabled attribute.
  id = 'A16.promote-gate'
  if (draft === null) fail('no draft to promote')
  else {
    const refused = await cdp.evaluate(`
      const response = await fetch('/.sage/memory', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'proposal-promote', proposalId: ${JSON.stringify(draft.proposalId)}, regressionEvidenceRef: '' }) })
      return { status: response.status, payload: await response.json().catch(() => null) }
    `).catch(() => null)
    const stillDraft = draftsOf().find((entry) => entry.proposalId === draft.proposalId)?.status === 'draft'
    const disabledWithout = await cdp.evaluate(`return [...document.querySelectorAll('button')].find((node) => (node.getAttribute('aria-label') ?? '') === ${JSON.stringify(`批准晋级 ${draft.proposalId}`)})?.disabled ?? null`)
    if (refused === null || refused.status !== 400 || !stillDraft || disabledWithout !== true) fail(`gate unproven: ${JSON.stringify(refused)} stillDraft=${String(stillDraft)} disabled=${String(disabledWithout)}`)
    else pass('empty evidence refused at the route; proposal stayed draft; button disabled')
  }

  id = 'A16.promote'
  if (draft === null) fail('no draft to promote')
  else {
    const evidence = 'docs/eval/runs/2026-11-20-model-baseline.json'
    await cdp.setInput(`回归证据 ${draft.proposalId}`, evidence)
    const enabled = await waitFor(() => cdp.evaluate(`return [...document.querySelectorAll('button')].find((node) => (node.getAttribute('aria-label') ?? '') === ${JSON.stringify(`批准晋级 ${draft.proposalId}`)})?.disabled === false`), { timeoutMs: 5000, what: 'the promote button to enable' }).then(() => true).catch(() => false)
    await cdp.clickLabel(`批准晋级 ${draft.proposalId}`)
    const promoted = await waitFor(() => {
      const entry = draftsOf().find((item) => item.proposalId === draft.proposalId)
      return entry?.status === 'promoted' ? entry : null
    }, { what: 'the promoted proposal' }).catch(() => null)
    const lesson = (() => {
      try {
        return JSON.parse(readFileSync(join(ctx.sageRoot, 'memory', 'items.json'), 'utf8')).entries
          .find((entry) => entry.source?.kind === 'proposal' && entry.source?.refId === draft.proposalId) ?? null
      } catch { return null }
    })()
    if (!enabled || promoted === null || lesson === null || promoted.promotedMemoryId !== lesson.memoryId) {
      fail(`promotion incomplete: enabled=${String(enabled)} promoted=${JSON.stringify(promoted)} lesson=${JSON.stringify(lesson)?.slice(0, 160)}`)
    } else pass(`promoted → ${String(lesson.memoryId)} linked to the proposal`)
  }
  await closeSettings(cdp)

  // A13 inbox file source, scoped to the created channel card.
  id = 'A13.drop-directory'
  await cdp.clickLabel('收件')
  const channelSection = await waitFor(() => cdp.evaluate(`return !!document.querySelector('[aria-label="消息渠道"]')`), { what: 'the inbox channels section' }).then(() => true).catch(() => false)
  if (!channelSection || !(await cdp.clickLabel('添加消息渠道'))) fail('channels section or add button missing')
  else {
    await waitFor(() => cdp.evaluate(`return !!document.querySelector('input[aria-label="渠道名称"]')`), { what: 'the channel form' }).catch(() => null)
    const nameTyped = await cdp.setInput('渠道名称', '验收渠道')
    const intervalTyped = await cdp.setInput('轮询间隔秒数', '30')
    await cdp.clickLabel('保存新渠道')
    const card = await waitFor(async () => {
      const text = await cdp.evaluate(`
        const card = [...document.querySelectorAll('[aria-label="消息渠道"] li')].find((row) => row.innerText.includes('验收渠道'))
        return card ? card.innerText : null
      `)
      return text !== null && text.includes('每 30 秒') && text.includes('投放目录：') ? text : null
    }, { what: 'the channel card' }).catch(() => null)
    const dropDir = card === null ? null : parseDropDirectory(card)
    if (nameTyped !== true || intervalTyped !== true || card === null || !card.includes('文件投放') || dropDir === null) fail(`card incomplete (name=${String(nameTyped)} interval=${String(intervalTyped)}, card=${JSON.stringify(card)?.slice(0, 200)})`)
    else pass(`card shows 文件投放, 每 30 秒, drop dir`)
    if (dropDir !== null) {
      mkdirSync(dropDir, { recursive: true })
      writeFileSync(join(dropDir, 'accept-1.json'), `${JSON.stringify({ externalId: 'accept-1', senderName: '验收', text: '功能页验收消息' })}\n`, 'utf8')
      await cdp.screenshot(join(ctx.outDir, 'a13-inbox-channel.png'), writeFileSync)
    }
    id = 'A13.message'
    const recorded = await waitFor(() => {
      try { return JSON.parse(readFileSync(join(ctx.sageRoot, 'inbox', 'messages.json'), 'utf8')).entries.find((entry) => entry.externalId === 'accept-1') ?? null } catch { return null }
    }, { timeoutMs: 180_000, intervalMs: 1000, what: 'the polled inbox message' }).catch(() => null)
    const delivered = await waitFor(async () => {
      const items = await cdp.evaluate(`const state = await (await fetch('/.sage/state', { cache: 'no-store' })).json(); return state.notifications?.items ?? null`)
      return Array.isArray(items) ? items.some((item) => String(item.title).includes('验收渠道') && String(item.body).includes('功能页验收消息')) : null
    }, { timeoutMs: 30_000, intervalMs: 1000, what: 'the arrival notification' }).catch(() => false)
    if (recorded === null || delivered !== true) fail(`message ledger=${JSON.stringify(recorded)?.slice(0, 120)} notification=${String(delivered)}`)
    else pass('message recorded and arrival notification delivered')
  }

  // A12 real tool turn (requires an API key, like the app itself).
  const supportsUserText = ctx.version !== 'unknown' && compareVersion(ctx.version, '0.1.17') >= 0
  if (!ctx.apiKeyPresent) {
    for (const skippedId of ['A12.kickoff', 'A12.turn', 'A12.audit', 'A12.user-text', 'A07.ring', 'A07.compaction']) record(skippedId, 'skipped', 'API key not set in the environment')
    return results
  }
  id = 'A12.kickoff'
  await cdp.clickLabel('新任务')
  await waitFor(() => cdp.evaluate(`return !!document.querySelector('textarea[aria-label="任务输入"]')`), { what: 'the composer' }).catch(() => null)
  const prompt = '请调用 working_directory 工具查看当前工作目录，然后用一句话告诉我目录路径。不要做其他操作。'
  const promptTyped = await cdp.setInput('任务输入', prompt)
  await cdp.clickLabel('发送任务')
  const start = await waitFor(() => cdp.evaluate(`
    const button = [...document.querySelectorAll('button')].find((node) => node.getAttribute('aria-label') === '开始执行')
    return button !== undefined && button.disabled === false ? true : null
  `), { timeoutMs: 120_000, what: 'the kickoff confirm card with an enabled 开始执行' }).then(() => true).catch(() => false)
  if (promptTyped !== true || !start) fail(`kickoff card never offered 开始执行 (typed=${String(promptTyped)})`)
  else {
    pass('kickoff card offered an enabled 开始执行')
    await cdp.clickLabel('开始执行')
    id = 'A12.turn'
    const turn = await waitFor(async () => {
      const text = await cdp.evaluate(`return document.body ? document.body.innerText : ''`)
      if (text.includes('回合失败')) return { ok: false }
      if (text.includes('已完成 · 成果')) return { ok: true }
      return null
    }, { timeoutMs: 300_000, intervalMs: 1500, what: 'the first turn to complete' }).catch(() => null)
    if (turn === null || !turn.ok) {
      const state = await cdp.evaluate(`return document.body ? document.body.innerText.slice(-700) : ''`).catch(() => '')
      await cdp.screenshot(join(ctx.outDir, 'a12-turn-failure.png'), writeFileSync)
      const refusals = await readRecentRefusals(cdp)
      fail(`turn did not complete with 已完成 · 成果; refusals=${JSON.stringify(refusals).slice(0, 400)}; tail=${JSON.stringify(state).slice(0, 300)}`)
    } else {
      pass('turn completed')
      id = 'A12.audit'
      await cdp.clickLabel('侧面板')
      await cdp.clickSummary('档案')
      await cdp.clickLabel('读取历史运行')
      const runLabel = await waitFor(() => cdp.evaluate(`return [...document.querySelectorAll('button')].map((node) => node.getAttribute('aria-label') ?? '').find((label) => label.startsWith('展开详情 运行 @')) ?? null`), { what: 'the run list' }).catch(() => null)
      if (runLabel === null || !(await cdp.clickLabel(runLabel))) fail('no run detail to open')
      else {
        const audit = await waitFor(async () => {
          const text = await cdp.evaluate(`return document.querySelector('[aria-label="工具调用审计"]')?.innerText ?? null`)
          return text !== null && text.includes('working_directory') ? text : null
        }, { timeoutMs: 15_000, what: 'the tool audit row' }).catch(() => null)
        if (audit === null || audit.includes('本轮没有记录工具调用')) fail(`audit row missing: ${JSON.stringify(audit)?.slice(0, 200)}`)
        else pass('tool call row rendered in the audit section')
        await cdp.screenshot(join(ctx.outDir, 'a12-run-audit.png'), writeFileSync)
        id = 'A12.user-text'
        if (!supportsUserText) record('A12.user-text', 'skipped', `app ${String(ctx.version)} predates ADR-0502 (needs >= 0.1.17)`)
        else {
          const userTexts = await cdp.evaluate(`return [...document.querySelectorAll('[aria-label="会话档案"] .archive-user-texts li')].map((node) => node.textContent)`)
          if (Array.isArray(userTexts) && userTexts.some((text) => String(text).includes(prompt.slice(0, 24)))) pass('run detail carries the recorded user input')
          else fail(`user input missing from run detail: ${JSON.stringify(userTexts)?.slice(0, 200)}`)
        }
      }
      id = 'A07.ring'
      const ring = await cdp.evaluate(`return document.querySelector('.context-ring')?.getAttribute('aria-label') ?? null`)
      if (ring !== null && /^上下文用量 \d+%/u.test(ring)) pass(ring)
      else fail(`context ring missing or malformed: ${String(ring)}`)
      id = 'A07.compaction'
      const compaction = await cdp.evaluate(`const state = await (await fetch('/.sage/state', { cache: 'no-store' })).json(); return state.sessionChannel?.contextUsage?.compaction ?? null`)
      const note = await cdp.evaluate(`return document.querySelector('.composer-compaction-note')?.innerText ?? null`)
      if (compaction === null) record('A07.compaction', 'skipped', 'no compaction event in this run; the note cannot be exercised')
      else if (note === null) fail('state carries a compaction but the composer note is missing')
      else pass(`note rendered: ${String(note).slice(0, 120)}`)
    }
  }
  return results
}
