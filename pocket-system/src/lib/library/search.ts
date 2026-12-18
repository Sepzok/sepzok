/** Local apps-shelf text search (name / description / category). */

import type { AppScreenCell } from './appScreenPager.ts'

export type LibrarySearchableApp = {
  name?: string
  description?: string
  category?: string
}

export function normalizeLibrarySearchQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function appMatchesLibrarySearch(
  app: LibrarySearchableApp,
  query: string,
): boolean {
  const q = normalizeLibrarySearchQuery(query)
  if (!q) return true
  const hay = [app.name, app.description, app.category]
    .map((s) => (s ?? '').toLowerCase())
    .join('\n')
  return q.split(' ').every((token) => hay.includes(token))
}

export function filterAppsByLibrarySearch<T extends LibrarySearchableApp>(
  apps: T[],
  query: string,
): T[] {
  if (!normalizeLibrarySearchQuery(query)) return apps
  return apps.filter((app) => appMatchesLibrarySearch(app, query))
}

export function filterAppScreenCellsBySearch<T extends LibrarySearchableApp>(
  cells: readonly AppScreenCell<T>[],
  query: string,
): Array<AppScreenCell<T>> {
  if (!normalizeLibrarySearchQuery(query)) return [...cells]
  return cells.filter((cell) =>
    cell.kind === 'draft'
      ? appMatchesLibrarySearch({ name: cell.draft.name }, query)
      : appMatchesLibrarySearch(cell.app, query),
  )
}
