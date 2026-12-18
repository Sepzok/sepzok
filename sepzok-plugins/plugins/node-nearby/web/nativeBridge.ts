import { t } from '../../../src/lib/i18n/runtime.ts'
import { requireHostBridgeToken as requireNativeHostToken } from '../../../src/lib/nativeHostBridge.ts'
import {
  formatPrePairCode,
  isWireShortCode,
  legacyAnonymousIdFromOrigin,
  shortCodeFromAnonymousId,
} from './anonymousLabel.ts'
import { pickFriendlyDeviceName } from './friendlyDeviceName.ts'
import {
  parseDiscoverChannels,
  parseDiscoverMode,
  parseDiscoverTransport,
} from './discoverMode.ts'
import type {
  PeerCatalogApp,
  PeerGetJsonResult,
  ReplicaDiscoverChannels,
  ReplicaDiscoverMode,
  ReplicaDiscoverTransport,
  ReplicaMineClaim,
  ReplicaMineClaimResolved,
  ReplicaOffer,
  ReplicaPeer,
  ReplicaPeerAffinity,
  ReplicaStatus,
} from '../../../src/lib/replicaBridge.ts'

export type {
  PeerCatalogApp,
  PeerGetJsonResult,
  ReplicaDiscoverChannels,
  ReplicaDiscoverMode,
  ReplicaDiscoverTransport,
  ReplicaMineClaim,
  ReplicaMineClaimResolved,
  ReplicaOffer,
  ReplicaPeer,
  ReplicaPeerAffinity,
  ReplicaStatus,
}

type RpcOk = { ok: true; status: number; body: Record<string, unknown> }
type RpcErr = {
  ok: false
  status?: number
  error: string
  body?: Record<string, unknown>
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.transfer.missingHostBridgeToken')),
  )
}

function replicaBridge():
  | NonNullable<Window['SepzokAndroid']>
  | NonNullable<Window['SepzokMac']>
  | NonNullable<Window['SepzokIos']>
  | null {
  if (typeof window === 'undefined') return null
  if (typeof window.SepzokAndroid?.openAppReplicaRpcStart === 'function') {
    return window.SepzokAndroid
  }
  if (typeof window.SepzokMac?.openAppReplicaRpcStart === 'function') {
    return window.SepzokMac
  }
  if (typeof window.SepzokIos?.openAppReplicaRpcStart === 'function') {
    return window.SepzokIos
  }
  return null
}

/** Vite / DSH web: sidecar owner via /__sepzok_replica (no SepzokMac). */
let webReplicaSidecarOk: boolean | null = null

export function isOpenAppReplicaAvailable(): boolean {
  if (replicaBridge() != null) return true
  return webReplicaSidecarOk === true
}

/** Test-only: clear cached web sidecar probe result. */
export function resetWebReplicaSidecarForTests(): void {
  webReplicaSidecarOk = null
}

/**
 * Probe Vite replica sidecar. Call once on Linked boot; sets availability for
 * isOpenAppReplicaAvailable when no native bridge.
 */
export async function probeWebReplicaSidecar(): Promise<boolean> {
  if (replicaBridge() != null) {
    return true
  }
  try {
    const res = await fetch('/__sepzok_replica/ok', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) {
      webReplicaSidecarOk = false
      return false
    }
    const body = (await res.json()) as { available?: boolean }
    webReplicaSidecarOk = body.available === true
    return webReplicaSidecarOk
  } catch {
    webReplicaSidecarOk = false
    return false
  }
}

/** Default budget for one replica RPC; the page never waits on native longer than this. */
const REPLICA_RPC_TIMEOUT_MS = 10_000
/** Package / align / forwarded host calls legitimately take longer on LAN. */
const REPLICA_RPC_LONG_TIMEOUT_MS = 45_000
const REPLICA_RPC_LONG_METHODS = new Set([
  'pullPackage',
  'pushPackage',
  'alignNow',
  'peerCatalog',
  'hostRpc',
  'hostSession',
  'invokeAction',
  'requestPair',
  'requestMineClaim',
])

