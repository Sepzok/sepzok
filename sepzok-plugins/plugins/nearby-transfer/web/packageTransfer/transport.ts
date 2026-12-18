import { isAndroidShell, isIosShell } from '../../../../src/lib/a2hs'
import { requireHostBridgeToken as requireNativeHostToken } from '../../../../src/lib/nativeHostBridge.ts'
import { addHostCustomEventListener } from '../../../../src/lib/bridgeChannel.ts'
import { probeLocalDataStore } from '../../../../src/lib/durableStore/httpVfs.ts'
import { ensureHostPermission } from '../../../../src/lib/hostPermissions.ts'
import { t } from '../../../../src/lib/i18n/runtime.ts'
import { encodeDesktopSendItems, pickDesktopFiles } from './browserFiles.ts'
import { BrowserNearbyReceive } from './browserReceive.ts'
import type {
  JoinReceiveResult,
  NearbyFileItem,
  NearbyPeer,
  NearbyPickApp,
  NearbyPickSource,
  PackageTransferNativeEvent,
  StartSendResult,
} from '../../../../src/lib/transferTypes.ts'

export type PackageTransferTransportKind =
  | 'android-bridge'
  | 'ios-bridge'
  | 'dev-host'
  | 'unavailable'

export interface PackageTransferTransport {
  kind: PackageTransferTransportKind
  isAvailable(): Promise<boolean>
  startSend(input: {
    fileName: string
    packageText: string
  }): Promise<StartSendResult>
  startPick(input: { apps: NearbyPickApp[] }): Promise<StartSendResult>
  pickApp(input: { id: string }): Promise<void>
  fulfillPick(input: { packageText: string; fileName: string }): Promise<void>
  joinReceive(input: { joinText: string }): Promise<JoinReceiveResult>
  getStatus(): Promise<Record<string, unknown>>
  cancel(): Promise<void>
  startPresence(input?: { deviceName?: string }): Promise<void>
  stopPresence(): Promise<void>
  listPeers(): Promise<{ peers: NearbyPeer[] }>
  pickFiles(input: { source: NearbyPickSource }): Promise<{ items: NearbyFileItem[] }>
  startSendFiles(input: { items: NearbyFileItem[] }): Promise<StartSendResult>
  offerToPeer(input: { peerId: string }): Promise<void>
  respondOffer(input: { transferId: string; accept: boolean }): Promise<JoinReceiveResult>
}

type NativeListener = (event: PackageTransferNativeEvent) => void

const nativeListeners = new Set<NativeListener>()
let nativeHookInstalled = false

function installNativeEventHook(): void {
  if (nativeHookInstalled || typeof window === 'undefined') return
  nativeHookInstalled = true
  addHostCustomEventListener('sepzok-transfer-native', ((ev: Event) => {
    const detail = (ev as CustomEvent<PackageTransferNativeEvent>).detail
    if (!detail || typeof detail !== 'object' || !('event' in detail)) return
    for (const listener of nativeListeners) {
      try {
        listener(detail)
      } catch (err) {
        console.error('[packageTransfer] native event listener failed', err)
      }
    }
  }) as EventListener)
}

export function subscribePackageTransferEvents(
  listener: NativeListener,
): () => void {
  installNativeEventHook()
  nativeListeners.add(listener)
  return () => {
    nativeListeners.delete(listener)
  }
}

function emitPackageTransferEvent(event: PackageTransferNativeEvent): void {
  for (const listener of nativeListeners) {
    listener(event)
  }
}

/** Test-only: deliver a native event without a window CustomEvent. */
export function __emitPackageTransferEventForTests(
  event: PackageTransferNativeEvent,
): void {
  emitPackageTransferEvent(event)
}

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.transfer.missingHostBridgeToken')),
  )
}

function nativeTransferRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  // Must call as bridge.packageTransferRpc(...) — extracted fn breaks Android WebView.
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  let raw: string
  if (android && typeof android.packageTransferRpc === 'function') {
    raw = android.packageTransferRpc(
      requireHostBridgeToken(),
      method,
      JSON.stringify(body),
    )
  } else if (ios && typeof ios.packageTransferRpc === 'function') {
    raw = ios.packageTransferRpc(
      requireHostBridgeToken(),
      method,
      JSON.stringify(body),
    )
  } else {
    throw new Error(t('errors.transfer.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.transfer.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.transfer.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function humanizeTransferError(raw: string): string {
  const msg = raw.trim()
  if (
    /unexpected end of stream/i.test(msg) ||
    /connection reset/i.test(msg) ||
    /software caused connection abort/i.test(msg)
  ) {
    return t('errors.transfer.connectionLost')
  }
  return msg
}

function throwIfFailed(env: RpcEnvelope): Record<string, unknown> {
  if (!env.ok) {
    const raw =
      typeof env.body.error === 'string' && env.body.error.trim()
        ? env.body.error
        : t('errors.transfer.failedHttp', { status: env.status })
    throw new Error(humanizeTransferError(raw))
  }
  return env.body
}

function asPeerList(value: unknown): NearbyPeer[] {
  if (!Array.isArray(value)) return []
  const peers: NearbyPeer[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const peerId = typeof rec.peerId === 'string' ? rec.peerId : ''
    const name = typeof rec.name === 'string' ? rec.name : ''
    const host = typeof rec.host === 'string' ? rec.host : ''
    const port = typeof rec.port === 'number' ? rec.port : Number(rec.port)
    if (!peerId || !Number.isFinite(port)) continue
    peers.push({ peerId, name, host, port })
  }
  return peers
}

function asPickApps(value: unknown): NearbyPickApp[] {
  if (!Array.isArray(value)) return []
  const apps: NearbyPickApp[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    const name = typeof rec.name === 'string' ? rec.name.trim() : id
    if (!id || !name) continue
    const item: NearbyPickApp = { id, name }
    if (typeof rec.version === 'string' && rec.version.trim()) {
      item.version = rec.version.trim()
    }
    apps.push(item)
  }
  return apps
}

function asJoinReceive(body: Record<string, unknown>): JoinReceiveResult {
  const result = body as unknown as JoinReceiveResult
  result.apps = asPickApps(body.apps)
  return result
}

function asFileItems(value: unknown): NearbyFileItem[] {
  if (!Array.isArray(value)) return []
  const items: NearbyFileItem[] = []
  for (const row of value) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const uri = typeof rec.uri === 'string' ? rec.uri : ''
    const fileName = typeof rec.fileName === 'string' ? rec.fileName : ''
    if (!uri || !fileName) continue
    const item: NearbyFileItem = { uri, fileName }
    if (typeof rec.mime === 'string') item.mime = rec.mime
    if (typeof rec.size === 'number') item.size = rec.size
    items.push(item)
  }
  return items
}

function createNativeTransport(
  kind: 'android-bridge' | 'ios-bridge',
): PackageTransferTransport {
  return {
    kind,
    async isAvailable() {
      try {
        const body = throwIfFailed(nativeTransferRpc('available'))
        return body.available === true
      } catch {
        return false
      }
    },
    async startSend(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeTransferRpc('startSend', {
          fileName: input.fileName,
          packageText: input.packageText,
        }),
      )
      return body as unknown as StartSendResult
    },
    async startPick(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeTransferRpc('startPick', { apps: input.apps }),
      )
      return body as unknown as StartSendResult
    },
    async pickApp(input) {
      throwIfFailed(nativeTransferRpc('pickApp', { id: input.id }))
    },
    async fulfillPick(input) {
      throwIfFailed(
        nativeTransferRpc('fulfillPick', {
          packageText: input.packageText,
          fileName: input.fileName,
        }),
      )
    },
    async joinReceive(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeTransferRpc('joinReceive', { joinText: input.joinText }),
      )
      return asJoinReceive(body)
    },
    async getStatus() {
      return throwIfFailed(nativeTransferRpc('getStatus'))
    },
    async cancel() {
      throwIfFailed(nativeTransferRpc('cancel'))
    },
    async startPresence(input) {
      await ensureHostPermission('nearby_wifi')
      throwIfFailed(
        nativeTransferRpc(
          'startPresence',
          input?.deviceName ? { deviceName: input.deviceName } : {},
        ),
      )
    },
    async stopPresence() {
      throwIfFailed(nativeTransferRpc('stopPresence'))
    },
    async listPeers() {
      const body = throwIfFailed(nativeTransferRpc('listPeers'))
      return { peers: asPeerList(body.peers) }
    },
    async pickFiles(input) {
      const body = throwIfFailed(
        nativeTransferRpc('pickFiles', { source: input.source }),
      )
      return { items: asFileItems(body.items) }
    },
    async startSendFiles(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeTransferRpc('startSendFiles', { items: input.items }),
      )
      return body as unknown as StartSendResult
    },
    async offerToPeer(input) {
      await ensureHostPermission('nearby_wifi')
      throwIfFailed(nativeTransferRpc('offerToPeer', { peerId: input.peerId }))
    },
    async respondOffer(input) {
      await ensureHostPermission('nearby_wifi')
      const body = throwIfFailed(
        nativeTransferRpc('respondOffer', {
          transferId: input.transferId,
          accept: input.accept,
        }),
      )
      return asJoinReceive(body)
    },
  }
}

