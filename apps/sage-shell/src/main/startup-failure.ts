/** L2-A (ADR-0322): the packaged startup-failure surface — one home for the last-resort path.
 *
 *  A boot that fails closed (non-pristine root, rejected paths, profile install drift) must not
 *  leave a blank frame or a dialog the user cannot see: the pre-ready `dialog.showErrorBox` of
 *  the original path could sit behind an empty window while the process waited forever — the
 *  2026-10-13 white-screen report traced to exactly that presentation gap (the refusal itself
 *  was correct). This module therefore: writes the full stack to the launcher's stderr first
 *  (dev/acceptance evidence), waits for `ready` so the alert is frontmost, and exits non-zero
 *  when it is dismissed. Every step is best-effort — the failure path itself never throws.
 *
 *  F-001 residual (2026-11-11 audit): `showErrorBox` is a bare NSAlert with no buttons and no
 *  accessibility surface agent-desktop can snapshot. `dialog.showMessageBox` is a real modal
 *  with named buttons — 「打开数据目录」 reveals the data root so the documented recovery
 *  ("把该目录移到别处") is one click away.
 */

export const STARTUP_FAILURE_TITLE = 'Sage 启动失败'

export interface StartupFailureMessageBox {
  readonly title: string
  readonly message: string
  readonly detail?: string
  readonly buttons: string[]
  readonly defaultId: number
  readonly cancelId: number
}

export interface StartupFailureDeps {
  /** The raw stderr sink the launcher supplied (packaged double-click: usually the void). */
  readonly writeLog: (line: string) => void
  /** Resolves once Electron is ready — after this the alert is frontmost. */
  readonly whenReady: () => Promise<unknown>
  /** Resolves with the index of the pressed button; rejects never (platform without display). */
  readonly showMessageBox: (options: StartupFailureMessageBox) => Promise<{ readonly response: number }>
  /** 「打开数据目录」: reveal the data root in Finder. Optional — omitted in tests/headless. */
  readonly revealDataRoot?: () => void
  readonly exit: (code: number) => void
}

const OPEN_DATA_ROOT = 0
const QUIT = 1

export async function surfaceStartupFailure(error: unknown, deps: StartupFailureDeps): Promise<void> {
  const stack = error instanceof Error ? error.stack ?? error.message : String(error)
  const summary = error instanceof Error ? error.message : String(error)
  try {
    deps.writeLog(`sage shell: ${stack}\n`)
  } catch {
    // The log sink is a convenience; the dialog below is the contract.
  }
  try {
    await deps.whenReady()
  } catch {
    // Even a failed ready must not swallow the error box.
  }
  try {
    const { response } = await deps.showMessageBox({
      title: STARTUP_FAILURE_TITLE,
      message: summary,
      buttons: ['打开数据目录', '退出'],
      defaultId: OPEN_DATA_ROOT,
      cancelId: QUIT,
    })
    if (response === OPEN_DATA_ROOT) deps.revealDataRoot?.()
  } catch {
    // A platform without a display still exits below.
  }
  deps.exit(1)
}
