/**
 * 已装 Sage.app / DSH Desktop app 的资源根解析（0.2.0-rc.2 / LUTE 2.5.0 配套）。
 *
 * 判定规则：
 * 1. 默认优先探测 `/Applications/Sage.app`，回退 `/Applications/DSH Desktop.app`（环境变量 `DSH_APP` 可覆盖）。
 * 2. `Resources/app` 存在且 `Resources/app.asar` 不存在 → no-ASAR 形态；否则回退 ASAR 形态。
 * 3. `appNodeModules`：若 `Resources/sage-profile-template/profile/node_modules` 存在（Sage.app 0.2.0 布局），
 *    优先返回该路径；否则返回 `${appResourcesRoot}/node_modules`。
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_SAGE_APP = '/Applications/Sage.app'
const DEFAULT_DSH_APP = '/Applications/DSH Desktop.app'

/** 已装 app 的默认位置（优先探测 Sage.app，可被 DSH_APP 覆盖）。 */
export const DSH_APP_DIR =
  process.env.DSH_APP ?? (existsSync(DEFAULT_SAGE_APP) ? DEFAULT_SAGE_APP : DEFAULT_DSH_APP)

/** 已装 app 的 Contents/Resources 目录。 */
export function appResourcesDir(appDir = DSH_APP_DIR) {
  return join(appDir, 'Contents', 'Resources')
}

/** 形态探测：'no-asar' | 'asar' | null（app 不存在）。 */
export function appResourcesForm(appDir = DSH_APP_DIR) {
  const res = appResourcesDir(appDir)
  const noAsar = existsSync(join(res, 'app'))
  const asar = existsSync(join(res, 'app.asar')) || existsSync(join(res, 'app.asar.unpacked'))
  if (noAsar && !asar) return 'no-asar'
  if (asar) return 'asar'
  return null
}

/** 资源根（`…/Resources/app` 或 `…/Resources/app.asar.unpacked`）；app 不在返回 null。 */
export function appResourcesRoot(appDir = DSH_APP_DIR) {
  const form = appResourcesForm(appDir)
  if (form === 'no-asar') return join(appResourcesDir(appDir), 'app')
  if (form === 'asar') {
    return join(appResourcesDir(appDir), 'app.asar.unpacked')
  }
  return null
}

/** app 内 node_modules（`@deepseek-ai` 等官方包所在）；Sage.app 优先走 sage-profile-template/profile/node_modules。 */
export function appNodeModules(appDir = DSH_APP_DIR) {
  const root = appResourcesRoot(appDir)
  if (root === null) return null
  const sageProfileNm = join(appResourcesDir(appDir), 'sage-profile-template', 'profile', 'node_modules')
  if (existsSync(sageProfileNm)) return sageProfileNm
  return join(root, 'node_modules')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const appDir = process.argv[2] ?? DSH_APP_DIR
  const form = appResourcesForm(appDir)
  if (form === null) {
    console.log(`form=absent`)
    console.error(`app-resources: ${appDir} 不存在或无 app 布局，拒绝猜测（src/scripts/lib/app-resources.mjs 判定规则）`)
    process.exit(1)
  }
  console.log(`form=${form}`)
  console.log(`root=${appResourcesRoot(appDir)}`)
  console.log(`node_modules=${appNodeModules(appDir)}`)
}
