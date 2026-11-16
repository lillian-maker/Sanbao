#!/usr/bin/env node

/**
 * Candidate conversation verification: the executable cold-start + chat probe the release
 * contract requires (ADR-0433 D4). It consumes ONE candidate DMG and produces named assertions
 * plus a machine-readable result, so "the packaged app can hold a conversation" is evidence a
 * re-run reproduces — not a hand-driven CDP session.
 *
 * It is deliberately separate from `accept-dmg.mjs`. That script proves INSTALLATION invariants
 * (mount, signing, bundle, four product surfaces) and must stay runnable with no credential.
 * This script proves CONVERSATION invariants and its real-turn half needs a key. One exit code
 * covering both would make the installation gate depend on a paid model call.
 *
 * Phases, each optional by flag:
 *   cold-start   no key, no matter -> the S002 first-run wizard is completed through its real
 *                controls, then composer present, the ADR-0448-removed readiness bar stays
 *                absent, add-model default, honest send gating
 *   refusal      quick-start kickoff card -> MISSING_CREDENTIAL on session + workspace surfaces
 *   real-turn    requires $SAGE_VERIFY_KEY -> one real turn, restart, one more real turn
 *
 * The key is read from the environment ONLY (never argv: argv is visible in `ps`). It is typed
 * into the product's own credential input, never written here, and is re-scanned for at the end.
 */

import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import {
  closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, statSync, writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

import { classifyDmgVolumeRoot, inspectDmgWindowLayout, DMG_WINDOW_LAYOUT_V2 } from './dmg-window-layout.mjs'
import { assertRegularFile, loadConfig, packagingRoot, sha256File } from './lib.mjs'

const repoRoot = realpathSync(join(packagingRoot, '..'))
const KEY_ENV = 'SAGE_VERIFY_KEY'
const DEFAULT_TIMEOUT_MS = 180_000

const usage = () => 'usage: node packaging-sage/scripts/verify-candidate.mjs --dmg <candidate.dmg> '
  + '--evidence <new staging directory> [--phases cold-start,refusal,real-turn] '
  + `[--expect-source-commit <40-char-commit>] [--timeout-ms <milliseconds>]\n`
  + `  real-turn reads the API key from $${KEY_ENV} (never from argv).`

// ---------------------------------------------------------------------------------------------
// Pure judgments. Each one exists because a hand-written probe got it wrong (2026-11-06):
// judging "a new turn happened" by "the channel is idle and has an end" reported a stale
// snapshot as success; slicing the transcript by length dropped the new prompt across a restore;
// and a click gate keyed on "no composer note" never clicked, because a normal note persists.

/**
 * A new turn needs a NEW end edge. `lastTurnEndEdge` is `${seq}:${kind}`; the same idle channel
 * keeps the previous turn's edge, so presence of an end is not evidence of a new one.
 */
export function isNewTurnEnd(before, after) {
  if (after === null || typeof after !== 'object') return false
  if (after.execution !== 'idle') return false
  if (after.lastTurnEnd === null || after.lastTurnEnd === undefined) return false
  if (typeof after.lastTurnEndEdge !== 'string' || after.lastTurnEndEdge === '') return false
  const previous = before !== null && typeof before === 'object' ? before.lastTurnEndEdge : null
  return after.lastTurnEndEdge !== previous
}

/**
 * Rows only this turn introduced. The transcript projection is NOT append-only across a matter
 * restore (before = [assistant of the last turn]; after = [this prompt, this reply]), so a
 * length slice is wrong. Multiset difference is order- and window-shape-independent.
 */
export function newTranscriptRows(before, after) {
  const rows = (value) => (Array.isArray(value) ? value : []).map((row) => ({
    role: String(row?.role ?? ''),
    text: String(row?.text ?? ''),
  }))
  const key = (row) => `${row.role}\u0000${row.text}`
  const budget = new Map()
  for (const row of rows(before)) budget.set(key(row), (budget.get(key(row)) ?? 0) + 1)
  const fresh = []
  for (const row of rows(after)) {
    const seen = budget.get(key(row)) ?? 0
    if (seen > 0) budget.set(key(row), seen - 1)
    else fresh.push(row)
  }
  return fresh
}

/**
 * The actions that prove the send actually happened. Clicking is retried while the draft is
 * still present: a refusal leaves the draft in place, and the draft clearing is the only
 * acceptance signal the product offers. The composer's informational note is NOT a gate — a
 * normal sentence ("已恢复事项「…」会话上下文。") persists across a send.
 */
export function shouldClickSend(buttonPresent, buttonDisabled, draftPresent) {
  return buttonPresent === true && buttonDisabled === false && draftPresent === true
}

/** Depth-first file list, bounded so an accidental `/` scan cannot run forever. */
export function listFiles(root, maxFiles = 4000) {
  const files = []
  const visit = (directory) => {
    if (files.length >= maxFiles) return
    let entries
    try {
      entries = readdirSync(directory, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (files.length >= maxFiles) return
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue
        visit(join(directory, entry.name))
      } else if (entry.isFile()) {
        files.push(join(directory, entry.name))
      }
    }
  }
  visit(root)
  return files
}

/**
 * Secret scan. A key that reaches the filesystem is a leak even when the run passed, so this is
 * asserted, not merely logged. The reader is injectable so the judgment is testable without a
 * real tree.
 */
export function findSecret(roots, secret, { maxFiles = 4000, list = listFiles, read = readFileSync } = {}) {
  if (typeof secret !== 'string' || secret === '') return []
  const hits = []
  for (const root of roots) {
    // No existence pre-check: `listFiles` already answers an unreadable root with an empty
    // list, and a caller-supplied walker must not be second-guessed against the real disk.
    for (const file of list(root, maxFiles)) {
      let text
      try {
        text = String(read(file, 'utf8'))
      } catch {
        continue
      }
      if (text.includes(secret)) hits.push(file)
    }
  }
  return hits
}

// ---------------------------------------------------------------------------------------------
// Options and evidence layout.

export function parseArgs(argv) {
  const options = { timeoutMs: DEFAULT_TIMEOUT_MS, phases: ['cold-start', 'refusal'] }
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '-h' || argument === '--help') return { help: true }
    if (argument === '--dmg' || argument === '--evidence' || argument === '--phases'
      || argument === '--expect-source-commit' || argument === '--timeout-ms') {
      const value = argv[index + 1]
      if (value === undefined || value.startsWith('--')) throw new Error(`${argument} requires a value`)
      if (argument === '--dmg') options.dmg = value
      else if (argument === '--evidence') options.evidence = value
      else if (argument === '--phases') options.phases = value.split(',').map((part) => part.trim()).filter(Boolean)
      else if (argument === '--expect-source-commit') {
        assert.match(value, /^[a-f0-9]{40}$/u, '--expect-source-commit must be 40 lowercase hex characters')
        options.expectSourceCommit = value
      } else {
        const timeoutMs = Number(value)
        if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 30_000 || timeoutMs > 900_000) {
          throw new Error('--timeout-ms must be an integer from 30000 through 900000')
        }
        options.timeoutMs = timeoutMs
      }
      index += 1
      continue
    }
    throw new Error(`unknown argument: ${argument}`)
  }
  if (options.dmg === undefined || options.evidence === undefined) throw new Error(usage())
  const known = ['cold-start', 'refusal', 'real-turn']
  for (const phase of options.phases) {
    if (!known.includes(phase)) throw new Error(`unknown phase: ${phase} (expected ${known.join(', ')})`)
  }
  if (options.phases.includes('real-turn') && (process.env[KEY_ENV] ?? '') === '') {
    throw new Error(`phase real-turn requires $${KEY_ENV} in the environment`)
  }
  return options
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 })
}

