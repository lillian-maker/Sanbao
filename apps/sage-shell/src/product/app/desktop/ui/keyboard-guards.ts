/** E2E-13 + Wave 1: editable-target and unified IME composition guards. */

export interface ComposingKeyEventLike {
  readonly isComposing?: boolean
  readonly key?: string
  readonly keyCode?: number
  readonly nativeEvent?: {
    readonly isComposing?: boolean
    readonly keyCode?: number
  }
}

export function isImeComposing(event: ComposingKeyEventLike): boolean {
  return event.isComposing === true
    || event.nativeEvent?.isComposing === true
    || event.keyCode === 229
    || event.nativeEvent?.keyCode === 229
    || event.key === 'Process'
}

export function isEditableKeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

export function shouldIgnoreRowShortcut(event: {
  readonly target: EventTarget | null
  readonly metaKey: boolean
  readonly ctrlKey: boolean
  readonly altKey: boolean
  readonly isComposing?: boolean
  readonly key?: string
  readonly keyCode?: number
  readonly nativeEvent?: { readonly isComposing?: boolean; readonly keyCode?: number }
}): boolean {
  if (isEditableKeyTarget(event.target)) return true
  if (event.metaKey || event.ctrlKey || event.altKey) return true
  if (isImeComposing(event)) return true
  return false
}