let replicaRpcTimeoutOverrideMs: number | null = null

/** Test-only: shrink the per-call budget so timeout paths run fast. */
export function setReplicaRpcTimeoutForTests(ms: number | null): void {
  replicaRpcTimeoutOverrideMs = ms
}

export function replicaRpcTimeoutMs(method: string): number {
  if (replicaRpcTimeoutOverrideMs != null) return replicaRpcTimeoutOverrideMs
  return REPLICA_RPC_LONG_METHODS.has(method)
    ? REPLICA_RPC_LONG_TIMEOUT_MS
    : REPLICA_RPC_TIMEOUT_MS
}

function parseRpcEnvelope(raw: string): RpcOk {
  let parsed: RpcErr | RpcOk
  try {
    parsed = JSON.parse(String(raw || '{}')) as RpcErr | RpcOk
  } catch {
    throw new Error(t('library.runStore.bridgeError'))
  }
  if (!parsed || typeof parsed !== 'object' || parsed.ok !== true) {
    const err = parsed as RpcErr
    throw new Error(
      String(err?.body?.error || err?.error || t('library.runStore.bridgeError')),
    )
  }
  return {
    ok: true,
    status: Number(parsed.status || 200),
    body: (parsed.body || {}) as Record<string, unknown>,
  }
}

async function webReplicaRpc(
  method: string,
  body: Record<string, unknown> | null,
  timeoutMs: number,
): Promise<RpcOk> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  let text: string
  try {
    const res = await fetch('/__sepzok_replica/rpc', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ method, body }),
      signal: ctl.signal,
    })
    if (!res.ok) throw new Error(t('library.runStore.unavailable'))
    text = await res.text()
  } catch (e) {
    if (ctl.signal.aborted) throw new Error(t('library.runStore.bridgeTimeout'))
    if (e instanceof Error && e.message === t('library.runStore.unavailable')) throw e
    throw new Error(t('library.runStore.unavailable'))
  } finally {
    clearTimeout(timer)
  }
  return parseRpcEnvelope(text)
}

type PendingReplicaRpc = {
  resolve: (raw: string) => void
  timer: ReturnType<typeof setTimeout>
}
const pendingReplicaRpc = new Map<string, PendingReplicaRpc>()
let replicaRpcSeq = 0

function installReplicaRpcDoneHook(): void {
  if (window.__sepzokReplicaRpcDone) return
  window.__sepzokReplicaRpcDone = (callId: string, raw: string) => {
    const hit = pendingReplicaRpc.get(callId)
    if (!hit) return
    pendingReplicaRpc.delete(callId)
    clearTimeout(hit.timer)
    hit.resolve(raw)
  }
}

/** Test-only: number of in-flight native replica calls. */
export function pendingReplicaRpcCountForTests(): number {
  return pendingReplicaRpc.size
}

function startNativeReplicaRpc(
  bridge: NonNullable<ReturnType<typeof replicaBridge>>,
  method: string,
  body: Record<string, unknown> | null,
  timeoutMs: number,
): Promise<string> {
  const token = requireHostBridgeToken()
  installReplicaRpcDoneHook()
  replicaRpcSeq += 1
  const callId = `r${Date.now().toString(36)}-${replicaRpcSeq}`
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingReplicaRpc.delete(callId)
      reject(new Error(t('library.runStore.bridgeTimeout')))
    }, timeoutMs)
    pendingReplicaRpc.set(callId, { resolve, timer })
    try {
      bridge.openAppReplicaRpcStart!(
        token,
        method,
        body == null ? null : JSON.stringify(body),
        callId,
      )
    } catch (e) {
      pendingReplicaRpc.delete(callId)
      clearTimeout(timer)
      reject(e instanceof Error ? e : new Error(t('library.runStore.bridgeError')))
    }
  })
}

