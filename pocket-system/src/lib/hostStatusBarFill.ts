import type { AppView } from '../types.ts'
import { isCastDisplayView } from './castBridge.ts'

/** How the transparent status-bar strip should paint under wallpaper. */
export type HostStatusBarFillMode = 'wallpaper' | 'chrome'

/**
 * Home / scene keep the wallpaper strip. Every other host surface paints the
 * opaque sheet (`--host-sheet-bg`). Light-app `--pocket-status-bar-bg`
 * wins on both strips when set, so a dark stage does not keep a white
 * home-indicator pad.
 */
export function hostStatusBarFillMode(view: AppView | string): HostStatusBarFillMode {
  if (view === 'home' || view === 'scene') return 'wallpaper'
  return 'chrome'
}

/**
 * Views rendered as `.page.settings-page`: grouped gray sheet, elevated cards.
 * The shell class and the page share one `--host-sheet-bg` assignment.
 */
export function hostGroupedSheet(view: AppView | string): boolean {
  return view === 'settings' || isCastDisplayView(view)
}
