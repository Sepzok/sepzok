/**
 * Core entry for cross-node calls. Types live here.
 * The node-mesh plugin registers the implementation from hostRegistration.install().
 * Importing this module does not register anything.
 * Probes, verdict text, and local light-app paths stay real when the plugin is absent.
 */
import { localHostSlotProbeReady, registerLocalHostSlotProbe } from './meshProbeStore.ts'

export { registerLocalHostSlotProbe }

import { useEffect } from 'react'
import { listApps } from './db.ts'
import { currentMineBridge } from './mineBridge.ts'
import { getActiveCloudCapabilityProviderId } from './cloud/capability/registry.ts'
import { recordLocalFeatureEdition } from './openApp/edition/index.ts'
import type { PocketApp } from '../types.ts'
import type { CloudDataRow } from './cloud/capability/types.ts'
import type { GatewayCapability } from './gateway/types.ts'
import {
  cloudEnvId,
  LOCAL_ENV_ID,
  parseEnvId,
  type EnvIdString,
} from './environment/ids.ts'
import {
  EnvironmentError,
  type EnvironmentCatalogRow,
  type ParsedEnvId,
} from './environment/types.ts'

export const MESH_UNAVAILABLE = 'node.mesh unavailable'

export const INLINE_DELIVERY_MAX_BYTES = 48 * 1024

export const SESSION_DATA_SLOT = 'session.data' as const
export const SESSION_DATA_LOCAL_ORIGIN = '__local__'

export type HostCapabilitySlot =
  | 'chat.reply'
  | 'vision.ocr'
  | 'image.generate'
  | 'speech.asr'
  | 'speech.tts'
  | 'speech.mic'
  | 'device.camera'
  | 'session.data'

export type MeshAdvert = {
  slot: string
  ready: boolean
  busy?: boolean
  detail?: string
}

export type MeshEnvelope = {
  ok: boolean
  status: number
  body: Record<string, unknown>
}

export type MeshTestHooks = {
  localReady?: Partial<Record<string, boolean>>
  peerAdverts?: Record<string, MeshAdvert[]>
  hostRpc?: (opts: {
    peerOrigin: string
    slot: string
    method: string
    body: Record<string, unknown>
  }) => MeshEnvelope
  forceReplica?: boolean
}

export type MeshResolve =
  | { kind: 'local' }
  | { kind: 'peer'; origin: string; deviceName: string }
  | { kind: 'pick'; candidates: { origin: string; deviceName: string }[] }
  | { kind: 'unavailable'; reason: string }

export type MineSlotTarget =
  | { kind: 'local'; deviceName: string }
  | { kind: 'peer'; origin: string; deviceName: string }

export type MinePeerOriginRow = {
  deviceId: string
  name: string
  origin: string
  envId: EnvIdString
}

export type MineHostSharePrefs = {
  allowCompute: boolean
  allowSensors: boolean
  allowSession: boolean
}

export type MineDevicePickCandidate = {
  origin: string
  deviceName: string
}

export type MineSlotActiveInfo = {
  slot: HostCapabilitySlot
  deviceName: string
  origin: string
  showSwitch: boolean
}

export type MinePickResult =
  | { status: 'picked'; origin: string }
  | { status: 'cancelled' }
  | { status: 'empty' }

export type SensorCaptureRequest = {
  slot: 'speech.mic' | 'device.camera'
  sessionId: string
  requesterName?: string
  purpose?: string
}

export type SensorCaptureBytes = {
  base64: string
  contentType: string
  pathname: string
}

export type MinePeerSensorSession = {
  peerOrigin: string
  sessionId: string
  slot: 'speech.mic' | 'device.camera'
  deviceName?: string
  close: () => void
}

export type AppBinding = { envId: EnvIdString }

export type WritebackResult =
  | { kind: 'local' }
  | { kind: 'peer'; bondId: string; pushed: true }
  | { kind: 'cloud'; providerId: string; appId: string }
  | { kind: 'skipped'; reason: string }

export type WritebackOpts = {
  cloudDataRows?: CloudDataRow[]
}

export type EnvCapabilityRow = GatewayCapability & {
  envId: EnvIdString
}

export type EnvInvokeInput = {
  envId?: EnvIdString | string
  packageKey: string
  actionOrPortId: string
  payload?: unknown
  apps?: readonly PocketApp[]
}

export type PeerInvokeResult = {
  ok: true
  kind: 'peer'
  packageKey: string
  envId: EnvIdString
  invocationId: string
  state: string
  receipt?: {
    homeEnv: string
    shape: string
    handle: string
    contentType: string
    bytes: number
  }
}

