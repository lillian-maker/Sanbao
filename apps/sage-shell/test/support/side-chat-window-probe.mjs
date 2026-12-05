import assert from 'node:assert/strict'

/** GUI-06-A: real renderer input, local scroll ownership and non-modal focus checks. */
export async function verifySideChatWindow({ evaluate, wait, setViewport, zoom, key, capture, setPreview }) {
  const checks = []
  const settleGeometry = () => evaluate(`(async () => {
    const until=Date.now()+4000; let previous='', stable=0;
    while(Date.now()<until) {
      const sample=JSON.stringify([...document.querySelectorAll('.session-main,.artifact-rail')].map(el=>{ const r=el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; }));
      stable=sample===previous ? stable+1 : 0; previous=sample;
      if(stable>=8) return true;
      await new Promise(resolve=>setTimeout(resolve,30));
    }
    throw Error('side-chat geometry did not settle');
  })()`)
  const click = async name => {
    await evaluate(`(() => { const el=document.querySelector('button[aria-label='+JSON.stringify(${JSON.stringify(name)})+']'); if(!el) throw Error('missing '+${JSON.stringify(name)}); el.click(); })()`)
    await wait()
  }
  const open = async () => {
    if (!await evaluate(`Boolean(document.querySelector('.artifact-rail'))`)) await click('侧面板')
    await evaluate(`document.querySelector('#artifact-rail-tab-thread').click()`)
    await wait()
    await click('打开侧聊抽屉')
  }
  const inspect = () => evaluate(`(() => {
    const rail=document.querySelector('.artifact-rail'), drawer=document.querySelector('.sage-side-chat-drawer'), body=drawer.querySelector('.side-chats-section'), base=rail.querySelector('.artifact-rail-scroll-body');
    const rect=el=>{const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
    return {rail:rect(rail),drawer:rect(drawer),body:rect(body),close:rect(drawer.querySelector('[aria-label="关闭侧聊抽屉"]')),main:rect(document.querySelector('.session-main')),viewport:{width:innerWidth,height:innerHeight},position:getComputedStyle(drawer).position,railPosition:getComputedStyle(rail).position,scroll:getComputedStyle(body).overflowY,chain:getComputedStyle(body).overscrollBehaviorY,baseInert:base.inert,modal:drawer.getAttribute('aria-modal'),focusInside:drawer.contains(document.activeElement),tabCount:rail.querySelectorAll('[role="tab"]').length};
  })()`)
  const blockers = []
  for (const preview of [false, true]) {
  await setPreview(preview)
  for (const width of [800, 1024, 1099, 1100, 1101, 1440, 1920]) {
    await setViewport(width, 900)
    if (await evaluate(`Boolean(document.querySelector('.sage-side-chat-drawer'))`)) await click('关闭侧聊抽屉')
    if (!await evaluate(`Boolean(document.querySelector('.artifact-rail'))`)) await click('侧面板')
    const expectedTabCount = await evaluate(`document.querySelector('.artifact-rail').querySelectorAll('[role="tab"]').length`)
    await open()
    await settleGeometry()
    const row = await inspect()
    if (preview && await evaluate(`document.querySelector('.session-page')?.dataset.previewMode === 'single'`)) {
      assert.ok(row.main.width === 0 && row.body.height === 0, 'single workface intentionally hides the mounted session and side chat')
      assert.ok(await evaluate(`(() => { const slot=document.querySelector('[data-preview-slot]')?.getBoundingClientRect(), control=document.querySelector('.session-preview-toolbar [aria-label="关闭预览"]')?.getBoundingClientRect(); return slot?.width>=200 && slot?.height>=150 && control?.height>=24 && control.bottom<=slot.y; })()`), 'single workface has usable preview and an external return control')
      await setPreview(false)
      await settleGeometry()
      const restored = await inspect()
      assert.ok(restored.body.width > 0 && restored.body.height >= 32 && restored.main.height > 0, 'return restores mounted side-chat content')
      await click('关闭侧聊抽屉')
      checks.push({ width, preview, mode: 'single', ...row, restored })
      await setPreview(true)
      continue
    }
    assert.ok(row.main.width > 0 && row.main.height > 0 && row.body.width > 0 && row.body.height >= 32, 'side-chat content and parent must have usable area')
    assert.ok(row.close.y >= row.drawer.y && row.close.bottom <= row.drawer.bottom, 'close control must fit inside the overlay')
    await evaluate(`(() => { const input=document.querySelector('.sage-side-chat-drawer input'); input.scrollIntoView({block:'nearest'}); const action=document.querySelector('.sage-side-chat-drawer [aria-label^="发送到侧聊 "]'); action.scrollIntoView({block:'nearest'}); })()`)
    assert.ok(await evaluate(`(() => { const body=document.querySelector('.sage-side-chat-drawer .side-chats-section').getBoundingClientRect(), action=document.querySelector('.sage-side-chat-drawer [aria-label^="发送到侧聊 "]').getBoundingClientRect(); return action.height>=24 && action.y>=body.y && action.bottom<=body.bottom; })()`), 'side-chat action must be scroll reachable')
    assert.equal(row.position, 'absolute'); assert.equal(row.railPosition, preview || width > 1100 ? 'relative' : 'fixed')
    assert.equal(row.modal, 'false'); assert.equal(row.baseInert, true); assert.equal(row.focusInside, true)
    assert.equal(row.scroll, 'auto'); assert.equal(row.chain, 'contain'); assert.equal(row.tabCount, expectedTabCount); assert.ok(row.tabCount <= 6)
    assert.ok(row.drawer.x >= row.rail.x - 1 && row.drawer.right <= row.rail.right + 1)
    assert.ok(row.close.y >= 0 && row.close.bottom <= row.viewport.height)
    const before = row.main
    await click('关闭侧聊抽屉')
    await settleGeometry()
    const after = await evaluate(`(() => { const r=document.querySelector('.session-main').getBoundingClientRect(); return {width:r.width,height:r.height,focus:document.activeElement?.getAttribute('aria-label'),inert:document.querySelector('.artifact-rail-scroll-body').inert} })()`)
    assert.equal(after.width, before.width); assert.equal(after.height, before.height); assert.equal(after.inert, false); assert.equal(after.focus, '打开侧聊抽屉')
    checks.push({ width, preview, ...row })
  }
  }
  await setPreview(false)
  await setViewport(1440, 900); await open()
  const input = 'input[aria-label="侧聊输入 sc-cux11-1"]'
  await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(input)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'保留侧聊草稿'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`)
  await wait(); await click('侧面板'); await open()
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(input)}).value`), '保留侧聊草稿')
  await click('单独回看 sc-cux11-1')
  assert.ok(await evaluate(`document.querySelector('.side-chat-transcript')?.textContent.includes('建议将 ACOS')`), 'side-chat read must use the real parsed channel shape')
  await click('关闭侧聊抽屉')
  await click('更多回复操作'); await click('打开侧聊')
  await key('Escape', 27)
  assert.equal(await evaluate(`document.activeElement?.getAttribute('aria-label')`), '更多回复操作')
  assert.equal(await evaluate(`Boolean(document.querySelector('.sage-side-chat-drawer'))`), false)
  await open(); await capture('gui06a-sidechat-desktop.png')
  await evaluate(`(() => { const base=document.querySelector('.artifact-rail-scroll-body'); base.scrollTop=40; const body=document.querySelector('.side-chats-section'); body.scrollTop=body.scrollHeight; })()`)
  const scroll = await evaluate(`(() => { const body=document.querySelector('.side-chats-section'); const main=document.querySelector('.session-main .session-transcript'); return {top:body.scrollTop,max:body.scrollHeight-body.clientHeight,base:document.querySelector('.artifact-rail-scroll-body').scrollTop,main:main?.scrollTop ?? 0}; })()`)
  assert.ok(scroll.max > 0 && scroll.top > 0, 'long side-chat list must actually scroll')
  const anchored = await inspect(); assert.ok(Math.abs(anchored.drawer.y - anchored.rail.y) <= 1, 'base scroll must not move overlay')
  await zoom(2); await wait()
  if (!await evaluate(`Boolean(document.querySelector('.sage-side-chat-drawer'))`)) await open()
  await settleGeometry()
  await evaluate(`document.querySelector('[aria-label="关闭侧聊抽屉"]').focus()`)
  const scaled = await inspect(); assert.equal(scaled.viewport.width, 640); assert.ok(scaled.close.bottom <= scaled.viewport.height)
  await key('Tab', 9)
  assert.equal(await evaluate(`document.activeElement?.getAttribute('aria-label')`), '侧聊输入 sc-cux11-1')
  await key('Tab', 9, true)
  assert.equal(await evaluate(`document.activeElement?.getAttribute('aria-label')`), '关闭侧聊抽屉')
  await key('Tab', 9, true)
  assert.equal(await evaluate(`Boolean(document.activeElement?.closest('.sage-side-chat-drawer'))`), false, 'non-modal Shift+Tab can leave drawer')
  assert.equal(await evaluate(`Boolean(document.activeElement?.closest('[inert]'))`), false, 'covered rail cannot receive keyboard focus')
  await evaluate(`document.querySelector('[aria-label="关闭侧聊抽屉"]').focus()`); await key('Escape',27)
  assert.equal(await evaluate(`Boolean(document.querySelector('.artifact-rail'))`), true)
  await open(); await capture('gui06a-sidechat-zoom2.png')
  await click('关闭侧聊抽屉'); await zoom(1)
  return { status: blockers.length === 0 ? 'passed' : 'partial-blocked', blockers, geometry: checks, scroll, scaled, draftPreserved: true, parsedRead: true, dualEntryFocus: true, keyboardNonModal: true }
}
