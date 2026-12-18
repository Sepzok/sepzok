import { isBridgeSource } from '../bridgeChannel.ts'
import {
  ackPendingDelivery,
  consumePendingDelivery,
  peekPendingDelivery,
} from './delivery'
import {
  addPortSubscription,
  removePortSubscription,
} from './liveFrames'
import {
  bindPortHandle,
  handlePortRequest,
  respondPortRequest,
} from './portRequest'
import {
  canPullPortSnapshot,
  completePortPicker,
  handlePortEmit,
  handlePortPublish,
  handlePortPull,
  handlePortUnpublish,
  loadPortRouterApps,
  resolvePortRouterScene,
} from './router'
import type { PortPayload } from './types'

export type PortBridgeMethod =
  | 'emit'
  | 'getPending'
  | 'consume'
  | 'ack'
  | 'completePicker'
  | 'publish'
  | 'unpublish'
  | 'pull'
  | 'request'
  | 'bindHandle'
  | 'respond'
  | 'subscribe'
  | 'unsubscribe'

export interface PortBridgeRequest {
  source: 'sepzap-ports'
  type: 'request'
  id: number
  method: PortBridgeMethod
  params?: Record<string, unknown>
}

export function isPortBridgeRequest(data: unknown): data is PortBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as PortBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-ports') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

function asPayload(raw: unknown): PortPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('需要 payload 对象')
  }
  return raw as PortPayload
}

export async function handlePortBridgeRequest(
  appId: string,
  req: PortBridgeRequest,
): Promise<unknown> {
  const params = req.params || {}
  switch (req.method) {
    case 'emit': {
      const portId = String(params.portId || '').trim()
      if (!portId) throw new Error('缺少 portId')
      return handlePortEmit(appId, portId, asPayload(params.payload), {
        preferredPackageKey:
          typeof params.preferredPackageKey === 'string'
            ? params.preferredPackageKey
            : undefined,
        open: typeof params.open === 'boolean' ? params.open : undefined,
      })
    }
    case 'publish': {
      const portId = String(params.portId || '').trim()
      if (!portId) throw new Error('缺少 portId')
      return handlePortPublish(appId, portId, asPayload(params.payload))
    }
    case 'unpublish': {
      const portId = String(params.portId || '').trim()
      if (!portId) throw new Error('缺少 portId')
      return handlePortUnpublish(appId, portId)
    }
    case 'pull': {
      const packageKey = String(params.packageKey || '').trim()
      const portId = String(params.portId || '').trim()
      if (!packageKey || !portId) throw new Error('pull 需要 packageKey 与 portId')
      return handlePortPull(appId, packageKey, portId)
    }
    case 'getPending': {
      const row = peekPendingDelivery(appId)
      if (!row) return null
      return {
        id: row.id,
        portId: row.portId,
        packageKey: row.packageKey,
        payload: row.payload,
        expiresAt: row.expiresAt,
      }
    }
    case 'consume': {
      const row = consumePendingDelivery(appId)
      if (!row) return null
      return {
        id: row.id,
        portId: row.portId,
        packageKey: row.packageKey,
        payload: row.payload,
        expiresAt: row.expiresAt,
      }
    }
    case 'ack': {
      const deliveryId = String(params.id || params.deliveryId || '').trim()
      if (!deliveryId) throw new Error('缺少 delivery id')
      return { ok: ackPendingDelivery(appId, deliveryId) }
    }
    case 'completePicker': {
      const stagingId = String(params.deliveryId || params.stagingId || '').trim()
      const targetAppId = String(params.appId || '').trim()
      const portId = String(params.portId || '').trim()
      if (!stagingId || !targetAppId || !portId) {
        throw new Error('completePicker 需要 deliveryId、appId、portId')
      }
      return completePortPicker(stagingId, targetAppId, portId)
    }
    case 'request':
      return handlePortRequest(appId, params)
    case 'bindHandle': {
      const portId = String(params.portId || '').trim()
      if (!portId) throw new Error('缺少 portId')
      return bindPortHandle(appId, portId)
    }
    case 'respond': {
      const correlationId = String(params.correlationId || '').trim()
      if (!correlationId) throw new Error('缺少 correlationId')
      return respondPortRequest(
        appId,
        correlationId,
        params.result,
        typeof params.error === 'string' ? params.error : undefined,
      )
    }
    case 'subscribe': {
      const packageKey = String(params.packageKey || '').trim()
      const portId = String(params.portId || '').trim()
      if (!packageKey || !portId) throw new Error('subscribe 需要 packageKey 与 portId')
      const apps = await loadPortRouterApps()
      const caller = apps.find((a) => a.id === appId)
      if (!caller) throw new Error('找不到订阅方应用')
      const scene = await resolvePortRouterScene()
      if (!canPullPortSnapshot({ caller, packageKey, portId, scene })) {
        throw new Error(`无权读取 ${packageKey}/${portId}`)
      }
      addPortSubscription({ appId, packageKey, portId })
      return { ok: true }
    }
    case 'unsubscribe': {
      const packageKey = String(params.packageKey || '').trim()
      const portId = String(params.portId || '').trim()
      if (!packageKey || !portId) throw new Error('unsubscribe 需要 packageKey 与 portId')
      removePortSubscription({ appId, packageKey, portId })
      return { ok: true }
    }
    default:
      throw new Error(`未知 ports 方法：${(req as PortBridgeRequest).method}`)
  }
}
