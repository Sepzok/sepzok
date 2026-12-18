import { isAndroidShell, isIosShell } from '../../../src/lib/a2hs.ts'
import { requireHostBridgeToken as requireNativeHostToken } from '../../../src/lib/nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../../src/lib/bridgeChannel.ts'
import { ensureHostPermission } from '../../../src/lib/hostPermissions.ts'
import { t } from '../../../src/lib/i18n/runtime.ts'
import type {
  LanCreateRoomResult,
  LanJoinPayload,
  LanJoinRoomResult,
  LanNativeEvent,
  LanRoomInfo,
} from './types'

export type LanTransportKind =
  | 'android-bridge'
  | 'ios-bridge'
  | 'dev-host'
  | 'unavailable'

export interface LanTransport {
  kind: LanTransportKind
  isAvailable(): Promise<boolean>
  createRoom(input: {
    appId: string
    maxPeers: number
  }): Promise<LanCreateRoomResult>
  joinRoom(input: {
    appId: string
    joinPayload: LanJoinPayload
  }): Promise<LanJoinRoomResult>
  getRoom(appId: string): Promise<LanRoomInfo | null>
  send(input: {
    appId: string
    to: string
    dataJson: string
  }): Promise<void>
  leave(appId: string): Promise<void>
  closeRoom(appId: string): Promise<void>
}

type NativeListener = (event: LanNativeEvent) => void

const nativeListeners = new Set<NativeListener>()
let nativeHookInstalled = false

function installNativeEventHook(): void {
  if (nativeHookInstalled || typeof window === 'undefined') return
  nativeHookInstalled = true
  addHostCustomEventListener('sepzap-lan-native', ((ev: Event) => {
    const detail = (ev as CustomEvent<LanNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !detail.event) return
    for (const listener of nativeListeners) {
      try {
        listener(detail)
      } catch (err) {
        console.error('[sepzok.lan] native event listener failed', err)
      }
    }
  }) as EventListener)
}

export function subscribeLanNativeEvents(listener: NativeListener): () => void {
  installNativeEventHook()
  nativeListeners.add(listener)
  return () => {
    nativeListeners.delete(listener)
  }
}

interface LanRpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.lan.missingHostBridgeToken')),
  )
}

function nativeLanRpc(
  method: string,
  body: Record<string, unknown> = {},
): LanRpcEnvelope {
  // Must call as bridge.lanRpc(...) — extracted fn breaks Android WebView.
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  let raw: string
  if (android && typeof android.lanRpc === 'function') {
    raw = android.lanRpc(
      requireHostBridgeToken(),
      method,
      JSON.stringify(body),
    )
  } else if (ios && typeof ios.lanRpc === 'function') {
    raw = ios.lanRpc(requireHostBridgeToken(), method, JSON.stringify(body))
  } else {
    throw new Error(t('errors.lan.lanRpcUnavailable'))
  }
  let parsed: LanRpcEnvelope
  try {
    parsed = JSON.parse(raw) as LanRpcEnvelope
  } catch {
    throw new Error(t('errors.lan.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.lan.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function throwIfFailed(env: LanRpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    throw new Error(
      env.body.error || t('errors.lan.failedHttp', { status: env.status }),
    )
  }
  return env.body
}

function createNativeTransport(kind: 'android-bridge' | 'ios-bridge'): LanTransport {
  return {
    kind,
    async isAvailable() {
      try {
        const body = throwIfFailed(nativeLanRpc('available'))
        return body.available === true
      } catch {
        return false
      }
    },
    async createRoom(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeLanRpc('createRoom', {
          appId: input.appId,
          maxPeers: input.maxPeers,
        }),
      )
      return body as unknown as LanCreateRoomResult
    },
    async joinRoom(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeLanRpc('joinRoom', {
          appId: input.appId,
          joinPayload: input.joinPayload,
        }),
      )
      return body as unknown as LanJoinRoomResult
    },
    async getRoom(appId) {
      const body = throwIfFailed(nativeLanRpc('getRoom', { appId }))
      if (body.room == null) return null
      return body.room as unknown as LanRoomInfo
    },
    async send(input) {
      throwIfFailed(
        nativeLanRpc('send', {
          appId: input.appId,
          to: input.to,
          dataJson: input.dataJson,
        }),
      )
    },
    async leave(appId) {
      throwIfFailed(nativeLanRpc('leave', { appId }))
    },
    async closeRoom(appId) {
      throwIfFailed(nativeLanRpc('closeRoom', { appId }))
    },
  }
}