export type PeerInvokeTestHooks = {
  forceAvailable?: boolean
  invoke?: (opts: {
    peerOrigin: string
    packageKey: string
    actionOrPortId: string
    payload?: unknown
  }) => void | Record<string, unknown> | Promise<void | Record<string, unknown>>
}

export type SessionDataBinding = {
  supportsRecordV1?:boolean
  kind: 'local' | 'peer'
  peerOrigin?: string
  sessionId?: string
  spaceId: string
  spaceName: string
  deviceName: string
  callerId: string
  callerName: string
  allowWrite: boolean
}

export type HostSlotCatalogEntry = {
  slot: string
  strategy: string
  transport: string
  consent: string
  delivery: string
  titleKey: string
}

export type HostCapabilityAdvert = {
  slot: HostCapabilitySlot
  ready: boolean
  busy?: boolean
  detail?: string
}

export type MaterialTodo = {
  origin: string
  requestId: string
  turnId: string
  purpose: string
  requesterName: string
}

export type MaterialTodoSnapshot = {
  rev: number
  byOrigin: Record<string, MaterialTodo[]>
}

export type MeshSnapshotRow = {
  origin: string
  name: string
  online: boolean
  actions: { packageKey: string; name: string; actions: string[]; ports: string[] }[]
}

export type LocalCapabilityExec = () => Promise<{
  ok: boolean
  status: number
  body: Record<string, unknown>
}>

export type MeshCapabilityResult = {
  ok: boolean
  state: string
  status: number
  receipt: {
    homeEnv: string
    shape: string
    handle: string
    contentType: string
    bytes: number
  } | null
  body: Record<string, unknown>
  code?: string
  route: MeshResolve
  deviceName?: string
}

export type ListEnvironmentCatalogOpts = { allowOfflineCache?: boolean }

type SpacePickFn = (names: { id: string; name: string }[]) => Promise<string | null>
type SessionConsentFn = (opts: {
  appName: string
  spaceName: string
  allowWrite: boolean
}) => Promise<boolean>
type SensorConsentFn = (opts: SensorCaptureRequest) => void
type PickListener = (
  candidates: MineDevicePickCandidate[],
  slot: HostCapabilitySlot,
  titleKey: string,
) => void
type ActiveListener = (info: MineSlotActiveInfo | null) => void

