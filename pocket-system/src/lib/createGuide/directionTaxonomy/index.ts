/**
 * Direction taxonomy: L0 应用 | 游戏 are siblings (not app/games/…).
 * Fixed catalog of direction-kind labels; Agent may expand one ephemeral layer under a node.
 */

import {
  DIRECTION_NODES as DIRECTION_NODES_RAW,
  DIRECTION_TAXONOMY_VERSION as CATALOG_VERSION,
} from './catalog.data.ts'
import {
  buildEligibleDirectionByL1,
  drawWeightedDirectionNode,
  type BuildEligibleDirectionByL1Opts,
} from './directionWeights.ts'
import type {
  DirectionExpandOpts,
  DirectionListOpts,
  DirectionNode,
  DirectionSampleOpts,
  DirectionTree,
} from './types.ts'

export {
  directionL1Weight,
  directionNodeWeight,
  pickWeightedDirection,
  weightedPick,
} from './directionWeights.ts'

export type {
  DirectionExpandOpts,
  DirectionListOpts,
  DirectionNode,
  DirectionSampleOpts,
  DirectionTree,
} from './types.ts'

export const DIRECTION_TAXONOMY_VERSION = CATALOG_VERSION

/** Same clinic tropes as brainstorm medical ban — not offered unless user opts in. */
const MEDICAL_DIRECTION_LABEL_RE =
  /医院|诊所|挂号|候诊|看病|输液|体检|急诊|病房|医疗|clinic|hospital|waiting\s*room/i

export function isMedicalDirectionLabel(label: string): boolean {
  return MEDICAL_DIRECTION_LABEL_RE.test(label.trim())
}

const FIXED: readonly DirectionNode[] = DIRECTION_NODES_RAW as DirectionNode[]

const byId = new Map<string, DirectionNode>()
const childrenOf = new Map<string | null, DirectionNode[]>()

for (const node of FIXED) {
  byId.set(node.id, node)
  const key = node.parentId
  const list = childrenOf.get(key)
  if (list) list.push(node)
  else childrenOf.set(key, [node])
}

/** Session-only L5+ under a parent id → ephemeral nodes. */
const sessionKids = new Map<string, DirectionNode[]>()
let sessionSeq = 0

/** Map create-guide UI domain ids onto direction trees / L1 labels. */
export const DOMAIN_TO_DIRECTION: Readonly<
  Record<string, { tree: DirectionTree; l1Zh?: string }>
> = Object.freeze({
  tools: { tree: 'app', l1Zh: '工具' },
  life: { tree: 'app', l1Zh: '生活' },
  office: { tree: 'app', l1Zh: '办公' },
  finance: { tree: 'app', l1Zh: '财经' },
  health: { tree: 'app', l1Zh: '健康' },
  learn: { tree: 'app', l1Zh: '学习' },
  entertainment: { tree: 'app', l1Zh: '娱乐' },
  games: { tree: 'game' },
  social: { tree: 'app', l1Zh: '社交' },
  info: { tree: 'app', l1Zh: '资讯' },
  creative: { tree: 'app', l1Zh: '创意' },
})

export function directionNodeCount(): number {
  return FIXED.length
}

export function getDirectionNode(id: string): DirectionNode | undefined {
  return byId.get(id) ?? sessionKidsFlat().find((n) => n.id === id)
}

function sessionKidsFlat(): DirectionNode[] {
  const out: DirectionNode[] = []
  for (const list of sessionKids.values()) out.push(...list)
  return out
}

function labelOf(node: DirectionNode, locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? node.labelEn : node.labelZh
}

function childList(parentId: string | null): DirectionNode[] {
  const fixed = childrenOf.get(parentId) ?? []
  if (!parentId) return fixed
  const extra = sessionKids.get(parentId) ?? []
  return extra.length ? [...fixed, ...extra] : fixed
}

function withoutMedicalNodes(
  nodes: readonly DirectionNode[],
  allowMedical: boolean | undefined,
): DirectionNode[] {
  if (allowMedical === true) return [...nodes]
  return nodes.filter(
    (n) =>
      !isMedicalDirectionLabel(n.labelZh) &&
      !isMedicalDirectionLabel(n.labelEn),
  )
}

