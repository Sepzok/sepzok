/**
 * Host handler for sepzok.session postMessage bridge.
 */
import {
  closeSessionDataBinding,
  openSessionDataBinding,
  runSessionDataVerb,
  type SessionDataBinding,
} from '../meshBridge.ts'

export type SessionBridgeRequest = {
  source: 'sepzok-session'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

const bindings = new WeakMap<object, SessionDataBinding>()

export function isSessionBridgeRequest(data: unknown): data is SessionBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as Record<string, unknown>
  return d.source === 'sepzok-session' && d.type === 'request'
}

export async function handleSessionBridgeRequest(
  req: SessionBridgeRequest,
  opts: {
    appId: string
    appName: string
    /** iframe window key for binding storage */
    frameKey: object
    hasReadCap: boolean
    hasWriteCap: boolean
  },
): Promise<unknown> {
  const method = String(req.method || '').trim()
  const params =
    req.params && typeof req.params === 'object' ? req.params : {}

  if (method === 'open') {
    if (!opts.hasReadCap && !opts.hasWriteCap) {
      throw new Error('需要申请会话数据能力')
    }
    const wantWrite = params.write === true || opts.hasWriteCap
    if (wantWrite && !opts.hasWriteCap) {
      throw new Error('需要申请修改能力')
    }
    // Reject spoofed transport / identity from the iframe.
    if (
      params.baseUrl != null ||
      params.host != null ||
      params.port != null ||
      params.spaceId != null ||
      params['x-user-id'] != null ||
      params['x-user-groups'] != null
    ) {
      throw new Error('不能指定地址或身份')
    }
    const callerId = String(opts.appId || '').trim()
    if (!callerId || callerId === 'admin') {
      throw new Error('应用身份无效')
    }
    const binding = await openSessionDataBinding({
      callerId,
      callerName: String(opts.appName || callerId).trim() || callerId,
      allowWrite: wantWrite && opts.hasWriteCap,
    })
    bindings.set(opts.frameKey, binding)
    return {
      ok: true,
      spaceName: binding.spaceName,
      deviceName: binding.deviceName,
      write: binding.allowWrite,
    }
  }

  if (method === 'close') {
    const binding = bindings.get(opts.frameKey)
    if (binding) {
      await closeSessionDataBinding(binding)
      bindings.delete(opts.frameKey)
    }
    return { ok: true }
  }

  const binding = bindings.get(opts.frameKey)
  if (!binding) {
    throw new Error('请先打开会话数据')
  }

  if (
    (method === 'create' || method === 'write' || method === 'unlink') &&
    !binding.allowWrite
  ) {
    throw new Error('没有修改授权')
  }

  if (!['search', 'read', 'create', 'write', 'unlink'].includes(method)) {
    throw new Error('不允许的操作')
  }

  const res = await runSessionDataVerb(binding, method, params)
  if (!res.ok) {
    const msg =
      typeof res.body.error === 'string'
        ? res.body.error
        : typeof res.body.title === 'string'
          ? res.body.title
          : '会话数据请求失败'
    throw Object.assign(new Error(msg), {
      code: res.body.code || 'session_data_failed',
      status: res.status,
    })
  }
  return res.body
}