/** A candidate is accepted from staging OR release; nothing outside those two roots is read. */
function resolveCandidate(path) {
  const absolute = realpathSync(assertRegularFile(path, 'candidate DMG'))
  const allowed = [join(packagingRoot, 'staging'), join(packagingRoot, 'release')]
  const inside = allowed.some((root) => {
    const distance = relative(root, absolute)
    return distance !== '' && distance !== '..' && !distance.startsWith(`..${sep}`) && !isAbsolute(distance)
  })
  assert.ok(inside, 'candidate DMG must live under packaging-sage/staging or packaging-sage/release')
  return absolute
}

function prepareEvidence(path) {
  const staging = join(packagingRoot, 'staging')
  mkdirSync(staging, { recursive: true, mode: 0o700 })
  const absolute = resolve(path)
  const distance = relative(realpathSync(staging), absolute)
  const inside = distance !== '' && distance !== '..' && !distance.startsWith(`..${sep}`) && !isAbsolute(distance)
  assert.ok(inside, 'evidence directory must be a strict descendant of packaging-sage/staging')
  if (existsSync(absolute)) throw new Error(`evidence directory must not exist: ${absolute}`)
  mkdirSync(absolute, { recursive: true, mode: 0o700 })
  return absolute
}

// ---------------------------------------------------------------------------------------------
// Packaged app lifecycle.

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))

async function allocatePort() {
  const server = createServer()
  await new Promise((resolvePromise, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolvePromise)
  })
  const port = server.address().port
  await new Promise((resolvePromise, reject) => server.close((error) => error === undefined ? resolvePromise() : reject(error)))
  return port
}

function installCandidate(dmg) {
  const mountpoint = join(dmg.evidence, 'mount')
  mkdirSync(mountpoint, { recursive: true, mode: 0o700 })
  execFileSync('/usr/bin/hdiutil', ['attach', dmg.path, '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', mountpoint], { stdio: 'ignore' })
  try {
    // The v3 window layout (ADR-0492 + B5 guide), the v2 layout of an image built before the
    // guide, or the two-entry root of an image built before the layout; anything else throws.
    // With a layout, its bytes must be the ones packaging computes.
    const volumeShape = classifyDmgVolumeRoot(readdirSync(mountpoint))
    if (volumeShape === 'window-layout') {
      inspectDmgWindowLayout(mountpoint, loadConfig().dmg.volumeName)
    } else if (volumeShape === 'window-layout-v2') {
      inspectDmgWindowLayout(mountpoint, loadConfig().dmg.volumeName, { layout: DMG_WINDOW_LAYOUT_V2, guide: false })
    }
    assert.equal(readlinkSync(join(mountpoint, 'Applications')), '/Applications', 'Applications entry target')
    const installed = join(dmg.evidence, 'installed', 'Sage.app')
    mkdirSync(dirname(installed), { recursive: true, mode: 0o700 })
    execFileSync('/usr/bin/ditto', [join(mountpoint, 'Sage.app'), installed])
    return installed
  } finally {
    try {
      execFileSync('/usr/bin/hdiutil', ['detach', mountpoint, '-force'], { stdio: 'ignore' })
    } catch {}
  }
}