export type MeshBridge = {
  callHostCapability: (opts: {
    id: string
    method: string
    body?: Record<string, unknown>
    target?: string
    rows?: readonly {
      id: string
      shareClass: string
      consent: string
      sessionFreeMethods: readonly string[]
      delivery: string
      transport: string
      route: string
      blobFields: readonly { field: string; contentType: string }[]
    }[]
    localExec?: LocalCapabilityExec
  }) => Promise<MeshCapabilityResult>
  callModuleCapability: (opts: {
    peerOrigin: string
    slot: string
    method: string
    body?: Record<string, unknown>
  }) => Promise<MeshCapabilityResult>
  resolveMineSlot: (slot: HostCapabilitySlot) => Promise<MineSlotTarget>
  requestSwitchMineDevice: (slot: HostCapabilitySlot) => Promise<string | null>
  writebackBoundEnvironment: (
    app: PocketApp,
    opts?: WritebackOpts,
  ) => Promise<WritebackResult>
  writebackPeerViaHttp: (opts: {
    app: PocketApp
    remoteBaseUrl: string
    remoteToken: string
  }) => Promise<WritebackResult>
  listEnvironmentCatalog: (
    envId: EnvIdString | ParsedEnvId | string,
    opts?: ListEnvironmentCatalogOpts,
  ) => Promise<EnvironmentCatalogRow[]>
  listPeerOfflineCatalog: (bondId: string) => EnvironmentCatalogRow[]
  listAllPeerOfflineCatalog: () => EnvironmentCatalogRow[]
  setPeerCatalogTestOverride: (
    fn: ((bondId: string) => EnvironmentCatalogRow[] | null | undefined) | null,
  ) => void
  listMinePeerOrigins: () => MinePeerOriginRow[]
  assertMinePeerOrigin: (origin: string) => string
  readMineDeviceSnapshot: () => readonly MeshSnapshotRow[]
  readCapabilityJournal: () => readonly {
    at: number
    slot: string
    deviceName: string
    state: string
    ms: number
  }[]
  listPeerBoundCapabilities: (opts: {
    envId: EnvIdString | string
  }) => Promise<EnvCapabilityRow[]>
  invokePeerEnvironment: (input: EnvInvokeInput) => Promise<PeerInvokeResult>
  setPeerInvokeTestHooks: (hooks: PeerInvokeTestHooks | null) => void
  installPeerActionHost?: () => () => void
  registerSessionDataHealthProbe?: () => void
  bindSessionDataSpacePick?: (fn: SpacePickFn | null) => void
  bindSessionDataConsent?: (fn: SessionConsentFn | null) => void
  openSessionDataBinding?: (opts: {
    callerId: string
    callerName: string
    allowWrite: boolean
  }) => Promise<SessionDataBinding>
  runSessionDataVerb?: (
    binding: SessionDataBinding,
    verb: string,
    args: Record<string, unknown>,
  ) => Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>
  closeSessionDataBinding?: (binding: SessionDataBinding) => Promise<void>
  planSessionDataHttp?: (
    verb: string,
    args: Record<string, unknown>,
    opts: {
      spaceId: string
      callerId: string
      callerName: string
      allowWrite: boolean
    },
  ) => {
    method: string
    path: string
    query?: Record<string, string>
    body?: Record<string, unknown>
    headers: Record<string, string>
  }
  probeSessionDataHealth?: () => Promise<boolean>
  bindMineSensorConsent?: (fn: SensorConsentFn | null) => void
  completeMineSensorConsent?: (
    allowed: boolean,
    captured?: SensorCaptureBytes | null,
  ) => void
  requestMineSensorConsent?: (opts: SensorCaptureRequest) => Promise<{
    allowed: boolean
    captured: SensorCaptureBytes | null
  }>
  bindMineDevicePick: (fn: PickListener | null) => void
  bindMineSlotActiveBar: (fn: ActiveListener | null) => void
  completeMineDevicePick: (origin: string | null) => void
  noteMineSlotActive: (info: MineSlotActiveInfo | null) => void
  requestMineDevicePick: (
    slot: HostCapabilitySlot,
    candidates: MineDevicePickCandidate[],
    opts?: { force?: boolean },
  ) => Promise<MinePickResult>
  loadMineHostSharePrefs: () => MineHostSharePrefs
  saveMineHostSharePrefs: (patch: Partial<MineHostSharePrefs>) => void
  readMaterialTodoSnapshot?: () => MaterialTodoSnapshot
  subscribeMaterialTodos?: (fn: () => void) => () => void
  materialTodoCount?: (origin: string) => number
  refreshMaterialTodoBadges?: (
    rows: readonly { origin: string; online: boolean; name?: string }[],
  ) => Promise<void>
  submitMaterialCapture?: (opts: {
    origin: string
    requestId: string
    turnId?: string
    purpose?: string
    requesterName?: string
    slot?: 'speech.mic' | 'device.camera'
  }) => Promise<{ ok: boolean; error?: string }>
  fulfillFirstMaterialTodo?: (
    origin: string,
  ) => Promise<{ ok: boolean; error?: string }>
  openMinePeerSensorSession?: (
    slot: 'speech.mic' | 'device.camera',
    isLocalTrulyReady: () => boolean,
  ) => Promise<MinePeerSensorSession | null>
  pullMinePeerMicSnapshot?: (session: MinePeerSensorSession) => Promise<{
    ok: boolean
    audioBase64?: string
    sampleRate?: number
    error?: string
  }>
  pullMinePeerCameraFrame?: (
    session: MinePeerSensorSession,
    opts?: { maxShortSide?: number; facing?: string },
  ) => Promise<{
    ok: boolean
    imageBase64?: string
    handle?: string
    mime?: string
    error?: string
  }>
  resolveHostCapabilitySlot: (slot: HostCapabilitySlot | string) => Promise<MeshResolve>
  resolveHostCapabilitySlotNoPick: (slot: HostCapabilitySlot | string) => MeshResolve
  localHostCapabilityAdverts: () => HostCapabilityAdvert[]
  hostSlotCatalogEntry: (slot: string) => HostSlotCatalogEntry
  readHostSlotCatalog: () => Record<HostCapabilitySlot, HostSlotCatalogEntry>
  peerEnvIdFromOrigin: (origin: string) => EnvIdString
  envIdForHomeScope: (
    scope: 'mine' | 'linked' | 'local' | 'cloud',
    opts?: { peerOrigin?: string; cloudProviderId?: string },
  ) => EnvIdString
  bindingForPeerOrigin: (peerOrigin: string) => AppBinding
}

let installed: MeshBridge | null = null
const bridgeParts: Partial<MeshBridge>[] = []
const bridgeListeners = new Set<(bridge: MeshBridge | null) => void>()

const pendingBinds = {
  sensor: null as SensorConsentFn | null,
  pick: null as PickListener | null,
  slotBar: null as ActiveListener | null,
  sessionConsent: null as SessionConsentFn | null,
  spacePick: null as SpacePickFn | null,
}

const todoSubs = new Set<() => void>()
let todoUnsub: (() => void) | undefined

