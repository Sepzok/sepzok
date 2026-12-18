/**
 * Light apps as space top-level menus (sepzok.app.<id>).
 * Seeded menus stay in modules/sepzok; app menus are written at runtime.
 */

import { fetchLightApps, type LightAppRow } from './bridgeClient.ts'

export const LEGACY_SEPZOK_SPACE_ID = 'sepzok:light-apps'

const MIGRATE_FLAG = 'sepzok-dsh-app-menus-migrated-v1'
const PHONE_MIGRATE_FLAG = 'dsh-desktop.migratedSepzokPhoneAppActions.v2'
const APP_ACTION_PREFIX = 'sepzok.app.'
const APP_RUN_VIEW_MODE = 'sepzok-app-run'
/** Pre–app-run client_action id; rewrite overlay once so menus stop inventing CRUD list. */
const LEGACY_PHONE_VIEW_MODE = 'sepzok-phone'
const LEGACY_APP_ACTION_RES_MODEL = 'sepzok.light_app'

/** Seed actions that used to share sepzok-phone; map to dedicated host modes. */
const HOST_ACTION_MODE: Record<string, string> = {
  'sepzok.action_enter_studio': 'sepzok-studio',
  'sepzok.action_discover': 'sepzok-discover',
  'sepzok.action_settings': 'sepzok-settings',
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

function appMenuId(appId: string): string {
  return `sepzok.app.${appId}`
}

function appActionId(appId: string): string {
  return `sepzok.app.${appId}`
}

async function postJson(
  path: string,
  spaceId: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${resolveDataBase()}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Accept: 'application/json',
      'x-space-id': spaceId,
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
    },
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new Error(
      String(json.title || json.error || `HTTP ${res.status}`),
    )
  }
  return json
}

async function listMenus(spaceId: string): Promise<Array<{ id: string }>> {
  const res = await fetch(`${resolveDataBase()}/v1/menus`, {
    headers: {
      Accept: 'application/json',
      'x-space-id': spaceId,
    },
  })
  const body = (await res.json().catch(() => ({}))) as {
    menus?: Array<{ id?: string }>
  }
  if (!res.ok) return []
  return Array.isArray(body.menus)
    ? body.menus.map((m) => ({ id: String(m.id || '') }))
    : []
}

type ListedAction = {
  id?: string
  view_mode?: string | string[]
  res_model?: string
}

function viewModesOf(action: ListedAction): string[] {
  const raw = action.view_mode
  if (Array.isArray(raw)) return raw.map(String)
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

async function listActions(spaceId: string): Promise<ListedAction[]> {
  const res = await fetch(`${resolveDataBase()}/v1/actions`, {
    headers: {
      Accept: 'application/json',
      'x-space-id': spaceId,
    },
  })
  const body = (await res.json().catch(() => ({}))) as {
    actions?: ListedAction[]
  }
  if (!res.ok) {
    throw new Error(`list actions HTTP ${res.status}`)
  }
  return Array.isArray(body.actions) ? body.actions : []
}

/**
 * App-run / host leaves need sepzok client_actions in caps. Contrib spaces
 * (light-apps / saas) can exist with the module uninstalled — install before
 * writing view_mode that the openable gate and leaf resolver require.
 */
export async function ensureSepzokModuleInstalled(
  spaceId: string,
): Promise<void> {
  const sid = String(spaceId || '').trim()
  if (!sid) return
  const res = await fetch(`${resolveDataBase()}/v1/modules/sepzok/install`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Accept: 'application/json',
      'x-space-id': sid,
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
    },
    body: '{}',
  })
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
    throw new Error(
      String(json.title || json.error || `install sepzok HTTP ${res.status}`),
    )
  }
}

async function patchAction(
  spaceId: string,
  actionId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const res = await fetch(
    `${resolveDataBase()}/v1/actions/${encodeURIComponent(actionId)}`,
    {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        Accept: 'application/json',
        'x-space-id': spaceId,
        'x-user-id': 'admin',
        'x-user-groups': 'base.group_system,base.group_user',
      },
      body: JSON.stringify(patch),
    },
  )
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    throw new Error(
      String(json.title || json.error || `HTTP ${res.status}`),
    )
  }
}

/** Ensure one top-level menu + action for a light app in the space. */
export async function ensureAppMenu(
  spaceId: string,
  app: { id: string; name: string },
): Promise<void> {
  const sid = String(spaceId || '').trim()
  const appId = String(app.id || '').trim()
  if (!sid || !appId) return
  await ensureSepzokModuleInstalled(sid)
  const menuId = appMenuId(appId)
  const actionId = appActionId(appId)
  const existing = await listMenus(sid)
  if (existing.some((m) => m.id === menuId)) return
  try {
    await postJson('/v1/actions', sid, {
      id: actionId,
      title: app.name,
      res_model: 'sepzok.light_app',
      view_mode: ['sepzok-app-run'],
      domain: [],
    })
  } catch {
    /* action may already exist */
  }
  await postJson('/v1/menus', sid, {
    id: menuId,
    title: app.name,
    parent: null,
    sequence: 100,
    actionId,
  })
}