async function launchAndConnect(app, sageRoot, workspace, phaseDir, expectedProfileState, timeoutMs) {
  mkdirSync(phaseDir, { recursive: true, mode: 0o700 })
  const stdoutPath = join(phaseDir, 'stdout.log')
  const stderrPath = join(phaseDir, 'stderr.log')
  const outFd = openSync(stdoutPath, 'wx', 0o600)
  const errFd = openSync(stderrPath, 'wx', 0o600)
  const port = await allocatePort()
  const executable = join(app, 'Contents', 'MacOS', 'Sage')
  assertRegularFile(executable, 'packaged Sage executable')
  const env = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', SAGE_ROOT: sageRoot, SAGE_TRIAL_WORKSPACE: workspace }
  for (const key of ['HOME', 'TMPDIR', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', '__CF_USER_TEXT_ENCODING']) {
    if (typeof process.env[key] === 'string' && process.env[key] !== '') env[key] = process.env[key]
  }
  let child
  try {
    child = spawn(executable, [`--remote-debugging-port=${port}`], {
      cwd: dirname(executable), detached: true, env, stdio: ['ignore', outFd, errFd],
    })
  } finally {
    closeSync(outFd)
    closeSync(errFd)
  }

  const deadline = Date.now() + timeoutMs
  let wsUrl
  while (Date.now() < deadline) {
    const log = existsSync(stdoutPath) ? readFileSync(stdoutPath, 'utf8') : ''
    if (log.includes(`sage shell: bundled profile ${expectedProfileState}`) && log.includes('sage shell: host ready, dsh ')) {
      try {
        const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) }).then((response) => response.json())
        const product = pages.find((page) => page.type === 'page' && page.url === 'dsh-app://app/index.html')
        if (product?.webSocketDebuggerUrl !== undefined) {
          wsUrl = product.webSocketDebuggerUrl
          break
        }
      } catch {}
    }
    await sleep(250)
  }
  if (wsUrl === undefined) {
    const stderr = existsSync(stderrPath) ? readFileSync(stderrPath, 'utf8') : ''
    throw new Error(`packaged Sage did not become ready: ${stderr.trim() || 'no stderr'}`)
  }

  const socket = new WebSocket(wsUrl)
  const pending = new Map()
  let nextId = 0
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    const waiter = pending.get(message.id)
    if (waiter === undefined) return
    pending.delete(message.id)
    clearTimeout(waiter.timer)
    if (message.error !== undefined) waiter.reject(new Error(message.error.message))
    else waiter.resolve(message.result)
  })
  await new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error('CDP connection timeout')), 5000)
    socket.addEventListener('open', () => { clearTimeout(timer); resolvePromise() }, { once: true })
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP connection failed')) }, { once: true })
  })

  const send = (method, params = {}) => new Promise((resolvePromise, reject) => {
    const id = ++nextId
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)) }, 30_000)
    pending.set(id, { resolve: resolvePromise, reject, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression) => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails !== undefined) throw new Error(response.exceptionDetails.text)
    return response.result?.value
  }
  const waitFor = async (expression, windowMs = 30_000) => {
    const end = Date.now() + windowMs
    while (Date.now() < end) {
      if (await evaluate(`Boolean(${expression})`)) return
      await sleep(150)
    }
    throw new Error(`condition not reached: ${expression}`)
  }
  const setValue = (selector, value, textarea = false) => evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (element === null) throw new Error('missing control: ' + ${JSON.stringify(selector)})
    const prototype = ${textarea ? 'HTMLTextAreaElement.prototype' : 'HTMLInputElement.prototype'}
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)})
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  const click = (selector) => evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (element === null) throw new Error('missing control: ' + ${JSON.stringify(selector)})
    element.click()
    return true
  })()`)
  return { child, socket, evaluate, waitFor, setValue, click, stdoutPath, port }
}

async function stop(handle) {
  if (handle === null || handle === undefined) return
  try {
    handle.socket.close()
  } catch {}
  const pid = handle.child?.pid
  if (pid === undefined) return
  try {
    process.kill(-pid, 'SIGTERM')
  } catch {}
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      process.kill(-pid, 0)
      await sleep(200)
    } catch {
      return
    }
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {}
  await sleep(400)
}

// ---------------------------------------------------------------------------------------------
// Phases.

/**
 * Click an onboarding-wizard button by its visible label. The wizard owns the whole surface
 * once the first state read lands on a fresh root, so every shell assertion must wait until it
 * is finished. Returns 'clicked' | 'wait' | 'gone' so the caller can poll honestly.
 */
async function clickOnboardingButton(handle, label) {
  return handle.evaluate(`(() => {
    const page = document.querySelector('[data-sage-screen="S002"]')
    if (page === null) return 'gone'
    const button = [...page.querySelectorAll('button')]
      .find((el) => el.textContent.trim() === ${JSON.stringify(label)})
    if (button === undefined || button.disabled) return 'wait'
    button.click()
    return 'clicked'
  })()`)
}

async function waitOnboardingButton(handle, label, windowMs = 30_000) {
  const end = Date.now() + windowMs
  while (Date.now() < end) {
    const result = await clickOnboardingButton(handle, label)
    if (result === 'clicked') return
    if (result === 'gone') throw new Error(`onboarding wizard closed before "${label}"`)
    await sleep(150)
  }
  throw new Error(`onboarding button never became ready: ${label}`)
}

async function phaseColdStart(handle, assertions, observations) {
  await handle.waitFor(`document.querySelector('[data-sage-desktop-mounted="true"]') !== null`)
  // A fresh root always gets the S002 first-run wizard once the first state read lands; it
  // replaces the whole shell until finished. Completing it here is the real first-run path —
  // 开始 advances to the pick step, 跳过 persists completed:true and returns to the shell.
  await handle.waitFor(`document.querySelector('[data-sage-screen="S002"]') !== null`, 60_000)
  await waitOnboardingButton(handle, '开始')
  await waitOnboardingButton(handle, '跳过')
  await handle.waitFor(`document.querySelector('[data-sage-screen="S002"]') === null`, 30_000)
  await handle.waitFor(`document.querySelector('textarea[aria-label="任务输入"]') !== null`)
  await handle.waitFor(`document.querySelector('button[aria-label="发送任务"]') !== null`)
  assertions.firstRunWizardCompleted = true

  const observed = await handle.evaluate(`(() => {
    const body = document.body?.textContent ?? ''
    const send = document.querySelector('button[aria-label="发送任务"]')
    return {
      readinessBarPresent: document.querySelector('[aria-label="对话就绪条件"]') !== null,
      composerPresent: document.querySelector('textarea[aria-label="任务输入"]') !== null,
      sendDisabled: send?.disabled ?? null,
      sendReadiness: document.querySelector('.home-composer')?.getAttribute('data-send-readiness') ?? null,
      claimsConnected: body.includes('连接成功'),
      claimsAiAvailable: body.includes('AI 可用'),
    }
  })()`)
  observations.coldStart = observed
  // ADR-0448 (c6755c96): the readiness bar was deleted to match the Figma-final surface, so its
  // absence is the contract now — the missing-credential honesty duty moved to the turn-failure
  // note, which the refusal phase proves on both surfaces.
  assert.equal(observed.readinessBarPresent, false, 'the removed readiness bar must stay absent')
  assertions.removedReadinessBarStaysAbsent = true
  assert.equal(observed.composerPresent, true, 'the home composer must be present')
  assert.equal(observed.claimsConnected, false, 'no surface may claim 连接成功')
  assert.equal(observed.claimsAiAvailable, false, 'no surface may claim AI 可用')
  assertions.noFalseAvailabilityClaim = true
  assert.equal(observed.sendDisabled, true, 'an empty draft must not be sendable')
  assert.equal(observed.sendReadiness, null, 'the home send carries no named block')
  assertions.sendBlockedWithoutDraft = true

  // Settings → 模型 → 添加模型. The readiness bar's 配置模型凭据 deep link is gone with the
  // bar; the account menu is the remaining door.
  await handle.click('button[aria-label="账号与设置"]')
  await handle.waitFor(`document.querySelector('button[aria-label="账号与设置页"]') !== null`)
  await handle.click('button[aria-label="账号与设置页"]')
  await handle.waitFor(`document.querySelector('button[aria-label="设置项 模型"]') !== null`)
  await handle.click('button[aria-label="设置项 模型"]')
  await handle.waitFor(`document.querySelector('section[aria-label="模型"]') !== null`)
  await handle.click('section[aria-label="模型"] button[aria-label="添加模型"]')
  await handle.waitFor(`document.querySelector('[role="dialog"]') !== null`)
  const addModel = await handle.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const input = dialog?.querySelector('input[aria-label="API Key"]')
    return {
      provider: dialog?.querySelector('[aria-label="供应商"]')?.textContent?.trim() ?? null,
      keyReadOnly: input === null || input === undefined ? null : input.readOnly,
    }
  })()`)
  observations.addModel = addModel
  assert.ok(addModel.provider?.includes('DeepSeek') === true, 'add-model must default to the wired provider')
  assert.equal(addModel.keyReadOnly, false, 'the default add-model form must be writable')
  assertions.addModelDefaultsToWritableProvider = true

  await handle.click('[role="dialog"] button[aria-label="关闭添加模型"]')
  await handle.waitFor(`document.querySelector('[role="dialog"]') === null`)
  assertions.addModelClosesCleanly = true
  await handle.click('button[aria-label="返回应用"]')
  await handle.waitFor(`document.querySelector('textarea[aria-label="任务输入"]') !== null`)
}