const EMPTY_TODOS: MaterialTodoSnapshot = { rev: 0, byOrigin: {} }
const CLOSED_SHARE: MineHostSharePrefs = {
  allowCompute: false,
  allowSensors: false,
  allowSession: false,
}

function unavailable(): Error {
  return new Error(MESH_UNAVAILABLE)
}

function rejectUnavailable(): Promise<never> {
  return Promise.reject(unavailable())
}

function localDeviceName(): string {
  const mine = currentMineBridge()
  if (!mine) return '本机'
  return mine.ensureLocalMineDevice().name?.trim() || '本机'
}

function isLocalTarget(target: string | undefined): boolean {
  const value = target?.trim() || ''
  return value === '' || value === 'local' || value === SESSION_DATA_LOCAL_ORIGIN
}

function latestBridgePartMethod<K extends keyof MeshBridge>(
  key: K,
): MeshBridge[K] | undefined {
  for (let i = bridgeParts.length - 1; i >= 0; i--) {
    const value = bridgeParts[i]![key]
    if (value !== undefined) return value as MeshBridge[K]
  }
  return undefined
}

function bridgeMeshMethod<K extends keyof MeshBridge>(
  key: K,
): MeshBridge[K] | undefined {
  const onInstalled = installed?.[key]
  if (typeof onInstalled === 'function') return onInstalled as MeshBridge[K]
  return latestBridgePartMethod(key)
}

function applyBridgeParts(bridge: MeshBridge): void {
  for (const part of bridgeParts) Object.assign(bridge, part)
}

function flushBinds(bridge: MeshBridge): void {
  if (typeof bridge.bindMineSensorConsent === 'function') {
    bridge.bindMineSensorConsent(pendingBinds.sensor)
  }
  bridge.bindMineDevicePick(pendingBinds.pick)
  bridge.bindMineSlotActiveBar(pendingBinds.slotBar)
  if (typeof bridge.bindSessionDataConsent === 'function') {
    bridge.bindSessionDataConsent(pendingBinds.sessionConsent)
  }
  if (typeof bridge.bindSessionDataSpacePick === 'function') {
    bridge.bindSessionDataSpacePick(pendingBinds.spacePick)
  }
}

function ensureTodoSub(): void {
  if (todoUnsub) return
  const subscribe = bridgeMeshMethod('subscribeMaterialTodos')
  if (!subscribe) return
  todoUnsub = subscribe(() => {
    for (const fn of todoSubs) fn()
  })
}

function notifyBridge(): void {
  for (const fn of bridgeListeners) fn(installed)
}

export function currentMeshBridge(): MeshBridge | null {
  return installed
}

export function subscribeMeshBridge(
  fn: (bridge: MeshBridge | null) => void,
): () => void {
  bridgeListeners.add(fn)
  fn(installed)
  return () => {
    bridgeListeners.delete(fn)
  }
}

export function attachMeshBridge(part: Partial<MeshBridge>): () => void {
  bridgeParts.push(part)
  if (installed) {
    Object.assign(installed, part)
    ensureTodoSub()
    if (typeof installed.bindMineSensorConsent === 'function') {
      installed.bindMineSensorConsent(pendingBinds.sensor)
    }
    if (typeof installed.bindSessionDataConsent === 'function') {
      installed.bindSessionDataConsent(pendingBinds.sessionConsent)
    }
    if (typeof installed.bindSessionDataSpacePick === 'function') {
      installed.bindSessionDataSpacePick(pendingBinds.spacePick)
    }
    notifyBridge()
  }
  return () => {
    const idx = bridgeParts.indexOf(part)
    if (idx >= 0) bridgeParts.splice(idx, 1)
    if (!installed) return
    const target = installed as Record<string, unknown>
    if (part.subscribeMaterialTodos && target.subscribeMaterialTodos === part.subscribeMaterialTodos) {
      todoUnsub?.()
      todoUnsub = undefined
    }
    for (const key of Object.keys(part) as (keyof MeshBridge)[]) {
      if (target[key as string] === part[key]) {
        delete target[key as string]
      }
    }
    ensureTodoSub()
    notifyBridge()
  }
}

export function registerMeshBridge(bridge: MeshBridge): () => void {
  installed = bridge
  applyBridgeParts(bridge)
  flushBinds(bridge)
  ensureTodoSub()
  notifyBridge()
  return () => {
    if (installed !== bridge) return
    installed = null
    todoUnsub?.()
    todoUnsub = undefined
    notifyBridge()
  }
}

let meshTestHooks: MeshTestHooks = {}

export function setHostCapabilityMeshTestHooks(hooks: MeshTestHooks | null): void {
  meshTestHooks = hooks ?? {}
}

