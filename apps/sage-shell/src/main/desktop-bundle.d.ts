/**
 * Hand-written type contract for the generated module. `scripts/build-renderer.mjs` is the
 * only writer of `lib/main/desktop-bundle.js`; this is a `.d.ts` rather than a `.ts`
 * placeholder so `tsc` never emits that path — a forced build used to clobber the real
 * bundle with an empty-string module and fail readers inside the window (desktop-send flake).
 */
export declare const SAGE_DESKTOP_BUNDLE: string
export declare const SAGE_EXPERT_AVATARS: Readonly<Record<string, string>>
export declare const SAGE_FONT_FILES: Readonly<Record<string, string>>
