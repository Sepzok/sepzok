/**
 * Phone open policy from Session Views module.json (community-owned).
 * space-open joins by actionId — no host-side per-module branches.
 */

/** Standard session-data modes: no phone declaration required. */
export const STANDARD_PHONE_VIEW_MODES = new Set([
  'list',
  'form',
  'webpage',
  'search',
])

/**
 * @param {unknown} viewModes
 * @returns {string[]}
 */
export function normalizeViewModes(viewModes) {
  if (Array.isArray(viewModes)) {
    return viewModes
      .map((m) => String(m || '').trim().toLowerCase())
      .filter(Boolean)
  }
  return String(viewModes || '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean)
}

/**
 * Custom / immersive primary mode that must be declared in module.json phone.actions.
 * Host chrome (sepzok-*) and standard modes do not need a declaration.
 *
 * @param {string[]} modes
 */
export function hasUndeclaredCustomPhoneMode(modes) {
  const list = Array.isArray(modes) ? modes : []
  if (list.length === 0) return false
  if (list.some((m) => m.startsWith('sepzok-'))) return false
  return list.some((m) => !STANDARD_PHONE_VIEW_MODES.has(m))
}

/**
 * @param {unknown} raw
 * @returns {{ surface: string, slot: string } | null}
 */
export function normalizePhoneActionDecl(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = /** @type {Record<string, unknown>} */ (raw)
  const surface = String(o.surface || o.phone_surface || '')
    .trim()
    .toLowerCase()
  if (
    surface !== 'list' &&
    surface !== 'webpage' &&
    surface !== 'remote' &&
    surface !== 'desktop_only' &&
    surface !== 'host'
  ) {
    return null
  }
  const slot = String(o.slot || o.host_slot || '')
    .trim()
  if (surface === 'remote' && !slot) return null
  return { surface, slot }
}

/**
 * Flatten phone.actions from one or more module.json objects.
 *
 * @param {Array<Record<string, unknown> | null | undefined>} manifests
 * @returns {Map<string, { surface: string, slot: string }>}
 */
export function collectPhoneActionPolicies(manifests) {
  /** @type {Map<string, { surface: string, slot: string }>} */
  const out = new Map()
  for (const man of manifests || []) {
    if (!man || typeof man !== 'object') continue
    const phone = man.phone
    if (!phone || typeof phone !== 'object' || Array.isArray(phone)) continue
    const actions = /** @type {Record<string, unknown>} */ (phone).actions
    if (!actions || typeof actions !== 'object' || Array.isArray(actions)) {
      continue
    }
    for (const [actionId, decl] of Object.entries(actions)) {
      const id = String(actionId || '').trim()
      if (!id) continue
      const n = normalizePhoneActionDecl(decl)
      if (n) out.set(id, n)
    }
  }
  return out
}

/**
 * Resolve how the phone should open this leaf.
 *
 * @param {{
 *   actionId: string,
 *   viewModes: unknown,
 *   phoneActions?: Map<string, { surface: string, slot: string }> | Record<string, { surface: string, slot: string }>,
 * }} opts
 * @returns {{
 *   kind: 'standard' | 'list' | 'remote' | 'desktop_only' | 'host' | 'webpage_decl',
 *   slot?: string,
 * }}
 */
export function resolvePhoneOpenKind(opts) {
  const actionId = String(opts.actionId || '').trim()
  const modes = normalizeViewModes(opts.viewModes)
  /** @type {{ surface: string, slot: string } | undefined} */
  let decl
  const map = opts.phoneActions
  if (map instanceof Map) {
    decl = map.get(actionId)
  } else if (map && typeof map === 'object') {
    decl = map[actionId]
  }

  if (decl) {
    if (decl.surface === 'remote') {
      return { kind: 'remote', slot: decl.slot }
    }
    if (decl.surface === 'list') return { kind: 'list' }
    if (decl.surface === 'desktop_only') return { kind: 'desktop_only' }
    if (decl.surface === 'host') return { kind: 'host' }
    if (decl.surface === 'webpage') return { kind: 'webpage_decl' }
  }

  if (modes.some((m) => m.startsWith('sepzok-'))) {
    return { kind: 'host' }
  }

  if (hasUndeclaredCustomPhoneMode(modes)) {
    return { kind: 'desktop_only' }
  }

  return { kind: 'standard' }
}

/**
 * Advertise the same menu tree the node shows.
 * Do not hide desktop_only leaves — operator long-press / chat still needs them,
 * and run opens either a host leaf, remote/list/webpage, or a shared no-run failure
 * (not a phone-only “open on computer” fork).
 *
 * @param {Array<Record<string, unknown>>} menus
 * @param {Map<string, { surface: string, slot: string }> | Record<string, { surface: string, slot: string }> | null | undefined} _phoneActions
 * @param {(actionId: string) => unknown} [_viewModesForAction]
 * @returns {Array<Record<string, unknown>>}
 */
export function filterMenusForPhoneAdvertise(
  menus,
  _phoneActions,
  _viewModesForAction,
) {
  const rows = Array.isArray(menus) ? menus : []
  const kept = []
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    kept.push(/** @type {Record<string, unknown>} */ (raw))
  }
  return pruneEmptyPhoneMenuFolders(kept)
}

/** Always advertise even when empty (matches desktop overlay menu). */
const PINNED_EMPTY_MENU_IDS = new Set(['sv.menu_temp_sessions'])

/**
 * @param {Array<Record<string, unknown>>} menus
 * @returns {Array<Record<string, unknown>>}
 */
export function pruneEmptyPhoneMenuFolders(menus) {
  const rows = Array.isArray(menus) ? menus.slice() : []
  let changed = true
  while (changed) {
    changed = false
    const idsWithParent = new Set()
    for (const m of rows) {
      const parent = m.parent == null || m.parent === '' ? null : String(m.parent)
      if (parent) idsWithParent.add(parent)
    }
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const m = rows[i]
      const actionId = String(m.actionId || m.action_id || '').trim()
      const id = String(m.id || '').trim()
      if (actionId || !id) continue
      if (PINNED_EMPTY_MENU_IDS.has(id)) continue
      // View folders are ordinary menus; keep while materializer may still attach leaves.
      if (id.startsWith('sv.views:')) continue
      if (idsWithParent.has(id)) continue
      rows.splice(i, 1)
      changed = true
    }
  }
  return rows
}