export function getHostCapabilityMeshTestHooks(): MeshTestHooks {
  return meshTestHooks
}

export function isLocalHostSlotTrulyReady(slot: string): boolean {
  if (meshTestHooks.localReady && slot in meshTestHooks.localReady) {
    return Boolean(meshTestHooks.localReady[slot])
  }
  return localHostSlotProbeReady(slot)
}

const VERDICT_TEXT: Record<string, string> = {
  share_disabled: '对方没有开放这项能力',
  consent_required: '需要对方先同意',
  unknown_slot: '这项能力没有登记',
  forbidden: '这台设备不在我的设备里',
  unauthorized: '这台设备不在我的设备里',
  bad_session: '会话已失效，请重新打开',
  peer_mismatch: '会话不属于这台设备',
  sensor_denied: '对方没有同意',
}

export function capabilityVerdictText(code: string): string | null {
  return VERDICT_TEXT[code] ?? null
}

export function minePickFailureText(status: 'cancelled' | 'empty'): string {
  return status === 'empty' ? '还没有可选用的设备' : '已取消'
}

export function peerEnvIdFromOrigin(origin: string): EnvIdString {
  const bridge = currentMeshBridge()
  if (!bridge) {
    throw new EnvironmentError(
      'peer_unavailable',
      '对端环境绑定需要互联插件',
    )
  }
  return bridge.peerEnvIdFromOrigin(origin)
}

export function envIdForHomeScope(
  scope: 'mine' | 'linked' | 'local' | 'cloud',
  opts?: { peerOrigin?: string; cloudProviderId?: string },
): EnvIdString {
  if (scope === 'mine' || scope === 'local' || scope === 'cloud') return LOCAL_ENV_ID
  const bridge = currentMeshBridge()
  if (!bridge) {
    throw new EnvironmentError(
      'peer_unavailable',
      '互联档位需要互联插件',
    )
  }
  return bridge.envIdForHomeScope(scope, opts)
}

export async function listLocalEnvironmentCatalog(): Promise<EnvironmentCatalogRow[]> {
  const apps = await listApps()
  return apps.map((app) => {
    const packageKey = String(app.packageKey || app.id || '').trim()
    const actions = (app.quickActions ?? []).map((q) => q.id.trim()).filter(Boolean)
    const ports = (app.ports ?? [])
      .filter((p) => p.direction === 'input')
      .map((p) => p.id.trim())
      .filter(Boolean)
    return {
      id: app.id,
      packageKey: packageKey || app.id,
      name: String(app.name || packageKey || app.id).trim() || app.id,
      icon: app.icon,
      exportable: true,
      updatedAt: app.updatedAt,
      ...(actions.length ? { actions } : {}),
      ...(ports.length ? { ports } : {}),
    }
  })
}

export function defaultBinding(): AppBinding {
  return { envId: LOCAL_ENV_ID }
}

export function normalizeBinding(raw: unknown): AppBinding | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const envId = (raw as { envId?: unknown }).envId
  if (envId == null || envId === '') return undefined
  parseEnvId(envId)
  return { envId: envId as EnvIdString }
}

export function bindingForPeerOrigin(peerOrigin: string): AppBinding {
  const bridge = currentMeshBridge()
  if (!bridge) {
    throw new EnvironmentError(
      'peer_unavailable',
      '对端环境绑定需要互联插件',
    )
  }
  return bridge.bindingForPeerOrigin(peerOrigin)
}

export function bindingForCloudProvider(providerId?: string): AppBinding {
  return {
    envId: cloudEnvId(providerId?.trim() || getActiveCloudCapabilityProviderId()),
  }
}

export function stampAppBinding(app: PocketApp, binding: AppBinding): PocketApp {
  parseEnvId(binding.envId)
  return { ...app, binding: { envId: binding.envId } }
}

export async function readDeliveredBlob(
  body: Record<string, unknown>,
  field: string,
): Promise<string> {
  const inline = body[field]
  if (typeof inline === 'string' && inline) return inline
  const handle = body.deliveryHandle
  if (typeof handle !== 'string' || !handle) return ''
  const headers: Record<string, string> = {}
  if (handle.startsWith('sepzok://') && typeof window !== 'undefined') {
    const token = window.__sepzokHostBridgeToken?.trim() || ''
    if (token) headers['X-Sepzok-Host-Token'] = token
  }
  const res = await fetch(handle, { headers })
  if (!res.ok) throw new Error('读取失败，请重新调用')
  const buf = new Uint8Array(await res.arrayBuffer())
  let binary = ''
  for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]!)
  return btoa(binary)
}

