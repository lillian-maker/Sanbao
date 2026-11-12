// S001 evidence: sign out through the real route, capture the signed-out front door.
const PORT = 9463
const OUT = new URL('./', import.meta.url).pathname
import { writeFileSync } from 'node:fs'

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
  if (r.result?.exceptionDetails) console.error('EVAL ERR', JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await send('Page.enable')
await send('Runtime.enable')

// real logout through the route
const logout = await evaluate(`fetch('/.sage/logout',{method:'POST'}).then(r=>r.json())`, true)
console.log('logout:', JSON.stringify(logout))
await sleep(2500)

const dom = await evaluate(`(() => ({
  login: !!document.querySelector('.login-page'),
  onboarding: !!document.querySelector('.onboarding-page'),
  shell: !!document.querySelector('.sage-desktop.product-window'),
  bootstrap: null,
}))()`)
console.log('DOM:', JSON.stringify(dom))
const bootstrap = await evaluate(`fetch('/.sage/bootstrap').then(r=>r.json())`, true)
console.log('bootstrap:', JSON.stringify(bootstrap).slice(0, 200))

if (dom.login) {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`${OUT}shots/S001.png`, Buffer.from(r.result.data, 'base64'))
  const detail = await evaluate(`(() => ({
    title: document.querySelector('.login-title')?.textContent ?? null,
    tagline: document.querySelector('.login-tagline')?.textContent ?? null,
    cta: document.querySelector('.login-primary')?.textContent?.trim() ?? null,
    ctaDisabled: document.querySelector('.login-primary')?.disabled ?? null,
    hint: document.querySelector('.login-hint')?.textContent ?? null,
    terms: document.querySelector('.login-terms')?.textContent ?? null,
    trial: document.querySelector('.login-trial')?.textContent?.trim() ?? null,
    buttons: [...document.querySelectorAll('.login-page button')].map(b => b.getAttribute('aria-label')),
    screen: document.querySelector('[data-sage-screen]')?.getAttribute('data-sage-screen') ?? null,
  }))()`)
  writeFileSync(`${OUT}evidence-live/S001.json`, JSON.stringify({ screen: '01 登录', auth: bootstrap?.auth ?? null, ...detail }, null, 2))
  console.log('S001 captured:', JSON.stringify(detail).slice(0, 400))
} else {
  console.log('S001 FAIL: login page absent')
}
ws.close()
process.exit(0)