/** One-shot: attach global light apps as menus on the legacy Sepzok space. */
export async function migrateGlobalAppsToSepzokSpace(
  apps?: LightAppRow[],
): Promise<{ migrated: number }> {
  try {
    if (typeof localStorage !== 'undefined') {
      if (localStorage.getItem(MIGRATE_FLAG) === '1') {
        return { migrated: 0 }
      }
    }
  } catch {
    /* ignore */
  }
  const list = apps || (await fetchLightApps())
  let n = 0
  for (const app of list) {
    await ensureAppMenu(LEGACY_SEPZOK_SPACE_ID, app)
    n += 1
  }
  try {
    localStorage.setItem(MIGRATE_FLAG, '1')
  } catch {
    /* ignore */
  }
  return { migrated: n }
}

/** After create: write menu on the given space (default legacy Sepzok space). */
export async function registerCreatedAppMenu(
  app: { id: string; name: string },
  spaceId: string = LEGACY_SEPZOK_SPACE_ID,
): Promise<void> {
  await ensureAppMenu(spaceId, app)
}

async function listSpaceIds(): Promise<string[]> {
  const res = await fetch(`${resolveDataBase()}/v1/spaces`, {
    headers: { Accept: 'application/json' },
  })
  const body = (await res.json().catch(() => ({}))) as {
    spaces?: Array<{ id?: string; hidden?: boolean }>
  }
  if (!res.ok) return [LEGACY_SEPZOK_SPACE_ID]
  const ids = (body.spaces || [])
    .filter((s) => !s.hidden)
    .map((s) => String(s.id || '').trim())
    .filter(Boolean)
  return ids.length ? ids : [LEGACY_SEPZOK_SPACE_ID]
}

async function migratePhoneActionsInSpace(
  spaceId: string,
): Promise<number> {
  const actions = await listActions(spaceId)
  let patched = 0
  for (const action of actions) {
    const id = typeof action?.id === 'string' ? action.id : ''
    const modes = viewModesOf(action)
    if (!modes.includes(LEGACY_PHONE_VIEW_MODE)) continue

    let nextModes: string[] | null = null
    let resModelPatch: Record<string, unknown> = {}
    if (id.startsWith(APP_ACTION_PREFIX)) {
      nextModes = modes.map((m) =>
        m === LEGACY_PHONE_VIEW_MODE ? APP_RUN_VIEW_MODE : m,
      )
      if (!action.res_model) {
        resModelPatch = { res_model: LEGACY_APP_ACTION_RES_MODEL }
      }
    } else if (HOST_ACTION_MODE[id]) {
      const target = HOST_ACTION_MODE[id]
      nextModes = modes.map((m) =>
        m === LEGACY_PHONE_VIEW_MODE ? target : m,
      )
    }
    if (!nextModes) continue
    await patchAction(spaceId, id, {
      view_mode: nextModes,
      ...resModelPatch,
    })
    patched += 1
  }
  return patched
}

/** Contrib roots that must keep sepzok installed for app-run leaves. */
const SEPZOK_ENSURE_SPACE_IDS = new Set(['sepzok:light-apps', 'sepzok:saas'])

/**
 * One-shot: rewrite overlay actions still on legacy `sepzok-phone` to the
 * contemporary mode (app-run for light apps; studio/discover/settings for host leaves).
 * Runs across non-hidden spaces. Failures throw; incomplete rewrite leaves flag unset.
 * Does not install sepzok on every project space — only contrib roots (or an
 * explicit spaceId argument) get ensureSepzokModuleInstalled.
 */
export async function migratePhoneAppActionsToAppRun(
  spaceId?: string,
): Promise<{ patched: number }> {
  try {
    if (
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(PHONE_MIGRATE_FLAG) === '1'
    ) {
      return { patched: 0 }
    }
  } catch {
    /* ignore */
  }
  const ids = spaceId ? [spaceId] : await listSpaceIds()
  let patched = 0
  for (const id of ids) {
    if (spaceId || SEPZOK_ENSURE_SPACE_IDS.has(id)) {
      await ensureSepzokModuleInstalled(id)
    }
    patched += await migratePhoneActionsInSpace(id)
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHONE_MIGRATE_FLAG, '1')
    }
  } catch {
    /* ignore */
  }
  return { patched }
}