async function phaseRefusal(handle, assertions, observations) {
  // ADR-0449 quick start: the first message on 新任务 prepares a matter draft and shows the
  // 开工确认卡; 开始执行 converts it, adopts 「未关联工作区」, links, selects, then auto-sends
  // the draft as the first turn. With no credential that turn must fail honestly.
  await handle.waitFor(`document.querySelector('textarea[aria-label="任务输入"]') !== null`)
  await handle.setValue('textarea[aria-label="任务输入"]', '候选验证事项：冷启动与回合失败可见性', true)
  await handle.waitFor(`document.querySelector('button[aria-label="发送任务"]')?.disabled === false`)
  await handle.click('button[aria-label="发送任务"]')
  await handle.waitFor(`document.querySelector('section[aria-label="开工确认卡"] button[aria-label="开始执行"]') !== null`, 30_000)
  // 开始执行 auto-sends the draft as the first turn; it must land after the runtime
  // inventory settles or admission refuses once with runtime-inventory-pending and no
  // turn ever starts (the draft survives, but nothing re-fires the auto-send).
  await waitForInventoryReady(handle)
  await handle.click('section[aria-label="开工确认卡"] button[aria-label="开始执行"]')
  assertions.kickoffCardConfirmed = true

  await handle.waitFor(`document.querySelector('[aria-label="当前会话"]') !== null`, 60_000)
  assertions.matterCreatedAndSelected = true

  // The auto-sent first turn has no credential: the session must name the failure, not hide it.
  await handle.waitFor(`document.querySelector('.turn-failure-note') !== null`, 60_000)
  const sessionFailure = await handle.evaluate(`(() => {
    const note = document.querySelector('.turn-failure-note')
    return {
      text: note?.textContent ?? null,
      hasSettings: note?.querySelector('button[aria-label="前往模型设置"]') !== null,
    }
  })()`)
  observations.sessionFailure = sessionFailure
  assert.ok(sessionFailure.text?.includes('缺少凭证'), 'the session view names the missing credential')
  assert.equal(sessionFailure.hasSettings, true)
  assertions.missingCredentialVisibleInSession = true

  await handle.click('button[aria-label="工作区"]')
  await handle.waitFor(`document.querySelector('section[aria-label="工作区"]') !== null`)
  await handle.waitFor(`document.querySelector('[data-workspace-turn-failure="named"]') !== null`, 30_000)
  const workspaceFailure = await handle.evaluate(`(() => {
    const note = document.querySelector('[data-workspace-turn-failure="named"]')
    return {
      text: note?.textContent ?? null,
      hasSettings: note?.querySelector('button[aria-label="前往模型设置"]') !== null,
      hasDetail: note?.querySelector('button[aria-label="查看会话详情"]') !== null,
    }
  })()`)
  observations.workspaceFailure = workspaceFailure
  assert.ok(workspaceFailure.text?.includes('缺少凭证'), 'the workspace page names the missing credential too')
  assert.equal(workspaceFailure.hasSettings, true)
  assert.equal(workspaceFailure.hasDetail, true)
  assertions.missingCredentialVisibleOnWorkspace = true
}


