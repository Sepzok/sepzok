/**
 * Per-backend Sepzok cloud sessions. Official and each self-host keep
 * their own token; never copy one backend's token onto another.
 */
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import {
  CLOUD_SESSION_CHANGED_EVENT,
  getCloudRefreshToken,
  getCloudSessionToken,
  setCloudRefreshToken,
  setCloudSessionToken,
} from './prefs.ts'

export const BACKEND_SESSIONS_KEY = 'sepzok.cloud.backendSessions.v1'

export type BackendSession = {
  token: string
  refreshToken?: string | null
}

function loadMap(): Record<string, BackendSession> {
  try {
    const raw = hostStorageGet(BACKEND_SESSIONS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: Record<string, BackendSession> = {}
    for (const [id, value] of Object.entries(parsed || {})) {
      if (!value || typeof value !== 'object') continue
      const row = value as Record<string, unknown>
      if (typeof row.token !== 'string' || !row.token.trim()) continue
      out[id] = {
        token: row.token,
        refreshToken:
          typeof row.refreshToken === 'string' && row.refreshToken.trim()
            ? row.refreshToken
            : null,
      }
    }
    return out
  } catch {
    return {}
  }
}

function saveMap(map: Record<string, BackendSession>): void {
  hostStorageSet(BACKEND_SESSIONS_KEY, JSON.stringify(map))
}

export function getBackendSession(backendId: string): BackendSession | null {
  const id = backendId.trim()
  if (!id) return null
  return loadMap()[id] || null
}

export function getBackendSessionToken(backendId: string): string | null {
  return getBackendSession(backendId)?.token || null
}

export function setBackendSession(
  backendId: string,
  session: BackendSession | null,
): void {
  const id = backendId.trim()
  if (!id) return
  const map = loadMap()
  if (!session || !session.token.trim()) {
    delete map[id]
  } else {
    map[id] = {
      token: session.token,
      refreshToken: session.refreshToken || null,
    }
  }
  saveMap(map)
  // Home cloud panel keys off backend sessions for 我的服务; keep the same bus as prefs.
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(CLOUD_SESSION_CHANGED_EVENT))
  }
}

export function clearBackendSession(backendId: string): void {
  setBackendSession(backendId, null)
}

export function listSignedInBackendIds(): string[] {
  return Object.keys(loadMap())
}

export function persistActiveSessionToBackend(backendId: string | null): void {
  if (!backendId) return
  const token = getCloudSessionToken()
  if (!token) return
  setBackendSession(backendId, {
    token,
    refreshToken: getCloudRefreshToken(),
  })
}

export function loadBackendSessionToActive(
  backendId: string | null,
  opts: { replaceRefresh?: boolean } = {},
): void {
  if (!backendId) {
    setCloudSessionToken(null, 'backend_load_null_id')
    setCloudRefreshToken(null, 'backend_load_null_id')
    return
  }
  const row = getBackendSession(backendId)
  if (!row?.token) {
    setCloudSessionToken(null, `backend_load_empty:${backendId}`)
    setCloudRefreshToken(null, `backend_load_empty:${backendId}`)
    return
  }
  setCloudSessionToken(row.token)
  if (row.refreshToken) setCloudRefreshToken(row.refreshToken)
  else if (opts.replaceRefresh) {
    setCloudRefreshToken(null, `backend_load_empty_refresh:${backendId}`)
  }
}

export function persistAndLoadBackendSession(
  prevBackendId: string | null,
  nextBackendId: string | null,
  opts: { clearActive?: boolean } = {},
): void {
  persistActiveSessionToBackend(prevBackendId)
  if (opts.clearActive) {
    setCloudSessionToken(null, 'backend_clear_active')
    setCloudRefreshToken(null, 'backend_clear_active')
    return
  }
  loadBackendSessionToActive(nextBackendId, {
    replaceRefresh: prevBackendId !== nextBackendId,
  })
}

function peekActiveBackendId(): string | null {
  try {
    const raw = hostStorageGet('sepzok.cloud.service.v1')
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      profile?: string
      activeSelfhostId?: string
      selfhostApiBase?: string
    }
    if (parsed.profile === 'official') return 'cloud-official'
    if (parsed.profile === 'selfhost') {
      const id =
        typeof parsed.activeSelfhostId === 'string' ? parsed.activeSelfhostId.trim() : ''
      if (id) return `cloud-selfhost:${id}`
      return 'cloud-selfhost:default'
    }
    return null
  } catch {
    return null
  }
}

export function mirrorActiveSession(backendId: string | null = peekActiveBackendId()): void {
  if (!backendId) return
  const token = getCloudSessionToken()
  if (!token) {
    clearBackendSession(backendId)
    return
  }
  setBackendSession(backendId, {
    token,
    refreshToken: getCloudRefreshToken(),
  })
}
