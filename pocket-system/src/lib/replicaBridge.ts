/** Nearby discovery and replica transfer. Editions register an implementation; core only looks it up. */

import type { AppIcon, PocketApp, PocketPackage } from '../types.ts'
import type { EditionStoreIo } from './openApp/edition/store.ts'
import type { HostPermissionStatus } from './hostPermissions.ts'

export type StorageSync = 'local' | 'linked' | 'cloud'

export type StorageRecord = {
  package_key: string
  key: string
  value: string
  updated_at: string
  deleted_at: string | null
  sync: StorageSync
}

export type StorageConflict = {
  package_key: string
  key: string
  local: StorageRecord
  remote: StorageRecord
}

export type DiscoverBeacon = {
  protocol: 'open-app'
  version: 1
  origin: string
  anonymous_id: string
  short_code: string
}

export type ReplicaPairResponse = {
  id: string
  peer_origin: string
  token: string
  created_at: string
  revoked_at: string | null
}

export type ReplicaChangeItem =
  | { collection: 'packages'; resource: Record<string, unknown> }
  | { collection: 'storage'; resource: StorageRecord }

export type AppStorageSlice = {
  packageKey: string
  appStorage: Record<string, string>
}

export type HostSyncResult = {
  conflicts: StorageConflict[]
  byPackage: Record<string, Record<string, string>>
  applied: number
  exported: number
  writtenBack: number
}

export type ReplicaPeerAffinity = 'none' | 'frequent'

export type ReplicaPeer = {
  origin: string
  label: string
  displayName: string
  anonymousId: string
  shortCode: string
  paired: boolean
  autoConnect: boolean
  affinity: ReplicaPeerAffinity
  lastAlignAt: number | null
  seenViaBle?: boolean
  seenViaLan?: boolean
  seenViaScan?: boolean
}

export type ReplicaProbeResult = {
  reachable: boolean
  origin: string
  resolved: boolean
}

export type ReplicaDiscoverMode = 'ble' | 'lan_multicast' | 'scan_only'

export type ReplicaDiscoverTransport = 'ble' | 'lan_multicast'

export type ReplicaDiscoverChannels = {
  ble: boolean
  lan: boolean
}

export type ReplicaOffer = {
  offerId: string
  fromOrigin: string
  displayName: string
  pairCode: string
}

export type ReplicaMineClaim = {
  claimId: string
  fromOrigin: string
  fromDisplayName: string
  fromDeviceId: string
  fromAnonymousId: string
  nameForTarget: string
}

export type ReplicaMineClaimResolved = {
  claimId: string
  accepted: boolean
  peerOrigin: string
  targetDeviceId: string
  targetName: string
  peerDeviceId: string
  peerName: string
  peerAnonymousId: string
}

export type ReplicaStatus = {
  running: boolean
  exposed: boolean
  origin: string
  displayName: string
  anonymousId: string
  shortCode: string
  multicastReceiveOk: boolean | null
  bleAvailable?: boolean
  bleAdapterEnabled?: boolean
  bleAdvertising?: boolean
  discoverMode?: ReplicaDiscoverMode | null
  discoverTransport?: ReplicaDiscoverTransport | null
  discoverChannels?: ReplicaDiscoverChannels
  shareLanActive?: boolean
  shareLanSsid?: string
  shareLanPassword?: string
  peers: ReplicaPeer[]
  incomingOffers: ReplicaOffer[]
  incomingMineClaims: ReplicaMineClaim[]
  resolvedMineClaims: ReplicaMineClaimResolved[]
}

export type PeerCatalogApp = {
  packageKey: string
  name: string
  exportable: boolean
  icon?: AppIcon
  actions?: string[]
  ports?: string[]
}

export type PeerGetJsonResult =
  | { ok: true; body: Record<string, unknown> }
  | {
      ok: false
      reason: 'bad_origin' | 'bad_path' | 'unreachable' | 'rejected' | 'invalid'
      error: string
    }

export type DiscoverBleGuide =
  | { kind: 'permission'; denied: boolean }
  | { kind: 'adapter' }

