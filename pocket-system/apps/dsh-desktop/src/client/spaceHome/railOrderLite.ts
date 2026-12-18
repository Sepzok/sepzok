/**
 * Minimal rail-order helpers aligned with dsh-session-view/src/shared/rail-order.mjs
 * (g/c/m keys, layer ids, applyRailOrder). Keep in sync when that file changes.
 */

export type RailItemKind = 'g' | 'c' | 'm'

export type RailSibling = {
  key: string
  kind: RailItemKind
  id: string
  title: string
  sequence?: number
  pinned?: boolean
}

export function railItemKey(kind: RailItemKind, id: string): string {
  const raw = String(id || '').trim()
  if (!raw) return ''
  return `${kind}:${raw}`
}

export function parseRailItemKey(
  key: string,
): { kind: RailItemKind; id: string } | null {
  const m = /^(g|c|m):(.+)$/.exec(String(key || '').trim())
  if (!m) return null
  return { kind: m[1] as RailItemKind, id: m[2] }
}

export function railLayerId(
  parentKind: 'space' | 'group' | 'menu' = 'space',
  parentId: string | null = null,
): string {
  if (parentKind === 'group' && parentId) return `group:${parentId}`
  if (parentKind === 'menu' && parentId) return `menu:${parentId}`
  return 'children'
}

function sortSiblings(rows: RailSibling[], locale: string): RailSibling[] {
  const list = [...rows]
  const anySeq = list.some((row) => Number.isFinite(Number(row?.sequence)))
  return list.sort((a, b) => {
    if (anySeq) {
      const av = Number.isFinite(Number(a?.sequence))
        ? Number(a.sequence)
        : Number.MAX_SAFE_INTEGER
      const bv = Number.isFinite(Number(b?.sequence))
        ? Number(b.sequence)
        : Number.MAX_SAFE_INTEGER
      if (av !== bv) return av - bv
    }
    return (
      String(a.title || '').localeCompare(String(b.title || ''), locale) ||
      a.key.localeCompare(b.key)
    )
  })
}

export function orderSiblingsDefault(
  siblings: RailSibling[],
  opts: { locale?: string; layerId?: string } = {},
): RailSibling[] {
  const locale = opts.locale || 'zh'
  const layerId = opts.layerId || 'children'
  const list = Array.isArray(siblings) ? [...siblings] : []
  if (layerId !== 'children') return sortSiblings(list, locale)
  const groups = list.filter((s) => s.kind === 'g' || s.kind === 'c')
  const menus = list.filter((s) => s.kind === 'm')
  const pinned = sortSiblings(
    groups.filter((s) => s.pinned === true),
    locale,
  )
  const unpinned = sortSiblings(
    groups.filter((s) => s.pinned !== true),
    locale,
  )
  return [...pinned, ...unpinned, ...sortSiblings(menus, locale)]
}

export function applyRailOrder(
  siblings: RailSibling[],
  savedKeys: string[] | null | undefined,
  opts: { locale?: string; layerId?: string } = {},
): RailSibling[] {
  const list = Array.isArray(siblings) ? siblings.filter((s) => s && s.key) : []
  if (!Array.isArray(savedKeys) || savedKeys.length === 0) {
    return orderSiblingsDefault(list, opts)
  }
  const byKey = new Map(list.map((s) => [s.key, s]))
  const ordered: RailSibling[] = []
  const seen = new Set<string>()
  for (const raw of savedKeys) {
    const key = String(raw || '').trim()
    if (!key || seen.has(key)) continue
    const hit = byKey.get(key)
    if (!hit) continue
    ordered.push(hit)
    seen.add(key)
  }
  const locale = opts.locale || 'zh'
  const rest = list
    .filter((s) => !seen.has(s.key))
    .sort(
      (a, b) =>
        String(a.title || '').localeCompare(String(b.title || ''), locale) ||
        a.key.localeCompare(b.key),
    )
  return [...ordered, ...rest]
}

export function itemAllowedInLayer(layerId: string, itemKey: string): boolean {
  const parsed = parseRailItemKey(itemKey)
  if (!parsed) return false
  const layer = String(layerId || '').trim()
  if (layer === 'children') return true
  if (layer.startsWith('group:')) return parsed.kind === 'g' || parsed.kind === 'c'
  if (layer.startsWith('menu:')) return parsed.kind === 'm'
  return false
}
