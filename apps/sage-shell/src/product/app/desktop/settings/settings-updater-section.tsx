import { useState, type ReactNode } from 'react'

import type { DesktopAppUpdaterStatus } from '../client/client-readout-parsers.js'
import { runDesktopUpdaterAction } from '../session/governance.js'
import { useDesktopLocale } from '../ui/i18n.js'

function describeUpdaterStatus(updater: DesktopAppUpdaterStatus | undefined, locale: 'zh' | 'en'): {
  readonly headline: string
  readonly detail: string
} {
  if (updater === undefined) {
    return locale === 'en'
      ? { headline: 'Desktop auto-updates', detail: 'Update status is available once the local runtime finishes connecting.' }
      : { headline: '应用内自动更新', detail: '连接本机服务后即可查看自动更新状态。' }
  }
  switch (updater.state) {
    case 'disabled-unnotarized':
      return locale === 'en'
        ? { headline: 'Manual package upgrades only', detail: 'Automatic in-app updates are enabled only on notarized release builds.' }
        : { headline: '仅公证正式版支持在线更新', detail: '当前为开发或内测未公证构建，暂不检查更新，请通过新版安装包覆盖升级。' }
    case 'unsupported':
      return locale === 'en'
        ? { headline: 'Platform not supported', detail: 'In-app Squirrel.Mac updates are supported on macOS only.' }
        : { headline: '当前系统暂不支持', detail: '应用内自动更新仅在 macOS 公证发行版提供。' }
    case 'unconfigured':
      return locale === 'en'
        ? { headline: 'Update feed not configured', detail: 'No verified release feed URL is configured for this build.' }
        : { headline: '尚未配置更新源', detail: '当前构建未绑定静态发布清单地址，暂不检查更新。' }
    case 'checking':
      return locale === 'en'
        ? { headline: 'Checking for updates…', detail: `Current version ${updater.currentVersion}` }
        : { headline: '正在检查更新…', detail: `当前版本 ${updater.currentVersion}` }
    case 'available':
      return locale === 'en'
        ? { headline: `Update available${updater.availableVersion ? `: ${updater.availableVersion}` : ''}`, detail: updater.releaseNotes ?? 'Downloading notarized release package in the background.' }
        : { headline: `发现可用更新${updater.availableVersion ? `：${updater.availableVersion}` : ''}`, detail: updater.releaseNotes ?? '正在后台下载公证更新包。' }
    case 'downloading':
      return locale === 'en'
        ? { headline: 'Downloading update…', detail: updater.availableVersion ?? 'Preparing signed update package.' }
        : { headline: '正在下载更新…', detail: updater.availableVersion ?? '正在获取已签名公证更新包。' }
    case 'downloaded':
      return locale === 'en'
        ? { headline: `Ready to install${updater.availableVersion ? ` (${updater.availableVersion})` : ''}`, detail: updater.releaseNotes ?? 'Restart Sage to complete installation.' }
        : { headline: `更新已就绪${updater.availableVersion ? `（${updater.availableVersion}）` : ''}`, detail: updater.releaseNotes ?? '重启 Sage 后即可完成更新安装。' }
    case 'up-to-date':
      return locale === 'en'
        ? { headline: 'Sage is up to date', detail: `Version ${updater.currentVersion} matches the latest notarized release.` }
        : { headline: '当前已是最新版本', detail: `版本 ${updater.currentVersion} 已为最新公证发行版。` }
    case 'error':
      return locale === 'en'
        ? { headline: 'Update check could not complete', detail: 'Check network connectivity and retry shortly.' }
        : { headline: '检查更新未完成', detail: '请确认网络连接后重试。' }
    case 'idle':
    default:
      return locale === 'en'
        ? { headline: 'Automatic updates ready', detail: `Current version ${updater.currentVersion}. Click Check for Updates to query the release feed.` }
        : { headline: '自动更新已就绪', detail: `当前版本 ${updater.currentVersion}，点击右侧按钮检查公证更新。` }
  }
}

export function SettingsUpdaterSection({
  updater,
}: {
  readonly updater?: DesktopAppUpdaterStatus | undefined
}): ReactNode {
  const locale = useDesktopLocale()
  const [liveStatus, setLiveStatus] = useState<DesktopAppUpdaterStatus | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [actionMessage, setActionMessage] = useState('')

  const effective = liveStatus ?? updater
  const summary = describeUpdaterStatus(effective, locale)
  const checkEligible = effective !== undefined
    && effective.state !== 'disabled-unnotarized'
    && effective.state !== 'unconfigured'
    && effective.state !== 'unsupported'
  const canInstall = effective?.state === 'downloaded'

  const triggerCheck = async (): Promise<void> => {
    if (busy) return
    if (!checkEligible) {
      setActionMessage(summary.detail)
      return
    }
    setBusy(true)
    setActionMessage('')
    const outcome = await runDesktopUpdaterAction({ action: 'check' })
    setBusy(false)
    if (outcome.status !== undefined) setLiveStatus(outcome.status)
    if (outcome.state === 'refused') {
      setActionMessage(locale === 'en' ? 'Unable to check for updates right now.' : '当前构建暂不可检查更新。')
    }
  }

  const triggerInstall = async (): Promise<void> => {
    if (busy || !canInstall) return
    setBusy(true)
    setActionMessage('')
    const outcome = await runDesktopUpdaterAction({ action: 'install' })
    setBusy(false)
    if (outcome.status !== undefined) setLiveStatus(outcome.status)
    if (outcome.state === 'refused') {
      setActionMessage(locale === 'en' ? 'Unable to launch installer right now.' : '更新包尚未完成安装准备。')
    }
  }

  return (
    <section className="settings-observed-group" aria-label="软件更新" data-updater-panel="true">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>{summary.headline}</strong>
          <small>{summary.detail}</small>
        </span>
        <div className="page-tools">
          <button
            type="button"
            className={canInstall ? 'text-button' : 'primary-button'}
            aria-label="检查应用更新"
            disabled={busy}
            onClick={() => { void triggerCheck() }}
          >
            {locale === 'en' ? 'Check for Updates' : '检查更新'}
          </button>
          {canInstall ? (
            <button
              type="button"
              className="primary-button"
              aria-label="重启并安装更新"
              disabled={busy}
              onClick={() => { void triggerInstall() }}
            >
              {locale === 'en' ? 'Restart to Update' : '重启并安装更新'}
            </button>
          ) : null}
        </div>
      </div>
      {actionMessage !== '' ? <p className="page-note" role="status">{actionMessage}</p> : null}
    </section>
  )
}