export function useInstallPeerActionHost(): void {
  useEffect(() => {
    let uninstall: (() => void) | undefined
    const stop = subscribeMeshBridge((bridge) => {
      uninstall?.()
      uninstall = undefined
      if (!bridge) return
      const install = bridgeMeshMethod('installPeerActionHost')
      if (!install) return
      uninstall = install()
    })
    return () => {
      stop()
      uninstall?.()
    }
  }, [])
}

export async function callHostCapability(opts: {
  id: string
  method: string
  body?: Record<string, unknown>
  target?: string
  rows?: readonly {
    id: string
    shareClass: string
    consent: string
    sessionFreeMethods: readonly string[]
    delivery: string
    transport: string
    route: string
    blobFields: readonly { field: string; contentType: string }[]
  }[]
  localExec?: LocalCapabilityExec
}): Promise<MeshCapabilityResult> {
  const bridge = currentMeshBridge()
  if (bridge) return bridge.callHostCapability(opts)
  if (!isLocalTarget(opts.target)) return rejectUnavailable()
  if (!opts.localExec) return rejectUnavailable()
  if (!isLocalHostSlotTrulyReady(opts.id)) {
    return {
      ok: false,
      state: 'failed',
      status: 501,
      receipt: null,
      body: { code: 'no_ready_device' },
      code: 'no_ready_device',
      route: { kind: 'unavailable', reason: 'no_ready_device' },
    }
  }
  const local = await opts.localExec()
  return {
    ok: local.ok,
    state: local.ok ? 'delivered' : 'failed',
    status: local.status,
    receipt: null,
    body: local.body,
    route: { kind: 'local' },
    deviceName: localDeviceName(),
  }
}

export function callModuleCapability(opts: {
  peerOrigin: string
  slot: string
  method: string
  body?: Record<string, unknown>
}): Promise<MeshCapabilityResult> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.callModuleCapability(opts)
}

export async function resolveMineSlot(slot: HostCapabilitySlot): Promise<MineSlotTarget> {
  const bridge = currentMeshBridge()
  if (bridge) return bridge.resolveMineSlot(slot)
  if (isLocalHostSlotTrulyReady(slot)) {
    return { kind: 'local', deviceName: localDeviceName() }
  }
  throw Object.assign(new Error('本机没有可用引擎，也没有已授权的在线我的设备'), {
    code: 'host_mesh_unavailable',
  })
}

export function requestSwitchMineDevice(slot: HostCapabilitySlot): Promise<string | null> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.requestSwitchMineDevice(slot)
}

export async function writebackBoundEnvironment(
  app: PocketApp,
  opts?: WritebackOpts,
): Promise<WritebackResult> {
  const bridge = currentMeshBridge()
  if (bridge) return bridge.writebackBoundEnvironment(app, opts)
  const binding = normalizeBinding(app.binding) ?? defaultBinding()
  const parsed = parseEnvId(binding.envId)
  if (app.packageKey?.trim()) {
    try {
      recordLocalFeatureEdition({
        packageKey: app.packageKey.trim(),
        files: app.files || {},
        packageVersion: app.packageVersion,
      })
    } catch {
      /* edition store optional */
    }
  }
  if (parsed.kind === 'local') return { kind: 'local' }
  if (parsed.kind === 'cloud') {
    throw new EnvironmentError('cloud_library_retired', '官方活目录已停用')
  }
  return rejectUnavailable()
}

export function writebackPeerViaHttp(opts: {
  app: PocketApp
  remoteBaseUrl: string
  remoteToken: string
}): Promise<WritebackResult> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.writebackPeerViaHttp(opts)
}

export async function listEnvironmentCatalog(
  envId: EnvIdString | ParsedEnvId | string,
  opts?: ListEnvironmentCatalogOpts,
): Promise<EnvironmentCatalogRow[]> {
  const parsed = typeof envId === 'string' ? parseEnvId(envId) : envId
  if (parsed.kind === 'cloud') {
    throw new EnvironmentError(
      'cloud_library_retired',
      '云端活目录已停用；请用本机或已认领的随造 peer',
    )
  }
  const bridge = currentMeshBridge()
  if (bridge) return bridge.listEnvironmentCatalog(envId, opts)
  if (parsed.kind === 'local') return listLocalEnvironmentCatalog()
  return []
}

export function listPeerOfflineCatalog(bondId: string): EnvironmentCatalogRow[] {
  return currentMeshBridge()?.listPeerOfflineCatalog(bondId) ?? []
}

export function listAllPeerOfflineCatalog(): EnvironmentCatalogRow[] {
  return currentMeshBridge()?.listAllPeerOfflineCatalog() ?? []
}

export function setPeerCatalogTestOverride(
  fn: ((bondId: string) => EnvironmentCatalogRow[] | null | undefined) | null,
): void {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  bridge.setPeerCatalogTestOverride(fn)
}

