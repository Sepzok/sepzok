/**
 * Build one rail layer for Sepzok space home (grid / list).
 * Top: groups + chats + menus. Group layers: groups + chats. Menu layers: menus (+ runtime actions).
 */

import { SEPZOK_MENU, SEPZOK_TITLE_KEYS } from './menuIds.ts'
import {
  applyRailOrder,
  itemAllowedInLayer,
  railItemKey,
  railLayerId,
  type RailSibling,
} from './railOrderLite.ts'
import {
  menuHasKids as menuHasKidsPure,
  resolveMenuOpenMode,
} from './spaceHomeContentTabs.mjs'

export type SpaceMenuRow = {
  id: string
  title: string
  parent: string | null
  actionId: string | null
  sequence?: number
}

export type SpaceGroupRow = {
  id: string
  title: string
  parentId: string | null
  sequence?: number
}

export type SpaceChatRow = {
  id: string
  title: string
  /** Group id or null = top-level under the space. */
  groupId: string | null
}

export type QuickActionRow = {
  /** Synthetic menu-like id under seprzok.menu_actions */
  id: string
  title: string
  appId: string
  actionId: string
  appName: string
}

export type SpaceHomeItemKind = 'group' | 'chat' | 'menu' | 'folder' | 'shell' | 'quick'

export type SpaceHomeItem = {
  key: string
  kind: SpaceHomeItemKind
  id: string
  title: string
  /** Menu / action wire ids when kind is menu-like. */
  menuId?: string
  actionId?: string | null
  /** True when opening drills into another layer. */
  drill: boolean
  /** phone / desktop shell switch. */
  shellViewId?: string
  appId?: string
  quickActionId?: string
}

export type SpaceLayerStackFrame =
  | { kind: 'space' }
  | { kind: 'group'; id: string }
  | { kind: 'menu'; id: string }

export type SpaceTreeSnapshot = {
  menus: SpaceMenuRow[]
  groups: SpaceGroupRow[]
  chats: SpaceChatRow[]
  railLayers: Record<string, string[]>
  quickActions: QuickActionRow[]
}

function resolveDataBase(): string {
  try {
    const raw = String(
      localStorage.getItem('dsh-session-view.dataBase') || '',
    ).trim()
    if (raw) return raw.replace(/\/+$/, '')
  } catch {
    /* ignore */
  }
  return 'http://127.0.0.1:4531'
}

