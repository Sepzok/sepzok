/**
 * Direction scope for idea generation: any-depth picks.
 * Ancestors widen the L4 menu; L4 picks are fixed anchors inside that menu.
 */

import {
  directionNodesForLabel,
  getDirectionNode,
  listDirectionNodes,
  sampleDirectionNodes,
  type DirectionNode,
  type DirectionTree,
} from './directionTaxonomy/index.ts'

export { directionNodesForLabel } from './directionTaxonomy/index.ts'

/** Keep in sync with IDEA_LLM_MENU_COUNT in brainstormKeywords.ts */
export const IDEA_DIRECTION_MENU_COUNT = 24

export type IdeaDirectionScope = {
  ids: string[]
}

export function emptyIdeaDirectionScope(): IdeaDirectionScope {
  return { ids: [] }
}

export function toggleIdeaDirectionScopeId(
  current: IdeaDirectionScope,
  id: string,
): IdeaDirectionScope {
  const key = id.trim()
  if (!key) return current
  if (current.ids.includes(key)) {
    return { ids: current.ids.filter((row) => row !== key) }
  }
  return { ids: [...current.ids, key] }
}

export function ideaDirectionScopeHas(
  current: IdeaDirectionScope,
  id: string,
): boolean {
  return current.ids.includes(id.trim())
}

/** True when a selected id sits strictly under nodeId. The node itself does not count. */
export function ideaScopeHasDescendant(
  scope: IdeaDirectionScope,
  nodeId: string,
): boolean {
  const target = nodeId.trim()
  if (!target) return false
  for (const id of scope.ids) {
    if (id === target) continue
    const seen = new Set<string>()
    let parentId = getDirectionNode(id)?.parentId ?? null
    while (parentId && !seen.has(parentId)) {
      if (parentId === target) return true
      seen.add(parentId)
      parentId = getDirectionNode(parentId)?.parentId ?? null
    }
  }
  return false
}

/** All L4 descendants under a node (node itself if already L4). */
export function collectL4Under(nodeId: string): DirectionNode[] {
  const root = getDirectionNode(nodeId)
  if (!root) return []
  if (root.depth >= 4) return [root]
  const out: DirectionNode[] = []
  const stack = [root.id]
  const seen = new Set<string>()
  while (stack.length) {
    const id = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    const kids = listDirectionNodes({ parentId: id, limit: 200 }).nodes
    for (const kid of kids) {
      if (kid.depth >= 4) out.push(kid)
      else stack.push(kid.id)
    }
  }
  return out
}

function labelOf(node: DirectionNode, locale: 'zh-CN' | 'en'): string {
  return (locale === 'en' ? node.labelEn : node.labelZh).trim()
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace<T>(rows: T[], rand: () => number): void {
  for (let i = rows.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1))
    const tmp = rows[i]!
    rows[i] = rows[j]!
    rows[j] = tmp
  }
}

export type ResolvedIdeaDirectionMenu = {
  /** Candidate L4 labels for the model (≤ IDEA_DIRECTION_MENU_COUNT when pool is large). */
  menu: string[]
  trees: DirectionTree[]
  /** User-fixed L4 labels (must be subset of menu when present). */
  anchors: string[]
  /** True when the user picked nothing — menu is a system sample. */
  systemMenu: boolean
}

/**
 * Build the generation menu from any-depth scope picks.
 * - no picks → system samples L4 across the catalog
 * - only ancestors → sample L4 under those scopes (union)
 * - only L4 → menu is those leaves (fixed anchors); pad from siblings if < 4
 * - mixed → union of descendant L4 + fixed L4; fixed always kept in menu
 */