/** The five facts that decide whether a send can be admitted. Recorded at each settings step
 *  because "the session vanished somewhere between entering it and pressing send" is not a
 *  diagnosis, and the difference between those steps is exactly what an operator needs. */
function readContextFacts(handle) {
  return handle.evaluate(`fetch('/.sage/state', { cache: 'no-store' }).then((response) => response.json()).then((state) => ({
    active: state.activeContext?.state ?? null,
    contextGeneration: state.activeContext?.contextGeneration ?? null,
    frameGeneration: state.activeContext?.frameGeneration ?? null,
    matterId: state.activeContext?.matterId ?? null,
    channelState: state.sessionChannel?.state ?? null,
    sessionId: state.sessionChannel?.sessionId ?? null,
    lastTurnEnd: state.sessionChannel?.lastTurnEnd ?? null,
    page: null,
  })).catch((error) => ({ error: String(error) }))`)
}

/**
 * Type, then click until the draft clears. A pre-admission refusal (`runtime-inventory-pending`
 * on a cold root) leaves the draft, so the retry is bounded and each attempt is recorded.
 */
async function sendTurn(handle, text, { timeoutMs = 180_000 } = {}) {
  await handle.setValue('textarea[aria-label="任务输入"]', text, true)
  await handle.waitFor(`document.querySelector('button[aria-label="发送任务"]')?.disabled === false`)
  const before = await readChannel(handle)
  const clickDeadline = Date.now() + 60_000
  let accepted = false
  let clicks = 0
  const attempts = []
  while (Date.now() < clickDeadline && !accepted) {
    const state = await handle.evaluate(`(() => ({
      present: document.querySelector('button[aria-label="发送任务"]') !== null,
      disabled: document.querySelector('button[aria-label="发送任务"]')?.disabled ?? null,
      draftPresent: (document.querySelector('textarea[aria-label="任务输入"]')?.value ?? '') !== '',
    }))()`)
    if (shouldClickSend(state.present, state.disabled, state.draftPresent)) {
      await handle.click('button[aria-label="发送任务"]')
      clicks += 1
      await sleep(1500)
      // What the refusal did to the context. A refused send must not invalidate the session;
      // if it does, that is the defect, not the refusal code.
      attempts.push(await readContextFacts(handle))
    } else if (state.draftPresent === false) {
      accepted = true
      break
    } else {
      await sleep(300)
    }
    accepted = await handle.evaluate(`(document.querySelector('textarea[aria-label="任务输入"]')?.value ?? '') === ''`)
  }
  if (!accepted) {
    // An unaccepted send leaves the product's own refusal in the composer and in the submit
    // gate. Reporting only "draft was not cleared" would hide which refusal fired — the exact
    // sampling error this entry exists to prevent.
    const refusal = await handle.evaluate(`(() => ({
      composerNote: document.querySelector('.composer-local-note')?.textContent ?? null,
      sendReadiness: document.querySelector('.home-composer')?.getAttribute('data-send-readiness') ?? null,
      buttonDisabled: document.querySelector('button[aria-label="发送任务"]')?.disabled ?? null,
      draftValue: document.querySelector('textarea[aria-label="任务输入"]')?.value ?? null,
      hasSession: document.querySelector('[aria-label="当前会话"]') !== null,
      stopping: document.querySelector('button[aria-label="停止生成"]') !== null,
      textareaCount: document.querySelectorAll('textarea[aria-label="任务输入"]').length,
      pageHeading: document.querySelector('h1')?.textContent ?? null,
    }))()`)
    // The renderer collapses the route receipt into one sentence. The receipt itself carries
    // the admission `stage`, which is the only fact that says WHICH check refused. Read it raw.
    const rawState = await handle.evaluate(`(async () => {
      const response = await fetch('/.sage/state', { cache: 'no-store' })
      const text = await response.text()
      return { status: response.status, body: text.slice(0, 1200) }
    })()`)
    const rawSend = await handle.evaluate(`(async () => {
      const state = await fetch('/.sage/state', { cache: 'no-store' }).then((r) => r.json()).catch(() => null)
      const active = state?.activeContext
      const workspace = state?.workspaces?.entries?.find((entry) => entry.workspaceId === active?.workspaceRef)
      if (active?.state !== 'active' || typeof workspace?.path !== 'string') return { skipped: 'no active context in the projection' }
      const response = await fetch('/.sage/session/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ matterRef: active.matterId, workspaceRoot: workspace.path, text: '诊断探测', mode: 'queue' }),
      })
      const text = await response.text()
      return { status: response.status, body: text.slice(0, 1200) }
    })()`)
    assert.fail(`the send must be accepted (draft cleared) after ${clicks} click(s); refusal: ${JSON.stringify(refusal)}; attempts: ${JSON.stringify(attempts)}; rawState: ${JSON.stringify(rawState)}; rawSend: ${JSON.stringify(rawSend)}`)
  }

  const end = Date.now() + timeoutMs
  while (Date.now() < end) {
    const after = await readChannel(handle)
    if (isNewTurnEnd(before, after)) return { accepted, clicks, attempts, before, after, fresh: newTranscriptRows(before?.transcript, after?.transcript) }
    await sleep(1000)
  }
  throw new Error('no new turn end edge observed: a stale idle channel is not a new turn')
}