export async function fetchSpaceTree(
  spaceId: string,
  opts?: {
    titleForSepzok?: (menuId: string, fallback: string) => string
    listQuickActions?: () => Promise<QuickActionRow[]>
    listChatTitles?: () => Promise<Array<{ id: string; title: string }>>
  },
): Promise<SpaceTreeSnapshot> {
  const sid = String(spaceId || '').trim()
  if (!sid) {
    return { menus: [], groups: [], chats: [], railLayers: {}, quickActions: [] }
  }
  const base = resolveDataBase()
  const headers = {
    'x-space-id': sid,
    Accept: 'application/json',
  }

  const [menusRes, groupsRes, placeRes, railRes] = await Promise.all([
    fetch(`${base}/v1/menus`, { headers }),
    fetch(`${base}/v1/groups`, { headers }),
    fetch(`${base}/v1/entry-placements`, { headers }),
    fetch(`${base}/v1/rail-order`, { headers }),
  ])

  async function readJson(res: Response): Promise<Record<string, unknown>> {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) {
      throw new Error(
        String(body.title || body.error || `HTTP ${res.status}`),
      )
    }
    return body
  }

  const menusBody = await readJson(menusRes)
  const groupsBody = await readJson(groupsRes)
  const placeBody = await readJson(placeRes)
  const railBody = await readJson(railRes)

  const titleFn =
    opts?.titleForSepzok ||
    ((id: string, fallback: string) => fallback)

  const menus: SpaceMenuRow[] = (
    Array.isArray(menusBody.menus) ? menusBody.menus : []
  ).map((m: Record<string, unknown>) => {
    const id = String(m.id || '')
    const stored = String(m.title || m.name || id || '')
    return {
      id,
      title: SEPZOK_TITLE_KEYS[id] ? titleFn(id, stored) : stored,
      parent:
        m.parent == null || m.parent === ''
          ? null
          : String(m.parent).trim() || null,
      actionId: m.actionId
        ? String(m.actionId)
        : m.action_id
          ? String(m.action_id)
          : null,
      sequence: Number(m.sequence) || 0,
    }
  })

  const groups: SpaceGroupRow[] = (
    Array.isArray(groupsBody.groups) ? groupsBody.groups : []
  ).map((g: Record<string, unknown>) => ({
    id: String(g.id || ''),
    title: String(g.title || g.id || ''),
    parentId:
      g.parentId == null || g.parentId === ''
        ? null
        : String(g.parentId).trim() || null,
    sequence: Number(g.sequence) || 0,
  }))

  const chatTitles = new Map<string, string>()
  if (opts?.listChatTitles) {
    const rows = await opts.listChatTitles()
    for (const row of rows) chatTitles.set(row.id, row.title)
  }

  const placements = Array.isArray(placeBody.placements)
    ? placeBody.placements
    : []
  const chats: SpaceChatRow[] = []
  for (const p of placements as Array<Record<string, unknown>>) {
    if (String(p.kind || '') !== 'chat') continue
    const id = String(p.ref || '').trim()
    if (!id) continue
    chats.push({
      id,
      title: chatTitles.get(id) || id.slice(0, 8),
      groupId:
        p.groupId == null || p.groupId === ''
          ? null
          : String(p.groupId).trim() || null,
    })
  }

  const railLayers =
    railBody.layers && typeof railBody.layers === 'object'
      ? (railBody.layers as Record<string, string[]>)
      : {}

  const quickActions = opts?.listQuickActions
    ? await opts.listQuickActions()
    : []

  return { menus, groups, chats, railLayers, quickActions }
}

export function menuHasKids(menus: SpaceMenuRow[], id: string): boolean {
  return menuHasKidsPure(menus, id, SEPZOK_MENU.actions)
}

export type StackMenuLayerMeta = {
  id: string
  title: string
  actionId: string | null
  hasKids: boolean
  hasAction: boolean
}

/** Meta for the current menu stack frame (null at space/group). */
export function stackMenuLayerMeta(
  tree: SpaceTreeSnapshot,
  stack: SpaceLayerStackFrame[],
): StackMenuLayerMeta | null {
  const top = stack[stack.length - 1]
  if (!top || top.kind !== 'menu') return null
  if (top.id === SEPZOK_MENU.actions) {
    return {
      id: top.id,
      title: 'actions',
      actionId: null,
      hasKids: true,
      hasAction: false,
    }
  }
  const menu = tree.menus.find((m) => m.id === top.id)
  if (!menu) return null
  const actionId = menu.actionId ? String(menu.actionId).trim() : ''
  return {
    id: menu.id,
    title: menu.title,
    actionId: actionId || null,
    hasKids: menuHasKids(tree.menus, menu.id),
    hasAction: Boolean(actionId),
  }
}

function toHomeItem(
  sib: RailSibling,
  tree: SpaceTreeSnapshot,
): SpaceHomeItem | null {
  if (sib.kind === 'g') {
    return {
      key: sib.key,
      kind: 'group',
      id: sib.id,
      title: sib.title,
      drill: true,
    }
  }
  if (sib.kind === 'c') {
    return {
      key: sib.key,
      kind: 'chat',
      id: sib.id,
      title: sib.title,
      drill: false,
    }
  }
  if (sib.kind === 'm') {
    if (sib.id.startsWith('qa:')) {
      const qa = tree.quickActions.find((q) => q.id === sib.id)
      if (!qa) return null
      return {
        key: sib.key,
        kind: 'quick',
        id: qa.id,
        title: qa.title,
        drill: false,
        appId: qa.appId,
        quickActionId: qa.actionId,
        actionId: null,
      }
    }
    const menu = tree.menus.find((m) => m.id === sib.id)
    if (!menu) return null
    let shellViewId: string | undefined
    if (menu.id === SEPZOK_MENU.phone) shellViewId = 'sepzok-phone'
    if (menu.id === SEPZOK_MENU.desktop) shellViewId = 'sepzok-desktop'
    const hasKids = menuHasKids(tree.menus, menu.id)
    const hasAction = Boolean(menu.actionId)
    const mode = resolveMenuOpenMode({
      hasKids,
      hasAction,
      isShell: Boolean(shellViewId),
    })
    return {
      key: sib.key,
      kind: shellViewId ? 'shell' : mode.kind,
      id: menu.id,
      title: menu.title,
      menuId: menu.id,
      actionId: menu.actionId,
      drill: Boolean(mode.drill && !shellViewId),
      shellViewId,
    }
  }
  return null
}

