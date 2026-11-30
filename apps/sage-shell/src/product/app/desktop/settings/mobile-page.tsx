import { useEffect, useState, type ReactNode } from 'react'
import { DESKTOP_COPY } from '../ui/copy-catalog.js'
import type { SettingsController } from './settings-controller.js'

/** 移动端页面（合并收口为简洁即将支持说明，保留开关骨架只读）。 */
export function MobilePage({ onBack, settings }: { readonly onBack?: () => void; readonly settings?: SettingsController }): ReactNode {
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((snapshot) => {
      setReadKind(snapshot.read.kind === 'read' ? 'read' : 'unavailable')
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])
  return <section className="mobile-page" aria-label="移动端">
    <header className="mobile-header">
      <div>
        <h1>移动端（{DESKTOP_COPY.common.comingSoon}）</h1>
        <p className="page-note">{DESKTOP_COPY.settings.mobileSoonNote}</p>
      </div>
      {onBack !== undefined
        ? <button type="button" className="text-button" aria-label={DESKTOP_COPY.common.backHome} onClick={onBack}>{DESKTOP_COPY.common.backHome}</button>
        : null}
    </header>
    <section className="mobile-card" aria-label="手机端扫码连接">
      <h2>手机端同步</h2>
      <p className="page-note" role="status">{DESKTOP_COPY.settings.mobileSoonNote}{readKind === 'pending' ? '（正在加载本机配置…）' : ''}</p>
    </section>
    <section className="mobile-card" aria-label="远程审批与提醒">
      <h2>远程控制（{DESKTOP_COPY.common.comingSoon}）</h2>
      <div className="mobile-switch-row">
        <div>
          <strong>允许手机远程发起和审批任务</strong>
          <small>在手机上查看进度并确认重要操作。</small>
        </div>
        <button type="button" className="switch-pill" role="switch" aria-checked={false} disabled aria-label="允许移动端控制此设备" />
      </div>
      <div className="mobile-switch-row">
        <div>
          <strong>任务期间保持电脑不休眠</strong>
          <small>避免电脑锁屏后打断正在跑的远程任务。</small>
        </div>
        <button type="button" className="switch-pill" role="switch" aria-checked={false} disabled aria-label="保持此设备唤醒" />
      </div>
    </section>
  </section>
}
