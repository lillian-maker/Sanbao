#!/usr/bin/env node
// 第 3 步采集器：CDP 驱动 Sage preview，逐页截图 + DOM 文本 + 关键计算样式
// 用法：先 pnpm run preview（SAGE_CDP_PORT=9463），再 node capture.mjs
import fs from 'node:fs'
import path from 'node:path'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const OUT = path.join(HERE, 'shots')
fs.mkdirSync(OUT, { recursive: true })
const PORT = process.env.SAGE_CDP_PORT ?? '9463'

// page_key -> 导航动作（在渲染页内执行的 JS，返回后页面应处于目标态）
const NAV = {
  '新任务': `document.querySelector('.sidebar-row.new-task')?.click()`,
  '搜索': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='搜索'||b.getAttribute('aria-label')==='搜索')?.click()`,
  '专家': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='专家')?.click()`,
  '知识中心': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='知识中心')?.click()`,
  '扩展': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='扩展')?.click()`,
  '收件': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='收件')?.click()`,
  '成果': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='成果')?.click()`,
  '自动化': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='自动化')?.click()`,
  '进行中': `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='进行中')?.click()`,
  '工作区': `document.querySelector('.sidebar-label-link[aria-label="工作区"]')?.click()`,
  '全部任务': `document.querySelector('[aria-label="全部任务"]')?.click()`,
  '账号与设置': `document.querySelector('[aria-label="账号与设置"]')?.click(); 'menu'`,
  '通知中心': `[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||'').includes('通知'))?.click()`,
}
const SETTINGS_PANES = ['profile','appearance','shortcuts','models','extensions','security','diagnostics','enterprise-members','enterprise-quota','enterprise-policy','enterprise-offboarding']
const PANE_LABEL = { profile:'个人资料', appearance:'外观与显示', shortcuts:'快捷键', models:'模型', extensions:'扩展管理', security:'安全', diagnostics:'帮助与诊断', 'enterprise-members':'成员与部门', 'enterprise-quota':'企业额度', 'enterprise-policy':'策略与审计', 'enterprise-offboarding':'办理离职', memory:'记忆' }

// 目标清单：[shotName, page_key, pane?]
const TARGETS = [
  ['S003','新任务'], ['S015','进行中'], ['S016','工作区'], ['S020','全部任务'],
  ['S021','编排视图'], ['S026','搜索'], ['S027','专家'], ['S029','专家协作网络'],
  ['S030','专家团队'], ['S032','新建专家'], ['S039','知识中心'], ['S043','扩展'],
  ['S047','收件'], ['S054','成果'], ['S057','自动化'], ['S061','通知中心'],
  ['S063','用量与账单'], ['S070','账号与设置','memory'],
  ...SETTINGS_PANES.map((p) => [`settings-${p}`, '账号与设置', p]),
].filter(([name]) => process.env.ONLY === undefined || process.env.ONLY.split(',').includes(name))

const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json())
const target = list.find((t) => t.type === 'page')
if (!target) { console.error('no page target'); process.exit(1) }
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
  return r.result?.result?.value
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
// 等应用就绪：侧栏新任务按钮出现才算 renderer 已挂载
for (let i = 0; i < 40; i++) {
  const ready = await evaluate(`!!document.querySelector('.sidebar-row.new-task')`)
  if (ready) break
  await sleep(500)
}
await sleep(800)

const manifest = []
for (const [name, pageKey, pane] of TARGETS) {
  try {
    if (pageKey === '账号与设置') {
      const label = PANE_LABEL[pane]
      // 首次进入设置：账号菜单 -> 账号与设置页；之后 pane 点击即可
      const onSettings = await evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent.includes('返回应用')||b.textContent.includes('搜索设置'))`)
      if (!onSettings) {
        await evaluate(`document.querySelector('[aria-label="账号与设置"]')?.click()`); await sleep(400)
        await evaluate(`document.querySelector('[aria-label="账号与设置页"]')?.click()`); await sleep(700)
      }
      if (label) {
        await evaluate(`[...document.querySelectorAll('button, [role="button"], a')].find(e=>e.textContent.trim()===${JSON.stringify(label)})?.click()`)
        await sleep(500)
      }
    } else if (pageKey === '编排视图') {
      await evaluate(`document.querySelector('.sidebar-row.new-task')?.click()`); await sleep(300)
      await evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('编排'));b?.click();return !!b})()`); await sleep(500)
    } else if (pageKey === '用量与账单') {
      await evaluate(`document.querySelector('[aria-label="用量"]')?.click()`); await sleep(400)
      await evaluate(`document.querySelector('[aria-label="用量详情"]')?.click()`); await sleep(600)
    } else if (pageKey === '专家协作网络' || pageKey === '专家团队' || pageKey === '新建专家') {
      await evaluate(NAV['专家']); await sleep(400)
      if (pageKey === '专家协作网络') {
        await evaluate(`document.querySelector('[aria-label="专家协作网络"]')?.click()`)
      } else if (pageKey === '专家团队') {
        await evaluate(`document.querySelector('[aria-label="专家团队"]')?.click()`)
      } else {
        await evaluate(`document.querySelector('[aria-label="新建专家"]')?.click()`); await sleep(300)
        await evaluate(`document.querySelector('[aria-label="前往新建专家向导"]')?.click()`)
      }
      await sleep(500)
    } else if (NAV[pageKey]) {
      await evaluate(NAV[pageKey]); await sleep(600)
    }
    // 采集
    const dom = await evaluate(`(() => {
      const pick = (sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, font: c.fontFamily, size: c.fontSize, weight: c.fontWeight } }
      return {
        url: location.href,
        title: document.title,
        text: document.body.innerText.slice(0, 60000),
        landmark: {
          body: pick('body'), sidebar: pick('.sage-sidebar, aside, nav'),
          main: pick('main'), card: pick('.card, .panel, section'),
          button: pick('button'), input: pick('input, textarea'),
        },
        buttons: [...document.querySelectorAll('button')].slice(0, 80).map(b => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(Boolean),
        styleSet: (() => {
          const seen = new Set(), out = []
          const els = document.querySelectorAll('body *')
          const step = Math.max(1, Math.floor(els.length / 1500))
          for (let i = 0; i < els.length; i += step) {
            const e = els[i]; if (e.children.length > 3 && e.tagName !== 'BUTTON' && e.tagName !== 'A') continue
            const c = getComputedStyle(e)
            const key = [c.color, c.backgroundColor, c.fontFamily.split(',')[0], c.fontSize, c.fontWeight, c.borderRadius].join('|')
            if (!seen.has(key) && out.length < 500) { seen.add(key); out.push(key) }
          }
          return out
        })(),
      }
    })()`)
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    const file = path.join(OUT, `${name}.png`)
    fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'))
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(dom, null, 1))
    manifest.push({ name, pageKey, pane: pane ?? null, ok: true, textLen: dom?.text?.length ?? 0, buttons: dom?.buttons?.length ?? 0 })
    console.log(`OK ${name} text=${dom?.text?.length ?? 0} btn=${dom?.buttons?.length ?? 0}`)
  } catch (e) {
    manifest.push({ name, pageKey, ok: false, error: String(e) })
    console.log(`FAIL ${name} ${e}`)
  }
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1))
console.log(`done ${manifest.filter(m=>m.ok).length}/${manifest.length}`)
ws.close()
process.exit(0)
