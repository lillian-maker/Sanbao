/**
 * S01 + S04 satellite wiring for main/index.ts (keeps main/index.ts under the 1680-line census cap).
 */
import { app, dialog, session, type BrowserWindow } from 'electron'
import type { FramePolicy } from './shell/frame-policy.js'
import { resolveLoginShellPath } from './shell/login-shell-env.js'
import { resolveHostRuntime, type HostRuntime } from './runtime/runtime.js'
import { activateSafeModeFallback, canOfferSafeMode, recordBootAttempt, recordBootHealthy } from './shell/safe-mode.js'
import { resolveSystemProxyEnv } from './shell/system-proxy.js'
import { loadTrustedUrl } from './shell/window.js'
import { attachMainWindowRecovery } from './shell/window-recovery.js'
import type { ActiveProfile, SagePaths } from '../profile/paths.js'

export async function prepareResilientHostRuntime(input: {
  readonly execPath: string
  readonly paths: SagePaths
  readonly activeProfile: ActiveProfile
  readonly env: Readonly<Record<string, string | undefined>>
}): Promise<HostRuntime> {
  const [loginPath, proxyEnv] = await Promise.all([
    resolveLoginShellPath({ env: input.env }),
    resolveSystemProxyEnv({
      env: input.env,
      resolveProxy: (url) => session.defaultSession.resolveProxy(url),
    }),
  ])
  if (loginPath.source === 'inherited') {
    process.stdout.write('sage shell: login-shell PATH inherited\n')
  }
  return resolveHostRuntime({
    execPath: input.execPath,
    paths: input.paths,
    activeProfile: input.activeProfile,
    env: input.env,
    loginShellPath: loginPath.path,
    proxyEnv,
  })
}

export function bindMainWindowResilience(input: {
  readonly window: BrowserWindow
  readonly framePolicy: FramePolicy
  readonly url: string
  readonly paths: SagePaths
}): void {
  recordBootHealthy(input.paths)
  attachMainWindowRecovery({
    contents: input.window.webContents,
    reloadTrusted: () => loadTrustedUrl(input.window, input.framePolicy, input.url),
    writeLog: (line) => { process.stderr.write(line) },
    onExhausted: ({ lastReason }) => {
      void dialog.showMessageBox({
        type: 'error',
        title: 'Sage 页面恢复未成功',
        message: '窗口连续三次自动恢复未完成。',
        detail: `可以重启应用后再试（${lastReason}）。你的本地任务与记忆数据未受影响。`,
        buttons: ['立即重启', '退出'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      }).then(({ response }) => {
        if (response === 0) app.relaunch()
        app.exit(1)
      })
    },
  })
}

export { activateSafeModeFallback, canOfferSafeMode, recordBootAttempt }
