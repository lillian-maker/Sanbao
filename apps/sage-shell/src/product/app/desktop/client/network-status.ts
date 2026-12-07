/**
 * UX-W3-3 (ADR-0638): Reactive browser/renderer network status hook.
 *
 * Tracks `navigator.onLine` and `online`/`offline` window events so the desktop shell can
 * switch to read-only offline presentation immediately and re-sync automatically on reconnect.
 */
import { useEffect, useState } from 'react'

export interface DesktopNetworkStatus {
  readonly online: boolean
}

function readNavigatorOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') return true
  return navigator.onLine
}

export function useNetworkStatus(onReconnect?: () => void): DesktopNetworkStatus {
  const [online, setOnline] = useState<boolean>(readNavigatorOnline)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOnline = () => {
      setOnline(true)
      onReconnect?.()
    }
    const handleOffline = () => {
      setOnline(false)
    }
    setOnline(readNavigatorOnline())
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [onReconnect])

  return { online }
}
