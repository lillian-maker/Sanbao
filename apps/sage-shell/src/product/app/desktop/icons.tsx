import type { ReactNode } from 'react'

// Sage 2.0 UI Kit (2026-10-22 icons.svg): 32 unified 24x24 symbols with 1.6px stroke, plus
// existing aliases (arrow, chevron, bolt, file, panel) so every desktop caller keeps compiling.
const paths = {
  compose: <path d="M13 4H4v16h16v-9M11 13l1-4L20 1l3 3-8 8-4 1z" />,
  puzzle: <path d="M8 3H3v6h2a2 2 0 1 1 0 4H3v8h6v-2a2 2 0 1 1 4 0v2h8v-8h-2a2 2 0 1 1 0-4h2V3h-8V2a2.5 2.5 0 1 0-5 0v1z" />,
  right: <path d="m9 5 7 7-7 7" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  theme: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 3v18M4 8h8M3 12h9M4 16h8" />,
  help: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 4v.1" />,
  logout: <path d="M10 3H4v18h6m6-14 5 5-5 5M9 12h12" />,
  check: <path d="m5 12 4 4L19 6" />,
  user: <path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2" />,
  plus: <path d="M12 4v16M4 12h16" />,
  search: <path d="M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0" />,
  code: <path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18" />,
  globe: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18" />,
  folder: <path d="M3 6h7l2 2h9v12H3ZM3 6V4h7l2 2" />,
  down: <path d="m8 10 4 4 4-4" />,
  expert: <path d="M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21v-2a7 7 0 0 1 10-6.3M18 13l1.3 3.7L23 18l-3.7 1.3L18 23l-1.3-3.7L13 18l3.7-1.3z" />,
  book: <path d="M12 5C8 2 4 3 2 4v16c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-6-2-10 1v16" />,
  clock: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-9-6v7l4 2" />,
  grid: <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z" />,
  monitor: <path d="M3 3h18v14H3zm9 14v4m-4 0h8" />,
  info: <path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-9-1v6m0-10v1" />,
  chat: <path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5 3V7a3 3 0 0 1 2-3zM8 9h8m-8 4h5" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  send: <path d="M21 3 3 10l7 3 3 8 8-18M10 13 21 3" />,
  arrow: <path d="M12 20V4m-6 6 6-6 6 6" />,
  attachment: <path d="m8 12 7-7a4 4 0 0 1 6 6L11 21a6 6 0 0 1-8-8L13 3m-7 12 10-10a2 2 0 0 1 3 3L9 18" />,
  copy: <path d="M9 8V3h12v13h-5M3 8h13v13H3z" />,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4" />,
  back: <path d="M20 12H4m7-7-7 7 7 7" />,
  more: <path d="M4 12h.1M12 12h.1M20 12h.1" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  'chevron-up': <path d="m6 15 6-6 6 6" />,
  eye: <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12m13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0" />,
  refresh: <path d="M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 13-3l2 3M4 16l2 3a8 8 0 0 0 13-3" />,
  file: <><path d="M5 2h9l5 5v15H5Zm9 0v6h5" /><path d="M8 13h8m-8 4h6" /></>,
  panel: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7Z" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m10 2-1 3-3 1-3 1 1 4-1 4 3 2 3 1 1 4h4l1-4 3-1 3-2-1-4 1-4-3-1-3-1-1-3Z" /></>,
  // Frame 61 / Frame 20: sidebar rows each need their own glyph; a shared icon made 收件, 协作,
  // 站点, 运行模式 and 用量 indistinguishable in the 52px icon rail.
  bell: <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />,
  team: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
  site: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.1M10 6.5h.1" /></>,
  activity: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  chart: <path d="M3 21h18M7 21V10M12 21V4M17 21v-7" />,
  progress: <><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4V8Z" /></>,
} satisfies Record<string, ReactNode>

export type DesktopIconName = keyof typeof paths

export function Icon({ name, size = 18 }: { readonly name: DesktopIconName; readonly size?: number }): ReactNode {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {paths[name]}
  </svg>
}

/**
 * Sage 2.0 Brand Logo (curved S + four-point star + Sage wordmark).
 * Consumes semantic tokens (`var(--sage-highlight)` for the wordmark, `var(--sage-brand-action)`,
 * `var(--sage-brand)` and `var(--sage-brand-border)` for the ribbon), so light and dark themes
 * switch automatically without external image requests.
 */