export type DiscoverBleEnsureResult =
  | { ok: true; status: ReplicaStatus; guide: DiscoverBleGuide | null }
  | { ok: false; guide: DiscoverBleGuide }

export type InstallPeerOutcome =
  | 'installed'
  | 'updated'
  | 'noop'
  | 'diverge'
  | 'ahead'

export type InstallPeerAppResult = {
  appId: string
  name: string
  outcome: InstallPeerOutcome
}

export type InstallPeerAppDeps = {
  installOrUpdateFromPackage?: (
    pkg: PocketPackage,
    opts?: { replaceExisting?: boolean },
  ) => Promise<{ app: PocketApp; updated?: boolean; skipped?: string }>
  replaceAppStorage?: (appId: string, bag: Record<string, string>) => Promise<void>
  grantLinkedStorage?: (packageKey: string) => void
  pullPeerPackage?: (opts: {
    peerOrigin: string
    packageKey: string
    includeLinkedStorage: boolean
  }) => Promise<{ packJson: string }>
  listApps?: () => Promise<PocketApp[]>
  getApp?: (id: string) => Promise<PocketApp | undefined>
  editionIo?: EditionStoreIo
  peerOrigin?: string
}

export type PickFriendlyDeviceNameOpts = {
  candidates?: Array<string | null | undefined>
  rejectIds?: Array<string | null | undefined>
  skipShortCode?: boolean
  fallback?: string
}