function readChannel(handle) {
  return handle.evaluate(`fetch('/.sage/state', { cache: 'no-store' })
    .then((response) => response.json())
    .then((state) => state.sessionChannel ?? null)
    .catch(() => null)`)
}

/**
 * Runtime-inventory readiness is observable through the state readout: the plugin family
 * reports `read` only when the scan settled available AND the host epoch still matches —
 * the same facts protected-effect admission requires. A send that lands earlier earns
 * `runtime-inventory-pending`, which preserves the draft but never starts the turn; the
 * product's own recovery is the user re-sending, so the verifier waits for the same signal
 * a patient user effectively waits for. A scan that never reads is a real failure, reported
 * with the last observed classification rather than masked by retries.
 */
async function waitForInventoryReady(handle, { timeoutMs = 120_000 } = {}) {
  const deadline = Date.now() + timeoutMs
  let last = null
  while (Date.now() < deadline) {
    last = await handle.evaluate(`fetch('/.sage/state', { cache: 'no-store' })
      .then((response) => response.json())
      .then((state) => {
        const plugins = state.readout?.plugins
        return plugins === undefined || plugins === null ? null : { state: plugins.state, code: plugins.code ?? null }
      })
      .catch(() => null)`)
    if (last?.state === 'read') return last
    await sleep(1000)
  }
  assert.fail(`runtime inventory did not become readable within ${timeoutMs}ms; last readout.plugins: ${JSON.stringify(last)}`)
}

