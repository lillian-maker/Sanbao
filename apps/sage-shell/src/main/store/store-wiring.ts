/** Electron side of the Sage Store client: the bearer token from the vault, `net.fetch` (which
 *  honours the system proxy), and the image picker for Store uploads. */
import { basename } from 'node:path'
import { readFile, stat } from 'node:fs/promises'
import { dialog, net, type BrowserWindow } from 'electron'

import type { TokenVault } from '../authority/token-vault.js'
import type { StoreFilePurpose } from '../../appservice/store-contracts.js'
import { createStoreService, resolveStoreOrigin, type StorePickedFile } from './store-service.js'

async function pickStoreFiles(window: BrowserWindow | null, purpose: StoreFilePurpose): Promise<readonly StorePickedFile[] | null> {
  const options: Electron.OpenDialogOptions = {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }],
  }
  const picked = window === null ? await dialog.showOpenDialog(options) : await dialog.showOpenDialog(window, options)
  if (picked.canceled) return null
  const files: StorePickedFile[] = []
  for (const path of picked.filePaths) {
    const info = await stat(path).catch(() => null)
    if (info === null || !info.isFile()) continue
    files.push({ name: basename(path), size: info.size, read: async () => new Uint8Array(await readFile(path)) })
  }
  return files
}

export function createStoreWiring(input: { readonly vault: TokenVault, readonly window: () => BrowserWindow | null }) {
  const service = createStoreService({
    origin: resolveStoreOrigin(process.env.SAGE_STORE_ORIGIN),
    accessToken: () => input.vault.refreshMaterial()?.accessToken ?? null,
    identity: () => input.vault.identitySession()?.identityHandle ?? null,
    fetch: (url, init) => net.fetch(url, init),
    pickFiles: (purpose) => pickStoreFiles(input.window(), purpose),
  })
  return { storeServiceRead: service.read, storeServiceWrite: service.write }
}