/** List children (or L0 roots). Never nests game under app. */
export function listDirectionNodes(opts: DirectionListOpts = {}): {
  parent: DirectionNode | null
  nodes: DirectionNode[]
} {
  const locale = opts.locale ?? 'zh-CN'
  const limit = Math.max(1, Math.min(200, opts.limit ?? 80))
  const parentId = opts.parentId?.trim() || null
  if (!parentId) {
    let roots = childList(null)
    if (opts.tree === 'app' || opts.tree === 'game') {
      roots = roots.filter((n) => n.tree === opts.tree)
    }
    return {
      parent: null,
      nodes: withoutMedicalNodes(roots, opts.allowMedical).slice(0, limit),
    }
  }
  const parent = getDirectionNode(parentId)
  if (!parent) return { parent: null, nodes: [] }
  if (opts.tree && parent.tree !== opts.tree) {
    return { parent, nodes: [] }
  }
  void locale
  return {
    parent,
    nodes: withoutMedicalNodes(childList(parent.id), opts.allowMedical).slice(
      0,
      limit,
    ),
  }
}

/**
 * Expand one lower layer under a catalog (or prior session) node.
 * With `labels`, registers session-only children (not written to catalog.json).
 * Without `labels`, returns existing children.
 */
export function expandDirectionNode(opts: DirectionExpandOpts): {
  parent: DirectionNode
  nodes: DirectionNode[]
  ephemeral: boolean
} {
  const parentId = opts.parentId.trim()
  const parent = getDirectionNode(parentId)
  if (!parent) throw new Error(`未知方向词节点：${parentId}`)
  const locale = opts.locale ?? 'zh-CN'
  const limit = Math.max(1, Math.min(40, opts.limit ?? 24))
  const rawLabels = (opts.labels ?? [])
    .map((row) => String(row ?? '').trim())
    .filter(Boolean)
  if (!rawLabels.length) {
    return {
      parent,
      nodes: childList(parent.id).slice(0, limit),
      ephemeral: false,
    }
  }
  const depth = parent.depth + 1
  const created: DirectionNode[] = []
  const existing = sessionKids.get(parent.id) ?? []
  const seen = new Set(existing.map((n) => n.labelZh))
  for (const label of rawLabels) {
    if (seen.has(label)) continue
    seen.add(label)
    sessionSeq += 1
    const node: DirectionNode = {
      id: `session-${parent.tree}-d${depth}-${sessionSeq}`,
      tree: parent.tree,
      depth,
      parentId: parent.id,
      labelZh: label,
      labelEn: locale === 'en' ? label : label,
    }
    created.push(node)
    if (created.length >= limit) break
  }
  sessionKids.set(parent.id, [...existing, ...created])
  return {
    parent,
    nodes: childList(parent.id).slice(0, limit),
    ephemeral: true,
  }
}