async function phaseRealTurn(handle, app, sageRoot, workspace, evidence, assertions, observations) {
  const key = process.env[KEY_ENV] ?? ''
  assert.ok(key.length >= 8, `$${KEY_ENV} must be provided for the real-turn phase`)
  const steps = (observations.realTurnSteps = {})
  steps.onWorkspacePage = await readContextFacts(handle)

  // Configure through the product's own credential card; the value never leaves the UI call.
  await handle.waitFor(`document.querySelector('section[aria-label="工作区"]') !== null`)
  await handle.waitFor(`document.querySelector('[data-workspace-turn-failure="named"]') !== null`)
  await handle.click('[data-workspace-turn-failure="named"] button[aria-label="前往模型设置"]')
  await handle.waitFor(`document.querySelector('section[aria-label="模型"]') !== null`)
  steps.afterOpenSettings = await readContextFacts(handle)
  await handle.waitFor(`document.querySelector('section[aria-label="实例 API Key"]')?.textContent?.includes('未配置')`)
  await handle.setValue('input[aria-label="实例 API Key 输入"]', key, false)
  await handle.waitFor(`document.querySelector('button[aria-label="保存实例 API Key"]')?.disabled === false`)
  await handle.click('button[aria-label="保存实例 API Key"]')
  await handle.waitFor(`document.querySelector('section[aria-label="实例 API Key"]')?.textContent?.includes('已配置（来源：本机凭据文件）')`, 30_000)
  assertions.keyStoredThroughUi = true
  steps.afterSaveKey = await readContextFacts(handle)

  const model = await handle.evaluate(`(async () => {
    const catalog = await fetch('/.sage/model-config', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'catalog' }),
    }).then((response) => response.json())
    const group = catalog.catalog?.groups?.find((entry) => entry.id === 'deepseek-official')
    const id = group?.models?.[0]?.id ?? null
    if (id === null) return { id: null, state: null }
    const set = await fetch('/.sage/model-config', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'set-default', provider: 'deepseek-official', model: id }),
    }).then((response) => response.json())
    return { id, state: set.state ?? null }
  })()`)
  assert.equal(model.state, 'default-set', 'a catalog model must become the default')
  observations.defaultModel = model.id
  assertions.defaultModelFromCatalog = true
  steps.afterSetDefault = await readContextFacts(handle)

  const credentialMode = credentialFileMode(sageRoot)
  observations.credentialFileMode = credentialMode
  assert.equal(credentialMode, '0600', 'the credential file must be owner-only')
  assertions.credentialFileOwnerOnly = true

  await handle.click('button[aria-label="返回应用"]')
  await handle.waitFor(`document.querySelector('textarea[aria-label="任务输入"]') !== null`)
  steps.afterReturn = await readContextFacts(handle)
  // 返回应用 lands on 新任务 with the compose-new intent (navigate sets composeNew): that
  // composer's send prepares a NEW matter through the 开工确认卡 and can never reach the
  // existing session — observed 2026-11-13 as 30 silent beginQuickStart no-ops. Open the
  // matter through the sidebar row, the same path a user takes, so the session surface and
  // its composer render before the first real turn.
  await handle.waitFor(`document.querySelector('button.sidebar-tree-matter:not([disabled])') !== null`, 30_000)
  await handle.evaluate(`(() => {
    const row = [...document.querySelectorAll('button.sidebar-tree-matter')].find((el) => el.disabled !== true)
    if (row === undefined) throw new Error('no openable matter row in the sidebar')
    row.click()
    return true
  })()`)
  await handle.waitFor(`document.querySelector('[aria-label="当前会话"]') !== null`, 30_000)
  await waitForInventoryReady(handle)
  const first = await sendTurn(handle, '请只回复两个字：就绪')
  observations.turn1 = { end: first.after?.lastTurnEnd ?? null, reply: first.after?.reply?.text ?? null, clicks: first.clicks, fresh: first.fresh }
  assert.notEqual(first.after?.lastTurnEnd, 'error', `the first real turn failed: ${JSON.stringify(first.after?.reply?.error)}`)
  assert.ok((first.after?.reply?.text ?? '').trim() !== '', 'the first real turn must carry a non-empty reply')
  assert.ok(first.fresh.some((row) => row.role === 'user'), 'the prompt must appear as a user row')
  assertions.realTurnSucceeded = true

  await stop(handle)
  const restarted = await launchAndConnect(app, sageRoot, workspace, join(evidence, 'restart'), 'existing', 180_000)
  try {
    await restarted.waitFor(`document.querySelector('[data-sage-desktop-mounted="true"]') !== null`)
    // The readiness bar is gone (ADR-0448); persistence is proven by the resumable-matter chip
    // and by the second real turn itself — the credential file must still answer.
    await restarted.click('button[aria-label="新任务"]')
    await restarted.waitFor(`document.querySelector('button[aria-label^="恢复事项"]') !== null`, 60_000)
    await restarted.click('button[aria-label^="恢复事项"]')
    await restarted.waitFor(`document.querySelector('[aria-label="当前会话"]') !== null`)
    // The wizard finish persisted completed:true; several state reads have landed by now,
    // so the S002 gate staying closed is a real persistence check, not a timing accident.
    assert.equal(await restarted.evaluate(`document.querySelector('[data-sage-screen="S002"]') !== null`), false, 'the completed first-run wizard must not reappear after restart')
    assertions.wizardStaysClosedAfterRestart = true
    // The restarted process re-runs the runtime inventory scan; the second turn must wait
    // for the same readiness signal the first one did.
    await waitForInventoryReady(restarted)
    const second = await sendTurn(restarted, '请只回复两个字：继续')
    observations.turn2 = { end: second.after?.lastTurnEnd ?? null, reply: second.after?.reply?.text ?? null, clicks: second.clicks, fresh: second.fresh }
    assert.notEqual(second.after?.lastTurnEnd, 'error', `the continued turn failed: ${JSON.stringify(second.after?.reply?.error)}`)
    assert.ok((second.after?.reply?.text ?? '').trim() !== '', 'the continued turn must carry a non-empty reply')
    assert.ok(second.fresh.some((row) => row.role === 'user'), 'the continued prompt must appear as a user row')
    assertions.continuedTurnAfterRestart = true

    const leak = await restarted.evaluate(`document.body.textContent.includes(${JSON.stringify(key)})`)
    assert.equal(leak, false, 'the stored key must never appear in the DOM')
    assertions.keyAbsentFromDom = true
  } finally {
    await stop(restarted)
  }
}

