/**
 * Allowlisted session-data verbs → HTTP against loopback dsh-session-data.
 * Callers never supply baseUrl, user headers, or arbitrary paths.
 */
import {
  SESSION_DATA_LOCAL_ORIGIN,
  SESSION_DATA_SLOT,
} from '../../../src/lib/meshBridge.ts'

export { SESSION_DATA_LOCAL_ORIGIN, SESSION_DATA_SLOT }

export const SESSION_DATA_BASE = 'http://127.0.0.1:4531'

export const SESSION_GROUP_READ = 'base.group_session_read'
export const SESSION_GROUP_WRITE = 'base.group_session_write'

export type SessionDataReadVerb = 'search' | 'read' | 'listSpaces'
export type SessionDataWriteVerb = 'create' | 'write' | 'unlink' | 'ensureIdentity'
export type SessionDataVerb = SessionDataReadVerb | SessionDataWriteVerb

const READ_VERBS = new Set<string>(['search', 'read', 'listSpaces'])
const WRITE_VERBS = new Set<string>([
  'create',
  'write',
  'unlink',
  'ensureIdentity',
])

const REJECTED_VERBS = new Set([
  'modules.install',
  'modules.uninstall',
  'tasks.start',
  'tasks.stop',
  'views.write',
  'menus.write',
])

export function isSessionDataWriteVerb(verb: string): boolean {
  return WRITE_VERBS.has(verb)
}

export function isSessionDataReadVerb(verb: string): boolean {
  return READ_VERBS.has(verb)
}

/**
 * Fetch `Headers` only accept ByteString (code points ≤ 255). Chinese app
 * display names must not go on the wire as raw UTF-16 — that throws before
 * the request leaves the browser / Node fetch. Keep the full name in JSON
 * bodies (ensureIdentity); header falls back to the ASCII caller id.
 */
export function sessionDataHeaderName(
  name: string,
  fallbackId: string,
): string {
  const id = String(fallbackId || '').trim() || 'caller'
  const n = String(name || '').trim()
  if (!n) return id
  for (let i = 0; i < n.length; i += 1) {
    if (n.charCodeAt(i) > 255) return id
  }
  return n
}

/** Reject path-traversal / join injection in model or record ids. */
export function assertSafeSessionIdPart(value: string, label: string): string {
  const s = String(value || '').trim()
  if (!s) {
    throw Object.assign(new Error(`${label} 不能为空`), {
      code: 'bad_id',
      status: 400,
    })
  }
  if (
    s.includes('/') ||
    s.includes('\\') ||
    s.includes('..') ||
    s.includes('\0')
  ) {
    throw Object.assign(new Error(`${label} 不合法`), {
      code: 'bad_id',
      status: 400,
    })
  }
  return s
}

export type SessionDataHttpPlan = {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  path: string
  query?: Record<string, string>
  body?: Record<string, unknown>
  headers: Record<string, string>
}

/**
 * Map a verb + args to a single allowlisted HTTP call.
 * Ignores any caller baseUrl / host / port / user headers in `raw`.
 */
