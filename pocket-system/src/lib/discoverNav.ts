/** Discover menu vs nested list panes (history extras + system back). */

export const DISCOVER_PANES = ['menu', 'builtin', 'nearby'] as const

export type DiscoverPane = (typeof DISCOVER_PANES)[number]

export function isDiscoverPane(value: unknown): value is DiscoverPane {
  return (
    typeof value === 'string' &&
    (DISCOVER_PANES as readonly string[]).includes(value)
  )
}

export function discoverPaneFromHistory(
  state: { view?: string; discoverPane?: unknown } | null | undefined,
): DiscoverPane {
  if (state?.view === 'discover' && isDiscoverPane(state.discoverPane)) {
    return state.discoverPane
  }
  return 'menu'
}

export function discoverOfficialIdFromHistory(
  state: { view?: string; discoverOfficialId?: unknown } | null | undefined,
): string | null {
  if (state?.view !== 'discover') return null
  const id =
    typeof state.discoverOfficialId === 'string'
      ? state.discoverOfficialId.trim()
      : ''
  return id || null
}
