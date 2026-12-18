/** In-session settings drill-down scroll. Not persisted. */

export type SettingsScrollStore = Map<string, number>

function hasClass(node: { classList?: { contains: (name: string) => boolean } }, name: string): boolean {
  return Boolean(node.classList?.contains(name))
}

function asScroller(node: unknown): HTMLElement | null {
  if (!node || typeof node !== 'object') return null
  const rec = node as { scrollTop?: unknown; querySelector?: unknown }
  if (typeof rec.querySelector !== 'function') return null
  if (typeof rec.scrollTop !== 'number') return null
  return node as HTMLElement
}

/**
 * Root lists scroll on `.settings-page.host-page`; nested pages scroll
 * `.settings-subpage-body`. Prefer the inner body so a deep page does not
 * capture the parent's leftover offset.
 */
export function settingsPageScroller(pageEl: ParentNode | null): HTMLElement | null {
  if (!pageEl || typeof (pageEl as Element).querySelector !== 'function') {
    return null
  }
  const el = pageEl as Element
  if (hasClass(el, 'settings-subpage-body')) return asScroller(el)
  const body = asScroller(el.querySelector('.settings-subpage-body'))
  if (body) return body
  return asScroller(el)
}

export function captureSettingsPageScroll(
  page: string,
  pageEl: ParentNode | null,
  store: SettingsScrollStore,
): void {
  const scroller = settingsPageScroller(pageEl)
  if (!scroller) return
  store.set(page, scroller.scrollTop)
}

export function restoreSettingsPageScroll(
  page: string,
  pageEl: ParentNode | null,
  store: SettingsScrollStore,
): boolean {
  if (!store.has(page)) return false
  const scroller = settingsPageScroller(pageEl)
  if (!scroller) return false
  scroller.scrollTop = store.get(page) as number
  return true
}
