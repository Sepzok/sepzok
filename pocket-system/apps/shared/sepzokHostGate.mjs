/**
 * One Sepzok Vite host (5173). Light apps, node list, and replica are routes
 * on that process. Start goes through the existing session-data task only.
 */

export const HOST_TASK_ID = 'sepzok-vite-host'
export const HOST_TASK_SPACE_ID = 'sepzok:light-apps'
export const HOST_DOWN_CODE = 'host_down'
export const HOST_START_UNREACHABLE = 'host_start_unreachable'
export const HOST_START_FAILED = 'host_start_failed'

const DATA_BASE_KEY = 'dsh-session-view.dataBase'
const DEFAULT_DATA_BASE = 'http://127.0.0.1:4531'

export function hostDownError() {
  const err = new Error(HOST_DOWN_CODE)
  err.code = HOST_DOWN_CODE
  err.name = 'HostDownError'
  return err
}

export function isHostDown(err) {
  return Boolean(err && typeof err === 'object' && err.code === HOST_DOWN_CODE)
}

export function sessionDataBase() {
  try {
    const raw = globalThis.localStorage?.getItem(DATA_BASE_KEY)
    if (typeof raw === 'string' && raw.trim()) return raw.trim().replace(/\/$/, '')
  } catch {
    /* ignore */
  }
  return DEFAULT_DATA_BASE
}

/**
 * @param {string} base
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [opts]
 * @returns {Promise<'up' | 'down'>}
 */
export async function probeSepzokHost(base, opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch.bind(globalThis)
  const root = String(base || '').replace(/\/$/, '')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 700)
  try {
    const res = await fetchImpl(`${root}/__sepzok_dsh/ok`, { signal: ctrl.signal })
    return res.ok ? 'up' : 'down'
  } catch {
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

/**
 * @param {{ fetchImpl?: typeof fetch, dataBase?: string }} [opts]
 */
export async function startSepzokHost(opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch.bind(globalThis)
  const dataBase = String(opts.dataBase || sessionDataBase()).replace(/\/$/, '')
  let res
  try {
    res = await fetchImpl(`${dataBase}/v1/tasks/${HOST_TASK_ID}/start`, {
      method: 'POST',
      headers: {
        'x-user-id': 'admin',
        'x-user-groups': 'base.group_system,base.group_user',
        'x-space-id': HOST_TASK_SPACE_ID,
      },
    })
  } catch {
    const err = new Error(HOST_START_UNREACHABLE)
    err.code = HOST_START_UNREACHABLE
    throw err
  }
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const body = await res.json()
      const msg =
        body && typeof body === 'object'
          ? body.error || body.title
          : ''
      if (typeof msg === 'string' && msg.trim() && !/failed to fetch/i.test(msg)) {
        detail = msg.trim()
      }
    } catch {
      /* keep status */
    }
    const err = new Error(detail)
    err.code = HOST_START_FAILED
    throw err
  }
}