function createUnavailableTransport(reason: string): PackageTransferTransport {
  const fail = async (): Promise<never> => {
    throw new Error(reason)
  }
  return {
    kind: 'unavailable',
    async isAvailable() {
      return false
    },
    startSend: fail,
    startPick: fail,
    pickApp: fail,
    fulfillPick: fail,
    joinReceive: fail,
    getStatus: async () => ({ active: false }),
    cancel: async () => undefined,
    startPresence: fail,
    stopPresence: async () => undefined,
    listPeers: async () => ({ peers: [] }),
    pickFiles: fail,
    startSendFiles: fail,
    offerToPeer: fail,
    respondOffer: fail,
  }
}

async function nearbyPickJson(
  path: string,
  init?: RequestInit,
): Promise<Record<string, unknown>> {
  const res = await fetch(path, init)
  let body: Record<string, unknown> = {}
  try {
    body = (await res.json()) as Record<string, unknown>
  } catch {
    body = {}
  }
  if (!res.ok) {
    throw new Error(
      typeof body.error === 'string'
        ? body.error
        : t('errors.transfer.failedHttp', { status: res.status }),
    )
  }
  return body
}

function createDevHostTransport(): PackageTransferTransport {
  let pollTimer: ReturnType<typeof setInterval> | null = null
  let lastPicked = ''
  let lastJoined = false
  let lastSent = false
  let receive: BrowserNearbyReceive | null = null

  const stopPoll = () => {
    if (pollTimer != null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  const stopReceive = () => {
    receive?.cancel()
    receive = null
  }

  const startPoll = () => {
    stopPoll()
    lastJoined = false
    lastSent = false
    pollTimer = setInterval(() => {
      void nearbyPickJson('/__sepzok_nearby/status')
        .then((status) => {
          const id = typeof status.pickedId === 'string' ? status.pickedId.trim() : ''
          if (id && id !== lastPicked) {
            lastPicked = id
            emitPackageTransferEvent({ event: 'appPicked', payload: { id } })
          }
          if (status.joined === true && !lastJoined) {
            lastJoined = true
            emitPackageTransferEvent({
              event: 'peerJoined',
              payload: { transferId: '' },
            })
          }
          if (
            status.sent === true &&
            !lastSent &&
            (status.kind === 'pocket-app' || status.kind === 'file')
          ) {
            lastSent = true
            emitPackageTransferEvent({
              event: 'transferComplete',
              payload: {
                fileName: '',
                totalBytes: 0,
                sha256: '',
                role: 'sender',
                kind: status.kind,
              },
            })
            stopPoll()
          }
        })
        .catch(() => undefined)
    }, 400)
  }

  const fail = async (): Promise<never> => {
    throw new Error(t('errors.transfer.unsupportedEnvironment'))
  }

  return {
    kind: 'dev-host',
    async isAvailable() {
      try {
        const [nearby, data] = await Promise.all([
          nearbyPickJson('/__sepzok_nearby/ok').then((body) => body.ok === true),
          probeLocalDataStore(),
        ])
        return nearby && data
      } catch {
        return false
      }
    },
    async startSend(input) {
      stopReceive()
      lastPicked = ''
      const body = await nearbyPickJson('/__sepzok_nearby/start-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: input.fileName,
          packageText: input.packageText,
        }),
      })
      startPoll()
      return body as unknown as StartSendResult
    },
    async startPick(input) {
      stopReceive()
      lastPicked = ''
      const body = await nearbyPickJson('/__sepzok_nearby/start-pick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apps: input.apps }),
      })
      startPoll()
      return body as unknown as StartSendResult
    },
    async pickApp(input) {
      if (!receive) {
        throw new Error(t('errors.transfer.failed'))
      }
      receive.pickApp(input.id)
    },
    async fulfillPick(input) {
      stopPoll()
      const result = await nearbyPickJson('/__sepzok_nearby/fulfill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageText: input.packageText,
          fileName: input.fileName,
        }),
      })
      emitPackageTransferEvent({
        event: 'transferComplete',
        payload: {
          fileName: input.fileName,
          totalBytes:
            typeof result.totalBytes === 'number' ? result.totalBytes : 0,
          sha256: typeof result.sha256 === 'string' ? result.sha256 : '',
          role: 'sender',
          kind: 'pick',
        },
      })
    },
    async joinReceive(input) {
      stopPoll()
      stopReceive()
      const client = new BrowserNearbyReceive(emitPackageTransferEvent)
      receive = client
      try {
        return await client.joinReceive(input.joinText)
      } catch (err) {
        if (receive === client) {
          client.dispose()
          receive = null
        }
        throw err
      }
    },
    async getStatus() {
      try {
        return await nearbyPickJson('/__sepzok_nearby/status')
      } catch {
        return { active: false }
      }
    },
    async cancel() {
      stopPoll()
      stopReceive()
      lastPicked = ''
      try {
        await nearbyPickJson('/__sepzok_nearby/cancel', { method: 'POST' })
      } catch {
        /* ignore */
      }
    },
    async startPresence() {},
    async stopPresence() {},
    async listPeers() {
      return { peers: [] }
    },
    async pickFiles(input) {
      return { items: await pickDesktopFiles(input.source) }
    },
    async startSendFiles(input) {
      stopReceive()
      lastPicked = ''
      const encoded = await encodeDesktopSendItems(input.items)
      const body = await nearbyPickJson('/__sepzok_nearby/start-send-files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: encoded }),
      })
      startPoll()
      return body as unknown as StartSendResult
    },
    offerToPeer: fail,
    respondOffer: fail,
  }
}

