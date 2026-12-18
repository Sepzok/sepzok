/**
 * Talk to the Sepzok Vite host for light-app listing.
 * No separate :4541 bridge — the browser cannot read disk; the host already can.
 */

import { hostDownError } from '../../../shared/sepzokHostGate.mjs'
import { t } from './i18n.ts'

export const HOST_BASE_KEY = 'dsh-desktop.hostBase'
export const DEFAULT_HOST_BASE = 'http://127.0.0.1:5173'

export type LightAppRow = {
  id: string
  name: string
  icon: string | null
  updatedAt: number
  /** Owning DSH space when set (light apps as space menus). */
  spaceId?: string | null
  quickActions?: Array<{ id: string; label?: string }>
}

function readKey(key: string, fallback: string): string {
  if (typeof localStorage === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    return trimmed || fallback
  } catch {
    return fallback
  }
}

export function getHostBase(): string {
  return readKey(HOST_BASE_KEY, DEFAULT_HOST_BASE).replace(/\/$/, '')
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  let res: Response
  try {
    res = await fetch(url, { method: 'GET' })
  } catch {
    throw hostDownError()
  }
  let body: Record<string, unknown> = {}
  try {
    body = (await res.json()) as Record<string, unknown>
  } catch {
    body = {}
  }
  if (!res.ok || body.ok === false) {
    const msg =
      (typeof body.error === 'string' && body.error) ||
      t('error.hostStatus', { status: res.status })
    throw new Error(msg)
  }
  return body
}

export async function fetchLightApps(_root?: string): Promise<LightAppRow[]> {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/apps`)
  const apps = Array.isArray(body.apps) ? body.apps : []
  return apps
    .map((row) => {
      if (!row || typeof row !== 'object') return null
      const r = row as Record<string, unknown>
      const id = typeof r.id === 'string' ? r.id : ''
      if (!id) return null
      return {
        id,
        name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : id,
        icon: typeof r.icon === 'string' && r.icon.trim() ? r.icon.trim() : null,
        updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
        spaceId:
          typeof r.spaceId === 'string' && r.spaceId.trim()
            ? r.spaceId.trim()
            : null,
        quickActions: Array.isArray(r.quickActions)
          ? (r.quickActions as Array<{ id?: string; label?: string }>)
              .map((qa) => {
                const qid = typeof qa?.id === 'string' ? qa.id.trim() : ''
                if (!qid) return null
                return {
                  id: qid,
                  label:
                    typeof qa.label === 'string' && qa.label.trim()
                      ? qa.label.trim()
                      : undefined,
                }
              })
              .filter((row): row is { id: string; label?: string } => Boolean(row))
          : [],
      } satisfies LightAppRow
    })
    .filter((row): row is LightAppRow => Boolean(row))
}

/** Active sepzok-data root from the Vite host. */
export async function fetchDataRoot(): Promise<string> {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/config`)
  const root = typeof body.dataRoot === 'string' ? body.dataRoot.trim() : ''
  if (!root) throw new Error(t('error.noDataRootConfig'))
  return root
}

export type ActiveLightApp = {
  appId: string
  name: string
  filesDir: string
  appRoot: string
  metaPath: string
  updatedAt: number
}

async function postJson(
  url: string,
  body: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw hostDownError()
  }
  let parsed: Record<string, unknown> = {}
  try {
    parsed = (await res.json()) as Record<string, unknown>
  } catch {
    parsed = {}
  }
  if (!res.ok || parsed.ok === false) {
    const msg =
      (typeof parsed.error === 'string' && parsed.error) ||
      t('error.hostStatus', { status: res.status })
    throw new Error(msg)
  }
  return parsed
}

function parseActive(raw: unknown): ActiveLightApp | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const appId = typeof row.appId === 'string' ? row.appId.trim() : ''
  const filesDir = typeof row.filesDir === 'string' ? row.filesDir.trim() : ''
  const appRoot = typeof row.appRoot === 'string' ? row.appRoot.trim() : ''
  const metaPath = typeof row.metaPath === 'string' ? row.metaPath.trim() : ''
  if (!appId || !filesDir || !appRoot || !metaPath) return null
  return {
    appId,
    name: typeof row.name === 'string' && row.name.trim() ? row.name.trim() : appId,
    filesDir,
    appRoot,
    metaPath,
    updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : 0,
  }
}

/** Mark Sepzok「我的」as the external-tools develop surface (disk kit cwd). */
export async function setDevelopMineActive(mineActive: boolean): Promise<void> {
  await postJson(`${getHostBase()}/__sepzok_dsh/develop-session`, { mineActive })
}

/**
 * Write resolved scope + cwd for external-tools send (fail-closed if mismatch).
 * Mapping of conversations stays in session-view; this is send-time sidecar only.
 */
export async function setDevelopScope(opts: {
  scope: string | null
  cwd: string | null
  mineActive?: boolean
  appId?: string | null
}): Promise<void> {
  await postJson(`${getHostBase()}/__sepzok_dsh/develop-session`, {
    mineActive: opts.mineActive === true,
    scope: opts.scope,
    cwd: opts.cwd,
    appId: opts.appId ?? null,
  })
}

