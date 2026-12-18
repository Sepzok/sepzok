import { hostDownError } from '../../../shared/sepzokHostGate.mjs'

const PREFIX = '/__sepzok_saas'

/** Same key as sepzok-dsh-desktop — Vite host that mounts /__sepzok_saas. */
const HOST_BASE_KEY = 'dsh-desktop.hostBase'
const DEFAULT_HOST_BASE = 'http://127.0.0.1:5173'

function getHostBase(): string {
  if (typeof window === 'undefined') return DEFAULT_HOST_BASE
  try {
    const raw = localStorage.getItem(HOST_BASE_KEY)
    const trimmed = typeof raw === 'string' ? raw.trim() : ''
    if (trimmed) return trimmed.replace(/\/$/, '')
  } catch {
    /* ignore */
  }
  // Lab page on Vite itself: same origin.
  if (typeof window.location?.port === 'string' && window.location.port === '5173') {
    return window.location.origin
  }
  return DEFAULT_HOST_BASE
}

async function req(path: string, init?: RequestInit) {
  const base = getHostBase()
  let res: Response
  try {
    res = await fetch(`${base}${PREFIX}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init?.headers || {}),
      },
    })
  } catch {
    throw hostDownError()
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok || body?.ok === false) {
    throw new Error(body?.error || `HTTP ${res.status}`)
  }
  return body
}

export type ServiceRow = {
  name: string
  httpsOrigin: string
  spaceId?: string | null
  status: string
  statusLabel: string
  pidAlive?: boolean
  hasIdentity?: boolean
}

export async function listServices(): Promise<ServiceRow[]> {
  const body = await req('/list')
  return Array.isArray(body.services) ? body.services : []
}

export async function createService(name: string, httpsOrigin: string) {
  return req('/create', {
    method: 'POST',
    body: JSON.stringify({ name, httpsOrigin }),
  })
}

export async function listLanCandidates(): Promise<string[]> {
  const body = await req('/lan-candidates')
  return Array.isArray(body.hosts) ? body.hosts.map((h: unknown) => String(h)) : []
}

export async function startService(name: string, advertiseHost?: string) {
  return req('/start', {
    method: 'POST',
    body: JSON.stringify({ name, advertiseHost }),
  })
}

export async function stopService(name: string) {
  return req('/stop', { method: 'POST', body: JSON.stringify({ name }) })
}

export async function fetchCode(name: string): Promise<string> {
  const body = await req('/code', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
  return String(body.code || '')
}

export type PairOfferRow = {
  offer_id: string
  from_origin: string
  display_name: string
  pair_code: string
  short_code?: string
}

export async function fetchPairInbox(name: string): Promise<PairOfferRow[]> {
  const body = await req('/pair-inbox', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
  return Array.isArray(body.offers) ? body.offers : []
}

export async function acceptPairOffer(name: string, offerId: string) {
  return req('/accept-pair', {
    method: 'POST',
    body: JSON.stringify({ name, offer_id: offerId }),
  })
}

export async function rejectPairOffer(name: string, offerId: string) {
  return req('/reject-pair', {
    method: 'POST',
    body: JSON.stringify({ name, offer_id: offerId }),
  })
}

export async function fetchServiceBySpace(
  spaceId: string,
): Promise<ServiceRow | null> {
  const body = await req('/by-space', {
    method: 'POST',
    body: JSON.stringify({ spaceId }),
  })
  return body.service && typeof body.service === 'object'
    ? (body.service as ServiceRow)
    : null
}

export async function ensureSpaceService(
  spaceId: string,
  httpsOrigin: string,
  title?: string,
) {
  return req('/ensure-space', {
    method: 'POST',
    body: JSON.stringify({ spaceId, httpsOrigin, title }),
  })
}

export async function startServiceBySpace(spaceId: string, advertiseHost?: string) {
  return req('/start-by-space', {
    method: 'POST',
    body: JSON.stringify({ spaceId, advertiseHost }),
  })
}

export async function stopServiceBySpace(spaceId: string) {
  return req('/stop-by-space', {
    method: 'POST',
    body: JSON.stringify({ spaceId }),
  })
}

export async function fetchCodeBySpace(spaceId: string): Promise<string> {
  const body = await req('/code-by-space', {
    method: 'POST',
    body: JSON.stringify({ spaceId }),
  })
  return String(body.code || '')
}

export { PREFIX as SAAS_API_PREFIX, getHostBase as getSaasHostBase }