/** Test / demo helper — drop session expansions. */
export function clearDirectionSessionExpansions(): void {
  sessionKids.clear()
  sessionSeq = 0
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

function categoryTreeHint(id: string): 'app' | 'game' | null {
  if (id === 'games' || id.startsWith('game:')) return 'game'
  if (id.startsWith('app:')) return 'app'
  const map = DOMAIN_TO_DIRECTION[id]
  return map?.tree ?? null
}

function resolveTreeBias(opts: DirectionSampleOpts): 'either' | 'app' | 'game' {
  const bias = opts.treeBias ?? 'either'
  if (bias === 'utility') return 'app'
  if (bias === 'game') return 'game'
  const cats = opts.categoryIds ?? []
  if (!cats.length) return 'either'
  const hints = cats.map((id) => categoryTreeHint(id)).filter((row): row is 'app' | 'game' => Boolean(row))
  if (hints.length && hints.every((row) => row === 'game')) return 'game'
  if (hints.length && hints.every((row) => row === 'app')) return 'app'
  return 'either'
}

function preferredL1(opts: DirectionSampleOpts): Set<string> | null {
  const cats = opts.categoryIds ?? []
  if (!cats.length) return null
  const labels = new Set<string>()
  for (const id of cats) {
    if (id === 'games') continue
    if (id.startsWith('app:')) labels.add(id.slice('app:'.length))
    else if (id.startsWith('game:')) labels.add(id.slice('game:'.length))
    else {
      const map = DOMAIN_TO_DIRECTION[id]
      if (map?.l1Zh) labels.add(map.l1Zh)
    }
  }
  return labels.size ? labels : null
}

function l1Ancestor(node: DirectionNode): DirectionNode | undefined {
  let cur: DirectionNode | undefined = node
  while (cur) {
    if (cur.depth === 1) return cur
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return undefined
}

/**
 * Sample catalog nodes for the inspire board / mix seeds.
 * Picks L1 by configured weights, then a weighted descendant — leaf count
 * must not tilt the mix toward a bushy branch such as 学习.
 * Never invents occasion/feeling six-class stock words.
 */
export function sampleDirectionNodes(opts: DirectionSampleOpts = {}): DirectionNode[] {
  const count = Math.max(2, Math.min(48, opts.count ?? 20))
  const minDepth = opts.minDepth ?? 2
  const maxDepth = opts.maxDepth ?? 4
  const resolvedBias = resolveTreeBias(opts)
  const treeBias: BuildEligibleDirectionByL1Opts['treeBias'] =
    resolvedBias === 'either' ? 'either' : resolvedBias
  const l1 = preferredL1(opts)
  const excludeLower = new Set(
    (opts.exclude ?? []).map((row) => String(row).trim().toLowerCase()).filter(Boolean),
  )
  const rand = mulberry32((opts.salt ?? Date.now()) >>> 0)

  const l1FilterIds = new Set<string>()
  if (l1) {
    for (const node of FIXED) {
      if (node.depth === 1 && l1.has(node.labelZh)) l1FilterIds.add(node.id)
    }
  }

  const byL1 = buildEligibleDirectionByL1({
    minDepth,
    maxDepth,
    treeBias,
    l1FilterIds: l1FilterIds.size ? l1FilterIds : undefined,
    excludeLower,
    allowMedical: opts.allowMedical,
  })

  const sampleTreeBias: 'app' | 'game' | 'either' =
    resolvedBias === 'either' ? 'either' : resolvedBias

  const out: DirectionNode[] = []
  const seen = new Set<string>()
  let guard = 0
  while (out.length < count && guard < count * 60) {
    guard += 1
    const node = drawWeightedDirectionNode(sampleTreeBias, byL1, rand)
    if (!node) break
    const key = labelOf(node, opts.locale ?? 'zh-CN').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(node)
  }
  return out
}

export function sampleDirectionParts(opts: DirectionSampleOpts = {}): string[] {
  const locale = opts.locale ?? 'zh-CN'
  return sampleDirectionNodes(opts).map((node) => labelOf(node, locale))
}

export type DirectionMixSeed = {
  primary: string
  helpers: string[]
}

function normalizeMixWord(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[「」"'“”]+|[「」"'“”]+$/g, '')
    .trim()
}

function splitHelperList(raw: string): string[] {
  return raw
    .split(/[、，,+/＋|｜]/)
    .map((bit) => normalizeMixWord(bit))
    .filter((bit) => bit && !/^(无|none)$/i.test(bit))
}

/** Parse `primary+h1+h2` or labeled `主：x｜辅：a、b` / `primary: x | helpers: a, b`. */
export function parseDirectionMixSeed(raw: string): DirectionMixSeed | null {
  const text = String(raw ?? '').trim()
  if (!text) return null
  const labeled = text.match(
    /(?:主方向|主|primary)\s*[:：]\s*([^｜|]+?)(?:\s*[｜|]\s*(?:候选)?(?:辅方向|辅|helpers?)\s*[:：]\s*(.*))?$/i,
  )
  if (labeled) {
    const primary = normalizeMixWord(labeled[1] ?? '')
    if (!primary) return null
    const helpers: string[] = []
    const seen = new Set([primary.toLowerCase()])
    for (const bit of splitHelperList(labeled[2] ?? '')) {
      const key = bit.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      helpers.push(bit)
    }
    return { primary, helpers }
  }
  // Standalone x/X stands in for ×. A letter inside an English word (Inbox, Next) is not a separator.
  const bits = text
    .split(/\s*(?:[+＋×*]|\b[xX]\b)\s*/)
    .map((bit) => normalizeMixWord(bit))
    .filter(Boolean)
  if (!bits.length) return null
  const primary = bits[0]!
  const helpers: string[] = []
  const seen = new Set([primary.toLowerCase()])
  for (const bit of bits.slice(1)) {
    const key = bit.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    helpers.push(bit)
  }
  return { primary, helpers }
}

export function formatDirectionMixSeed(seed: DirectionMixSeed): string {
  const primary = normalizeMixWord(seed.primary)
  if (!primary) return ''
  const helpers: string[] = []
  const seen = new Set([primary.toLowerCase()])
  for (const row of seed.helpers) {
    const bit = normalizeMixWord(row)
    const key = bit.toLowerCase()
    if (!bit || seen.has(key)) continue
    seen.add(key)
    helpers.push(bit)
    if (helpers.length >= 3) break
  }
  return [primary, ...helpers].join('+')
}

export function formatDirectionMixSeedLine(
  raw: string,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const seed = parseDirectionMixSeed(raw)
  if (!seed) return ''
  const helpers =
    seed.helpers.length === 0
      ? locale === 'en'
        ? 'none'
        : '无'
      : locale === 'en'
        ? seed.helpers.join(', ')
        : seed.helpers.join('、')
  return locale === 'en'
    ? `primary: ${seed.primary} | helpers: ${helpers}`
    : `主：${seed.primary}｜辅：${helpers}`
}

/** All fixed-catalog nodes for a label (zh or en). */
export function directionNodesForLabel(label: string): DirectionNode[] {
  const lower = label.trim().toLowerCase()
  if (!lower) return []
  const out: DirectionNode[] = []
  for (const node of FIXED) {
    if (
      node.labelZh.toLowerCase() === lower ||
      node.labelEn.toLowerCase() === lower
    ) {
      out.push(node)
    }
  }
  return out
}

/** All fixed-catalog trees for a label (zh or en); empty if unknown. */
export function directionTreesForLabel(label: string): DirectionTree[] {
  return [...new Set(directionNodesForLabel(label).map((n) => n.tree))]
}

/**
 * Single-tree lookup. Ambiguous labels (both app and game) return null —
 * callers that need a side must use directionTreesForLabel or node.tree.
 */
export function directionTreeForLabel(label: string): DirectionTree | null {
  const trees = directionTreesForLabel(label)
  if (trees.length === 1) return trees[0]!
  return null
}

function catalogL1IdForLabel(label: string): string {
  const lower = label.toLowerCase()
  for (const node of FIXED) {
    if (
      node.labelZh.toLowerCase() === lower ||
      node.labelEn.toLowerCase() === lower
    ) {
      return l1Ancestor(node)?.id ?? `node:${node.id}`
    }
  }
  return `label:${lower}`
}

function pickMixHelpers(
  primary: string,
  words: readonly string[],
  rand: () => number,
  rotate: number,
): string[] {
  const rest = words.filter((w) => w.toLowerCase() !== primary.toLowerCase())
  if (!rest.length) return []
  const pL1 = catalogL1IdForLabel(primary)
  const cross: string[] = []
  const same: string[] = []
  for (const word of rest) {
    if (catalogL1IdForLabel(word) === pL1) same.push(word)
    else cross.push(word)
  }
  const rotateList = (list: string[]) => {
    if (!list.length) return list
    const n = ((rotate % list.length) + list.length) % list.length
    const spun = [...list.slice(n), ...list.slice(0, n)]
    for (let i = spun.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      const tmp = spun[i]!
      spun[i] = spun[j]!
      spun[j] = tmp
    }
    return spun
  }
  const ordered = [...rotateList(cross), ...rotateList(same)]
  const want = Math.min(3, ordered.length)
  return ordered.slice(0, want)
}

/**
 * Build mix seeds: one primary + 2–3 helper candidates (fewer if the pool is small).
 * Helpers may come from a different L1 than the primary (cross-direction).
 * Stored as `primary+h1+h2` (first token is always primary).
 */
export function sampleDirectionMixSeeds(
  parts: readonly string[],
  cap: number,
  salt = 0,
): string[] {
  const words: string[] = []
  const seenWord = new Set<string>()
  for (const row of parts) {
    const word = normalizeMixWord(row)
    const key = word.toLowerCase()
    if (!word || seenWord.has(key)) continue
    seenWord.add(key)
    words.push(word)
  }
  const n = words.length
  if (n < 1) return []
  const rand = mulberry32(salt >>> 0)
  const out: string[] = []
  const seen = new Set<string>()
  for (let i = 0; i < n * 3 && out.length < cap; i++) {
    const primary = words[i % n]!
    const helpers = pickMixHelpers(primary, words, rand, i + salt)
    const formatted = formatDirectionMixSeed({ primary, helpers })
    const parsed = parseDirectionMixSeed(formatted)
    if (!parsed) continue
    const key = [parsed.primary, ...parsed.helpers]
      .map((w) => w.toLowerCase())
      .sort()
      .join('\0')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(formatted)
  }
  return out
}

export function formatDirectionNodesForAgent(
  nodes: readonly DirectionNode[],
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  if (!nodes.length) return locale === 'en' ? '(none)' : '（无）'
  return nodes
    .map((n) => {
      const label = labelOf(n, locale)
      return `- ${n.id} · L${n.depth} · ${n.tree} · ${label}`
    })
    .join('\n')
}