async function nativeReplicaRpc(
  method: string,
  body: Record<string, unknown> | null = null,
): Promise<RpcOk> {
  const timeoutMs = replicaRpcTimeoutMs(method)
  const bridge = replicaBridge()
  if (bridge) {
    return parseRpcEnvelope(
      await startNativeReplicaRpc(bridge, method, body, timeoutMs),
    )
  }
  if (webReplicaSidecarOk === true) {
    return webReplicaRpc(method, body, timeoutMs)
  }
  throw new Error(t('library.runStore.unavailable'))
}

function asPeer(row: Record<string, unknown>): ReplicaPeer | null {
  const origin = String(row.origin || '').trim().replace(/\/+$/, '')
  if (!origin) return null
  const anonymousId =
    String(row.anonymous_id || '').trim() || legacyAnonymousIdFromOrigin(origin)
  // Prefer wire short_code; never re-hash an already-short code or origin URL.
  const wire = String(row.short_code || '').trim()
  const shortCode = isWireShortCode(wire)
    ? wire
    : shortCodeFromAnonymousId(anonymousId)
  const paired = Boolean(row.paired)
  const displayName = paired ? String(row.display_name || '').trim() : ''
  // List title: 4-char code wins over hostname / model (even if native label is a name).
  const nativeLabel = String(row.label || '').trim()
  const label = paired
    ? shortCode || nativeLabel || formatPrePairCode(shortCode)
    : isWireShortCode(nativeLabel)
      ? formatPrePairCode(nativeLabel)
      : nativeLabel || formatPrePairCode(shortCode)
  const lastRaw = row.last_align_at
  const lastAlignAt =
    typeof lastRaw === 'number'
      ? lastRaw
      : lastRaw == null
        ? null
        : Number(lastRaw) || null
  const affinityRaw = String(row.affinity || '').trim()
  const affinity: ReplicaPeerAffinity =
    affinityRaw === 'frequent' ? 'frequent' : 'none'
  return {
    origin,
    label,
    displayName,
    anonymousId,
    shortCode,
    paired,
    // Raw auto-connect flag; frequent affinity is separate and remembered if auto is off.
    autoConnect: Boolean(row.auto_connect),
    affinity,
    lastAlignAt,
    seenViaBle: row.seen_via_ble === true,
    seenViaLan: row.seen_via_multicast === true || row.seen_via_lan === true,
    seenViaScan: row.seen_via_scan === true,
  }
}

function asOffer(row: Record<string, unknown>): ReplicaOffer | null {
  const offerId = String(row.offer_id || '').trim()
  const fromOrigin = String(row.from_origin || '').trim().replace(/\/+$/, '')
  const pairCode = String(row.pair_code || '').trim()
  if (!offerId || !fromOrigin) return null
  return {
    offerId,
    fromOrigin,
    // Never fall back to origin URL — that becomes the “default name” in UI.
    displayName: String(row.display_name || '').trim(),
    pairCode,
  }
}

function asMineClaim(row: Record<string, unknown>): ReplicaMineClaim | null {
  const claimId = String(row.claim_id || '').trim()
  const fromOrigin = String(row.from_origin || '').trim().replace(/\/+$/, '')
  const fromDeviceId = String(row.from_device_id || '').trim()
  if (!claimId || !fromOrigin || !fromDeviceId) return null
  const fromAnonymousId = String(row.from_anonymous_id || '').trim()
  const fromDisplayName = pickFriendlyDeviceName({
    candidates: [String(row.from_display_name || '')],
    rejectIds: [fromOrigin, fromDeviceId, fromAnonymousId],
    skipShortCode: true,
  })
  const nameForTarget =
    pickFriendlyDeviceName({
      candidates: [String(row.name_for_target || '')],
      rejectIds: [fromOrigin, fromDeviceId, fromAnonymousId],
      skipShortCode: true,
      fallback: '设备',
    }) || '设备'
  return {
    claimId,
    fromOrigin,
    fromDisplayName,
    fromDeviceId,
    fromAnonymousId,
    nameForTarget,
  }
}

