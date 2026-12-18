/**
 * LAN pair for 我的服务. The phone starts an offer and polls until the
 * computer allows the same code. A missing flag means this service does
 * not offer LAN pair (public host, or no owner account).
 */

export type MineLoginMode = 'pair' | 'password'

export function mineLoginMode(lanPair: boolean): MineLoginMode {
  return lanPair ? 'pair' : 'password'
}

export function mineLanPairFlag(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false
  return (data as { lanPair?: unknown }).lanPair === true
}

export type LanPairStart = {
  offerId: string
  code: string
  expiresAt: number
}

export type LanPairPoll =
  | { status: 'pending'; code: string; expiresAt: number }
  | {
      status: 'accepted'
      token: string
      refreshToken: string
      user: unknown
    }

function trimBase(apiBase: string): string {
  return String(apiBase || '').trim().replace(/\/$/, '')
}

function messageFrom(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const message = (data as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message.trim()
  }
  return fallback
}

export function parseLanPairStart(data: unknown): LanPairStart | null {
  if (!data || typeof data !== 'object') return null
  const row = data as { offerId?: unknown; code?: unknown; expiresAt?: unknown }
  const offerId = typeof row.offerId === 'string' ? row.offerId : ''
  const code = typeof row.code === 'string' ? row.code : ''
  const expiresAt = Number(row.expiresAt)
  if (!/^[0-9a-f]{32}$/.test(offerId) || !/^\d{6}$/.test(code)) return null
  if (!Number.isFinite(expiresAt)) return null
  return { offerId, code, expiresAt }
}

export function parseLanPairPoll(data: unknown): LanPairPoll | null {
  if (!data || typeof data !== 'object') return null
  const row = data as {
    status?: unknown
    code?: unknown
    expiresAt?: unknown
    token?: unknown
    refreshToken?: unknown
    refresh_token?: unknown
    user?: unknown
  }
  if (row.status === 'pending') {
    const code = typeof row.code === 'string' ? row.code : ''
    const expiresAt = Number(row.expiresAt)
    if (!/^\d{6}$/.test(code) || !Number.isFinite(expiresAt)) return null
    return { status: 'pending', code, expiresAt }
  }
  const token = typeof row.token === 'string' ? row.token.trim() : ''
  const refresh =
    typeof row.refreshToken === 'string'
      ? row.refreshToken.trim()
      : typeof row.refresh_token === 'string'
        ? row.refresh_token.trim()
        : ''
  if (!token || refresh.length < 32 || row.user == null) return null
  return { status: 'accepted', token, refreshToken: refresh, user: row.user }
}

export async function fetchMineLanPairFlag(
  apiBase: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const base = trimBase(apiBase)
  let res: Response
  try {
    res = await fetch(`${base}/v1/auth/public-config`, { signal })
  } catch {
    throw new Error('连接失败')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(messageFrom(data, '连接失败'))
  return mineLanPairFlag(data)
}

export async function beginMineLanPair(
  apiBase: string,
  signal?: AbortSignal,
): Promise<LanPairStart> {
  const base = trimBase(apiBase)
  let res: Response
  try {
    res = await fetch(`${base}/v1/auth/lan-pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal,
    })
  } catch {
    throw new Error('连接失败')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(messageFrom(data, '连接失败'))
  const parsed = parseLanPairStart(data)
  if (!parsed) throw new Error('连接失败')
  return parsed
}

export async function pollMineLanPair(
  apiBase: string,
  offerId: string,
  signal?: AbortSignal,
): Promise<LanPairPoll> {
  const base = trimBase(apiBase)
  let res: Response
  try {
    res = await fetch(`${base}/v1/auth/lan-pair/${offerId}`, { signal })
  } catch {
    throw new Error('连接失败')
  }
  const data = await res.json().catch(() => null)
  if (res.status === 404) throw Object.assign(new Error('配对码已过期'), { code: 'expired' })
  if (!res.ok) throw new Error(messageFrom(data, '连接失败'))
  const parsed = parseLanPairPoll(data)
  if (!parsed) throw new Error('连接失败')
  return parsed
}