export interface ReplicaBridge {
  isOpenAppReplicaAvailable(): boolean
  fetchReplicaStatus(): Promise<ReplicaStatus>
  probeReplicaPeerDetailed(
    peerOrigin: string,
    opts?: { fresh?: boolean },
  ): Promise<ReplicaProbeResult>
  connectReplicaPeer(peerOrigin: string): Promise<void>
  setMinePeerOrigin(peerOrigin: string, mine: boolean): Promise<void>
  yieldToUi(): Promise<void>
  syncAppStorageWithPeer(opts: {
    apps: AppStorageSlice[]
    peerBaseUrl: string
    ownerToken: string
    localBaseUrl: string
    mineSpaceOnly?: boolean
    peerDeviceId?: string
    writeBack?: {
      apps: Array<{ id: string; packageKey?: string | null }>
      replaceBag: (appId: string, bag: Record<string, string>) => Promise<void>
    }
  }): Promise<HostSyncResult>
  applyRecordsToAppStorage(
    records: StorageRecord[],
    packageKey: string,
  ): Record<string, string>
  storageRecordId(rec: Pick<StorageRecord, 'package_key' | 'key'>): string
  mergeStorageRecord(
    local: StorageRecord | undefined,
    remote: StorageRecord,
  ): {
    record: StorageRecord
    action: 'insert' | 'update' | 'noop' | 'conflict'
    conflict?: StorageConflict
  }
  recordsFromAppStorage(
    packageKey: string,
    appStorage: Record<string, string>,
    updatedAt: string,
    sync?: StorageSync,
  ): StorageRecord[]
  encodeBeacon(origin: string, anonymousId: string): string
  parseBeacon(text: string): DiscoverBeacon | null
  OAP_DISCOVER_GROUP: string
  OAP_DISCOVER_PORT: number
  createReplicaPair(
    baseUrl: string,
    ownerToken: string,
    peerOrigin: string,
  ): Promise<ReplicaPairResponse>
  pullStorageFromPeer(opts: {
    localRecords: Map<string, StorageRecord>
    remoteBaseUrl: string
    remoteToken: string
    acceptRecord?: (record: StorageRecord) => boolean
  }): Promise<{ conflicts: StorageConflict[]; applied: number }>
  pushStorageToPeer(opts: {
    records: StorageRecord[]
    remoteBaseUrl: string
    remoteToken: string
  }): Promise<{ exported: number }>
  pushPackageToPeer(opts: {
    pack: Record<string, unknown>
    remoteBaseUrl: string
    remoteToken: string
  }): Promise<{ exported: number }>
  localRecordsFromApps(
    apps: AppStorageSlice[],
    updatedAt?: string,
    sync?: 'local' | 'linked',
  ): Map<string, StorageRecord>
  writeBackSyncedStorage(opts: {
    byPackage: Record<string, Record<string, string>>
    apps: Array<{ id: string; packageKey?: string | null }>
    replaceBag: (appId: string, bag: Record<string, string>) => Promise<void>
  }): Promise<number>
  mergeRecordMaps(
    local: Map<string, StorageRecord>,
    remote: Iterable<StorageRecord>,
  ): { conflicts: StorageConflict[]; applied: number }
  shortCodeFromAnonymousId(anonymousId: string): string
  ensureDiscoverBleTransport(opts: {
    ensurePermission?: (group: 'bluetooth') => Promise<HostPermissionStatus>
    setBle: () => ReplicaStatus | Promise<ReplicaStatus>
  }): Promise<DiscoverBleEnsureResult>
  afterUiPaint(): Promise<void>
  installPeerAppFromOrigin(
    opts: {
      peerOrigin: string
      packageKey: string
      includeLinkedStorage: boolean
    },
    deps?: InstallPeerAppDeps,
  ): Promise<InstallPeerAppResult>
  ensureReplicaStarted(): Promise<ReplicaStatus>
  fetchPeerCatalog(peerOrigin: string): Promise<PeerCatalogApp[]>
  forgetReplicaPeer(peerOrigin: string): Promise<void>
  isReplicaSameNetworkError(message: string): boolean
  probeReplicaPeer(peerOrigin: string, opts?: { fresh?: boolean }): Promise<boolean>
  probeWebReplicaSidecar(): Promise<boolean>
  pullPeerPackage(opts: {
    peerOrigin: string
    packageKey: string
    includeLinkedStorage: boolean
  }): Promise<{ packJson: string }>
  pushReplicaLanOrigins(): Promise<void>
  requestReplicaPair(peerOrigin: string): Promise<{ pairCode: string }>
  setReplicaAutoConnect(peerOrigin: string, autoConnect: boolean): Promise<void>
  setReplicaDiscoverChannels(channels: ReplicaDiscoverChannels): Promise<ReplicaStatus>
  setReplicaExposed(exposed: boolean): Promise<ReplicaStatus>
  setReplicaPeerAffinity(
    peerOrigin: string,
    affinity: ReplicaPeerAffinity,
  ): Promise<void>
  startShareLan(): Promise<{ ssid: string; password: string }>
  stopShareLan(): Promise<void>
  acceptMineClaim(claimId: string): Promise<void>
  rejectMineClaim(claimId: string): Promise<void>
  takeMineClaimResolved(claimId?: string): Promise<ReplicaMineClaimResolved | null>
  acceptReplicaOffer(
    offerId: string,
    autoConnect?: boolean,
    affinity?: ReplicaPeerAffinity,
  ): Promise<void>
  rejectReplicaOffer(offerId: string): Promise<void>
  pushPeerPackage(opts: { peerOrigin: string; packJson: string }): Promise<void>
  setNativeHostSharePrefs(prefs: {
    allowCompute: boolean
    allowSensors: boolean
    allowSession?: boolean
  }): Promise<void>
  replicaHostCapability(
    method: 'hostCapabilities' | 'hostRpc' | 'hostSession',
    body: Record<string, unknown>,
  ): Promise<{ ok: true; status: number; body: Record<string, unknown> }>
  nativeReplicaAction(opts: {
    peerOrigin: string
    packageKey: string
    actionOrPortId: string
    payload?: unknown
  }): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>
  peerGetJson(peerOrigin: string, path: string): Promise<PeerGetJsonResult>
  noteReplicaPeer(input: {
    peerOrigin: string
    anonymousId?: string
    shortCode?: string
  }): Promise<void>
  requestMineClaim(input: {
    peerOrigin: string
    targetDeviceId: string
    targetName: string
    fromDeviceId?: string
    claimPermit?: string
  }): Promise<{ claimId: string }>
  setMineSpaceAppNative(packageKey: string, inMine: boolean): Promise<void>
  replaceMineSpacePackagesNative(packageKeys: string[]): Promise<void>
  grantLinkedStorage(packageKey: string): Promise<void>
  setNativeLinkedStorage(packageKey: string, key: string, value: string): Promise<void>
  alignMinePeerStorage(
    peerOrigin: string,
    packages?: string[],
  ): Promise<{
    applied: number
    exported: number
    byPackage: Record<string, Record<string, string>>
  }>
  pickFriendlyDeviceName(opts?: PickFriendlyDeviceNameOpts): string
  isTechnicalDeviceLabel(raw: string): boolean
}