function asMineClaimResolved(
  row: Record<string, unknown>,
): ReplicaMineClaimResolved | null {
  const claimId = String(row.claim_id || '').trim()
  if (!claimId) return null
  return {
    claimId,
    accepted: Boolean(row.accepted),
    peerOrigin: String(row.peer_origin || '').trim().replace(/\/+$/, ''),
    targetDeviceId: String(row.target_device_id || '').trim(),
    targetName: String(row.target_name || '').trim() || '设备',
    peerDeviceId: String(row.peer_device_id || '').trim(),
    peerName: String(row.peer_name || '').trim() || '设备',
    peerAnonymousId: String(row.peer_anonymous_id || '').trim(),
  }
}

export function parseReplicaStatus(body: Record<string, unknown>): ReplicaStatus {
  const peersRaw = Array.isArray(body.peers) ? body.peers : []
  const offersRaw = Array.isArray(body.incoming_offers)
    ? body.incoming_offers
    : []
  const mineClaimsRaw = Array.isArray(body.incoming_mine_claims)
    ? body.incoming_mine_claims
    : []
  const mineResolvedRaw = Array.isArray(body.resolved_mine_claims)
    ? body.resolved_mine_claims
    : []
  const peers: ReplicaPeer[] = []
  for (const row of peersRaw) {
    if (!row || typeof row !== 'object') continue
    const p = asPeer(row as Record<string, unknown>)
    if (p) peers.push(p)
  }
  peers.sort((a, b) => a.label.localeCompare(b.label, 'zh'))
  const incomingOffers: ReplicaOffer[] = []
  for (const row of offersRaw) {
    if (!row || typeof row !== 'object') continue
    const o = asOffer(row as Record<string, unknown>)
    if (o) incomingOffers.push(o)
  }
  const incomingMineClaims: ReplicaMineClaim[] = []
  for (const row of mineClaimsRaw) {
    if (!row || typeof row !== 'object') continue
    const c = asMineClaim(row as Record<string, unknown>)
    if (c) incomingMineClaims.push(c)
  }
  const resolvedMineClaims: ReplicaMineClaimResolved[] = []
  for (const row of mineResolvedRaw) {
    if (!row || typeof row !== 'object') continue
    const r = asMineClaimResolved(row as Record<string, unknown>)
    if (r) resolvedMineClaims.push(r)
  }
  const anonymousId = String(body.anonymous_id || '').trim()
  const localWire = String(body.short_code || '').trim()
  const shortCode = isWireShortCode(localWire)
    ? localWire
    : anonymousId
      ? shortCodeFromAnonymousId(anonymousId)
      : ''
  const recvRaw = body.multicast_receive_ok
  const multicastReceiveOk =
    recvRaw === true ? true : recvRaw === false ? false : null
  return {
    running: Boolean(body.running),
    exposed: Boolean(body.exposed),
    origin: String(body.origin || '').trim(),
    displayName: String(body.display_name || '').trim(),
    anonymousId,
    shortCode,
    multicastReceiveOk,
    bleAvailable: Boolean(body.ble_available),
    bleAdapterEnabled:
      body.ble_adapter_enabled === true
        ? true
        : body.ble_adapter_enabled === false
          ? false
          : undefined,
    bleAdvertising: Boolean(body.ble_advertising),
    discoverMode: parseDiscoverMode(body.discover_mode),
    discoverTransport: parseDiscoverTransport(body.discover_transport),
    discoverChannels: parseDiscoverChannels(body),
    shareLanActive: Boolean(body.share_lan_active),
    shareLanSsid: String(body.share_lan_ssid || '').trim(),
    shareLanPassword: String(body.share_lan_password || '').trim(),
    peers,
    incomingOffers,
    incomingMineClaims,
    resolvedMineClaims,
  }
}

/** Listen-only start — does not broadcast until setReplicaExposed(true). */
export async function ensureReplicaStarted(): Promise<ReplicaStatus> {
  await nativeReplicaRpc('startListen')
  return fetchReplicaStatus()
}