const DEV_LAN_OK = '/__sepzok_lan/ok'
const DEV_LAN_CREATE = '/__sepzok_lan/create'

type DevRoomState = {
  ws: WebSocket
  room: LanRoomInfo
}

function emitDevLanEvent(event: LanNativeEvent): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('sepzap-lan-native', { detail: event }))
}

function waitWsOpen(ws: WebSocket): Promise<void> {
  if (ws.readyState === WebSocket.OPEN) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(t('errors.lan.failedHttp', { status: 0 }))), 8000)
    ws.addEventListener(
      'open',
      () => {
        window.clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
    ws.addEventListener(
      'error',
      () => {
        window.clearTimeout(timer)
        reject(new Error(t('errors.lan.failedHttp', { status: 0 })))
      },
      { once: true },
    )
  })
}

function wsUrl(host: string, port: number): string {
  return `ws://${host}:${port}`
}

function createDevHostTransport(): LanTransport {
  const rooms = new Map<string, DevRoomState>()

  function attach(appId: string, ws: WebSocket, room: LanRoomInfo): void {
    rooms.get(appId)?.ws.close()
    rooms.set(appId, { ws, room })
    ws.addEventListener('message', (ev) => {
      let msg: {
        type?: string
        event?: LanNativeEvent['event']
        payload?: unknown
        appId?: string
        error?: string
      }
      try {
        msg = JSON.parse(String(ev.data)) as typeof msg
      } catch {
        return
      }
      if (msg.type === 'error' && msg.error) {
        emitDevLanEvent({ event: 'error', payload: { error: msg.error }, appId })
        return
      }
      if (msg.type !== 'event' || !msg.event) return
      emitDevLanEvent({
        event: msg.event,
        payload: msg.payload,
        appId: typeof msg.appId === 'string' ? msg.appId : appId,
      })
    })
    ws.addEventListener('close', () => {
      const cur = rooms.get(appId)
      if (cur?.ws === ws) rooms.delete(appId)
    })
  }

  async function hello(
    joinPayload: LanJoinPayload,
    role: 'host' | 'guest',
  ): Promise<{ ws: WebSocket; welcome: Record<string, unknown> }> {
    const ws = new WebSocket(wsUrl(joinPayload.host, joinPayload.port))
    await waitWsOpen(ws)
    const welcome = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(t('errors.lan.failedHttp', { status: 0 }))), 8000)
      ws.addEventListener('message', (ev) => {
        window.clearTimeout(timer)
        try {
          const msg = JSON.parse(String(ev.data)) as Record<string, unknown>
          if (msg.type === 'error') {
            reject(new Error(String(msg.error || 'lan hello failed')))
            return
          }
          resolve(msg)
        } catch (err) {
          reject(err)
        }
      }, { once: true })
      ws.send(
        JSON.stringify({
          v: 1,
          type: 'hello',
          role,
          roomId: joinPayload.roomId,
          appId: joinPayload.appId,
          token: joinPayload.token,
        }),
      )
    })
    return { ws, welcome }
  }

  return {
    kind: 'dev-host',
    async isAvailable() {
      try {
        const res = await fetch(DEV_LAN_OK)
        if (!res.ok) return false
        const body = (await res.json()) as { ok?: boolean }
        return body.ok === true
      } catch {
        return false
      }
    },
    async createRoom(input) {
      const res = await fetch(DEV_LAN_CREATE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId: input.appId, maxPeers: input.maxPeers }),
      })
      const body = (await res.json()) as {
        error?: string
        roomId?: string
        roomCode?: string
        joinPayload?: LanJoinPayload
        joinText?: string
      }
      if (!res.ok || !body.joinPayload || !body.joinText || !body.roomId) {
        throw new Error(body.error || t('errors.lan.unsupportedEnvironment'))
      }
      const { ws, welcome } = await hello(body.joinPayload, 'host')
      const peerId = String(welcome.peerId || '')
      const peers = (welcome.peers as LanRoomInfo['peers']) || [
        { peerId, role: 'host' as const },
      ]
      attach(input.appId, ws, {
        roomId: body.roomId,
        roomCode: String(body.roomCode || ''),
        role: 'host',
        peerId,
        peers,
      })
      return {
        roomId: body.roomId,
        roomCode: String(body.roomCode || ''),
        joinPayload: body.joinPayload,
        joinText: body.joinText,
        peerId,
        peers,
      }
    },
    async joinRoom(input) {
      const { ws, welcome } = await hello(input.joinPayload, 'guest')
      const peerId = String(welcome.peerId || '')
      const peers = (welcome.peers as LanRoomInfo['peers']) || []
      attach(input.appId, ws, {
        roomId: String(welcome.roomId || input.joinPayload.roomId),
        roomCode: String(welcome.roomCode || ''),
        role: 'guest',
        peerId,
        peers,
      })
      return {
        roomId: String(welcome.roomId || input.joinPayload.roomId),
        roomCode: String(welcome.roomCode || ''),
        peerId,
        peers,
      }
    },
    async getRoom(appId) {
      return rooms.get(appId)?.room ?? null
    },
    async send(input) {
      const cur = rooms.get(input.appId)
      if (!cur) throw new Error(t('errors.lan.unsupportedEnvironment'))
      cur.ws.send(
        JSON.stringify({
          v: 1,
          type: 'send',
          to: input.to,
          dataJson: input.dataJson,
        }),
      )
    },
    async leave(appId) {
      const cur = rooms.get(appId)
      if (!cur) return
      cur.ws.send(JSON.stringify({ v: 1, type: 'leave' }))
      cur.ws.close()
      rooms.delete(appId)
    },
    async closeRoom(appId) {
      const cur = rooms.get(appId)
      if (!cur) throw new Error(t('errors.lan.unsupportedEnvironment'))
      cur.ws.send(JSON.stringify({ v: 1, type: 'closeRoom' }))
      cur.ws.close()
      rooms.delete(appId)
    },
  }
}