const UNAVAILABLE = 'node.nearby unavailable'

let installed: ReplicaBridge | null = null

export function registerReplicaBridge(bridge: ReplicaBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function currentReplicaBridge(): ReplicaBridge | null {
  return installed
}

function requireNearby(): ReplicaBridge {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed
}

function rejectNearby(): Promise<never> {
  return Promise.reject(new Error(UNAVAILABLE))
}

export function isOpenAppReplicaAvailable(): boolean {
  return installed?.isOpenAppReplicaAvailable() ?? false
}

export function fetchReplicaStatus(): Promise<ReplicaStatus> {
  if (!installed) return rejectNearby()
  return installed.fetchReplicaStatus()
}

export function probeReplicaPeerDetailed(
  peerOrigin: string,
  opts?: { fresh?: boolean },
): Promise<ReplicaProbeResult> {
  if (!installed) return rejectNearby()
  return installed.probeReplicaPeerDetailed(peerOrigin, opts)
}

export function connectReplicaPeer(peerOrigin: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.connectReplicaPeer(peerOrigin)
}

export function setMinePeerOrigin(peerOrigin: string, mine: boolean): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setMinePeerOrigin(peerOrigin, mine)
}

export function yieldToUi(): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.yieldToUi()
}

export function syncAppStorageWithPeer(
  opts: Parameters<ReplicaBridge['syncAppStorageWithPeer']>[0],
): Promise<HostSyncResult> {
  if (!installed) return rejectNearby()
  return installed.syncAppStorageWithPeer(opts)
}

export function applyRecordsToAppStorage(
  records: StorageRecord[],
  packageKey: string,
): Record<string, string> {
  return installed?.applyRecordsToAppStorage(records, packageKey) ?? {}
}

export function storageRecordId(rec: Pick<StorageRecord, 'package_key' | 'key'>): string {
  return requireNearby().storageRecordId(rec)
}

export function mergeStorageRecord(
  local: StorageRecord | undefined,
  remote: StorageRecord,
): ReturnType<ReplicaBridge['mergeStorageRecord']> {
  return requireNearby().mergeStorageRecord(local, remote)
}

export function recordsFromAppStorage(
  packageKey: string,
  appStorage: Record<string, string>,
  updatedAt: string,
  sync?: StorageSync,
): StorageRecord[] {
  return requireNearby().recordsFromAppStorage(packageKey, appStorage, updatedAt, sync)
}

export function encodeBeacon(origin: string, anonymousId: string): string {
  return requireNearby().encodeBeacon(origin, anonymousId)
}

export function parseBeacon(text: string): DiscoverBeacon | null {
  return requireNearby().parseBeacon(text)
}

export function oapDiscoverGroup(): string {
  return requireNearby().OAP_DISCOVER_GROUP
}

export function oapDiscoverPort(): number {
  return requireNearby().OAP_DISCOVER_PORT
}

export function createReplicaPair(
  baseUrl: string,
  ownerToken: string,
  peerOrigin: string,
): Promise<ReplicaPairResponse> {
  if (!installed) return rejectNearby()
  return installed.createReplicaPair(baseUrl, ownerToken, peerOrigin)
}

export function pullStorageFromPeer(
  opts: Parameters<ReplicaBridge['pullStorageFromPeer']>[0],
): Promise<{ conflicts: StorageConflict[]; applied: number }> {
  if (!installed) return rejectNearby()
  return installed.pullStorageFromPeer(opts)
}

