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

const opening = new WeakMap<
  object,
  { callerId: string; write: boolean; promise: Promise<SessionDataBinding> }
>()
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
    recordContractVersion?: 1
    hasReadCap: boolean
    hasWriteCap: boolean
  },
): Promise<unknown> {
  const method = String(req.method || '').trim()
  const params = req.params && typeof req.params === 'object' ? req.params : {}

  if (method === 'open') {
    if (!opts.hasReadCap && !opts.hasWriteCap) {
      throw new Error('需要申请会话数据能力')
    }
    const wantWrite = params.write === true || (params.write === undefined && opts.hasWriteCap)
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
    const key = opts.frameKey
    let binding = bindings.get(key)
    if (!binding || binding.callerId !== callerId || binding.allowWrite !== wantWrite) {
      const current = opening.get(key)
      if (current && (current.callerId !== callerId || current.write !== wantWrite))
        throw Error('请先完成当前选择')
      if (!current) {
        const previous = binding
        const promise: Promise<SessionDataBinding> = Promise.resolve().then(async () => {
          if (opening.get(key)?.promise !== promise) throw Error('已取消')
          const result = await openSessionDataBinding({
            callerId,
            callerName: String(opts.appName || callerId).trim() || callerId,
            allowWrite: wantWrite,
          })
          if (opening.get(key)?.promise !== promise) {
            await closeSessionDataBinding(result)
            throw Error('已取消')
          }
          bindings.set(key, result)
          if (previous && previous !== result) {
            try {
              await closeSessionDataBinding(previous)
            } catch {
              console.warn('Could not close previous session')
            }
          }
          return result
        })
        opening.set(key, { callerId, write: wantWrite, promise })
      }
      const request = opening.get(key)!
      try {
        binding = await request.promise
      } finally {
        if (opening.get(key) === request) opening.delete(key)
      }
    }
    return {
      ok: true,
      spaceName: binding.spaceName,
      deviceName: binding.deviceName,
      write: binding.allowWrite,
    }
  }

  if (method === 'close') {
    opening.delete(opts.frameKey)
    const binding = bindings.get(opts.frameKey)
    if (binding) {
      bindings.delete(opts.frameKey)
      await closeSessionDataBinding(binding)
    }
    return { ok: true }
  }

  const binding = bindings.get(opts.frameKey)
  if (!binding || binding.callerId !== opts.appId || (!opts.hasReadCap && !opts.hasWriteCap)) {
    throw new Error('请先打开会话数据')
  }

  if (
    (method === 'create' || method === 'write' || method === 'unlink') &&
    (!binding.allowWrite || !opts.hasWriteCap)
  ) {
    throw new Error('没有修改授权')
  }

  if (!['search', 'read', 'create', 'write', 'unlink'].includes(method)) {
    throw new Error('不允许的操作')
  }

  if((opts.recordContractVersion===1 || params.ifRevision!==undefined) && !binding.supportsRecordV1)
    throw Object.assign(new Error('请先更新共享设备上的应用'),{code:'record_version_unsupported'})
  const res = await runSessionDataVerb(binding, method, {
    ...params,
    recordContractVersion: opts.recordContractVersion,
  })
  if (bindings.get(opts.frameKey) !== binding) throw Error('已关闭共享数据')
  if ([401, 502, 503, 504].includes(res.status)) bindings.delete(opts.frameKey)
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