function credentialFileMode(sageRoot) {
  const candidates = [
    join(sageRoot, 'harness', '.credentials.yaml'),
    ...(existsSync(join(sageRoot, 'harness', 'profiles', '.sage-generations'))
      ? readdirSync(join(sageRoot, 'harness', 'profiles', '.sage-generations'))
        .map((generation) => join(sageRoot, 'harness', 'profiles', '.sage-generations', generation, '.dsh', '.credentials.yaml'))
      : []),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return (statSync(candidate).mode & 0o777).toString(8).padStart(4, '0')
  }
  return 'absent'
}

// ---------------------------------------------------------------------------------------------
// Entry point.

async function run(options, result) {
  if (process.platform !== 'darwin') throw new Error('candidate verification requires Darwin')
  const config = loadConfig()
  const candidatePath = resolveCandidate(options.dmg)
  const sha256 = sha256File(candidatePath)
  const expected = options.expectSourceCommit
    ?? execFileSync('git', ['-C', repoRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()

  const evidence = prepareEvidence(options.evidence)
  const app = installCandidate({ path: candidatePath, evidence })
  const buildInfo = JSON.parse(readFileSync(join(app, 'Contents', 'Resources', 'sage-build.json'), 'utf8'))
  assert.equal(buildInfo.source.commit, expected, 'candidate source.commit must match the expected commit')
  assert.equal(basename(candidatePath).endsWith('.dmg'), true)
  result.candidate = {
    path: relative(repoRoot, candidatePath),
    sha256,
    sourceCommit: buildInfo.source.commit,
    product: buildInfo.product,
    evidence: relative(repoRoot, evidence),
  }
  result.assertions = {}
  result.observations = {}
  const assertions = result.assertions
  const observations = result.observations

  const sageRoot = join(evidence, 'sage-root')
  const workspace = join(evidence, 'workspace')
  mkdirSync(workspace, { recursive: true, mode: 0o700 })
  assert.equal(existsSync(sageRoot), false, 'SAGE_ROOT must not exist before the first launch')
  assertions.freshRootPrecondition = true

  let handle = await launchAndConnect(app, sageRoot, workspace, join(evidence, 'cold-start'), 'installed', options.timeoutMs)
  try {
    if (options.phases.includes('cold-start')) await phaseColdStart(handle, assertions, observations)
    if (options.phases.includes('refusal')) await phaseRefusal(handle, assertions, observations)
    if (options.phases.includes('real-turn')) {
      await phaseRealTurn(handle, app, sageRoot, workspace, evidence, assertions, observations)
      handle = null
    }
  } finally {
    await stop(handle)
  }

  if (options.phases.includes('real-turn')) {
    const secret = process.env[KEY_ENV] ?? ''
    // `.credentials.yaml` is the product's own owner-only credential store — the ONE place the
    // key legitimately rests under the evidence root. Every other file that carries it is a
    // leak: verifier artifacts, app logs, session transcripts, DOM captures.
    const leaks = findSecret([evidence, join(repoRoot, 'tmp')], secret)
      .filter((path) => basename(path) !== '.credentials.yaml')
    result.assertions.keyAbsentFromEvidence = leaks.length === 0
    if (leaks.length > 0) throw new Error(`credential leaked into ${leaks.length} file(s): ${leaks.map((path) => relative(repoRoot, path)).join(', ')}`)
  }
}

async function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
    if (options.help === true) {
      process.stdout.write(`${usage()}\n`)
      return
    }
  } catch (error) {
    process.stderr.write(`[sage-packaging] ERROR: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
    return
  }

  const result = {
    schemaVersion: 1,
    kind: 'sage.candidate-conversation-verification.v1',
    phases: options.phases,
    passed: false,
    startedAt: new Date().toISOString(),
  }
  try {
    await run(options, result)
    result.passed = true
  } catch (error) {
    result.error = error instanceof Error ? error.stack ?? error.message : String(error)
    process.exitCode = 1
  } finally {
    result.finishedAt = new Date().toISOString()
    if (options.evidence !== undefined && existsSync(options.evidence)) {
      writeJson(join(options.evidence, 'verification-result.json'), result)
    }
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
}

const isMain = process.argv[1] !== undefined
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  process.once('SIGINT', () => { process.exitCode = 130 })
  process.once('SIGTERM', () => { process.exitCode = 143 })
  await main()
}
