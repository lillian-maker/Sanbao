/**
 * Source placeholder for the desktop bundle, kept resolvable for source-mode imports
 * (vitest, `vi.mock`) in trees where the renderer was never built. The built module is
 * written only by `scripts/build-renderer.mjs`; the empty string surfaces the named
 * "Sage desktop build is missing" error at desktop-document instead of a module crash.
 */
export const SAGE_DESKTOP_BUNDLE = ''
export const SAGE_EXPERT_AVATARS = Object.freeze({})
export const SAGE_FONT_FILES = Object.freeze({})
