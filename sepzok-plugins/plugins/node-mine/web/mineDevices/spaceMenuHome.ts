/** Peer advertises space_menu_home → Mine home shows session-data menu grid. */

import {
  isSepzokOfficialUrl,
  officialNetworkAllowed,
} from '../../../../src/lib/cloud/officialNetwork.ts'
import {
  isOpenAppReplicaAvailable,
  peerGetJson,
} from '../../../../src/lib/replicaBridge.ts'
import { currentHostOrigin, peerFrameUrl } from './peerSpaceSurface.ts'
import { notePeerOwnerBind } from './store.ts'
import type { PeerJsonResult, PeerSpaceMenuHome, PeerSpaceOpenFailure, PeerSpaceOpenResult, SpaceMenuRow } from '../../../../src/lib/mineBridge.ts'
export type { PeerJsonResult, PeerSpaceMenuHome, PeerSpaceOpen, PeerSpaceOpenFailure, PeerSpaceOpenResult, SpaceMenuRow } from '../../../../src/lib/mineBridge.ts'











function invalidOpen(error: string): PeerSpaceOpenFailure {
  return { ok: false, reason: 'invalid', error }
}

function normalizeOrigin(origin: string): string {
  return String(origin || '')
    .trim()
    .replace(/\/+$/, '')
}

/**
 * Chrome before 103 (common on older Android System WebView) has no
 * AbortSignal.timeout — calling it throws and used to skip the whole probe.
 */
export function abortSignalAfter(ms: number): AbortSignal {
  const timeout = (AbortSignal as { timeout?: (n: number) => AbortSignal }).timeout
  if (typeof timeout === 'function') return timeout.call(AbortSignal, ms)
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  const { signal } = ac
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(t)
    },
    { once: true },
  )
  return signal
}



function rememberOwnerBind(
  base: string,
  path: string,
  body: Record<string, unknown>,
): void {
  if (path !== '/v1') return
  const capabilities = body.capabilities
  const ownerBind =
    !!capabilities &&
    typeof capabilities === 'object' &&
    !Array.isArray(capabilities) &&
    (capabilities as { owner_bind?: unknown }).owner_bind === true
  notePeerOwnerBind(base, ownerBind)
}

async function readPeerJson(
  peerOrigin: string,
  path: string,
): Promise<PeerJsonResult> {
  const base = normalizeOrigin(peerOrigin)
  if (!base) return { ok: false, reason: 'bad_origin', error: '' }
  if (!officialNetworkAllowed() && isSepzokOfficialUrl(base)) {
    return { ok: false, reason: 'bad_origin', error: '' }
  }
  // Installed app: HTTPS WebView cannot fetch cleartext LAN — go native only.
  if (isOpenAppReplicaAvailable()) {
    const native = await peerGetJson(base, path)
    if (native.ok) rememberOwnerBind(base, path, native.body)
    return native
  }
  try {
    const res = await fetch(`${base}${path}`, {
      signal: abortSignalAfter(path === '/v1' ? 5000 : 8000),
    })
    if (!res.ok) {
      return { ok: false, reason: 'rejected', error: `HTTP ${res.status}` }
    }
    const body = (await res.json()) as unknown
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, reason: 'invalid', error: 'body is not an object' }
    }
    const record = body as Record<string, unknown>
    rememberOwnerBind(base, path, record)
    return { ok: true, body: record }
  } catch (err) {
    return {
      ok: false,
      reason: 'unreachable',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function probePeerSpaceMenuHome(
  peerOrigin: string,
): Promise<boolean> {
  const res = await readPeerJson(peerOrigin, '/v1')
  if (res.ok === false) return false
  const capabilities = res.body.capabilities as
    | { space_menu_home?: unknown }
    | undefined
  return capabilities?.space_menu_home === true
}

export async function fetchPeerSpaceMenus(
  peerOrigin: string,
): Promise<PeerSpaceMenuHome | null> {
  const res = await readPeerJson(peerOrigin, '/v1/space-menus')
  if (res.ok === false) return null
  const body = res.body
  if (body.ok === false) return null
  const spaceId = String(body.spaceId || '').trim()
  if (!spaceId) return null
  const spacePathRaw = String(
    body.spacePath || body.space_path || body.path || '',
  ).trim()
  const spacePath = spacePathRaw || null
  const raw = Array.isArray(body.menus) ? body.menus : []
  const menus: SpaceMenuRow[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const m = item as Record<string, unknown>
    const id = String(m.id || '').trim()
    if (!id) continue
    menus.push({
      id,
      title: String(m.title || m.name || id),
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
    })
  }
  return { spaceId, spacePath, menus }
}

export async function fetchPeerSpaceOpen(
  peerOrigin: string,
  actionIdRaw: string,
): Promise<PeerSpaceOpenResult> {
  const actionId = String(actionIdRaw || '').trim()
  if (!actionId) return { ok: false, reason: 'no_action', error: '' }
  const res = await readPeerJson(
    peerOrigin,
    `/v1/space-open/${encodeURIComponent(actionId)}`,
  )
  if (res.ok === false) return res
  const body = res.body
  if (body.ok === false) {
    return {
      ok: false,
      reason: 'rejected',
      error: typeof body.error === 'string' ? body.error : 'ok=false',
    }
  }
  const kind = String(body.kind || '').trim()
  const title = String(body.title || actionId).trim() || actionId
  const id = String(body.actionId || actionId).trim() || actionId
  if (kind === 'webpage') {
    const url = String(body.url || '').trim()
    if (!url) return invalidOpen('webpage without url')
    const framed = peerFrameUrl(url, currentHostOrigin())
    if (!framed) return invalidOpen('webpage url must be an absolute http(s) address on another origin')
    return {
      ok: true,
      kind: 'webpage',
      actionId: id,
      title,
      url: framed,
      viewId: body.viewId ? String(body.viewId) : undefined,
      spaceId: body.spaceId ? String(body.spaceId) : undefined,
    }
  }
  if (kind === 'surface') {
    return {
      ok: true,
      kind: 'surface',
      actionId: id,
      title,
      viewId: body.viewId == null ? null : String(body.viewId),
      viewMode: body.viewMode == null ? null : String(body.viewMode),
      spaceId: body.spaceId ? String(body.spaceId) : undefined,
    }
  }
  if (kind === 'remote') {
    const slot = String(body.slot || '').trim()
    if (!slot) return invalidOpen('remote without slot')
    return {
      ok: true,
      kind: 'remote',
      actionId: id,
      title,
      slot,
      viewId: body.viewId == null ? null : String(body.viewId),
      viewMode: body.viewMode == null ? null : String(body.viewMode),
      spaceId: body.spaceId ? String(body.spaceId) : undefined,
    }
  }
  if (kind === 'unavailable') {
    return {
      ok: true,
      kind: 'unavailable',
      actionId: id,
      title,
      reason: body.reason ? String(body.reason) : 'no_run_surface',
      viewMode: body.viewMode == null ? null : String(body.viewMode),
      spaceId: body.spaceId ? String(body.spaceId) : undefined,
    }
  }
  return invalidOpen(`unknown kind "${kind}"`)
}
