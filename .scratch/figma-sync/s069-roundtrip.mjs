// S069 round-trip: open 设置 › 通知 in the real preview, toggle a matrix cell and the
// DND switch through the UI, verify POST /.sage/settings persisted and GET reads it back,
// then screenshot the pane for evidence.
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
const get = (path) => evaluate(`fetch(${JSON.stringify(path)}).then(r=>r.json())`, true)
await send('Page.enable')
await send('Runtime.enable')

// 0. baseline read
const before = await get('/.sage/settings')
console.log('settings state:', before?.state, 'notifications:', JSON.stringify(before?.families?.notifications))

// 1. open 账号与设置页 through the account menu, then click 设置项 通知
const onSettings = await evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('返回应用')||b.textContent.includes('搜索设置'))`)
if (!onSettings) {
  await evaluate(`document.querySelector('[aria-label="账号与设置"]')?.click()`)
  await sleep(500)
  await evaluate(`document.querySelector('[aria-label="账号与设置页"]')?.click()`)
  await sleep(900)
}
const clicked = await evaluate(`(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '设置项 通知')
  if (!btn) return 'missing'
  btn.click()
  return 'clicked'
})()`)
console.log('nav 通知:', clicked)
await sleep(900)

// 2. verify the pane rendered
const paneInfo = await evaluate(`(() => {
  const pane = document.querySelector('section[aria-label="通知"]')
  if (!pane) return { found: false }
  return {
    found: true,
    rows: pane.querySelectorAll('.settings-notification-matrix tbody tr').length,
    checks: pane.querySelectorAll('input[type="checkbox"]').length,
    texts: ['通知方式','勿扰时段','App 图标角标','投递尚未接入'].map(t => pane.textContent.includes(t)),
    billingPush: document.querySelector('input[aria-label="账务 · 系统推送"]')?.checked,
    dnd: document.querySelector('input[aria-label="启用勿扰时段"]')?.checked,
  }
})()`)
console.log('pane:', JSON.stringify(paneInfo))

// 3. UI toggle: 账务 · 系统推送 on; then 勿扰 on — each writes through the controller
await evaluate(`document.querySelector('input[aria-label="账务 · 系统推送"]').click()`)
await sleep(1200)
await evaluate(`document.querySelector('input[aria-label="启用勿扰时段"]').click()`)
await sleep(1200)

// 4. verify persisted via GET
const after = await get('/.sage/settings')
const n = after?.families?.notifications
console.log('after billingPush:', n?.billingPush, 'dndEnabled:', n?.dndEnabled, 'savedAt:', after?.savedAt)

// 5. screenshot the pane
const shot = await send('Page.captureScreenshot', { format: 'png' })
const fs = await import('node:fs')
fs.writeFileSync(OUT + 'shots/S069.png', Buffer.from(shot.result.data, 'base64'))
console.log('shot written')

// restore billingPush to its prior value if it differed, keep dnd as user-set? restore both to before-state for a clean profile
const restore = {}
if (before?.families?.notifications) {
  for (const k of ['billingPush','dndEnabled']) {
    if (n?.[k] !== before.families.notifications[k]) restore[k] = before.families.notifications[k]
  }
}
if (Object.keys(restore).length) {
  await evaluate(`fetch('/.sage/settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({family:'notifications',patch:${JSON.stringify(JSON.stringify(restore))}})}).then(r=>r.json())`, true)
  console.log('restored:', JSON.stringify(restore))
}
ws.close()
process.exit(0)
