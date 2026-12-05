import assert from 'node:assert/strict'

// Inspect final production CSS, not source-string order or a reconstructed page.
export async function inspectChatPresentation(evaluate) {
  return evaluate(`(() => {
    const visible = el => el.getClientRects().length > 0 && !el.closest('[hidden]');
    const read = el => {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const color = value => {
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none';
        probe.style.background = value;
        el.append(probe);
        const resolved = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return resolved;
      };
      const shadowProbe = document.createElement('span');
      shadowProbe.style.cssText = 'position:absolute;visibility:hidden;box-shadow:var(--sage-shadow)';
      el.append(shadowProbe);
      const expectedShadow = getComputedStyle(shadowProbe).boxShadow;
      shadowProbe.remove();
      const tone = el.closest('[data-tone]')?.getAttribute('data-tone');
      return {
        tone, background: s.backgroundColor, surface: color('var(--sage-surface)'), raised: color('var(--sage-raised)'),
        headTint: ['warning','danger','brand','success'].includes(tone)
          ? color('color-mix(in srgb, var(--sage-' + tone + ') 10%, var(--sage-surface))') : null,
        radius: s.borderTopLeftRadius, minHeight: s.minHeight, height: r.height,
        shadow: s.boxShadow, expectedShadow, border: s.borderTopWidth,
        width: r.width, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
      };
    };
    const rows = selector => [...document.querySelectorAll(selector)].filter(visible).map(read);
    return {
      l1: rows('.sage-chat-card-l1'),
      l2: rows('.sage-chat-card-l2:not(.sage-action-dock):not(.sage-quota-card)'),
      heads: rows('.sage-chat-card-l2[data-tone] > .sage-chat-card-head'),
      dock: rows('.sage-action-dock'), turns: rows('.sage-chat-turn-status'),
      warnings: [...document.querySelectorAll('[data-approval-warning]')].filter(visible).map(el => ({
        text: el.textContent, code: el.getAttribute('data-approval-warning'),
        hasPending: el.closest('.sage-action-dock') !== null || (el.closest('.approvals-section')?.querySelectorAll('.approval-card').length ?? 0) > 0,
      })),
      artifactLabels: [...document.querySelectorAll('.artifact-kind')].filter(visible).map(el => el.textContent),
    };
  })()`)
}

export function assertChatPresentation(snapshot, required = []) {
  for (const field of required) assert.ok(snapshot[field]?.length > 0, `missing ${field} coverage`)
  for (const card of [...snapshot.l1, ...snapshot.l2, ...snapshot.dock]) {
    assert.equal(card.radius, '10px', 'Chat card family radius')
    assert.equal(card.border, '1px', 'Chat card family top border')
    assert.ok(card.scrollWidth <= card.clientWidth + 1, 'Chat card content does not overflow')
  }
  for (const card of snapshot.l1) {
    assert.equal(card.background, card.raised, 'L1 uses raised')
    assert.equal(card.shadow, 'none', 'L1 stays flat')
  }
  for (const card of snapshot.l2) {
    assert.equal(card.background, card.surface, 'L2 uses surface')
    assert.equal(card.shadow, 'none', 'ordinary L2 stays flat')
  }
  for (const head of snapshot.heads) {
    assert.notEqual(head.headTint, null, `unsupported header tone: ${head.tone}`)
    assert.equal(head.background, head.headTint, 'L2 header uses 10% tone over surface')
  }
  for (const dock of snapshot.dock) {
    assert.equal(dock.background, dock.surface, 'Dock surface override survives')
    assert.equal(dock.shadow, dock.expectedShadow, 'Dock follows the current theme depth token')
  }
  for (const turn of snapshot.turns) {
    assert.equal(turn.background, turn.raised, 'turn status uses raised')
    assert.equal(turn.minHeight, '32px')
    assert.equal(turn.radius, '10px')
    assert.equal(turn.border, '1px')
    assert.ok(turn.height >= 32, 'status can grow beyond its minimum')
    assert.ok(turn.scrollWidth <= turn.clientWidth + 1, 'status text does not overflow')
  }
  for (const warning of snapshot.warnings) {
    assert.ok(warning.code, 'diagnostic retained')
    assert.equal(warning.text, warning.hasPending
      ? '部分确认记录暂时无法显示。当前可处理的请求仍保留。'
      : '部分确认记录暂时无法显示。')
    assert.ok(!warning.text.includes(warning.code), 'diagnostic not in business copy')
  }
}