export function planSessionDataHttp(
  verb: string,
  args: Record<string, unknown>,
  opts: {
    spaceId: string
    callerId: string
    callerName: string
    /** When true, ensureIdentity may set write group; otherwise only read. */
    allowWrite: boolean
  },
): SessionDataHttpPlan {
  if (REJECTED_VERBS.has(verb) || verb.includes('/')) {
    throw Object.assign(new Error('不允许的操作'), {
      code: 'verb_rejected',
      status: 403,
    })
  }
  if (!READ_VERBS.has(verb) && !WRITE_VERBS.has(verb)) {
    throw Object.assign(new Error('未知操作'), {
      code: 'verb_unknown',
      status: 400,
    })
  }
  if (WRITE_VERBS.has(verb) && !opts.allowWrite && verb !== 'ensureIdentity') {
    throw Object.assign(new Error('没有修改授权'), {
      code: 'write_denied',
      status: 403,
    })
  }

  // Strip spoofable transport fields — never forward.
  const {
    baseUrl: _b,
    host: _h,
    port: _p,
    path: _path,
    headers: _hdr,
    'x-user-id': _uid,
    'x-user-groups': _ug,
    'x-user-name': _un,
    ...safe
  } = args

  void _b
  void _h
  void _p
  void _path
  void _hdr
  void _uid
  void _ug
  void _un

  const callerId = assertSafeSessionIdPart(opts.callerId, '调用方')
  if (callerId === 'admin') {
    throw Object.assign(new Error('调用方不能是管理员身份'), {
      code: 'bad_caller',
      status: 403,
    })
  }
  const callerName = String(opts.callerName || callerId).trim() || callerId
  const headerName = sessionDataHeaderName(callerName, callerId)

  if (verb === 'listSpaces') {
    return {
      method: 'GET',
      path: '/v1/spaces',
      headers: { 'content-type': 'application/json' },
    }
  }

  const spaceId = assertSafeSessionIdPart(opts.spaceId, '空间')
  const commonHeaders: Record<string, string> = {
    'x-space-id': spaceId,
    'content-type': 'application/json',
  }

  if (verb === 'ensureIdentity') {
    const groups = opts.allowWrite
      ? [SESSION_GROUP_READ, SESSION_GROUP_WRITE]
      : [SESSION_GROUP_READ]
    return {
      method: 'POST',
      path: '/v1/users/ensure',
      headers: {
        ...commonHeaders,
        'x-user-id': 'admin',
        'x-user-name': 'admin',
      },
      body: {
        id: callerId,
        name: callerName,
        groupIds: groups,
        preserveWriteGroup: !opts.allowWrite,
      },
    }
  }

  const model = assertSafeSessionIdPart(String(safe.model || ''), '模型')

  if (verb === 'search') {
    const domain = safe.domain
    const query: Record<string, string> = {}
    if (domain != null) query.domain = JSON.stringify(domain)
    if (safe.limit != null) query.limit = String(Number(safe.limit) || 80)
    if (safe.offset != null) query.offset = String(Number(safe.offset) || 0)
    return {
      method: 'GET',
      path: `/v1/models/${encodeURIComponent(model)}/search`,
      query,
      headers: {
        ...commonHeaders,
        'x-user-id': callerId,
        'x-user-name': headerName,
      },
    }
  }

  if (verb === 'read') {
    const id = assertSafeSessionIdPart(String(safe.id || ''), '记录')
    return {
      method: 'GET',
      path: `/v1/models/${encodeURIComponent(model)}/records/${encodeURIComponent(id)}`,
      headers: {
        ...commonHeaders,
        'x-user-id': callerId,
        'x-user-name': headerName,
      },
    }
  }

  if (verb === 'create') {
    const values =
      safe.values && typeof safe.values === 'object'
        ? (safe.values as Record<string, unknown>)
        : {}
    return {
      method: 'POST',
      path: `/v1/models/${encodeURIComponent(model)}/records`,
      headers: {
        ...commonHeaders,
        'x-user-id': callerId,
        'x-user-name': headerName,
      },
      body: values,
    }
  }

  if (verb === 'write') {
    const id = assertSafeSessionIdPart(String(safe.id || ''), '记录')
    const values =
      safe.values && typeof safe.values === 'object'
        ? (safe.values as Record<string, unknown>)
        : {}
    return {
      method: 'PATCH',
      path: `/v1/models/${encodeURIComponent(model)}/records/${encodeURIComponent(id)}`,
      headers: {
        ...commonHeaders,
        'x-user-id': callerId,
        'x-user-name': headerName,
      },
      body: values,
    }
  }

  if (verb === 'unlink') {
    const id = assertSafeSessionIdPart(String(safe.id || ''), '记录')
    return {
      method: 'DELETE',
      path: `/v1/models/${encodeURIComponent(model)}/records/${encodeURIComponent(id)}`,
      headers: {
        ...commonHeaders,
        'x-user-id': callerId,
        'x-user-name': headerName,
      },
    }
  }

  throw Object.assign(new Error('未知操作'), {
    code: 'verb_unknown',
    status: 400,
  })
}

export async function probeSessionDataHealth(
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await fetchImpl(`${SESSION_DATA_BASE}/health`, {
      method: 'GET',
    })
    if (!res.ok) return false
    const body = (await res.json()) as { ok?: boolean; apiVersion?: string }
    return body?.ok === true && String(body.apiVersion || '') === '0.2'
  } catch {
    return false
  }
}

export async function executeSessionDataHttp(
  plan: SessionDataHttpPlan,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const url = new URL(plan.path, SESSION_DATA_BASE)
  if (plan.query) {
    for (const [k, v] of Object.entries(plan.query)) {
      url.searchParams.set(k, v)
    }
  }
  try {
    const res = await fetchImpl(url.toString(), {
      method: plan.method,
      headers: plan.headers,
      body:
        plan.body != null && plan.method !== 'GET' && plan.method !== 'DELETE'
          ? JSON.stringify(plan.body)
          : undefined,
    })
    let body: Record<string, unknown> = {}
    try {
      const parsed = await res.json()
      if (parsed && typeof parsed === 'object') {
        body = parsed as Record<string, unknown>
      }
    } catch {
      body = {}
    }
    return { ok: res.ok, status: res.status, body }
  } catch (err) {
    return {
      ok: false,
      status: 502,
      body: {
        error: err instanceof Error ? err.message : String(err),
        code: 'session_data_unreachable',
      },
    }
  }
}