export async function setReplicaExposed(exposed: boolean): Promise<ReplicaStatus> {
  await nativeReplicaRpc('setExposed', { exposed })
  return fetchReplicaStatus()
}

/** Prefer BLE or LAN multicast for nearby discovery / pair (legacy exclusive). */
export async function setReplicaDiscoverTransport(
  transport: ReplicaDiscoverTransport,
): Promise<ReplicaStatus> {
  await nativeReplicaRpc('setDiscoverTransport', { transport })
  return fetchReplicaStatus()
}

/** Independent Bluetooth + Wi‑Fi discovery switches (both may be on). */
export async function setReplicaDiscoverChannels(
  channels: ReplicaDiscoverChannels,
): Promise<ReplicaStatus> {
  await nativeReplicaRpc('setDiscoverChannels', {
    ble: channels.ble === true,
    lan: channels.lan === true,
  })
  return fetchReplicaStatus()
}

export async function fetchReplicaStatus(): Promise<ReplicaStatus> {
  const res = await nativeReplicaRpc('status')
  return parseReplicaStatus(res.body)
}

/** Register a peer from QR / paste when multicast did not hear them. */
export async function noteReplicaPeer(input: {
  peerOrigin: string
  anonymousId?: string
  shortCode?: string
}): Promise<void> {
  const peerOrigin = String(input.peerOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!peerOrigin) throw new Error(t('library.runStore.bridgeError'))
  const anonymousId = String(input.anonymousId || '').trim()
  const shortCode = String(input.shortCode || '').trim()
  await nativeReplicaRpc('notePeer', {
    peer_origin: peerOrigin,
    via_scan: true,
    ...(anonymousId ? { anonymous_id: anonymousId } : {}),
    ...(shortCode ? { short_code: shortCode } : {}),
  })
}

export async function requestReplicaPair(peerOrigin: string): Promise<{ pairCode: string }> {
  const res = await nativeReplicaRpc('requestPair', { peer_origin: peerOrigin })
  return { pairCode: String(res.body.pair_code || '').trim() }
}

export async function connectReplicaPeer(peerOrigin: string): Promise<void> {
  await nativeReplicaRpc('connect', { peer_origin: peerOrigin })
}

export async function probeReplicaPeer(
  peerOrigin: string,
  opts?: { fresh?: boolean },
): Promise<boolean> {
  return (await probeReplicaPeerDetailed(peerOrigin, opts)).reachable
}

/**
 * Probe + optional bond relocate.
 * Default (no fresh): may return a short-lived cache so home polls do not freeze UI.
 * Pass `{ fresh: true }` for user-driven connect / remap.
 */
export async function probeReplicaPeerDetailed(
  peerOrigin: string,
  opts?: { fresh?: boolean },
): Promise<{
  reachable: boolean
  origin: string
  resolved: boolean
}> {
  const requested = String(peerOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  const res = await nativeReplicaRpc('probePeer', {
    peer_origin: requested,
    ...(opts?.fresh ? { fresh: true } : {}),
  })
  const origin =
    String(res.body.origin || requested)
      .trim()
      .replace(/\/+$/, '') || requested
  return {
    reachable: Boolean(res.body.reachable),
    origin,
    resolved: Boolean(res.body.resolved) || (requested !== '' && origin !== requested),
  }
}

/** Same-network / LAN-unreachable errors from native replica RPC. */
export function isReplicaSameNetworkError(message: string): boolean {
  const msg = String(message || '')
  return msg.includes('局域网') || msg.includes('同一网络')
}

/** Paths native peerGetJson may fetch (keep in sync with Kotlin / Swift / Vite). */
export function isAllowedPeerGetJsonPath(path: string): boolean {
  if (path === '/v1' || path === '/v1/space-menus') return true
  const prefix = '/v1/space-open/'
  if (!path.startsWith(prefix)) return false
  const rest = path.slice(prefix.length)
  return rest.length > 0 && !rest.includes('/') && !rest.includes('?')
}

/**
 * Native cleartext GET of open-app JSON (`/v1`, `/v1/space-menus`, `/v1/space-open/…`).
 * HTTPS WebView cannot fetch LAN http peers — use this when replica RPC exists.
 * Failures carry a reason so callers can tell the user what actually went wrong.
 */
export async function peerGetJson(
  peerOrigin: string,
  path: string,
): Promise<PeerGetJsonResult> {
  if (!isAllowedPeerGetJsonPath(path)) {
    return { ok: false, reason: 'bad_path', error: path }
  }
  const origin = String(peerOrigin || '')
    .trim()
    .replace(/\/+$/, '')
  if (!origin || !/^https?:\/\//i.test(origin)) {
    return { ok: false, reason: 'bad_origin', error: origin }
  }
  try {
    const res = await nativeReplicaRpc('peerGetJson', {
      peer_origin: origin,
      path,
    })
    const json = res.body.json
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return { ok: false, reason: 'invalid', error: 'body is not an object' }
    }
    return { ok: true, body: json as Record<string, unknown> }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      reason: /\b(40\d|50\d)\b/.test(error) ? 'rejected' : 'unreachable',
      error,
    }
  }
}

