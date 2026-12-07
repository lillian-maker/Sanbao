/**
 * BC-21: Centralized bilingual dictionary resolver & React context (`zh` / `en`).
 * Compatible with single-bundle `esbuild` output while exposing `loadDesktopCopyPack` for parity tests.
 */
import { createContext, createElement, useContext, type ReactNode } from 'react'

import { DESKTOP_COPY } from './copy-catalog.js'
import { DESKTOP_COPY_EN, type DesktopCopyCatalog } from './copy-catalog-en.js'

export type DesktopLocale = 'zh' | 'en'

const zhCatalog: DesktopCopyCatalog = DESKTOP_COPY
const packCache = new Map<DesktopLocale, DesktopCopyCatalog>([
  ['zh', zhCatalog],
  ['en', DESKTOP_COPY_EN],
])

export function resolveDesktopLocale(raw?: string | null): DesktopLocale {
  return raw === 'en' ? 'en' : 'zh'
}

export function getDesktopCopy(locale: DesktopLocale): DesktopCopyCatalog {
  return locale === 'en' ? DESKTOP_COPY_EN : zhCatalog
}

export async function loadDesktopCopyPack(locale: DesktopLocale): Promise<DesktopCopyCatalog> {
  const cached = packCache.get(locale)
  if (cached !== undefined) return cached
  const resolved = getDesktopCopy(locale)
  packCache.set(locale, resolved)
  return resolved
}

const DesktopLocaleContext = createContext<DesktopLocale>('zh')

export function DesktopLocaleProvider({
  locale,
  children,
}: {
  readonly locale: DesktopLocale
  readonly children: ReactNode
}): ReactNode {
  return createElement(DesktopLocaleContext.Provider, { value: resolveDesktopLocale(locale) }, children)
}

export function useDesktopLocale(): DesktopLocale {
  return useContext(DesktopLocaleContext)
}

export function useDesktopCopy(): DesktopCopyCatalog {
  return getDesktopCopy(useDesktopLocale())
}