/** Persist selected light app (host resolves paths from appId only). */
export async function setActiveLightApp(appId: string): Promise<ActiveLightApp> {
  const id = String(appId || '').trim()
  if (!id) throw new Error(t('error.needAppId'))
  const body = await postJson(`${getHostBase()}/__sepzok_dsh/active-app`, { appId: id })
  const active = parseActive(body.active)
  if (!active) throw new Error(t('error.activeAppWrite'))
  return active
}

export async function fetchActiveLightApp(): Promise<ActiveLightApp | null> {
  const body = await fetchJson(`${getHostBase()}/__sepzok_dsh/active-app`)
  return parseActive(body.active)
}

/** Create empty light app via host create-app.mjs; activates it. */
export async function createLightApp(
  name: string,
  spaceId?: string,
): Promise<{
  id: string
  name: string
  spaceId: string
  active: ActiveLightApp
}> {
  const appName = String(name || '').trim()
  if (!appName) throw new Error(t('error.needAppName'))
  const sid =
    typeof spaceId === 'string' && spaceId.trim()
      ? spaceId.trim()
      : 'sepzok:light-apps'
  const body = await postJson(`${getHostBase()}/__sepzok_dsh/apps`, {
    name: appName,
    spaceId: sid,
  })
  const id = typeof body.id === 'string' ? body.id.trim() : ''
  if (!id) throw new Error(t('error.createAppFailed'))
  const active = parseActive(body.active)
  if (!active) throw new Error(t('error.activeAppWrite'))
  const resolvedName =
    typeof body.name === 'string' && body.name.trim() ? body.name.trim() : appName
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('sepzok-dsh-app-created', {
        detail: { id, name: resolvedName, spaceId: sid },
      }),
    )
  }
  return {
    id,
    name: resolvedName,
    spaceId: sid,
    active,
  }
}

export function buildRunUrl(appId: string): string {
  return `${getHostBase()}/?pocket-dsh-run=${encodeURIComponent(appId)}`
}

export function buildStudioUrl(appId: string): string {
  return `${getHostBase()}/?pocket-dsh-studio=${encodeURIComponent(appId)}`
}

/** Real host home grid (AppsIconCell) for the phone frame. */
export function buildHomeUrl(): string {
  return `${getHostBase()}/?pocket-dsh-home=1`
}

/**
 * Real host desktop (DesktopCompositor / macOS grid, up to 8 run phone windows).
 * Dock Home opens a transient launcher popup; opening an app dismisses it.
 * `pocket-dsh-desktop` marks the DSH embed (wallpaper class); `pocket-desktop-grid`
 * enables the compositor.
 */
export function buildDesktopUrl(): string {
  return `${getHostBase()}/?pocket-dsh-desktop=1&pocket-desktop-grid=1`
}

/** @deprecated 我的 left list uses contributor rows; kept for boot/query probes. */
export function buildMineRailUrl(): string {
  return `${getHostBase()}/?pocket-dsh-mine-rail=1`
}

/** 「我的」右栏：本人设备 + 汇合服务. */
export function buildMineAdminUrl(): string {
  return `${getHostBase()}/?pocket-dsh-mine-admin=1`
}

/** Linked apps rail (zone 2 for 互联). Pair confirm lives on admin, not here. */
export function buildLinkedRailUrl(): string {
  return `${getHostBase()}/?pocket-dsh-linked-rail=1`
}

/** Linked management + host-wide pair/claim confirm (zone 4 for 互联). */
export function buildLinkedAdminUrl(): string {
  return `${getHostBase()}/?pocket-dsh-linked-admin=1`
}

/** Must match host `src/dsh/dshHomeBridge.ts`. */
export const DSH_HOME_MESSAGE_SOURCE = 'sepzok-dsh-home'

export function readDshHomeOpenAppId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (row.source !== DSH_HOME_MESSAGE_SOURCE || row.type !== 'open') return null
  const id = typeof row.appId === 'string' ? row.appId.trim() : ''
  return id || null
}

export function isDshHomeOpenMineCloudMessage(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return (
    row.source === DSH_HOME_MESSAGE_SOURCE && row.type === 'open-mine-cloud'
  )
}

/** Desktop Edit →「我的」3栏 select. Must match host dshHomeBridge. */
export function readDshHomeSelectMineAppId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (
    row.source !== DSH_HOME_MESSAGE_SOURCE ||
    row.type !== 'select-mine-app'
  ) {
    return null
  }
  const id = typeof row.appId === 'string' ? row.appId.trim() : ''
  return id || null
}

/** Must match host `src/dsh/dshPhoneNav.ts`. */
export const DSH_PHONE_NAV_SOURCE = 'sepzok-dsh-phone-nav'

export type DshPhoneNavAction = 'back' | 'home' | 'recent' | 'reload'

export type DshPhoneNavMessage = {
  source: typeof DSH_PHONE_NAV_SOURCE
  type: 'phone-nav'
  action: DshPhoneNavAction
}

export function postDshPhoneNav(
  action: DshPhoneNavAction,
  target: Window | null,
  targetOrigin = '*',
): void {
  if (!target) return
  try {
    if (typeof window !== 'undefined' && target === window) return
  } catch {
    /* non-browser */
  }
  const message: DshPhoneNavMessage = {
    source: DSH_PHONE_NAV_SOURCE,
    type: 'phone-nav',
    action,
  }
  target.postMessage(message, targetOrigin)
}