export function pushStorageToPeer(
  opts: Parameters<ReplicaBridge['pushStorageToPeer']>[0],
): Promise<{ exported: number }> {
  if (!installed) return rejectNearby()
  return installed.pushStorageToPeer(opts)
}

export function pushPackageToPeer(
  opts: Parameters<ReplicaBridge['pushPackageToPeer']>[0],
): Promise<{ exported: number }> {
  if (!installed) return rejectNearby()
  return installed.pushPackageToPeer(opts)
}

export function localRecordsFromApps(
  apps: AppStorageSlice[],
  updatedAt?: string,
  sync?: 'local' | 'linked',
): Map<string, StorageRecord> {
  return requireNearby().localRecordsFromApps(apps, updatedAt, sync)
}

export function writeBackSyncedStorage(
  opts: Parameters<ReplicaBridge['writeBackSyncedStorage']>[0],
): Promise<number> {
  if (!installed) return rejectNearby()
  return installed.writeBackSyncedStorage(opts)
}

export function mergeRecordMaps(
  local: Map<string, StorageRecord>,
  remote: Iterable<StorageRecord>,
): { conflicts: StorageConflict[]; applied: number } {
  return requireNearby().mergeRecordMaps(local, remote)
}

export function shortCodeFromAnonymousId(anonymousId: string): string {
  return requireNearby().shortCodeFromAnonymousId(anonymousId)
}

export function ensureDiscoverBleTransport(
  opts: Parameters<ReplicaBridge['ensureDiscoverBleTransport']>[0],
): Promise<DiscoverBleEnsureResult> {
  if (!installed) return rejectNearby()
  return installed.ensureDiscoverBleTransport(opts)
}

export function afterUiPaint(): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.afterUiPaint()
}

export function installPeerAppFromOrigin(
  opts: Parameters<ReplicaBridge['installPeerAppFromOrigin']>[0],
  deps?: InstallPeerAppDeps,
): Promise<InstallPeerAppResult> {
  if (!installed) return rejectNearby()
  return installed.installPeerAppFromOrigin(opts, deps)
}

export function ensureReplicaStarted(): Promise<ReplicaStatus> {
  if (!installed) return rejectNearby()
  return installed.ensureReplicaStarted()
}

export function fetchPeerCatalog(peerOrigin: string): Promise<PeerCatalogApp[]> {
  if (!installed) return rejectNearby()
  return installed.fetchPeerCatalog(peerOrigin)
}

export function forgetReplicaPeer(peerOrigin: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.forgetReplicaPeer(peerOrigin)
}

export function isReplicaSameNetworkError(message: string): boolean {
  return requireNearby().isReplicaSameNetworkError(message)
}

export function probeReplicaPeer(
  peerOrigin: string,
  opts?: { fresh?: boolean },
): Promise<boolean> {
  if (!installed) return rejectNearby()
  return installed.probeReplicaPeer(peerOrigin, opts)
}

export function probeWebReplicaSidecar(): Promise<boolean> {
  if (!installed) return rejectNearby()
  return installed.probeWebReplicaSidecar()
}

export function pullPeerPackage(
  opts: Parameters<ReplicaBridge['pullPeerPackage']>[0],
): Promise<{ packJson: string }> {
  if (!installed) return rejectNearby()
  return installed.pullPeerPackage(opts)
}

export function pushReplicaLanOrigins(): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.pushReplicaLanOrigins()
}

export function requestReplicaPair(peerOrigin: string): Promise<{ pairCode: string }> {
  if (!installed) return rejectNearby()
  return installed.requestReplicaPair(peerOrigin)
}

export function setReplicaAutoConnect(
  peerOrigin: string,
  autoConnect: boolean,
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setReplicaAutoConnect(peerOrigin, autoConnect)
}

export function setReplicaDiscoverChannels(
  channels: ReplicaDiscoverChannels,
): Promise<ReplicaStatus> {
  if (!installed) return rejectNearby()
  return installed.setReplicaDiscoverChannels(channels)
}

