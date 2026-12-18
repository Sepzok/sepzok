/** Host-side sepzok.cloud.fn (routes by backendId, never a typed URL). */

import { injectHostService } from '../capability/hostServices.ts'
import { getPairActor } from '../pairBridge.ts'
import { HOST_SPACES } from '../capability/hostPlugins.ts'
import type { CloudApiFacade } from '../capability/cloudApiContract.ts'

export type CloudFnBridgeRequest = {
  source: 'sepzok-cloud-fn'
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
}

export function isCloudFnBridgeRequest(data: unknown): data is CloudFnBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const row = data as Record<string, unknown>
  return row.source === 'sepzok-cloud-fn' && row.type === 'request' && typeof row.id === 'number'
}

function requireFnApi(): CloudApiFacade {
  const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
  if (!api?.invokeFn) {
    throw new Error('现在连不上线上服务，请先在设置里登录')
  }
  return api
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Host app id is the only identity. A different self-reported id is rejected. */
export function cloudFnHostAppId(reported: unknown, hostAppId: string): string {
  const self = hostAppId.trim()
  if (!self) throw new Error('需要 appId')
  const claimed = typeof reported === 'string' ? reported.trim() : ''
  if (claimed && claimed !== self) {
    throw new Error('云函数请求的应用与当前应用不一致')
  }
  return self
}

export async function handleCloudFnBridgeRequest(
  req: CloudFnBridgeRequest,
  hostAppId: string,
): Promise<unknown> {
  const self = cloudFnHostAppId(req.params?.appId, hostAppId)
  const api = requireFnApi()
  const p = req.params || {}
  if (req.method === 'listBackends') {
    return api.listBackends()
  }
  if (req.method === 'listFns') {
    return api.listFns({
      appId: self,
      backendId: str(p.backendId) || undefined,
    })
  }
  if (req.method === 'publish') {
    const backendId = str(p.backendId)
    const name = str(p.name) || 'fn'
    const kind =
      p.kind === 'room' || p.kind === 'pair' || p.kind === 'rpc'
        ? p.kind
        : 'rpc'
    if (!backendId) throw new Error('需要 backendId')
    const appId = self
    return api.publishFn({
      name,
      kind,
      appId,
      backendId,
      id: str(p.id) || undefined,
      serviceAppId: str(p.serviceAppId) || undefined,
      acl: {
        ownerInvoke: p.ownerInvoke !== false,
        inviteJoin: p.inviteJoin !== false,
      },
    })
  }
  const fnId = str(p.fnId || p.id)
  const backendId = str(p.backendId)
  if (!fnId) throw new Error('需要 fnId')
  if (!backendId) throw new Error('需要 backendId')
  if (req.method === 'invoke') {
    const body: Record<string, unknown> = {}
    if ('payload' in p) body.payload = p.payload
    if (p.kvPut && typeof p.kvPut === 'object') body.kvPut = p.kvPut
    if (typeof p.kvGet === 'string') body.kvGet = p.kvGet
    if (!('payload' in body) && !body.kvPut && !body.kvGet) {
      const extra = { ...p }
      delete extra.fnId
      delete extra.id
      delete extra.backendId
      if ('appId' in extra) extra.appId = self
      body.payload = extra
    }
    return api.invokeFn(fnId, backendId, body)
  }
  if (req.method === 'createRoom') {
    return api.createRoom(fnId, backendId, {
      title: str(p.title) || undefined,
    })
  }
  if (req.method === 'joinRoom') {
    return api.joinRoom(fnId, backendId, str(p.inviteCode))
  }
  if (req.method === 'send') {
    return api.sendRoom(fnId, backendId, str(p.roomId), str(p.text))
  }
  if (req.method === 'poll') {
    return api.pollRoom(fnId, backendId, str(p.roomId), {
      since: str(p.since) || undefined,
      sinceAt: typeof p.sinceAt === 'number' ? p.sinceAt : undefined,
    })
  }
  if (
    req.method === 'heartbeat' ||
    req.method === 'presence' ||
    req.method === 'enqueue' ||
    req.method === 'putState' ||
    req.method === 'pull' ||
    req.method === 'ack'
  ) {
    const actor = getPairActor()
    const body: Record<string, unknown> = { ...p }
    delete body.fnId
    delete body.id
    delete body.backendId
    delete body.actor
    delete body.op
    if ('appId' in body) body.appId = self
    body.op = req.method
    if (actor) body.actor = actor
    return api.pairOp(fnId, backendId, body)
  }
  throw new Error(`sepzok.cloud.fn: unknown method ${req.method}`)
}
