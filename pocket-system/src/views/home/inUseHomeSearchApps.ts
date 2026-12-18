import type { PocketApp } from '../../types'
import type { AppScreenCell } from '../../lib/library/appScreenPager.ts'

export function homeSearchAppsFromCells(
  visibleCells: readonly AppScreenCell<PocketApp>[],
): PocketApp[] {
  return visibleCells
    .filter(
      (cell): cell is { kind: 'app'; id: string; app: PocketApp } =>
        cell.kind === 'app',
    )
    .map((cell) => cell.app)
}