export function setReplicaExposed(exposed: boolean): Promise<ReplicaStatus> {
  if (!installed) return rejectNearby()
  return installed.setReplicaExposed(exposed)
}

export function setReplicaPeerAffinity(
  peerOrigin: string,
  affinity: ReplicaPeerAffinity,
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setReplicaPeerAffinity(peerOrigin, affinity)
}

export function startShareLan(): Promise<{ ssid: string; password: string }> {
  if (!installed) return rejectNearby()
  return installed.startShareLan()
}

export function stopShareLan(): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.stopShareLan()
}

export function acceptMineClaim(claimId: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.acceptMineClaim(claimId)
}

export function rejectMineClaim(claimId: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.rejectMineClaim(claimId)
}

export function takeMineClaimResolved(
  claimId?: string,
): Promise<ReplicaMineClaimResolved | null> {
  if (!installed) return rejectNearby()
  return installed.takeMineClaimResolved(claimId)
}

export function acceptReplicaOffer(
  offerId: string,
  autoConnect?: boolean,
  affinity?: ReplicaPeerAffinity,
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.acceptReplicaOffer(offerId, autoConnect, affinity)
}

export function rejectReplicaOffer(offerId: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.rejectReplicaOffer(offerId)
}

export function pushPeerPackage(
  opts: Parameters<ReplicaBridge['pushPeerPackage']>[0],
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.pushPeerPackage(opts)
}

export function setNativeHostSharePrefs(
  prefs: Parameters<ReplicaBridge['setNativeHostSharePrefs']>[0],
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setNativeHostSharePrefs(prefs)
}

export function replicaHostCapability(
  method: 'hostCapabilities' | 'hostRpc' | 'hostSession',
  body: Record<string, unknown>,
): Promise<{ ok: true; status: number; body: Record<string, unknown> }> {
  if (!installed) return rejectNearby()
  return installed.replicaHostCapability(method, body)
}

export function nativeReplicaAction(
  opts: Parameters<ReplicaBridge['nativeReplicaAction']>[0],
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  if (!installed) return rejectNearby()
  return installed.nativeReplicaAction(opts)
}

export function peerGetJson(peerOrigin: string, path: string): Promise<PeerGetJsonResult> {
  if (!installed) return rejectNearby()
  return installed.peerGetJson(peerOrigin, path)
}

export function noteReplicaPeer(
  input: Parameters<ReplicaBridge['noteReplicaPeer']>[0],
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.noteReplicaPeer(input)
}

export function requestMineClaim(
  input: Parameters<ReplicaBridge['requestMineClaim']>[0],
): Promise<{ claimId: string }> {
  if (!installed) return rejectNearby()
  return installed.requestMineClaim(input)
}

export function setMineSpaceAppNative(packageKey: string, inMine: boolean): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setMineSpaceAppNative(packageKey, inMine)
}

export function replaceMineSpacePackagesNative(packageKeys: string[]): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.replaceMineSpacePackagesNative(packageKeys)
}

export function grantLinkedStorage(packageKey: string): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.grantLinkedStorage(packageKey)
}

export function setNativeLinkedStorage(
  packageKey: string,
  key: string,
  value: string,
): Promise<void> {
  if (!installed) return rejectNearby()
  return installed.setNativeLinkedStorage(packageKey, key, value)
}

export function alignMinePeerStorage(
  peerOrigin: string,
  packages?: string[],
): Promise<{
  applied: number
  exported: number
  byPackage: Record<string, Record<string, string>>
}> {
  if (!installed) return rejectNearby()
  return installed.alignMinePeerStorage(peerOrigin, packages)
}

export function pickFriendlyDeviceName(opts?: PickFriendlyDeviceNameOpts): string {
  return requireNearby().pickFriendlyDeviceName(opts)
}

export function isTechnicalDeviceLabel(raw: string): boolean {
  return requireNearby().isTechnicalDeviceLabel(raw)
}
