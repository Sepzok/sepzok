/**
 * Peer phone opens a space-menu leaf via GET /v1/space-open/:actionId.
 * session-data wraps records as `{ action }` / `{ view }` — unwrap before reading fields.
 * Phone strategy joins module.json phone.actions (see phoneModulePolicy.mjs).
 * View-folder leaves use actionId `sv.open_view:<viewId>` (see spaceNavMenus.mjs).
 */

import {
  buildLoopbackProxyPublicUrl,
  isLoopbackHttpUrl,
  rewriteLoopbackUrlForAdvertise,
} from './loopbackProxy.mjs'
import {
  normalizeViewModes,
  resolvePhoneOpenKind,
} from './phoneModulePolicy.mjs'

export { normalizeViewModes } from './phoneModulePolicy.mjs'
export { rewriteLoopbackUrlForAdvertise } from './loopbackProxy.mjs'

/**
 * @param {unknown} body
 * @returns {Record<string, unknown>}
 */
export function unwrapActionRecord(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  const o = /** @type {Record<string, unknown>} */ (body)
  const inner = o.action
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    return /** @type {Record<string, unknown>} */ (inner)
  }
  return o
}

/**
 * @param {unknown} body
 * @returns {Record<string, unknown>}
 */
export function unwrapViewRecord(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  const o = /** @type {Record<string, unknown>} */ (body)
  const inner = o.view
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    return /** @type {Record<string, unknown>} */ (inner)
  }
  return o
}

/**
 * Phone can show a read-only record list for standard list/form (or declared list).
 * Skip pure host chrome (sepzok-*) and webpage-only pages.
 *
 * @param {unknown} viewModes
 * @param {unknown} resModel
 */
export function isPhoneListSurface(viewModes, resModel) {
  const model = String(resModel || '').trim()
  if (!model) return false
  if (model === 'web_pages.page') return false
  const modes = normalizeViewModes(viewModes)
  if (modes.some((m) => m.startsWith('sepzok-'))) return false
  // Only standard list/form paths — custom immersive needs module.json declaration.
  return modes.some((m) => m === 'list' || m === 'form')
}

function requirePageBase(pageBase) {
  const base = String(pageBase || '').trim()
  if (!/^\/v1\/p\/[0-9a-f]{32}$/.test(base)) {
    throw new Error('space-open page urls need a page ticket base')
  }
  return base
}

/**
 * @param {{
 *   action: Record<string, unknown>,
 *   actionId: string,
 *   spaceId: string,
 *   view?: Record<string, unknown> | null,
 *   advertiseHost?: string,
 *   phoneUiOrigin?: string,
 *   pageBase?: string,
 *   resolvedWebpageUrl?: string,
 *   phoneActions?: Map<string, { surface: string, slot: string }> | Record<string, { surface: string, slot: string }>,
 * }} opts
 */
