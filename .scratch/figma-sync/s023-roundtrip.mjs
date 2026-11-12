// S023 full round-trip: create a real matter via the draft chain, bind it in the
// session view, POST review report+findings, screenshot the card, apply/dismiss
// through the UI, verify persisted state.
const PORT = 9463
const OUT = new URL('./', import.meta.url).pathname

const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json())
const target = list.find((t) => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let seq = 0
const pending = new Map()
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
}
const send = (method, params = {}) => new Promise((res) => {
  const id = ++seq
  pending.set(id, res)
  ws.send(JSON.stringify({ id, method, params }))
})
const evaluate = async (expression, awaitPromise = false) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise })
  if (r.result?.exceptionDetails) console.error('EVAL ERR', JSON.stringify(r.result.exceptionDetails).slice(0, 300))
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const post = (path, body) => evaluate(`fetch(${JSON.stringify(path)},{method:'POST',headers:{'content-type':'application/json'},body:${JSON.stringify(JSON.stringify(body))}}).then(r=>r.json().catch(()=>({httpError:true})))`, true)
const get = (path) => evaluate(`fetch(${JSON.stringify(path)}).then(r=>r.json())`, true)
await send('Page.enable')
await send('Runtime.enable')

// 1. draft chain → real matter
const goal = 'S023 审核卡验证：家用加湿器 Listing 文案审核'
const created = await post('/.sage/draft/create', { rawInput: goal })
console.log('draft/create:', JSON.stringify(created).slice(0, 250))
const drafts = created?.drafts ?? []
const draftId = drafts.at(-1)?.draftId
if (!draftId) { console.error('no draftId'); process.exit(2) }
const updated = await post('/.sage/draft/update', { draftId, fields: { goal, deliverable: 'Listing 文案终稿', responsibility: '安界主审，立言复核' } })
console.log('draft/update state:', updated?.state)
const prepared = await post('/.sage/draft/prepare-confirm', { draftId })
const confirmationId = prepared?.card?.confirmationId
console.log('prepare-confirm:', prepared?.state, 'card?', !!prepared?.card)
if (!confirmationId) { console.error('no confirmationId', JSON.stringify(prepared).slice(0, 300)); process.exit(2) }
const converted = await post('/.sage/draft/convert', { draftId, confirmationId })
console.log('convert:', JSON.stringify(converted).slice(0, 300))
const matterRef = converted?.matterRef
if (!matterRef) { console.error('no matterRef'); process.exit(2) }
console.log('MATTER:', matterRef)

// 2. review report + findings for this matter
const report = await post('/.sage/reviews', { action: 'report-create', matterId: matterRef, artifactId: null, verdict: '需修改 2 处', expertIds: ['AGT-044', 'AGT-029', 'AGT-007'] })
console.log('report-create:', JSON.stringify(report))
const reportId = report.id ?? report.reportId
const f1 = await post('/.sage/reviews', { action: 'finding-create', reportId, category: '平台政策', severity: 'high', quote: '主图宣称「全网最低价」', suggestion: '改为「限时优惠」', basis: 'Amazon 主图合规政策 §3.2' })
const f2 = await post('/.sage/reviews', { action: 'finding-create', reportId, category: '事实与数据', severity: 'medium', quote: '详情页写「月销 1 万+」, 来源缺失', suggestion: '补充数据来源或删除断言', basis: null })
console.log('findings:', JSON.stringify(f1?.id), JSON.stringify(f2?.id))

// 3. bind the matter as the active context so the session view mounts
const preState = await get('/.sage/state')
const gen = preState?.activeContext?.contextGeneration
console.log('contextGeneration:', gen, 'activeContext:', preState?.activeContext?.state)
const adopted = await post('/.sage/workspace/adopt', { mode: 'unassigned' })
console.log('workspace/adopt:', JSON.stringify(adopted).slice(0, 160))
const wsRef = adopted?.workspaceId
if (wsRef) {
  for (const action of ['link', 'set-default']) {
    const linked = await post('/.sage/matter/link', { action, matterRef, workspaceRef: wsRef })
    console.log(`matter/link:${action}:`, JSON.stringify(linked).slice(0, 160))
  }
}
const selected = await post('/.sage/context/select', { matterId: matterRef, expectedContextGeneration: gen })
console.log('context/select:', JSON.stringify(selected).slice(0, 200))
await sleep(2500)
const hasCard = await evaluate(`!!document.querySelector('.review-section')`)
console.log('review-section present:', hasCard)
if (!hasCard) {
  console.log('BODY:', (await evaluate(`document.body.innerText.slice(0,800)`)) ?? 'n/a')
}

// 4. screenshot + DOM
const shot = await send('Page.captureScreenshot', { format: 'png' })
if (shot.result?.data) {
  const { writeFileSync } = await import('node:fs')
  writeFileSync(`${OUT}shots/S023.png`, Buffer.from(shot.result.data, 'base64'))
}
const dom = await evaluate(`document.querySelector('.review-section')?.outerHTML ?? ''`)
const { writeFileSync } = await import('node:fs')
writeFileSync(`${OUT}shots/S023.json`, JSON.stringify({ matterRef, reportId, dom }, null, 2))

// 5. apply finding 1 via UI, dismiss finding 2 via UI, re-read between
const applyRes = await evaluate(`(async()=>{const b=[...document.querySelectorAll('.review-finding')].flatMap(r=>[...r.querySelectorAll('button')]).find(x=>x.textContent.includes('应用改写'));if(!b)return 'no-button';b.click();await new Promise(r=>setTimeout(r,1800));return 'clicked'})()`, true)
console.log('apply:', applyRes)
const mid = await get('/.sage/reviews')
console.log('mid findings:', JSON.stringify((mid?.findings ?? []).map(f => `${f.findingId}:${f.status}`)))
const disRes = await evaluate(`(async()=>{const rows=[...document.querySelectorAll('.review-finding')];const b=rows.flatMap(r=>[...r.querySelectorAll('button')]).find(x=>x.textContent.includes('忽略'));if(!b)return 'no-button';b.click();await new Promise(r=>setTimeout(r,1800));return 'clicked'})()`, true)
console.log('dismiss:', disRes)
const fin = await get('/.sage/reviews')
console.log('final findings:', JSON.stringify((fin?.findings ?? []).map(f => `${f.findingId}:${f.status}:${f.appliedAt??''}:${f.dismissedAt??''}`)))
writeFileSync(`${OUT}s023-roundtrip.json`, JSON.stringify({ matterRef, draftId, reportId, f1: f1?.id, f2: f2?.id, mid, fin }, null, 2))

// 6. post-action screenshot
const shot2 = await send('Page.captureScreenshot', { format: 'png' })
if (shot2.result?.data) writeFileSync(`${OUT}shots/S023-after.png`, Buffer.from(shot2.result.data, 'base64'))
process.exit(0)