export async function startShareLan(): Promise<{ ssid: string; password: string }> {
  const res = await nativeReplicaRpc('shareLanStart', {})
  return {
    ssid: String(res.body.ssid || '').trim(),
    password: String(res.body.password || '').trim(),
  }
}

export async function stopShareLan(): Promise<void> {
  await nativeReplicaRpc('shareLanStop', {})
}

export async function fetchShareLanStatus(): Promise<{
  active: boolean
  ssid: string
  password: string
}> {
  const res = await nativeReplicaRpc('shareLanStatus', {})
  return {
    active: Boolean(res.body.active),
    ssid: String(res.body.ssid || '').trim(),
    password: String(res.body.password || '').trim(),
  }
}

export async function pushReplicaLanOrigins(): Promise<void> {
  await nativeReplicaRpc('pushLanOrigins', {})
}

export async function acceptReplicaOffer(
  offerId: string,
  autoConnect = true,
  affinity: ReplicaPeerAffinity = 'none',
): Promise<void> {
  await nativeReplicaRpc('acceptPair', {
    offer_id: offerId,
    auto_connect: autoConnect,
    affinity,
  })
}

export async function rejectReplicaOffer(offerId: string): Promise<void> {
  await nativeReplicaRpc('rejectPair', { offer_id: offerId })
}

/** Ask paired peer to allow marking them as mine. Requires prior pair. */
export async function requestMineClaim(input: {
  peerOrigin: string
  targetDeviceId: string
  targetName: string
  fromDeviceId?: string
  claimPermit?: string
}): Promise<{ claimId: string }> {
  const res = await nativeReplicaRpc('requestMineClaim', {
    peer_origin: input.peerOrigin,
    target_device_id: input.targetDeviceId,
    target_name: input.targetName,
    ...(input.fromDeviceId
      ? { from_device_id: input.fromDeviceId }
      : {}),
    ...(input.claimPermit ? { claim_permit: input.claimPermit } : {}),
  })
  return { claimId: String(res.body.claim_id || '').trim() }
}

export async function acceptMineClaim(claimId: string): Promise<void> {
  await nativeReplicaRpc('acceptMineClaim', { claim_id: claimId })
}

export async function rejectMineClaim(claimId: string): Promise<void> {
  await nativeReplicaRpc('rejectMineClaim', { claim_id: claimId })
}

/** Consume one resolved outgoing mine-claim result (accept or reject). */
export async function takeMineClaimResolved(
  claimId?: string,
): Promise<ReplicaMineClaimResolved | null> {
  const res = await nativeReplicaRpc('takeMineClaimResolved', {
    ...(claimId ? { claim_id: claimId } : {}),
  })
  const raw = res.body.resolved
  if (!raw || typeof raw !== 'object') return null
  return asMineClaimResolved(raw as Record<string, unknown>)
}

