const PORT = process.env.SAGE_CDP_PORT ?? '9463'
const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json())
const target = list.find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let seq = 0; const pending = new Map()
ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const send = (method, params={}) => new Promise(res => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({id, method, params})) })
const evl = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
  return r.result?.result?.value ?? r.result?.exceptionDetails?.text
}
await send('Page.enable')
// ensure on 新任务 page
await evl(`document.querySelector('.sidebar-row.new-task')?.click()`)
await new Promise(r => setTimeout(r, 800))
const out = await evl(`(async () => {
  const font = await fetch('/assets/fonts/manrope-var.woff2').then(r=>r.status).catch(e=>'ERR:'+e.message)
  const font2 = await fetch('/assets/fonts/noto-sans-sc-var.woff2').then(r=>r.status).catch(e=>'ERR:'+e.message)
  const bad = await fetch('/assets/fonts/../etc/passwd').then(r=>r.status).catch(()=>'ERR')
  const cs = getComputedStyle(document.body)
  const sb = document.querySelector('.product-sidebar')
  const row = document.querySelector('.sidebar-row:not(.new-task)')
  const nt = document.querySelector('.sidebar-row.new-task')
  const rcs = row ? getComputedStyle(row) : null
  const ncs = nt ? getComputedStyle(nt) : null
  const canvas = getComputedStyle(document.querySelector('.product-surface')||document.body)
  return {
    fontManrope: font, fontNoto: font2, fontTraversal: bad,
    bodyFont: cs.fontFamily.slice(0,80),
    fontsLoaded: { manrope: document.fonts.check('14px Manrope'), noto: document.fonts.check('14px "Noto Sans SC"') },
    sidebarW: sb ? getComputedStyle(sb).width : null,
    sidebarBg: sb ? getComputedStyle(sb).backgroundColor : null,
    canvasBg: canvas.backgroundColor,
    rowH: rcs?.height, rowR: rcs?.borderRadius, rowColor: rcs?.color, rowFs: rcs?.fontSize,
    newTaskBg: ncs?.backgroundColor, newTaskR: ncs?.borderRadius, newTaskH: ncs?.height, newTaskBorder: ncs?.border,
    csp: document.querySelector('meta[http-equiv]')?.content || 'no-meta',
  }
})()`)
console.log(JSON.stringify(out, null, 1))
// screenshot
const shot = await send('Page.captureScreenshot', { format: 'png' })
const fs = await import('node:fs')
fs.writeFileSync('shots/verify-s003-tokens.png', Buffer.from(shot.result.data, 'base64'))
console.log('shot saved')
ws.close()
