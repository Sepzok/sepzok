import { DIRECTION_NODES as DIRECTION_NODES_RAW } from './catalog.data.ts'
import type { DirectionNode } from './types.ts'

const MEDICAL_DIRECTION_LABEL_RE =
  /医院|诊所|挂号|候诊|看病|输液|体检|急诊|病房|医疗|clinic|hospital|waiting\s*room/i

function isMedicalDirectionLabel(label: string): boolean {
  return MEDICAL_DIRECTION_LABEL_RE.test(label.trim())
}

const FIXED: readonly DirectionNode[] = DIRECTION_NODES_RAW as DirectionNode[]

const byId = new Map<string, DirectionNode>()
for (const node of FIXED) byId.set(node.id, node)

const L1_WEIGHT_BY_ZH: Readonly<Record<string, number>> = Object.freeze({
  生活: 4,
  工具: 4,
  办公: 2,
  健康: 2,
  财经: 2,
  学习: 2,
  娱乐: 1,
  社交: 1,
  资讯: 1,
  创意: 1,
})

const NODE_WEIGHT_BY_ZH: Readonly<Record<string, number>> = Object.freeze({
  出门: 3,
  通勤: 3,
  用餐: 3,
  今日: 3,
})

export function directionL1Weight(labelZh: string): number {
  return L1_WEIGHT_BY_ZH[labelZh] ?? 1
}

export function directionNodeWeight(labelZh: string): number {
  return NODE_WEIGHT_BY_ZH[labelZh] ?? 1
}

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

/** Weighted random choice; higher weight ⇒ higher probability (leaf count does not apply). */
export function weightedPick<T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  rand: () => number,
): T | undefined {
  if (!items.length) return undefined
  let total = 0
  const weights: number[] = []
  for (const item of items) {
    const w = Math.max(0, weightOf(item))
    weights.push(w)
    total += w
  }
  if (total <= 0) return items[Math.floor(rand() * items.length)]
  let r = rand() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]!
    if (r < 0) return items[i]
  }
  return items[items.length - 1]
}

function l1Ancestor(node: DirectionNode): DirectionNode | undefined {
  let cur: DirectionNode | undefined = node
  while (cur) {
    if (cur.depth === 1) return cur
    cur = cur.parentId ? byId.get(cur.parentId) : undefined
  }
  return undefined
}

const PAD_RE =
  /(变体[甲乙]|极简版|进阶版|主题周|夜间模式向|单手向|横屏向|短局向|本机离线向|三件$|矩阵$)/

export type BuildEligibleDirectionByL1Opts = {
  minDepth: number
  maxDepth: number
  treeBias: 'app' | 'game' | 'either'
  /** L1 node ids to keep; empty set means no filter. */
  l1FilterIds?: ReadonlySet<string>
  excludeLower: ReadonlySet<string>
  allowMedical?: boolean
}

export function buildEligibleDirectionByL1(
  opts: BuildEligibleDirectionByL1Opts,
): Map<string, DirectionNode[]> {
  const byL1 = new Map<string, DirectionNode[]>()
  const l1Filter = opts.l1FilterIds

  for (const node of FIXED) {
    if (node.depth < opts.minDepth || node.depth > opts.maxDepth) continue
    if (opts.treeBias === 'app' && node.tree !== 'app') continue
    if (opts.treeBias === 'game' && node.tree !== 'game') continue
    const ancestor = l1Ancestor(node)
    if (!ancestor) continue
    if (l1Filter?.size && !l1Filter.has(ancestor.id)) continue
    const label = node.labelZh
    if (
      !label ||
      opts.excludeLower.has(label.toLowerCase()) ||
      opts.excludeLower.has(node.labelEn.toLowerCase())
    ) {
      continue
    }
    if (PAD_RE.test(label) || label.length > 6) continue
    if (
      opts.allowMedical !== true &&
      (isMedicalDirectionLabel(label) || isMedicalDirectionLabel(node.labelEn))
    ) {
      continue
    }
    const list = byL1.get(ancestor.id)
    if (list) list.push(node)
    else byL1.set(ancestor.id, [node])
  }
  return byL1
}

export function listEligibleL1Nodes(
  byL1: ReadonlyMap<string, DirectionNode[]>,
  treeBias: 'app' | 'game' | 'either',
): DirectionNode[] {
  const out: DirectionNode[] = []
  for (const node of FIXED) {
    if (node.depth !== 1) continue
    if (!byL1.has(node.id)) continue
    if (treeBias === 'app' && node.tree !== 'app') continue
    if (treeBias === 'game' && node.tree !== 'game') continue
    out.push(node)
  }
  return out
}

export function pickNodeUnderL1(
  list: readonly DirectionNode[],
  rand: () => number,
): DirectionNode | undefined {
  if (!list.length) return undefined
  const deep = list.filter((n) => n.depth >= 3)
  const pool = deep.length ? deep : [...list]
  return weightedPick(pool, (n) => directionNodeWeight(n.labelZh), rand)
}

export function pickWeightedDirection(opts: {
  locale: 'zh-CN' | 'en'
  excludeLabels?: readonly string[]
  allowMedical?: boolean
  treeBias?: 'either' | 'utility' | 'game' | null
  salt?: number
}): { label: string; labelZh: string } | null {
  const rawBias = opts.treeBias ?? 'either'
  const treeBias: 'app' | 'game' | 'either' =
    rawBias === 'utility' ? 'app' : rawBias === 'game' ? 'game' : 'either'

  const excludeLower = new Set(
    (opts.excludeLabels ?? [])
      .map((row) => String(row).trim().toLowerCase())
      .filter(Boolean),
  )
  const byL1 = buildEligibleDirectionByL1({
    minDepth: 2,
    maxDepth: 4,
    treeBias,
    excludeLower,
    allowMedical: opts.allowMedical,
  })

  const l1s = listEligibleL1Nodes(byL1, treeBias)
  if (!l1s.length) return null

  const rand = mulberry32((opts.salt ?? Date.now()) >>> 0)
  const l1Node = weightedPick(l1s, (n) => directionL1Weight(n.labelZh), rand)
  if (!l1Node) return null
  const list = byL1.get(l1Node.id)
  if (!list?.length) return null
  const node = pickNodeUnderL1(list, rand)
  if (!node) return null

  const locale = opts.locale
  const label = locale === 'en' ? node.labelEn : node.labelZh
  return { label, labelZh: node.labelZh }
}

/** One weighted draw: L1 by directionL1Weight, then descendant by directionNodeWeight (depth ≥ 3 preferred). */
export function drawWeightedDirectionNode(
  treeBias: 'app' | 'game' | 'either',
  byL1: ReadonlyMap<string, DirectionNode[]>,
  rand: () => number,
): DirectionNode | undefined {
  const l1s = listEligibleL1Nodes(byL1, treeBias)
  if (!l1s.length) return undefined
  const l1Node = weightedPick(l1s, (n) => directionL1Weight(n.labelZh), rand)
  if (!l1Node) return undefined
  const list = byL1.get(l1Node.id)
  if (!list?.length) return undefined
  return pickNodeUnderL1(list, rand)
}