export function buildSpaceOpenPayload(opts) {
  const action = opts.action || {}
  const actionId = String(opts.actionId || '').trim()
  const spaceId = String(opts.spaceId || '').trim()
  const title = String(action.title || action.name || actionId).trim() || actionId
  const viewModes = normalizeViewModes(action.view_mode ?? action.viewMode)
  const viewId = String(action.view_id || action.viewId || '').trim()
  const resModel = String(action.res_model || action.resModel || '').trim()
  const phoneOrigin = String(opts.phoneUiOrigin || '')
    .trim()
    .replace(/\/+$/, '')

  const openKind = resolvePhoneOpenKind({
    actionId,
    viewModes,
    phoneActions: opts.phoneActions,
  })

  if (openKind.kind === 'desktop_only') {
    // No operator/node fork: same failure when neither side has a run surface.
    // Do not advertise “open on the computer” as the product outcome.
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'unavailable',
        actionId,
        viewId: viewId || null,
        title,
        viewMode: viewModes[0] || null,
        spaceId,
        reason: 'no_run_surface',
      },
    }
  }

  if (openKind.kind === 'remote') {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'remote',
        actionId,
        viewId: viewId || null,
        title,
        viewMode: viewModes[0] || null,
        spaceId,
        slot: openKind.slot,
      },
    }
  }

  if (openKind.kind === 'host') {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'surface',
        actionId,
        viewId: viewId || null,
        title,
        viewMode: viewModes[0] || null,
        spaceId,
      },
    }
  }

  const isWebpage =
    openKind.kind === 'webpage_decl' ||
    viewModes.includes('webpage') ||
    resModel === 'web_pages.page'

  if (isWebpage && viewId) {
    const view = opts.view && typeof opts.view === 'object' ? opts.view : null
    if (!view) {
      return {
        ok: false,
        status: 422,
        body: {
          error: 'space_open_webpage_missing_view',
          actionId,
          viewId,
        },
      }
    }
    const arch =
      view.arch && typeof view.arch === 'object' && !Array.isArray(view.arch)
        ? /** @type {Record<string, unknown>} */ (view.arch)
        : {}
    const rawUrl = String(arch.url || arch.href || '').trim()
    if (!rawUrl) {
      return {
        ok: false,
        status: 422,
        body: {
          error: 'space_open_webpage_missing_url',
          actionId,
          viewId,
        },
      }
    }
    const resolved = String(opts.resolvedWebpageUrl || '').trim()
    // Prefer async resolvePhoneWebpageUrl (LAN probe → proxy). Sync fallback:
    // advertise rewrite first (hubs bind 0.0.0.0); proxy only without advertise.
    const url =
      resolved ||
      (isLoopbackHttpUrl(rawUrl) && phoneOrigin && !opts.advertiseHost
        ? buildLoopbackProxyPublicUrl(phoneOrigin, rawUrl, opts.pageBase || '')
        : rewriteLoopbackUrlForAdvertise(rawUrl, opts.advertiseHost || ''))
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'webpage',
        actionId,
        viewId,
        title,
        url,
        spaceId,
      },
    }
  }

  const wantList =
    openKind.kind === 'list' ||
    (openKind.kind === 'standard' && isPhoneListSurface(viewModes, resModel))

  if (wantList && phoneOrigin) {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'webpage',
        actionId,
        viewId: viewId || null,
        title,
        url: `${phoneOrigin}${requirePageBase(opts.pageBase)}/space-ui/${encodeURIComponent(actionId)}`,
        spaceId,
        viewMode: viewModes.includes('list')
          ? 'list'
          : viewModes[0] || 'list',
      },
    }
  }

  // Declared list without phone origin, or leftover surface.
  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      kind: 'surface',
      actionId,
      viewId: viewId || null,
      title,
      viewMode: viewModes[0] || null,
      spaceId,
    },
  }
}

/**
 * Open a rail「视图」leaf (`sv.open_view:<viewId>`). No session-data action row.
 *
 * @param {{
 *   actionId: string,
 *   viewId: string,
 *   spaceId: string,
 *   title?: string,
 *   phoneActions?: Map<string, { surface: string, slot: string }> | Record<string, { surface: string, slot: string }>,
 * }} opts
 */
export function buildOpenViewSpacePayload(opts) {
  const viewId = String(opts.viewId || '').trim()
  const actionId = String(opts.actionId || '').trim()
  const spaceId = String(opts.spaceId || '').trim()
  const title = String(opts.title || viewId).trim() || viewId
  // Lookup phone.actions by view id (client_actions / registerView id), not the sv.open_view prefix.
  const openKind = resolvePhoneOpenKind({
    actionId: viewId,
    viewModes: [],
    phoneActions: opts.phoneActions,
  })

  if (openKind.kind === 'desktop_only') {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'unavailable',
        actionId,
        viewId,
        title,
        viewMode: viewId,
        spaceId,
        reason: 'no_run_surface',
      },
    }
  }

  if (openKind.kind === 'remote') {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        kind: 'remote',
        actionId,
        viewId,
        title,
        viewMode: viewId,
        spaceId,
        slot: openKind.slot,
      },
    }
  }

  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      kind: 'surface',
      actionId,
      viewId,
      title,
      viewMode: viewId,
      spaceId,
    },
  }
}