/**
 * Items for the current stack frame, ordered like the left rail.
 */
export function itemsForStack(
  tree: SpaceTreeSnapshot,
  stack: SpaceLayerStackFrame[],
  locale = 'zh',
): SpaceHomeItem[] {
  const top = stack[stack.length - 1] || { kind: 'space' as const }
  let layerId = railLayerId('space')
  let siblings: RailSibling[] = []

  if (top.kind === 'space') {
    layerId = railLayerId('space')
    siblings = [
      ...tree.groups
        .filter((g) => g.parentId == null)
        .map((g) => ({
          key: railItemKey('g', g.id),
          kind: 'g' as const,
          id: g.id,
          title: g.title,
          sequence: g.sequence,
        })),
      ...tree.chats
        .filter((c) => c.groupId == null)
        .map((c) => ({
          key: railItemKey('c', c.id),
          kind: 'c' as const,
          id: c.id,
          title: c.title,
        })),
      ...tree.menus
        .filter((m) => m.parent == null)
        .map((m) => ({
          key: railItemKey('m', m.id),
          kind: 'm' as const,
          id: m.id,
          title: m.title,
          sequence: m.sequence,
        })),
    ]
  } else if (top.kind === 'group') {
    layerId = railLayerId('group', top.id)
    siblings = [
      ...tree.groups
        .filter((g) => g.parentId === top.id)
        .map((g) => ({
          key: railItemKey('g', g.id),
          kind: 'g' as const,
          id: g.id,
          title: g.title,
          sequence: g.sequence,
        })),
      ...tree.chats
        .filter((c) => c.groupId === top.id)
        .map((c) => ({
          key: railItemKey('c', c.id),
          kind: 'c' as const,
          id: c.id,
          title: c.title,
        })),
    ]
  } else if (top.kind === 'menu') {
    layerId = railLayerId('menu', top.id)
    if (top.id === SEPZOK_MENU.actions) {
      siblings = tree.quickActions.map((q) => ({
        key: railItemKey('m', q.id),
        kind: 'm' as const,
        id: q.id,
        title: q.title,
      }))
    } else {
      siblings = tree.menus
        .filter((m) => m.parent === top.id)
        .map((m) => ({
          key: railItemKey('m', m.id),
          kind: 'm' as const,
          id: m.id,
          title: m.title,
          sequence: m.sequence,
        }))
    }
  }

  const saved = tree.railLayers[layerId]
  const ordered = applyRailOrder(siblings, saved, { locale, layerId }).filter(
    (s) => itemAllowedInLayer(layerId, s.key),
  )

  return ordered
    .map((s) => toHomeItem(s, tree))
    .filter((row): row is SpaceHomeItem => Boolean(row))
}

/** Drop stack frames whose target id disappeared from the tree. */
export function pruneStack(
  tree: SpaceTreeSnapshot,
  stack: SpaceLayerStackFrame[],
): SpaceLayerStackFrame[] {
  const out: SpaceLayerStackFrame[] = [{ kind: 'space' }]
  for (const frame of stack) {
    if (frame.kind === 'space') continue
    if (frame.kind === 'group') {
      if (tree.groups.some((g) => g.id === frame.id)) out.push(frame)
      else break
    } else if (frame.kind === 'menu') {
      if (
        frame.id === SEPZOK_MENU.actions ||
        tree.menus.some((m) => m.id === frame.id)
      ) {
        out.push(frame)
      } else break
    }
  }
  return out.length ? out : [{ kind: 'space' }]
}
