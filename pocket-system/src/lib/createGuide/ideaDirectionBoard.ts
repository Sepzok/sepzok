import {
  getDirectionNode,
  listDirectionNodes,
  type DirectionNode,
} from './directionTaxonomy/index.ts'
import type { IdeaCloudPins } from './ideaCloud.ts'

export type IdeaL1Focus = {
  l1Id: string
  l2Id: string | null
  l3Id: string | null
}

export type IdeaLeafSelection = {
  ids: string[]
  primaryId: string | null
}

export type IdeaL0Section = {
  root: DirectionNode
  l1: DirectionNode[]
}

export function directionKids(parentId: string | null): DirectionNode[] {
  return listDirectionNodes({ parentId }).nodes
}

export function directionLabel(
  node: DirectionNode,
  locale: 'zh-CN' | 'en',
): string {
  return (locale === 'en' ? node.labelEn : node.labelZh).trim()
}

/** L3 label for an L4 leaf (parentId). Empty when parent is missing. */
export function leafParentLabel(
  leaf: DirectionNode,
  locale: 'zh-CN' | 'en',
): string {
  if (!leaf.parentId) return ''
  const parent = getDirectionNode(leaf.parentId)
  return parent ? directionLabel(parent, locale) : ''
}

export function listIdeaL0Sections(): IdeaL0Section[] {
  return directionKids(null).map((root) => ({
    root,
    l1: directionKids(root.id),
  }))
}

/** L4 leaf chips under an L3 node (catalog is already depth-normalized). */
export function l4Leaves(l3Id: string | null): DirectionNode[] {
  if (!l3Id) return []
  return directionKids(l3Id).filter((n) => n.depth === 4)
}

/** @deprecated alias — catalog leaves are L4; do not demote/promote in UI. */
export function ideaLeaves(parentId: string | null): DirectionNode[] {
  return l4Leaves(parentId)
}

export type IdeaBranchView = {
  l2s: DirectionNode[]
  l3s: DirectionNode[]
  l2Id: string | null
  l3Id: string | null
  leaves: DirectionNode[]
  anchorId: string
}

function resolveFocusId(
  want: string | null | undefined,
  rows: DirectionNode[],
): string | null {
  if (want && rows.some((n) => n.id === want)) return want
  return null
}

function firstL3WithLeaves(l2Id: string): DirectionNode | null {
  const l3 = directionKids(l2Id)
  const withLeaves = l3.find((n) => l4Leaves(n.id).length > 0)
  return withLeaves ?? l3[0] ?? null
}

/** True when any L3 under this L1 has L4 leaves (for random candidacy). */
export function l1HasLeaves(l1: DirectionNode): boolean {
  for (const l2 of directionKids(l1.id)) {
    for (const l3 of directionKids(l2.id)) {
      if (l4Leaves(l3.id).length > 0) return true
    }
  }
  return false
}

/**
 * Browse view for one L1. Does not invent a selection: missing focus
 * leaves L2/L3 unselected so the UI stays empty until the user taps.
 */
export function displayIdeaBranch(
  l1: DirectionNode,
  focus?: IdeaL1Focus | null,
): IdeaBranchView {
  const l2s = directionKids(l1.id)
  const l2Id = resolveFocusId(focus?.l2Id, l2s)
  const l3s = l2Id ? directionKids(l2Id) : []
  const l3Id = resolveFocusId(focus?.l3Id, l3s)
  const anchorId = l3Id ?? l2Id ?? l1.id
  return {
    l2s,
    l3s,
    l2Id,
    l3Id,
    leaves: l3Id ? l4Leaves(l3Id) : [],
    anchorId,
  }
}

/** First L2/L3 that has leaves — only for intentional picks (e.g. tests), not UI default. */
export function defaultL1Focus(l1: DirectionNode): IdeaL1Focus {
  const l2 = directionKids(l1.id)
  let pickedL2: DirectionNode | null = null
  let pickedL3: DirectionNode | null = null
  for (const row of l2) {
    const l3 = firstL3WithLeaves(row.id)
    if (l3 && l4Leaves(l3.id).length) {
      pickedL2 = row
      pickedL3 = l3
      break
    }
  }
  if (!pickedL2) {
    pickedL2 = l2[0] ?? null
    pickedL3 = pickedL2 ? firstL3WithLeaves(pickedL2.id) : null
  }
  return {
    l1Id: l1.id,
    l2Id: pickedL2?.id ?? null,
    l3Id: pickedL3?.id ?? null,
  }
}

/** Empty focus map: browse starts with no L2/L3 selected. */
export function emptyFocusMap(): Record<string, IdeaL1Focus> {
  return {}
}

/** @deprecated use emptyFocusMap — browse must not pre-select first L2/L3. */
export function defaultFocusMap(
  _sections?: readonly IdeaL0Section[],
): Record<string, IdeaL1Focus> {
  return emptyFocusMap()
}

/** User tapped an L2: select it, leave L3 unselected until they tap. */
export function focusAfterL2(l1Id: string, l2Id: string): IdeaL1Focus {
  return { l1Id, l2Id, l3Id: null }
}

export function emptyLeafSelection(): IdeaLeafSelection {
  return { ids: [], primaryId: null }
}

export function toggleIdeaLeaf(
  current: IdeaLeafSelection,
  id: string,
): IdeaLeafSelection {
  const key = id.trim()
  if (!key) return current
  const on = current.ids.includes(key)
  if (on) {
    const ids = current.ids.filter((row) => row !== key)
    const primaryId =
      current.primaryId === key ? (ids[0] ?? null) : current.primaryId
    return { ids, primaryId }
  }
  const ids = [...current.ids, key]
  return {
    ids,
    primaryId: current.primaryId ?? key,
  }
}

export function setIdeaLeafPrimary(
  current: IdeaLeafSelection,
  id: string,
): IdeaLeafSelection {
  const key = id.trim()
  if (!key) return current
  if (!current.ids.includes(key)) {
    return { ids: [...current.ids, key], primaryId: key }
  }
  return { ...current, primaryId: key }
}

export function pinsFromLeafSelection(
  selection: IdeaLeafSelection,
  leaves: readonly DirectionNode[],
  locale: 'zh-CN' | 'en',
): IdeaCloudPins {
  const byId = new Map(leaves.map((n) => [n.id, n]))
  const primaryNode = selection.primaryId
    ? byId.get(selection.primaryId)
    : undefined
  const primary = primaryNode ? directionLabel(primaryNode, locale) : null
  const helperNodes = selection.ids
    .filter((id) => id !== selection.primaryId)
    .map((id) => byId.get(id))
    .filter((n): n is DirectionNode => Boolean(n))
  const helpers = helperNodes.map((n) => directionLabel(n, locale))
  const trees = [
    ...(primaryNode ? [primaryNode.tree] : []),
    ...helperNodes.map((n) => n.tree),
  ]
  return { primary, helpers, trees }
}