export function listMinePeerOrigins(): MinePeerOriginRow[] {
  return currentMeshBridge()?.listMinePeerOrigins() ?? []
}

export function assertMinePeerOrigin(origin: string): string {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  return bridge.assertMinePeerOrigin(origin)
}

export function readMineDeviceSnapshot(): readonly MeshSnapshotRow[] {
  return currentMeshBridge()?.readMineDeviceSnapshot() ?? []
}

export function readCapabilityJournal(): readonly {
  at: number
  slot: string
  deviceName: string
  state: string
  ms: number
}[] {
  return currentMeshBridge()?.readCapabilityJournal() ?? []
}

export function listPeerBoundCapabilities(opts: {
  envId: EnvIdString | string
}): Promise<EnvCapabilityRow[]> {
  const bridge = currentMeshBridge()
  if (!bridge) return Promise.resolve([])
  return bridge.listPeerBoundCapabilities(opts)
}

export function invokePeerEnvironment(input: EnvInvokeInput): Promise<PeerInvokeResult> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.invokePeerEnvironment(input)
}

export function setPeerInvokeTestHooks(hooks: PeerInvokeTestHooks | null): void {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  bridge.setPeerInvokeTestHooks(hooks)
}

export function installPeerActionHost(): () => void {
  const fn = bridgeMeshMethod('installPeerActionHost')
  if (!fn) throw unavailable()
  return fn()
}

export function registerSessionDataHealthProbe(): void {
  bridgeMeshMethod('registerSessionDataHealthProbe')?.()
}

export function bindSessionDataSpacePick(fn: SpacePickFn | null): void {
  pendingBinds.spacePick = fn
  bridgeMeshMethod('bindSessionDataSpacePick')?.(fn)
}

export function bindSessionDataConsent(fn: SessionConsentFn | null): void {
  pendingBinds.sessionConsent = fn
  bridgeMeshMethod('bindSessionDataConsent')?.(fn)
}

export function openSessionDataBinding(opts: {
  callerId: string
  callerName: string
  allowWrite: boolean
}): Promise<SessionDataBinding> {
  const fn = bridgeMeshMethod('openSessionDataBinding')
  if (!fn) return rejectUnavailable()
  return fn(opts)
}

export function runSessionDataVerb(
  binding: SessionDataBinding,
  verb: string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  const fn = bridgeMeshMethod('runSessionDataVerb')
  if (!fn) return rejectUnavailable()
  return fn(binding, verb, args)
}

export function closeSessionDataBinding(binding: SessionDataBinding): Promise<void> {
  const fn = bridgeMeshMethod('closeSessionDataBinding')
  if (!fn) return rejectUnavailable()
  return fn(binding)
}

export function planSessionDataHttp(
  verb: string,
  args: Record<string, unknown>,
  opts: {
    spaceId: string
    callerId: string
    callerName: string
    allowWrite: boolean
  },
): {
  method: string
  path: string
  query?: Record<string, string>
  body?: Record<string, unknown>
  headers: Record<string, string>
} {
  const fn = bridgeMeshMethod('planSessionDataHttp')
  if (!fn) throw unavailable()
  return fn(verb, args, opts)
}

export function probeSessionDataHealth(): Promise<boolean> {
  const fn = bridgeMeshMethod('probeSessionDataHealth')
  if (!fn) return rejectUnavailable()
  return fn()
}

export function bindMineSensorConsent(fn: SensorConsentFn | null): void {
  pendingBinds.sensor = fn
  bridgeMeshMethod('bindMineSensorConsent')?.(fn)
}

export function completeMineSensorConsent(
  allowed: boolean,
  captured?: SensorCaptureBytes | null,
): void {
  bridgeMeshMethod('completeMineSensorConsent')?.(allowed, captured)
}

export function requestMineSensorConsent(opts: SensorCaptureRequest): Promise<{
  allowed: boolean
  captured: SensorCaptureBytes | null
}> {
  const fn = bridgeMeshMethod('requestMineSensorConsent')
  if (!fn) return rejectUnavailable()
  return fn(opts)
}

export function bindMineDevicePick(fn: PickListener | null): void {
  pendingBinds.pick = fn
  currentMeshBridge()?.bindMineDevicePick(fn)
}

export function bindMineSlotActiveBar(fn: ActiveListener | null): void {
  pendingBinds.slotBar = fn
  currentMeshBridge()?.bindMineSlotActiveBar(fn)
}

export function completeMineDevicePick(origin: string | null): void {
  currentMeshBridge()?.completeMineDevicePick(origin)
}

