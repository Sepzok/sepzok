/**
 * Space home content tabs for a drilled menu layer:
 * optional「下级菜单」+ one「视图」tab when the menu has its own action.
 */

/**
 * @param {readonly { id?: string, parent?: string | null }[]} menus
 * @param {string} id
 * @param {string} [actionsMenuId] synthetic folder that always has kids
 */
export function menuHasKids(menus, id, actionsMenuId) {
  const mid = String(id || '').trim()
  if (!mid) return false
  if (actionsMenuId && mid === actionsMenuId) return true
  const list = Array.isArray(menus) ? menus : []
  return list.some((m) => m && String(m.parent || '') === mid)
}

/**
 * @param {{ hasKids?: boolean, hasAction?: boolean }} opts
 * @returns {{ id: string, kind: 'children' | 'view' }[]}
 */
export function buildSpaceHomeLayerTabs(opts = {}) {
  const hasKids = Boolean(opts.hasKids)
  const hasAction = Boolean(opts.hasAction)
  /** @type {{ id: string, kind: 'children' | 'view' }[]} */
  const tabs = []
  if (hasKids) tabs.push({ id: 'children', kind: 'children' })
  if (hasAction) tabs.push({ id: 'view', kind: 'view' })
  return tabs
}

/**
 * Default tab: children when present, otherwise the view tab.
 * @param {{ id: string, kind: string }[]} tabs
 */
export function defaultSpaceHomeLayerTab(tabs) {
  const list = Array.isArray(tabs) ? tabs : []
  const children = list.find((t) => t.kind === 'children')
  if (children) return children.id
  const view = list.find((t) => t.kind === 'view')
  return view ? view.id : 'children'
}

/**
 * How a menu tile behaves when tapped from a sibling list.
 * Leaf with action → open (not drill). Parent / action-less → drill.
 * @param {{ hasKids?: boolean, hasAction?: boolean, isShell?: boolean }} opts
 */
export function resolveMenuOpenMode(opts = {}) {
  if (opts.isShell) {
    return { drill: false, kind: /** @type {'shell'} */ ('shell') }
  }
  const hasKids = Boolean(opts.hasKids)
  const hasAction = Boolean(opts.hasAction)
  const drill = hasKids || !hasAction
  return {
    drill,
    kind: /** @type {'folder' | 'menu'} */ (drill ? 'folder' : 'menu'),
  }
}