export async function setReplicaAutoConnect(
  peerOrigin: string,
  autoConnect: boolean,
): Promise<void> {
  await nativeReplicaRpc('setAutoConnect', {
    peer_origin: peerOrigin,
    auto_connect: autoConnect,
  })
}

export async function setReplicaPeerAffinity(
  peerOrigin: string,
  affinity: ReplicaPeerAffinity,
): Promise<void> {
  await nativeReplicaRpc('setPeerAffinity', {
    peer_origin: peerOrigin,
    affinity,
  })
}

export async function forgetReplicaPeer(peerOrigin: string): Promise<void> {
  await nativeReplicaRpc('forgetPeer', { peer_origin: peerOrigin })
}

function parseCatalogIcon(raw: unknown): import('../../../src/types').AppIcon | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const o = raw as Record<string, unknown>
  const id = String(o.id || '').trim()
  if (!id) return undefined
  const kind = String(o.kind || 'catalog').trim() || 'catalog'
  if (kind !== 'catalog') return undefined
  const icon: import('../../../src/types').AppIcon = { kind: 'catalog', id }
  const color = String(o.color || '').trim()
  const background = String(o.background || '').trim()
  if (color) icon.color = color
  if (background) icon.background = background
  return icon
}

export async function fetchPeerCatalog(
  peerOrigin: string,
): Promise<PeerCatalogApp[]> {
  const res = await nativeReplicaRpc('peerCatalog', { peer_origin: peerOrigin })
  const data = Array.isArray(res.body.data) ? res.body.data : []
  const out: PeerCatalogApp[] = []
  for (const row of data) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const packageKey = String(r.package_key || '').trim()
    if (!packageKey) continue
    const icon = parseCatalogIcon(r.icon)
    const actions = Array.isArray(r.actions)
      ? (r.actions as unknown[])
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      : undefined
    const ports = Array.isArray(r.ports)
      ? (r.ports as unknown[])
          .map((x) => String(x || '').trim())
          .filter(Boolean)
      : undefined
    out.push({
      packageKey,
      name: String(r.name || packageKey).trim() || packageKey,
      exportable: r.exportable !== false,
      ...(icon ? { icon } : {}),
      ...(actions?.length ? { actions } : {}),
      ...(ports?.length ? { ports } : {}),
    })
  }
  return out
}

/** Pull peer package JSON; includeLinkedStorage=false strips all storage rows. */
export async function pullPeerPackage(opts: {
  peerOrigin: string
  packageKey: string
  includeLinkedStorage: boolean
}): Promise<{ packJson: string }> {
  const res = await nativeReplicaRpc('pullPackage', {
    peer_origin: opts.peerOrigin,
    package_key: opts.packageKey,
    include_storage: opts.includeLinkedStorage,
  })
  const packJson = String(res.body.pack_json || '').trim()
  if (!packJson) throw new Error(t('library.runStore.bridgeError'))
  return { packJson }
}

/** Push whole package tip to a paired peer (writeback develop). */
export async function pushPeerPackage(opts: {
  peerOrigin: string
  packJson: string
}): Promise<void> {
  const packJson = opts.packJson.trim()
  if (!packJson) throw new Error(t('library.runStore.bridgeError'))
  await nativeReplicaRpc('pushPackage', {
    peer_origin: opts.peerOrigin,
    pack_json: packJson,
  })
}

/** Replica action RPC. Only capabilityKernel/transport.ts may call this. */
export async function nativeReplicaAction(opts: {
  peerOrigin: string
  packageKey: string
  actionOrPortId: string
  payload?: unknown
}): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  return nativeReplicaRpc('invokeAction', {
    peer_origin: opts.peerOrigin,
    package_key: opts.packageKey.trim(),
    action: opts.actionOrPortId.trim(),
    payload: opts.payload ?? {},
  })
}

