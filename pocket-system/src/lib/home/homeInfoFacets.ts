/** Facets the top home info bar can show (swipe when several are active). */
export type HomeInfoFacetId = 'tips' | 'parked' | 'linked' | 'notice'

export function buildHomeInfoFacets(opts: {
  hideTips: boolean
  hasParked: boolean
  hasLinked: boolean
  hasNotice?: boolean
}): HomeInfoFacetId[] {
  const out: HomeInfoFacetId[] = []
  if (opts.hasNotice) out.push('notice')
  if (opts.hasParked) out.push('parked')
  if (opts.hasLinked) out.push('linked')
  if (!opts.hideTips) out.push('tips')
  if (out.length === 0) out.push('tips')
  return out
}

/**
 * Default visible facet: notice → urgent parked (busy/ask) → linked → parked → tips.
 * pageLabel is handled outside as a full-bar override.
 */
export function defaultHomeInfoFacetIndex(
  facets: readonly HomeInfoFacetId[],
  parkedUrgent: boolean,
): number {
  if (facets.length === 0) return 0
  const notice = facets.indexOf('notice')
  if (notice >= 0) return notice
  if (parkedUrgent) {
    const i = facets.indexOf('parked')
    if (i >= 0) return i
  }
  const linked = facets.indexOf('linked')
  if (linked >= 0) return linked
  const parked = facets.indexOf('parked')
  if (parked >= 0) return parked
  const tips = facets.indexOf('tips')
  return tips >= 0 ? tips : 0
}

export function clampHomeInfoFacetIndex(
  index: number,
  facetCount: number,
): number {
  if (facetCount <= 0) return 0
  if (index < 0) return 0
  if (index >= facetCount) return facetCount - 1
  return index
}

/** Swipe past either end continues from the other end. */
export function wrapHomeInfoFacetIndex(index: number, count: number): number {
  if (count <= 1) return 0
  const mod = index % count
  return mod < 0 ? mod + count : mod
}