export function resolveIdeaDirectionMenu(opts: {
  scopeIds: readonly string[]
  locale: 'zh-CN' | 'en'
  salt?: number
  count?: number
}): ResolvedIdeaDirectionMenu {
  const count = opts.count ?? IDEA_DIRECTION_MENU_COUNT
  const locale = opts.locale
  const nodes = opts.scopeIds
    .map((id) => getDirectionNode(id))
    .filter((n): n is DirectionNode => Boolean(n))
  const scopes = nodes.filter((n) => n.depth < 4)
  const fixed = nodes.filter((n) => n.depth >= 4)
  const anchors = fixed.map((n) => labelOf(n, locale)).filter(Boolean)

  if (!scopes.length && !fixed.length) {
    const sampled = sampleDirectionNodes({
      locale,
      treeBias: 'either',
      count,
      minDepth: 4,
      maxDepth: 4,
      salt: opts.salt ?? Date.now(),
    })
    return {
      menu: sampled.map((n) => labelOf(n, locale)).filter(Boolean),
      trees: sampled.map((n) => n.tree),
      anchors: [],
      systemMenu: true,
    }
  }

  const byId = new Map<string, DirectionNode>()
  for (const scope of scopes) {
    for (const leaf of collectL4Under(scope.id)) byId.set(leaf.id, leaf)
  }
  for (const leaf of fixed) byId.set(leaf.id, leaf)

  let pool = [...byId.values()]
  if (!pool.length) {
    const sampled = sampleDirectionNodes({
      locale,
      treeBias: 'either',
      count,
      minDepth: 4,
      maxDepth: 4,
      salt: opts.salt ?? Date.now(),
    })
    return {
      menu: sampled.map((n) => labelOf(n, locale)).filter(Boolean),
      trees: sampled.map((n) => n.tree),
      anchors,
      systemMenu: true,
    }
  }

  // Few fixed leaves only: pad menu from siblings under the same L3 so the
  // model still has a short candidate list (≥4 when the catalog allows).
  if (!scopes.length && fixed.length && pool.length < 4) {
    for (const leaf of fixed) {
      if (!leaf.parentId) continue
      for (const sib of collectL4Under(leaf.parentId)) byId.set(sib.id, sib)
    }
    pool = [...byId.values()]
  }

  const rand = mulberry32((opts.salt ?? Date.now()) >>> 0)
  const fixedIds = new Set(fixed.map((n) => n.id))
  const must = pool.filter((n) => fixedIds.has(n.id))
  const rest = pool.filter((n) => !fixedIds.has(n.id))
  shuffleInPlace(rest, rand)

  const picked: DirectionNode[] = [...must]
  const seen = new Set(must.map((n) => n.id))
  for (const leaf of rest) {
    if (picked.length >= count) break
    if (seen.has(leaf.id)) continue
    seen.add(leaf.id)
    picked.push(leaf)
  }

  return {
    menu: picked.map((n) => labelOf(n, locale)).filter(Boolean),
    trees: picked.map((n) => n.tree),
    anchors,
    systemMenu: false,
  }
}

export function ideaDirectionScopeLabels(
  scopeIds: readonly string[],
  locale: 'zh-CN' | 'en',
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of scopeIds) {
    const node = getDirectionNode(id)
    if (!node) continue
    const label = labelOf(node, locale)
    const key = label.toLowerCase()
    if (!label || seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}

/**
 * Full hierarchy path for a node, skipping L0 (应用/游戏).
 * Example: 模拟生活/家园/园艺/修剪
 */
export function directionPathLabel(
  node: DirectionNode,
  locale: 'zh-CN' | 'en',
): string {
  const parts: string[] = []
  let cur: DirectionNode | undefined = node
  while (cur) {
    if (cur.depth >= 1) parts.push(labelOf(cur, locale))
    cur = cur.parentId ? getDirectionNode(cur.parentId) : undefined
  }
  parts.reverse()
  return parts.filter(Boolean).join('/')
}

export function ideaDirectionScopePaths(
  scopeIds: readonly string[],
  locale: 'zh-CN' | 'en',
): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of scopeIds) {
    const node = getDirectionNode(id)
    if (!node) continue
    const path = directionPathLabel(node, locale)
    if (!path || seen.has(path)) continue
    seen.add(path)
    out.push(path)
  }
  return out
}

/**
 * Resolve mix tokens (or bare labels) to hierarchy paths.
 * Prefers L4 matches; when several match, prefer a node under preferAncestorIds.
 */
export function ideaMixPathLines(opts: {
  mix: string
  locale: 'zh-CN' | 'en'
  preferAncestorIds?: readonly string[]
}): string[] {
  const bits = opts.mix
    .split(/[+＋·•|/／、,，]/)
    .map((row) => row.trim())
    .filter(Boolean)
  const prefer = new Set(opts.preferAncestorIds ?? [])
  const out: string[] = []
  const seen = new Set<string>()
  for (const bit of bits) {
    const matches = directionNodesForLabel(bit)
    if (!matches.length) {
      if (!seen.has(bit)) {
        seen.add(bit)
        out.push(bit)
      }
      continue
    }
    const l4 = matches.filter((n) => n.depth >= 4)
    const pool = l4.length ? l4 : matches
    let picked = pool[0]!
    if (prefer.size && pool.length > 1) {
      const under = pool.find((n) => {
        let cur: DirectionNode | undefined = n
        while (cur) {
          if (prefer.has(cur.id)) return true
          cur = cur.parentId ? getDirectionNode(cur.parentId) : undefined
        }
        return false
      })
      if (under) picked = under
    }
    const path = directionPathLabel(picked, opts.locale)
    if (!path || seen.has(path)) continue
    seen.add(path)
    out.push(path)
  }
  return out
}