/** Mine host mesh: list slots or forward host-rpc and session. */
export async function nativeHostCapabilityRpc(
  method: 'hostCapabilities' | 'hostRpc' | 'hostSession',
  body: Record<string, unknown>,
): Promise<{ ok: true; status: number; body: Record<string, unknown> }> {
  return await nativeReplicaRpc(method, body)
}

export { nativeHostCapabilityRpc as replicaHostCapability }

/** Mirror share prefs into native so replica HTTP can gate without WebView. */
export async function setNativeHostSharePrefs(prefs: {
  allowCompute: boolean
  allowSensors: boolean
  allowSession?: boolean
}): Promise<void> {
  await nativeReplicaRpc('setHostShare', {
    allowCompute: prefs.allowCompute,
    allowSensors: prefs.allowSensors,
    allowSession: prefs.allowSession === true,
  })
}

export async function grantLinkedStorage(packageKey: string): Promise<void> {
  await nativeReplicaRpc('grantLinkedStorage', { package_key: packageKey })
}

/** Mark a paired peer origin as mine (or clear). Affects align push filter. */
export async function setMinePeerOrigin(peerOrigin: string, mine: boolean): Promise<void> {
  await nativeReplicaRpc('setMinePeer', {
    peer_origin: peerOrigin.trim().replace(/\/+$/, ''),
    mine,
  })
}

/** Opt a package into / out of mine-space export on the native replica. */
export async function setMineSpaceAppNative(
  packageKey: string,
  inMine: boolean,
): Promise<void> {
  await nativeReplicaRpc('setMineSpaceApp', {
    package_key: packageKey.trim(),
    in_mine: inMine,
  })
}

/**
 * Replace the entire native mine_packages set (per-peer align filter).
 * Empty array clears export for mine_space_only aligns.
 */
export async function replaceMineSpacePackagesNative(packageKeys: string[]): Promise<void> {
  const packages = [
    ...new Set(
      packageKeys
        .map((k) => String(k || '').trim())
        .filter((k) => k.length > 0),
    ),
  ]
  await nativeReplicaRpc('setMineSpacePackages', { packages })
}

/**
 * Align with a mine peer using mineSpaceOnly export filter.
 * Caller must have registered the union mine-space set on native first
 * (`replaceMineSpacePackagesNative` / `registerMineSyncNativeHints`).
 * Optional `packages` further limits this align to one peer's share scope.
 */
export async function alignMinePeerStorage(
  peerOrigin: string,
  packages?: string[],
): Promise<{
  applied: number
  exported: number
  byPackage: Record<string, Record<string, string>>
}> {
  const origin = peerOrigin.trim().replace(/\/+$/, '')
  await setMinePeerOrigin(origin, true)
  const body: Record<string, unknown> = {
    peer_origin: origin,
    mine_space_only: true,
  }
  if (packages) {
    body.packages = [
      ...new Set(
        packages
          .map((k) => String(k || '').trim())
          .filter((k) => k.length > 0),
      ),
    ]
  }
  const res = await nativeReplicaRpc('alignNow', body)
  return {
    applied: Number(res.body.applied || 0),
    exported: Number(res.body.exported || 0),
    byPackage: parseStorageBags(res.body.by_package),
  }
}

/** Write one linked key into the native Open App store (after grant). */
export async function setNativeLinkedStorage(
  packageKey: string,
  key: string,
  value: string,
): Promise<void> {
  await nativeReplicaRpc('setStorage', {
    package_key: packageKey.trim(),
    key: key.trim(),
    value: String(value),
    sync: 'linked',
  })
}

function parseStorageBags(raw: unknown): Record<string, Record<string, string>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, Record<string, string>> = {}
  for (const [pk, bag] of Object.entries(raw as Record<string, unknown>)) {
    if (!bag || typeof bag !== 'object') continue
    const row: Record<string, string> = {}
    for (const [k, v] of Object.entries(bag as Record<string, unknown>)) {
      row[k] = String(v ?? '')
    }
    out[pk] = row
  }
  return out
}