export function SageBrandLogo({ width = 112, height = 49 }: { readonly width?: number; readonly height?: number }): ReactNode {
  return <svg className="sage-brand-logo" viewBox="0 6 384 168" width={width} height={height} fill="none" aria-hidden="true" focusable="false">
    <g transform="translate(2 10) scale(.771 .72)">
      <path className="sage-ribbon-body" fill="currentColor" d="M101 27C72 32 38 49 18 72C3 89 3 108 20 121C35 133 58 141 79 147C54 157 28 164 12 176C-7 189-3 209 16 217C39 227 85 213 117 194C142 179 151 160 139 143C128 126 104 112 63 95C85 85 111 76 125 61C143 42 132 22 101 27Z" />
      <path className="sage-ribbon-upper" fill="currentColor" d="M101 27C87 29 76 33 65 39C43 52 34 69 43 82C47 88 54 92 63 95C85 85 111 76 125 61C143 42 132 22 101 27Z" />
      <path className="sage-ribbon-fold" fill="currentColor" d="M63 95C84 103 107 112 117 120C124 133 106 145 79 147C85 136 57 109 63 95Z" />
      <path className="sage-ribbon-lower" fill="currentColor" d="M79 147C105 153 120 165 112 183C104 201 76 212 45 219C33 222 23 220 16 217C-3 209-7 189 12 176C28 164 54 157 79 147Z" />
      <path className="sage-ribbon-star" fill="currentColor" d="M144 0C148 15 150 18 165 22C150 26 148 29 144 44C140 29 138 26 123 22C138 18 140 15 144 0Z" />
    </g>
    <g className="sage-wordmark-path" fill="currentColor" transform="translate(74.555 36.661) scale(.5431 .5498)">
      <path d="M237 52C226 39 212 34 194 34C168 34 151 47 151 67C151 86 165 95 188 101L205 106C216 109 220 112 220 120C220 128 212 133 198 133C181 133 169 126 159 116L145 132C158 147 176 154 198 154C226 154 244 141 244 120C244 100 231 91 207 85L190 80C177 77 173 74 173 68C173 60 181 55 194 55C206 55 217 60 225 69L237 52Z" />
      <path fillRule="evenodd" d="M329 70H350V154H329V144C321 152 311 156 298 156C273 156 255 137 255 112C255 87 273 68 298 68C311 68 322 73 329 81V70ZM329 112C329 98 318 88 303 88C288 88 278 98 278 112C278 126 288 136 303 136C318 136 329 126 329 112Z" />
      <path fillRule="evenodd" d="M435 70H456V151C456 181 438 199 408 199C388 199 372 191 363 177L379 163C386 173 395 179 408 179C426 179 435 170 435 153V144C427 152 417 156 405 156C380 156 362 137 362 112C362 87 380 68 405 68C418 68 428 73 435 81V70ZM435 112C435 98 424 88 409 88C394 88 385 98 385 112C385 126 394 136 409 136C424 136 435 126 435 112Z" />
      <path fillRule="evenodd" d="M565 117H492C494 130 504 137 519 137C531 137 540 132 548 123L564 136C553 150 538 156 518 156C490 156 470 138 470 112C470 87 490 68 516 68C544 68 565 89 565 112V117ZM492 100H543C540 89 531 84 517 84C504 84 496 90 492 100Z" />
    </g>
  </svg>
}

/**
 * Sage 2.0 Brand Mark (standalone ribbon S + four-point star, used on Task Home and About dialog).
 * Also exported as `TreeStamp` so existing home-heading structure and tests remain compatible.
 */
export function SageBrandMark({ width = 56, height = 72, className = 'tree-stamp' }: { readonly width?: number; readonly height?: number; readonly className?: string }): ReactNode {
  return <div className={className} aria-hidden="true"><svg viewBox="0 6 130 168" width={width} height={height} fill="none" focusable="false">
    <g transform="translate(2 10) scale(.771 .72)">
      <path className="sage-ribbon-body" fill="currentColor" d="M101 27C72 32 38 49 18 72C3 89 3 108 20 121C35 133 58 141 79 147C54 157 28 164 12 176C-7 189-3 209 16 217C39 227 85 213 117 194C142 179 151 160 139 143C128 126 104 112 63 95C85 85 111 76 125 61C143 42 132 22 101 27Z" />
      <path className="sage-ribbon-upper" fill="currentColor" d="M101 27C87 29 76 33 65 39C43 52 34 69 43 82C47 88 54 92 63 95C85 85 111 76 125 61C143 42 132 22 101 27Z" />
      <path className="sage-ribbon-fold" fill="currentColor" d="M63 95C84 103 107 112 117 120C124 133 106 145 79 147C85 136 57 109 63 95Z" />
      <path className="sage-ribbon-lower" fill="currentColor" d="M79 147C105 153 120 165 112 183C104 201 76 212 45 219C33 222 23 220 16 217C-3 209-7 189 12 176C28 164 54 157 79 147Z" />
      <path className="sage-ribbon-star" fill="currentColor" d="M144 0C148 15 150 18 165 22C150 26 148 29 144 44C140 29 138 26 123 22C138 18 140 15 144 0Z" />
    </g>
  </svg></div>
}

export const TreeStamp = SageBrandMark
