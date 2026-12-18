import { isBridgeSource } from '../../../src/lib/bridgeChannel.ts'
import { parseJoinInput, utf8ByteLength } from './payload'
import { t } from '../../../src/lib/i18n/runtime.ts'
import { requestHostConfirm } from '../../../src/lib/hostDialog.ts'
import {
  resolveLanTransport,
  subscribeLanNativeEvents,
  type LanTransport,
} from './transport'
import {
  LAN_MAX_MESSAGE_BYTES,
  LAN_MAX_PEERS_DEFAULT,
  LAN_MAX_PEERS_HARD,
  type LanBridgeRequest,
  type LanEventName,
  type LanNativeEvent,
} from './types'

export function isLanBridgeRequest(data: unknown): data is LanBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as LanBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-lan') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export type LanHostEventHandler = (event: LanEventName, payload: unknown) => void

const appEventHandlers = new Map<string, Set<LanHostEventHandler>>()
let nativeUnsub: (() => void) | null = null
let transportOverride: LanTransport | null = null

/** Test-only: inject transport. Pass null to clear. */
export function __setLanTransportForTests(transport: LanTransport | null): void {
  transportOverride = transport
}

function transport(): LanTransport {
  return transportOverride ?? resolveLanTransport()
}

function ensureNativeSubscription(): void {
  if (nativeUnsub) return
  nativeUnsub = subscribeLanNativeEvents((ev: LanNativeEvent) => {
    emitLanHostEvent(ev.event, ev.payload, ev.appId)
  })
}

export function subscribeLanHostEvents(
  appId: string,
  handler: LanHostEventHandler,
): () => void {
  ensureNativeSubscription()
  let set = appEventHandlers.get(appId)
  if (!set) {
    set = new Set()
    appEventHandlers.set(appId, set)
  }
  set.add(handler)
  return () => {
    set!.delete(handler)
    if (set!.size === 0) appEventHandlers.delete(appId)
  }
}

function emitLanHostEvent(
  event: LanEventName,
  payload: unknown,
  appId?: string,
): void {
  const deliver = (handlers: Set<LanHostEventHandler>) => {
    for (const h of handlers) {
      try {
        h(event, payload)
      } catch (err) {
        console.error('[pocket.lan] host event handler failed', err)
      }
    }
  }
  if (appId) {
    const handlers = appEventHandlers.get(appId)
    if (handlers) deliver(handlers)
    return
  }
  for (const handlers of appEventHandlers.values()) {
    deliver(handlers)
  }
}

async function confirmCreateRoom(): Promise<void> {
  const ok = await requestHostConfirm({
    title: t('chrome.common.confirm'),
    body: t('errors.lan.createRoomConfirm'),
    confirmLabel: t('chrome.common.confirm'),
    cancelLabel: t('chrome.common.cancel'),
  })
  if (!ok) {
    throw new Error(t('errors.lan.createRoomCancelled'))
  }
}

function serializeMessageData(data: unknown): string {
  let dataJson: string
  try {
    dataJson = JSON.stringify(data === undefined ? null : data)
  } catch {
    throw new Error(t('errors.lan.messageNotSerializable'))
  }
  if (utf8ByteLength(dataJson) > LAN_MAX_MESSAGE_BYTES) {
    throw new Error(t('errors.lan.messageTooLarge', { maxBytes: LAN_MAX_MESSAGE_BYTES }))
  }
  return dataJson
}

export async function handleLanBridgeRequest(
  appId: string,
  req: LanBridgeRequest,
): Promise<unknown> {
  if (!appId.trim()) {
    throw new Error(t('errors.lan.missingAppId'))
  }
  const lanTransport = transport()
  const params = req.params || {}

  switch (req.method) {
    case 'isAvailable':
      return lanTransport.isAvailable()

    case 'createRoom': {
      await confirmCreateRoom()
      let maxPeers = LAN_MAX_PEERS_DEFAULT
      if (params.maxPeers != null) {
        const n = Number(params.maxPeers)
        if (!Number.isInteger(n) || n < 2 || n > LAN_MAX_PEERS_HARD) {
          throw new Error(
            t('errors.lan.invalidMaxPeers', { max: LAN_MAX_PEERS_HARD }),
          )
        }
        maxPeers = n
      }
      return lanTransport.createRoom({ appId, maxPeers })
    }

    case 'joinRoom': {
      const joinPayload = parseJoinInput({
        joinPayload: params.joinPayload,
        joinText: params.joinText,
        roomCode: params.roomCode,
      })
      if (joinPayload.appId !== appId) {
        throw new Error(t('errors.lan.appIdMismatch'))
      }
      return lanTransport.joinRoom({ appId, joinPayload })
    }

    case 'getRoom':
      return lanTransport.getRoom(appId)

    case 'send': {
      const to = String(params.to ?? '').trim()
      if (!to) throw new Error(t('errors.lan.sendNeedsTo'))
      const dataJson = serializeMessageData(params.data)
      await lanTransport.send({ appId, to, dataJson })
      return { ok: true }
    }

    case 'leave':
      await lanTransport.leave(appId)
      return { ok: true }

    case 'closeRoom':
      await lanTransport.closeRoom(appId)
      return { ok: true }

    default:
      throw new Error(
        t('errors.lan.unknownMethod', { method: (req as LanBridgeRequest).method }),
      )
  }
}
