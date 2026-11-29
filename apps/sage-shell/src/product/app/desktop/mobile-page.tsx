import { useEffect, useState, type ReactNode } from 'react'
import type { SettingsController } from './settings/settings-controller.js'

/** Qoder 0.4.4 观测结构：移动端页面本体（assets/qoder-reference/screenshots/base-20261013/settings-mobile-mint-light-1270x919.png）。
 *  同时服务首页右上「下载移动端」入口与设置侧栏「移动端」子页（单一实现家）。
 *  严格遵守 zero-fabrication：不伪造二维码、外部下载链接或配对状态；开关保持禁用并带具名未接通说明。 */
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
  const remoteNote = settings === undefined
    ? '尚未接通：本机未采集远程控制开关的保存与设备授权。'
    : readKind === 'read'
      ? '本机设置已读取；尚未接通远程控制开关的保存与设备授权。'
      : '本机设置读取不可用；尚未接通远程控制开关的保存与设备授权。'
  return <section className="mobile-page" aria-label="移动端">
    <header className="mobile-header">
      <div>
        <h1>移动端</h1>
        <p className="page-note">随时用手机查看 Agent 进度、处理关键审批并追加指令，任务完成后直接预览并验收成果。</p>
      </div>
      {onBack !== undefined
        ? <button type="button" className="text-button" aria-label="返回任务输入" onClick={onBack}>返回任务输入</button>
        : null}
    </header>
    <section className="mobile-card" aria-label="下载移动端">
      <h2>下载移动端</h2>
      <p className="page-note" role="status">移动端入口尚未接通。暂时不能打开下载页面或生成扫码配对信息。</p>
    </section>
    <section className="mobile-card" aria-label="启用远程控制">
      <h2>启用远程控制 · 尚未接通</h2>
      <p className="page-note">{remoteNote}</p>
      <div className="mobile-switch-row">
        <div>
          <strong>允许移动端控制此设备</strong>
          <small>通过手机在此设备上创建和控制远程任务。</small>
        </div>
        <button type="button" className="switch-pill" role="switch" aria-checked={false} disabled aria-label="允许移动端控制此设备" />
      </div>
      <div className="mobile-switch-row">
        <div>
          <strong>保持此设备唤醒</strong>
          <small>运行期间阻止系统休眠，避免中断远程任务。</small>
        </div>
        <button type="button" className="switch-pill" role="switch" aria-checked={false} disabled aria-label="保持此设备唤醒" />
      </div>
    </section>
  </section>
}