function createUnavailableTransport(reason: string): LanTransport {
  const fail = async (): Promise<never> => {
    throw new Error(reason)
  }
  return {
    kind: 'unavailable',
    async isAvailable() {
      return false
    },
    createRoom: fail,
    joinRoom: fail,
    getRoom: async () => null,
    send: fail,
    leave: async () => undefined,
    closeRoom: fail,
  }
}

/**
 * Explicit transport branch — no silent android||ios||desktop fallback.
 * Cache the instance: the Vite relay keeps WebSocket rooms on the object.
 */
let resolvedTransport: LanTransport | null = null

function pickLanTransport(): LanTransport {
  if (isIosShell()) {
    if (
      typeof window === 'undefined' ||
      typeof window.SepzokIos?.lanRpc !== 'function'
    ) {
      return createUnavailableTransport(t('errors.lan.iosMissingLanRpc'))
    }
    return createNativeTransport('ios-bridge')
  }
  if (isAndroidShell()) {
    if (
      typeof window === 'undefined' ||
      typeof window.SepzokAndroid?.lanRpc !== 'function'
    ) {
      return createUnavailableTransport(t('errors.lan.androidMissingLanRpc'))
    }
    return createNativeTransport('android-bridge')
  }
  return createDevHostTransport()
}

export function resolveLanTransport(): LanTransport {
  const next = pickLanTransport()
  if (resolvedTransport && resolvedTransport.kind === next.kind) {
    return resolvedTransport
  }
  resolvedTransport = next
  return resolvedTransport
}

/** Test-only: drop the cached transport after location / bridge mocks change. */
export function __resetLanTransportForTests(): void {
  resolvedTransport = null
}

/** Test-only: desktop Vite host transport, without Android/iOS detection. */
export function __createDevHostTransportForTests(): LanTransport {
  return createDevHostTransport()
}