let testTransport: PackageTransferTransport | null = null

/** Test-only override. */
export function __setPackageTransferTransportForTests(
  transport: PackageTransferTransport | null,
): void {
  testTransport = transport
}

/** Test-only: desktop Vite host transport, without Android/iOS detection. */
export function __createDevHostTransportForTests(): PackageTransferTransport {
  return createDevHostTransport()
}

/** Explicit transport — Android/iOS app with packageTransferRpc, else unavailable. */
export function resolvePackageTransferTransport(): PackageTransferTransport {
  if (testTransport) return testTransport
  if (isIosShell()) {
    if (
      typeof window === 'undefined' ||
      typeof window.SepzokIos?.packageTransferRpc !== 'function'
    ) {
      return createUnavailableTransport(
        '当前 iOS 应用缺少 SepzokIos.packageTransferRpc；请重新 sync 并安装最新应用。',
      )
    }
    return createNativeTransport('ios-bridge')
  }
  if (isAndroidShell()) {
    if (
      typeof window === 'undefined' ||
      typeof window.SepzokAndroid?.packageTransferRpc !== 'function'
    ) {
      return createUnavailableTransport(t('errors.transfer.androidMissingRpc'))
    }
    return createNativeTransport('android-bridge')
  }
  return createDevHostTransport()
}
