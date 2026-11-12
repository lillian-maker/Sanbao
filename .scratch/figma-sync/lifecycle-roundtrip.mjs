// S001/S002 lifecycle evidence: query bootstrap, capture the signed-out login page,
// enter trial, capture the first-run wizard, then finish it and verify the settings
// round-trip through /.sage/settings.
import { writeFileSync } from 'node:fs'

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
  if (r.result?.exceptionDetails) console.error('EVAL ERR', JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`${OUT}shots/${name}.png`, Buffer.from(r.result.data, 'base64'))
}
await send('Page.enable')
await send('Runtime.enable')

// 1. bootstrap auth state + what the renderer shows right now
const bootstrap = await evaluate(`fetch('/.sage/bootstrap').then(r=>r.json())`, true)
console.log('bootstrap:', JSON.stringify(bootstrap).slice(0, 300))
await sleep(1200)
const dom1 = await evaluate(`(() => ({
  login: !!document.querySelector('.login-page'),
  onboarding: !!document.querySelector('.onboarding-page'),
  shell: !!document.querySelector('.sage-desktop.product-window'),
  text: document.body.innerText.slice(0, 400),
}))()`)
console.log('DOM@mount:', JSON.stringify(dom1))

// 2. S001 evidence — signed-out front door
if (dom1.login) {
  await shot('S001')
  const s001 = {
    screen: '01 登录',
    dom: await evaluate(`(() => ({
      title: document.querySelector('.login-title')?.textContent ?? null,
      tagline: document.querySelector('.login-tagline')?.textContent ?? null,
      cta: document.querySelector('.login-primary')?.textContent?.trim() ?? null,
      trial: document.querySelector('.login-trial')?.textContent?.trim() ?? null,
      terms: document.querySelector('.login-terms')?.textContent ?? null,
      buttons: [...document.querySelectorAll('.login-page button')].map(b => b.getAttribute('aria-label') ?? b.textContent.trim()),
    }))()`),
  }
  writeFileSync(`${OUT}evidence-live/S001.json`, JSON.stringify(s001, null, 2))
  console.log('S001 captured')
} else {
  console.log('S001 SKIP: login page not shown (auth =', bootstrap?.auth?.status ?? bootstrap?.state?.auth ?? '?', ')')
}

// 3. trial entry → S002 wizard gate
await evaluate(`(() => {
  const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') ?? x.textContent).includes('以本机试用身份进入'))
  if (b) { b.click(); return true } return false
})()`)
await sleep(2500)
const dom2 = await evaluate(`(() => ({
  login: !!document.querySelector('.login-page'),
  onboarding: !!document.querySelector('.onboarding-page'),
  shell: !!document.querySelector('.sage-desktop.product-window'),
  step: document.querySelector('.onboarding-progress')?.textContent ?? null,
  title: document.querySelector('.onboarding-title')?.textContent ?? null,
}))()`)
console.log('DOM@after-trial:', JSON.stringify(dom2))

if (dom2.onboarding) {
  await shot('S002')
  // walk the wizard: 开始 → pick 美国+Amazon+母婴 → 下一步 → 完成
  const clickBtn = (label) => evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') ?? x.textContent.trim()) === ${JSON.stringify(label)} || x.textContent.includes(${JSON.stringify(label)}))
    if (b && !b.disabled) { b.click(); return true } return false
  })()`)
  const results = {}
  results.step1 = await clickBtn('开始')
  await sleep(900)
  results.market = await clickBtn('美国')
  results.channel = await clickBtn('Amazon')
  results.category = await clickBtn('母婴')
  await sleep(300)
  results.next = await clickBtn('下一步：选择主题风格')
  await sleep(900)
  results.theme = await clickBtn('深色')
  await sleep(400)
  results.finish = await clickBtn('完成')
  await sleep(1200)
  const dom3 = await evaluate(`(() => ({
    onboarding: !!document.querySelector('.onboarding-page'),
    shell: !!document.querySelector('.sage-desktop.product-window'),
    progress: document.querySelector('.onboarding-progress')?.textContent ?? null,
  }))()`)
  const settings = await evaluate(`fetch('/.sage/settings').then(r=>r.json())`, true)
  console.log('wizard clicks:', JSON.stringify(results))
  console.log('DOM@after-finish:', JSON.stringify(dom3))
  console.log('settings.onboarding:', JSON.stringify(settings?.families?.onboarding ?? settings))
  writeFileSync(`${OUT}evidence-live/S002.json`, JSON.stringify({
    screen: '02 首次引导',
    step1_dom: dom2,
    after_finish_dom: dom3,
    wizard_clicks: results,
    persisted_onboarding: settings?.families?.onboarding ?? null,
  }, null, 2))
  console.log('S002 captured')
} else {
  console.log('S002 SKIP: wizard not shown')
}

ws.close()
process.exit(0)