export function noteMineSlotActive(info: MineSlotActiveInfo | null): void {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  bridge.noteMineSlotActive(info)
}

export function requestMineDevicePick(
  slot: HostCapabilitySlot,
  candidates: MineDevicePickCandidate[],
  opts?: { force?: boolean },
): Promise<MinePickResult> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.requestMineDevicePick(slot, candidates, opts)
}

export function loadMineHostSharePrefs(): MineHostSharePrefs {
  return currentMeshBridge()?.loadMineHostSharePrefs() ?? { ...CLOSED_SHARE }
}

export function saveMineHostSharePrefs(patch: Partial<MineHostSharePrefs>): void {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  bridge.saveMineHostSharePrefs(patch)
}

export function readMaterialTodoSnapshot(): MaterialTodoSnapshot {
  const fn = bridgeMeshMethod('readMaterialTodoSnapshot')
  return fn ? fn() : EMPTY_TODOS
}

export function subscribeMaterialTodos(fn: () => void): () => void {
  todoSubs.add(fn)
  if (currentMeshBridge()) ensureTodoSub()
  return () => {
    todoSubs.delete(fn)
  }
}

export function materialTodoCount(origin: string): number {
  const fn = bridgeMeshMethod('materialTodoCount')
  return fn ? fn(origin) : 0
}

export function refreshMaterialTodoBadges(
  rows: readonly { origin: string; online: boolean; name?: string }[],
): Promise<void> {
  const fn = bridgeMeshMethod('refreshMaterialTodoBadges')
  if (!fn) return rejectUnavailable()
  return fn(rows)
}

export function submitMaterialCapture(opts: {
  origin: string
  requestId: string
  turnId?: string
  purpose?: string
  requesterName?: string
  slot?: 'speech.mic' | 'device.camera'
}): Promise<{ ok: boolean; error?: string }> {
  const fn = bridgeMeshMethod('submitMaterialCapture')
  if (!fn) return rejectUnavailable()
  return fn(opts)
}

export function fulfillFirstMaterialTodo(
  origin: string,
): Promise<{ ok: boolean; error?: string }> {
  const fn = bridgeMeshMethod('fulfillFirstMaterialTodo')
  if (!fn) return rejectUnavailable()
  return fn(origin)
}

export function openMinePeerSensorSession(
  slot: 'speech.mic' | 'device.camera',
  isLocalTrulyReady: () => boolean,
): Promise<MinePeerSensorSession | null> {
  const fn = bridgeMeshMethod('openMinePeerSensorSession')
  if (!fn) return rejectUnavailable()
  return fn(slot, isLocalTrulyReady)
}

export function pullMinePeerMicSnapshot(session: MinePeerSensorSession): Promise<{
  ok: boolean
  audioBase64?: string
  sampleRate?: number
  error?: string
}> {
  const fn = bridgeMeshMethod('pullMinePeerMicSnapshot')
  if (!fn) return rejectUnavailable()
  return fn(session)
}

export function pullMinePeerCameraFrame(
  session: MinePeerSensorSession,
  opts?: { maxShortSide?: number; facing?: string },
): Promise<{
  ok: boolean
  imageBase64?: string
  handle?: string
  mime?: string
  error?: string
}> {
  const fn = bridgeMeshMethod('pullMinePeerCameraFrame')
  if (!fn) return rejectUnavailable()
  return fn(session, opts)
}

export function resolveHostCapabilitySlot(
  slot: HostCapabilitySlot | string,
): Promise<MeshResolve> {
  const bridge = currentMeshBridge()
  if (!bridge) return rejectUnavailable()
  return bridge.resolveHostCapabilitySlot(slot)
}

export function resolveHostCapabilitySlotNoPick(
  slot: HostCapabilitySlot | string,
): MeshResolve {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  return bridge.resolveHostCapabilitySlotNoPick(slot)
}

export function localHostCapabilityAdverts(): HostCapabilityAdvert[] {
  return currentMeshBridge()?.localHostCapabilityAdverts() ?? []
}

export function hostSlotCatalogEntry(slot: string): HostSlotCatalogEntry {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  return bridge.hostSlotCatalogEntry(slot)
}

export function readHostSlotCatalog(): Record<HostCapabilitySlot, HostSlotCatalogEntry> {
  const bridge = currentMeshBridge()
  if (!bridge) throw unavailable()
  return bridge.readHostSlotCatalog()
}

export const HOST_SLOT_CATALOG: Record<HostCapabilitySlot, HostSlotCatalogEntry> = new Proxy(
  {} as Record<HostCapabilitySlot, HostSlotCatalogEntry>,
  {
    get(_target, prop) {
      return readHostSlotCatalog()[prop as HostCapabilitySlot]
    },
  },
)
