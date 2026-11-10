import { describe, expect, it } from 'vitest'
import { sageMenuTemplate } from '../src/main/app-menu.js'

const actions = { openSettings: () => {}, newTask: () => {}, openHelp: () => {} }
const labels = (items: ReadonlyArray<{ label?: string }>) => items.map(i => i.label)

describe('Sage application menu (ADR-0451 / 桌面审计 F-006)', () => {
  it('has the six macOS top-level menus in Chinese, including 帮助', () => {
    expect(labels(sageMenuTemplate(actions))).toEqual(['Sage', '文件', '编辑', '显示', '窗口', '帮助'])
  })
  it('exposes full screen under 显示 with the system shortcut and settings under Sage with ⌘,', () => {
    const t = sageMenuTemplate(actions)
    const view = t[3]!.submenu as Array<{ role?: string, label?: string }>
    expect(view.some(i => i.role === 'togglefullscreen' && i.label === '进入全屏')).toBe(true)
    const sage = t[0]!.submenu as Array<{ accelerator?: string, label?: string }>
    expect(sage.find(i => i.label === '设置…')?.accelerator).toBe('CmdOrCtrl+,')
  })
  it('keeps developer tools out of the packaged menu and routes 帮助 to 帮助与诊断', () => {
    const all = JSON.stringify(sageMenuTemplate(actions))
    expect(all).not.toContain('toggleDevTools')
    expect(all).toContain('Sage 帮助与诊断')
  })
})
