/** My devices circle. Editions register an implementation; core only looks it up. */

import { useSyncExternalStore } from 'react'
import { installOrUpdateFromPackage } from './appsDedupe.ts'
import { replaceAppStorage } from './db.ts'
import type { EditionStoreIo } from './openApp/edition/store.ts'
import type {
  AlignDecision,
  FeatureEdition,
  FeatureFiles,
  FileMergeRow,
  FileResolveChoice,
  PackageEditionStore,
  PendingMergeView,
} from './openApp/edition/types.ts'
import type { ReplicaPeer, ReplicaStatus } from './replicaBridge.ts'
import type { AppFileMap, AppIcon, PocketApp } from '../types.ts'

export const MINE_DEVICES_KEY = 'sepzok.mineDevices.v1'
export const MINE_DEVICES_CHANGE_EVENT = 'pocket-mine-devices-change'
export const MINE_SHARE_SCOPE_KEY = 'sepzok.mineShareScope.v1'
export const MINE_SPACE_APPS_KEY = 'sepzok.mineSpaceApps.v1'
export const MINE_DEVICE_PAIR_PREFIX = 'sepzok-device:v1:'
export const PEER_FRAME_SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups'
export const PEER_FRAME_REFERRER_POLICY = 'no-referrer'

export type MineCreateCheckpoint = {
  seq: number
  at: number
  /** Full tool-call arguments JSON (never path-only). */
  toolArgsJson?: string
  /** Content digests for workspace files after this step. */
  fileDigests: Record<string, string>
  /** Optional truncated assistant text after the step. */
  summary?: string
}

export type MineCreateJob = {
  jobId: string
  appId: string
  /** Monotonic lease token; stale writers rejected. */
  leaseToken: number
  /** Mine device id holding the lease. */
  runnerDeviceId: string
  /** Where the lease record lives (start-time home). */
  leaseHome: 'cloud' | 'desk' | 'phone'
  heartbeatAt: number
  checkpoints: MineCreateCheckpoint[]
  status: 'running' | 'stopped' | 'done'
}

export type HostedClaimPrep = {
  /** Paired node advertised owner_bind on GET /v1. */
  ownerBind: boolean
  claimPermit?: string
}

export type MineShareMode = 'all' | 'none' | 'peers'

export type MineShareScope = {
  mode: MineShareMode
  /** When mode is peers, only these mine deviceIds may receive the app. */
  peerIds?: string[]
}

export type MineRecordSyncStatus =
  | 'synced'
  | 'syncing'
  | 'peer_pending'
  | 'conflict'

export type MineDevicePairDraft = {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
}

export type ParseMineDevicePairResult =
  | { ok: true; draft: MineDevicePairDraft; matchedText: string }
  | { ok: false; error: string }

export type PeerHostLeafIntent =
  | { kind: 'home' }
  | { kind: 'create' }
  | { kind: 'discover' }
  | { kind: 'settings' }

export type RecoverMinePeerLinksResult = {
  attempted: string[]
  connected: string[]
  stillOffline: string[]
  skippedCooldown: string[]
  /** Stale → live after native bond relocate (port churn). */
  remapped: Array<{ from: string; to: string }>
}

export type MinePeerProbeResult =
  | boolean
  | {
      reachable: boolean
      /** Live origin when native relocated the bond. */
      origin?: string
    }

export type NoteOtherPeerReachabilityResult = {
  /** Origins that should appear in the linked device list (reachable now). */
  listable: string[]
  /** Origins that crossed the sustained-offline threshold — caller must forget. */
  forget: string[]
}

export type PeerLinkSnapshot = {
  /** null until the bridge probe has run. */
  available: boolean | null
  status: ReplicaStatus | null
  /** Non-mine paired peers reachable on the last tick (normalized origins). */
  listable: readonly string[]
  /** Sticky entry: paired peer that needs the same network. */
  needSameNetworkPeer: ReplicaPeer | null
  /** Modal request: set once per origin until the link succeeds again. */
  sameNetworkModalPeer: ReplicaPeer | null
  /** Pair request sent; waiting for the other device to allow. */
  pendingPair: PendingPair | null
  /** Set when a pending pair completed; consumer engages then clears it. */
  justPaired: ReplicaPeer | null
  /** Panel instance allowed to render the modal / waiting dialogs. */
  dialogOwner: string | null
  /** Last scheduled-tick error; scheduled ticks never toast. */
  lastError: string
  /** Bumps on every accepted tick so effects can react to fresh status. */
  rev: number
}

export type PendingPair = {
  origin: string
  label: string
  code: string
  /** ms epoch; the tick drops a request nobody answered. */
  startedAt?: number
}

export type ScannedPeerDraft = {
  origin: string
  anonymousId?: string
  suggestedName?: string
}

export type ScanConnectOutcome =
  | { kind: 'cancelled' }
  | { kind: 'timeout' }
  /** LAN unreachable: store holds the sticky entry + one modal request. */
  | { kind: 'unreachable'; peer: ReplicaPeer }
  /** Already paired — caller engages it (and may offer 加入我的设备). */
  | { kind: 'paired'; peer: ReplicaPeer }
  /** Pair request sent; store holds pendingPair until the peer allows. */
  | { kind: 'pairRequested'; peer: ReplicaPeer; label: string; pairCode: string }

export type PeerSpaceSurface = {
  peerOrigin: string
  actionId: string
  title: string
  /** Webpage URL when kind is webpage; empty for title-only / remote. */
  url: string
  kind: 'webpage' | 'surface' | 'remote' | 'unavailable'
  /** Immersive / list mode from space-open when kind is surface. */
  viewMode?: string | null
  /** Module phone_host slot when kind is remote. */
  slot?: string | null
  spaceId?: string | null
  /** Node disk cwd — needed to reopen the same leaf on 对话席. */
  spacePath?: string | null
  reason?: string | null
}

export type MineRecordRevision = {
  packageKey: string
  key: string
  rev: string
  parentRev: string | null
  value: string
  updatedAt: string
  deletedAt: string | null
  /** Devices that still need this rev. */
  pendingDeliver: string[]
}

export type MineRecordConflict = {
  packageKey: string
  key: string
  a: MineRecordRevision
  b: MineRecordRevision
}

export type SpaceMenuRow = {
  id: string
  title: string
  parent: string | null
  actionId: string | null
  sequence?: number
}

export type PeerSpaceMenuHome = {
  spaceId: string
  /** Disk cwd for scoped chat; fail closed when missing. */
  spacePath: string | null
  menus: SpaceMenuRow[]
}

export type PeerSpaceOpen =
  | {
      ok: true
      kind: 'webpage'
      actionId: string
      title: string
      url: string
      viewId?: string
      spaceId?: string
    }
  | {
      ok: true
      kind: 'surface'
      actionId: string
      title: string
      viewId?: string | null
      viewMode?: string | null
      spaceId?: string
    }
  | {
      ok: true
      kind: 'remote'
      actionId: string
      title: string
      slot: string
      viewId?: string | null
      viewMode?: string | null
      spaceId?: string
    }
  | {
      ok: true
      kind: 'unavailable'
      actionId: string
      title: string
      reason?: string
      viewMode?: string | null
      spaceId?: string
    }

export type PeerSpaceOpenFailure = {
  ok: false
  reason:
    | 'no_action'
    | 'bad_origin'
    | 'bad_path'
    | 'unreachable'
    | 'rejected'
    | 'invalid'
  error: string
}

export type PeerSpaceOpenResult = PeerSpaceOpen | PeerSpaceOpenFailure

export type PeerJsonResult =
  | { ok: true; body: Record<string, unknown> }
  | {
      ok: false
      reason: 'bad_origin' | 'bad_path' | 'unreachable' | 'rejected' | 'invalid'
      error: string
    }

export type StartMineClaimInput = {
  deviceId: string
  name: string
  origin?: string
  anonymousId?: string
}

export type DeviceCircle = 'mine' | 'other'

export type MineDeviceTransport = 'oap' | 'cloud-cap'

export type MineDevice = {
  /** Stable id (local cloud device id, or peer anonymous_id / origin key). */
  deviceId: string
  /** Human label shown in the mine device list. */
  name: string
  circle: DeviceCircle
  /** Optional OAP peer origin when this row is a nearby host. */
  origin?: string
  /** Optional OAP anonymous_id. */
  anonymousId?: string
  /**
   * Wire transport. Default oap when origin is set; cloud-cap for
   * official / 我的服务 nodes (providerId set).
   */
  transport?: MineDeviceTransport
  /** cloud-cap provider id when transport is cloud-cap. */
  providerId?: string
  joinedAt: number
  /** True while waiting for 「加入我的设备」 confirm (second device). */
  pendingMineJoin?: boolean
  /**
   * Paired node advertised owner_bind on GET /v1.
   * Absent until that response is recorded.
   */
  ownerBind?: boolean
}

export type MineDevicesStore = {
  devices: MineDevice[]
  /** deviceId of this installation. */
  localDeviceId: string
}

export type CachePeerAppResult = {
  entry: ScopeCacheEntry
  app: PocketApp
  /** Storage bag applied (linked/cloud rows from pack). */
  storageBag: Record<string, string>
}

export type PromoteScopeCacheDeps = {
  installOrUpdateFromPackage?: typeof installOrUpdateFromPackage
  replaceAppStorage?: typeof replaceAppStorage
  /** Current storage bag for the cache appId (from getAppStorageSnapshot). */
  loadStorageBag?: (appId: string) => Promise<Record<string, string>>
}

export type GetScopeCacheOpts = {
  providerId?: string | null
}

export type ScopeCacheScope = 'peer' | 'cloud'

export type ScopeCacheEntry = {
  scope: ScopeCacheScope
  /** Peer origin (trimmed) or cloud app id. */
  peerId: string
  packageKey: string
  /**
   * Cloud capability provider (sepzok-official or mine provider id).
   * Required for new cloud rows so dual-login cannot collide or reopen the wrong host.
   */
  providerId?: string
  /** Stable run id: linked:… / cloud:… */
  appId: string
  name: string
  description: string
  entry: string
  files: AppFileMap
  packageVersion: string
  icon?: AppIcon
  contentDigest: string
  /** Hash of storage bag at last successful sync from peer/cloud. */
  syncedStorageDigest: string
  updatedAt: number
  createdAt: number
}

export type ScopeCacheIo = {
  get?: (key: string) => string | null
  set?: (key: string, value: string) => void
  remove?: (key: string) => void
}

export type ResolveMergeResult = {
  files: FeatureFiles
  packageVersion: string
  edition: FeatureEdition
}

export interface MineBridge {
  loadMineCreateJob(): MineCreateJob | null
  saveMineCreateJob(job: MineCreateJob): void
  startMineCreateJob(input: {
  jobId: string
  appId: string
  runnerDeviceId: string
  leaseHome: MineCreateJob['leaseHome']
}): MineCreateJob
  heartbeatMineCreateJob(leaseToken: number, runnerDeviceId: string): MineCreateJob | null
  appendMineCreateCheckpoint(leaseToken: number, runnerDeviceId: string, checkpoint: Omit<MineCreateCheckpoint, 'seq' | 'at'> & { at?: number }): MineCreateJob | null
  isMineCreateLeaseStale(job: MineCreateJob, now?: number): boolean
  takeMineCreateLease(claimantDeviceId: string, expectedMinToken?: number): MineCreateJob | null
  lastMineCreateCheckpoint(job: MineCreateJob): MineCreateCheckpoint | null
  assertMineCreateLease(leaseToken: number, runnerDeviceId: string): MineCreateJob
  prepareOfficialHostedClaim(origin: string, fetchImpl?: typeof fetch, overrides?: { apiBase?: string; token?: string; networkAllowed?: boolean }): Promise<HostedClaimPrep>
  proposeMineJoin(input: {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
  ownerBind?: boolean
}): MineDevice
  confirmMineJoin(deviceId: string, name: string): MineDevice
  joinMineDevice(input: {
  deviceId: string
  name: string
  suggestedName?: string
  origin?: string
  anonymousId?: string
}): MineDevice
  cancelMineJoin(deviceId: string): void
  listPendingMineJoins(): MineDevice[]
  proposeMineJoinFromPairText(raw: string): MineDevice
  upsertCloudCapMineDevice(input: {
  providerId: string
  name: string
}): MineDevice
  syncCloudCapMineDevices(providers: Array<{ id: string; name: string }>): void
  listMineHomePeerDevices(): MineDevice[]
  mineHomePeerOrigin(device: MineDevice): string
  isCloudCapMineDevice(device: MineDevice): boolean
  ensureMineShareScopeMigrated(): void
  getMineShareScope(packageKeyOrAppId: string): MineShareScope
  setMineShareScope(packageKeyOrAppId: string, scope: MineShareScope): void
  mineAppPackageKey(app: {
  id?: string
  packageKey?: string
}): string
  mayExportAppRecords(packageKeyOrAppId: string): boolean
  mayExportAppToMinePeer(packageKeyOrAppId: string, peerDeviceId: string): boolean
  isAppSharedWithMinePeer(packageKeyOrAppId: string, peerDeviceId: string): boolean
  isAppInMineSpace(packageKeyOrAppId: string): boolean
  placeAppInMineSpace(packageKeyOrAppId: string): void
  removeAppFromMineSpace(packageKeyOrAppId: string): void
  listMineSpaceAppIds(): string[]
  resetMineShareScopeMigrationForTests(): void
  subscribeOpenMineRecord(packageKey: string, key: string, onRev: (rev: MineRecordRevision) => void): () => void
  subscribeOpenMinePackage(packageKey: string, onRev: (rev: MineRecordRevision) => void): () => void
  notifyOpenMineRecord(rev: MineRecordRevision): void
  mineRecordSyncStatus(input: {
  pendingDeliver: string[]
  conflict?: boolean
  inFlight?: boolean
}): MineRecordSyncStatus
  clearOpenMineRecordListeners(): void
  encodeMineDevicePairPayload(draft: MineDevicePairDraft): string
  looksLikeMineDevicePair(raw: string): boolean
  parseMineDevicePairPayload(raw: string): ParseMineDevicePairResult
  buildLocalMineDevicePairText(input: {
  deviceId: string
  suggestedName: string
  origin?: string
  anonymousId?: string
}): string
  resolvePeerHostLeaf(opts: {
  actionId: string
  viewMode?: string | null
}): PeerHostLeafIntent | null
  resetPeerLinkStabilityStateForTests(): void
  otherPeerOfflineSinceMs(origin: string, now?: number): number | null
  recoverMinePeerLinks(opts: {
  origins: readonly string[]
  probe: (origin: string) => MinePeerProbeResult | Promise<MinePeerProbeResult>
  connect: (origin: string) => void | Promise<void>
  /** Called when native relocated a dead bond origin (update mine circle). */
  onRemap?: (from: string, to: string) => void | Promise<void>
  now?: number
  cooldownMs?: number
  lastAttemptByOrigin?: Map<string, number>
}): Promise<RecoverMinePeerLinksResult>
  noteOtherPeerReachability(opts: {
  peers: ReadonlyArray<{ origin: string }>
  isMineOrigin: (origin: string) => boolean
  probe: (origin: string) => boolean | Promise<boolean>
  now?: number
  forgetAfterMs?: number
  offlineSinceByOrigin?: Map<string, number>
}): Promise<NoteOtherPeerReachabilityResult>
  getPeerLinkSnapshot(): PeerLinkSnapshot
  subscribePeerLinkStore(fn: () => void): () => void
  publishPeerLinkStatus(next: ReplicaStatus): void
  beginPendingPair(pending: PendingPair): void
  cancelPendingPair(): void
  consumeJustPaired(): ReplicaPeer | null
  publishPeerLinkAvailable(ok: boolean): void
  nextPeerLinkDelayMs(baseMs: number, failures: number): number
  refreshPeerLinkNow(): Promise<void>
  kickPeerLinkRefresh(): Promise<void>
  acquirePeerLinkPolling(opts: { fast?: boolean }): () => void
  noteNeedSameNetwork(peer: ReplicaPeer, opts: { userInitiated?: boolean }): void
  openSameNetworkModal(): void
  showSameNetworkModal(peer: ReplicaPeer): void
  dismissSameNetworkModal(): void
  clearNeedSameNetwork(origin?: string): void
  claimPeerLinkDialogs(id: string, priority?: number): () => void
  resetPeerLinkStoreForTests(): void
  connectScannedPeer(draft: ScannedPeerDraft, opts?: { signal?: AbortSignal; timeoutMs?: number }): Promise<ScanConnectOutcome>
  currentHostOrigin(): string
  peerFrameLoadedHostPage(location: { href?: string; origin?: string } | null | undefined, hostOrigin: string): boolean
  peerFrameUrl(raw: string, hostOrigin: string): string | null
  getPeerSpaceSurface(): PeerSpaceSurface | null
  subscribePeerSpaceSurface(listener: () => void): () => void
  setPeerSpaceSurface(next: PeerSpaceSurface): void
  clearPeerSpaceSurface(): void
  resetPeerSpaceSurfaceForTests(): void
  setMinePeerOriginTestOverride(origins: string[] | null): void
  mineDeviceForPeerOrigin(origin: string): MineDevice | null
  isMinePeerOrigin(origin: string): boolean
  isMinePeerDeviceId(deviceId: string): boolean
  registerMineSyncNativeHints(peerOrigin?: string): Promise<string[]>
  listMineExportablePackageKeysForPeer(peerDeviceId: string): Promise<string[]>
  syncMinePeerStorage(opts: {
  peerOrigin: string
  ownerToken?: string
  localBaseUrl?: string
}): Promise<
    | { ok: true; applied?: number; exported?: number }
    | { ok: false; error: string }
  >
  pushMineSharedPackages(opts: {
  peerOrigin: string
}): Promise<{ pushed: number; errors: string[] }>
  syncMinePeerAfterJoin(device: MineDevice): Promise<void>
  scheduleSyncMinePeers(): void
  syncAllOnlineMinePeers(): Promise<void>
  noteMineLocalStorageWrite(input: {
  packageKey: string
  key: string
  value: string
}): MineRecordRevision | null
  applyMineSyncedBag(packageKey: string, bag: Record<string, string>): void
  newMineRev(): string
  commitMineRecord(input: {
  packageKey: string
  key: string
  value: string
  parentRev: string | null
  mineDeviceIds: string[]
  localDeviceId: string
  now?: string
}): MineRecordRevision
  applyMineRecordRemote(local: MineRecordRevision | undefined, remote: MineRecordRevision, opts: { bothWereOffline?: boolean }): {
    record: MineRecordRevision
    action: 'insert' | 'update' | 'noop' | 'conflict'
    conflict?: MineRecordConflict
  }
  markMineRecordDelivered(rev: MineRecordRevision, deviceId: string): MineRecordRevision
  resolveMineRecordConflict(chosen: MineRecordRevision, mineDeviceIds: string[], localDeviceId: string): MineRecordRevision
  getMineRecordTip(packageKey: string, key: string): MineRecordRevision | null
  setMineRecordTip(rev: MineRecordRevision): void
  clearMineRecordTips(): void
  abortSignalAfter(ms: number): AbortSignal
  probePeerSpaceMenuHome(peerOrigin: string): Promise<boolean>
  fetchPeerSpaceMenus(peerOrigin: string): Promise<PeerSpaceMenuHome | null>
  fetchPeerSpaceOpen(peerOrigin: string, actionIdRaw: string): Promise<PeerSpaceOpenResult>
  startMineClaimRequest(input: StartMineClaimInput): Promise<{ claimId: string }>
  subscribeMineDevices(fn: () => void): () => void
  loadMineDevicesStore(): MineDevicesStore
  saveMineDevicesStore(store: MineDevicesStore): void
  upsertMineDevice(device: MineDevice): MineDevicesStore
  renameMineDevice(deviceId: string, name: string): boolean
  getMineDevice(deviceId: string): MineDevice | null
  listMineCircleDevices(): MineDevice[]
  notePeerOwnerBind(origin: string, ownerBind: boolean): void
  removeMineDevice(deviceId: string): MineDevicesStore
  ensureLocalMineDevice(name?: string): MineDevice
  noteOtherPeerDevice(input: {
  deviceId: string
  name: string
  origin?: string
  anonymousId?: string
}): MineDevice
  circleForDeviceId(deviceId: string): DeviceCircle
  isMineDeviceId(deviceId: string): boolean
  pocketAppFromScopeCache(entry: ScopeCacheEntry): PocketApp
  cachePeerAppFromPackJson(opts: {
    scope: ScopeCacheScope
    peerId: string
    packJson: string
    packageKey: string
    includePeerStorage: boolean
  }, io?: ScopeCacheIo): CachePeerAppResult
  storageBagDigest(bag: Record<string, string>): string
  isScopeCacheStorageDirty(entry: ScopeCacheEntry, currentBag: Record<string, string>): boolean
  normalizePeerId(peerId: string): string
  scopeCacheKey(scope: ScopeCacheScope, peerId: string, packageKey: string, providerId?: string | null): string
  scopeCacheAppId(scope: ScopeCacheScope, peerId: string, packageKey: string, providerId?: string | null): string
  isScopeCacheAppId(appId: string): boolean
  parseScopeCacheAppId(appId: string): {
    scope: ScopeCacheScope
    peerId: string
    packageKey: string
    providerId?: string
  } | null
  promoteScopeCacheToLocal(opts: {
    scope: ScopeCacheScope
    peerId: string
    packageKey: string
    /** Cloud rows: which capability provider owns this follow copy. */
    providerId?: string
  }, deps?: PromoteScopeCacheDeps, io?: ScopeCacheIo): Promise<PocketApp>
  getScopeCache(scope: ScopeCacheScope, peerId: string, packageKey: string, io?: ScopeCacheIo, opts?: GetScopeCacheOpts): ScopeCacheEntry | null
  getScopeCacheByAppId(appId: string, io?: ScopeCacheIo): ScopeCacheEntry | null
  listScopeCache(scope?: ScopeCacheScope, peerId?: string, io?: ScopeCacheIo): ScopeCacheEntry[]
  putScopeCache(entry: Omit<ScopeCacheEntry, 'appId' | 'createdAt' | 'updatedAt'> & {
    appId?: string
    createdAt?: number
    updatedAt?: number
  }, io?: ScopeCacheIo): ScopeCacheEntry
  removeScopeCache(scope: ScopeCacheScope, peerId: string, packageKey: string, io?: ScopeCacheIo, opts?: GetScopeCacheOpts): void
  clearDirtyAfterSync(scope: ScopeCacheScope, peerId: string, packageKey: string, syncedStorageDigest: string, contentDigest: string, io?: ScopeCacheIo, opts?: GetScopeCacheOpts): ScopeCacheEntry | null
  peerEditionFromPack(input: {
  files: FeatureFiles
  packageVersion: string
  annex?: Record<string, unknown>
  at?: number
}): FeatureEdition
  decideAlign(input: {
  packageKey: string
  peerEdition: FeatureEdition
  hasLocalApp: boolean
  /** When local tip files differ from recorded tip (dirty workspace). */
  localDirtyDigest?: string | null
  io?: EditionStoreIo
}): AlignDecision
  resolveBaseEdition(store: PackageEditionStore | null, baseDigest: string | null): FeatureEdition | null
  readPendingIndex(io?: EditionStoreIo): string[]
  markPendingInIndex(packageKey: string, io?: EditionStoreIo): void
  clearPendingInIndex(packageKey: string, io?: EditionStoreIo): void
  holdPeerDiverge(input: {
  packageKey: string
  peerOrigin: string
  peerEdition: FeatureEdition
  baseDigest: string | null
  oursEdition?: FeatureEdition
  io?: EditionStoreIo
}): void
  loadPendingMergeView(packageKey: string, oursFiles: FeatureFiles, oursPackageVersion: string, io?: EditionStoreIo): PendingMergeView | null
  confirmMerge(input: {
  packageKey: string
  view: PendingMergeView
  mode: 'ours' | 'theirs' | 'mixed'
  choices?: Record<string, FileResolveChoice>
  io?: EditionStoreIo
}): ResolveMergeResult | { error: 'unresolved_conflicts' }
  classifyFile(path: string, base: FeatureFiles, ours: FeatureFiles, theirs: FeatureFiles): FileMergeRow
  buildThreeWayRows(base: FeatureEdition | null, ours: FeatureEdition, theirs: FeatureEdition): FileMergeRow[]
  unresolvedConflictPaths(rows: FileMergeRow[]): string[]
  buildPendingMergeView(input: {
  packageKey: string
  peerOrigin: string
  base: FeatureEdition | null
  ours: FeatureEdition
  theirs: FeatureEdition
}): PendingMergeView
  materializeMergedFiles(rows: FileMergeRow[], choices: Record<string, FileResolveChoice>): FeatureFiles | null
  pickSideFiles(side: 'ours' | 'theirs', ours: FeatureEdition, theirs: FeatureEdition): FeatureFiles
}
const UNAVAILABLE = 'node.mine unavailable'

let installed: MineBridge | null = null

export function registerMineBridge(bridge: MineBridge): () => void {
  installed = bridge
  return () => {
    if (installed === bridge) installed = null
  }
}

export function currentMineBridge(): MineBridge | null {
  return installed
}

const EMPTY_DEVICE: MineDevice = {
  deviceId: '',
  name: '',
  circle: 'mine',
  joinedAt: 0,
}
const EMPTY_STORE: MineDevicesStore = { devices: [], localDeviceId: '' }
const EMPTY_SCOPE: MineShareScope = { mode: 'none' }
const EMPTY_LINK: PeerLinkSnapshot = {
  available: null,
  status: null,
  listable: [],
  needSameNetworkPeer: null,
  sameNetworkModalPeer: null,
  pendingPair: null,
  justPaired: null,
  dialogOwner: null,
  lastError: '',
  rev: 0,
}

export const loadMineCreateJob: MineBridge['loadMineCreateJob'] = (...args) => (installed ? installed.loadMineCreateJob(...args) : null)
export const saveMineCreateJob: MineBridge['saveMineCreateJob'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.saveMineCreateJob(...args)
}
export const startMineCreateJob: MineBridge['startMineCreateJob'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.startMineCreateJob(...args)
}
export const heartbeatMineCreateJob: MineBridge['heartbeatMineCreateJob'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.heartbeatMineCreateJob(...args)
}
export const appendMineCreateCheckpoint: MineBridge['appendMineCreateCheckpoint'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.appendMineCreateCheckpoint(...args)
}
export const isMineCreateLeaseStale: MineBridge['isMineCreateLeaseStale'] = (...args) => (installed ? installed.isMineCreateLeaseStale(...args) : true)
export const takeMineCreateLease: MineBridge['takeMineCreateLease'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.takeMineCreateLease(...args)
}
export const lastMineCreateCheckpoint: MineBridge['lastMineCreateCheckpoint'] = (...args) => (installed ? installed.lastMineCreateCheckpoint(...args) : null)
export const assertMineCreateLease: MineBridge['assertMineCreateLease'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.assertMineCreateLease(...args)
}
export const prepareOfficialHostedClaim: MineBridge['prepareOfficialHostedClaim'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.prepareOfficialHostedClaim(...args)
}
export const proposeMineJoin: MineBridge['proposeMineJoin'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.proposeMineJoin(...args)
}
export const confirmMineJoin: MineBridge['confirmMineJoin'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.confirmMineJoin(...args)
}
export const joinMineDevice: MineBridge['joinMineDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.joinMineDevice(...args)
}
export const cancelMineJoin: MineBridge['cancelMineJoin'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.cancelMineJoin(...args)
}
export const listPendingMineJoins: MineBridge['listPendingMineJoins'] = (...args) => (installed ? installed.listPendingMineJoins(...args) : [])
export const proposeMineJoinFromPairText: MineBridge['proposeMineJoinFromPairText'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.proposeMineJoinFromPairText(...args)
}
export const upsertCloudCapMineDevice: MineBridge['upsertCloudCapMineDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.upsertCloudCapMineDevice(...args)
}
export const syncCloudCapMineDevices: MineBridge['syncCloudCapMineDevices'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.syncCloudCapMineDevices(...args)
}
export const listMineHomePeerDevices: MineBridge['listMineHomePeerDevices'] = (...args) => (installed ? installed.listMineHomePeerDevices(...args) : [])
export const mineHomePeerOrigin: MineBridge['mineHomePeerOrigin'] = (...args) => (installed ? installed.mineHomePeerOrigin(...args) : '')
export const isCloudCapMineDevice: MineBridge['isCloudCapMineDevice'] = (...args) => (installed ? installed.isCloudCapMineDevice(...args) : false)
export const ensureMineShareScopeMigrated: MineBridge['ensureMineShareScopeMigrated'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.ensureMineShareScopeMigrated(...args)
}
export const getMineShareScope: MineBridge['getMineShareScope'] = (...args) => (installed ? installed.getMineShareScope(...args) : EMPTY_SCOPE)
export const setMineShareScope: MineBridge['setMineShareScope'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.setMineShareScope(...args)
}
export const mineAppPackageKey: MineBridge['mineAppPackageKey'] = (...args) => (installed ? installed.mineAppPackageKey(...args) : '')
export const mayExportAppRecords: MineBridge['mayExportAppRecords'] = (...args) => (installed ? installed.mayExportAppRecords(...args) : false)
export const mayExportAppToMinePeer: MineBridge['mayExportAppToMinePeer'] = (...args) => (installed ? installed.mayExportAppToMinePeer(...args) : false)
export const isAppSharedWithMinePeer: MineBridge['isAppSharedWithMinePeer'] = (...args) => (installed ? installed.isAppSharedWithMinePeer(...args) : false)
export const isAppInMineSpace: MineBridge['isAppInMineSpace'] = (...args) => (installed ? installed.isAppInMineSpace(...args) : false)
export const placeAppInMineSpace: MineBridge['placeAppInMineSpace'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.placeAppInMineSpace(...args)
}
export const removeAppFromMineSpace: MineBridge['removeAppFromMineSpace'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.removeAppFromMineSpace(...args)
}
export const listMineSpaceAppIds: MineBridge['listMineSpaceAppIds'] = (...args) => (installed ? installed.listMineSpaceAppIds(...args) : [])
export const resetMineShareScopeMigrationForTests: MineBridge['resetMineShareScopeMigrationForTests'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.resetMineShareScopeMigrationForTests(...args)
}
export const subscribeOpenMineRecord: MineBridge['subscribeOpenMineRecord'] = (...args) => (installed ? installed.subscribeOpenMineRecord(...args) : () => {})
export const subscribeOpenMinePackage: MineBridge['subscribeOpenMinePackage'] = (...args) => (installed ? installed.subscribeOpenMinePackage(...args) : () => {})
export const notifyOpenMineRecord: MineBridge['notifyOpenMineRecord'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.notifyOpenMineRecord(...args)
}
export const mineRecordSyncStatus: MineBridge['mineRecordSyncStatus'] = (...args) => (installed ? installed.mineRecordSyncStatus(...args) : 'synced')
export const clearOpenMineRecordListeners: MineBridge['clearOpenMineRecordListeners'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearOpenMineRecordListeners(...args)
}
export const encodeMineDevicePairPayload: MineBridge['encodeMineDevicePairPayload'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.encodeMineDevicePairPayload(...args)
}
export const looksLikeMineDevicePair: MineBridge['looksLikeMineDevicePair'] = (...args) => (installed ? installed.looksLikeMineDevicePair(...args) : false)
export const parseMineDevicePairPayload: MineBridge['parseMineDevicePairPayload'] = (...args) => (installed ? installed.parseMineDevicePairPayload(...args) : { ok: false, error: '' })
export const buildLocalMineDevicePairText: MineBridge['buildLocalMineDevicePairText'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.buildLocalMineDevicePairText(...args)
}
export const resolvePeerHostLeaf: MineBridge['resolvePeerHostLeaf'] = (...args) => (installed ? installed.resolvePeerHostLeaf(...args) : null)
export const resetPeerLinkStabilityStateForTests: MineBridge['resetPeerLinkStabilityStateForTests'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.resetPeerLinkStabilityStateForTests(...args)
}
export const otherPeerOfflineSinceMs: MineBridge['otherPeerOfflineSinceMs'] = (...args) => (installed ? installed.otherPeerOfflineSinceMs(...args) : null)
export const recoverMinePeerLinks: MineBridge['recoverMinePeerLinks'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.recoverMinePeerLinks(...args)
}
export const noteOtherPeerReachability: MineBridge['noteOtherPeerReachability'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.noteOtherPeerReachability(...args)
}
export const getPeerLinkSnapshot: MineBridge['getPeerLinkSnapshot'] = (...args) => (installed ? installed.getPeerLinkSnapshot(...args) : EMPTY_LINK)
export const subscribePeerLinkStore: MineBridge['subscribePeerLinkStore'] = (...args) => (installed ? installed.subscribePeerLinkStore(...args) : () => {})
export const publishPeerLinkStatus: MineBridge['publishPeerLinkStatus'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.publishPeerLinkStatus(...args)
}
export const beginPendingPair: MineBridge['beginPendingPair'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.beginPendingPair(...args)
}
export const cancelPendingPair: MineBridge['cancelPendingPair'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.cancelPendingPair(...args)
}
export const consumeJustPaired: MineBridge['consumeJustPaired'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.consumeJustPaired(...args)
}
export const publishPeerLinkAvailable: MineBridge['publishPeerLinkAvailable'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.publishPeerLinkAvailable(...args)
}
export const nextPeerLinkDelayMs: MineBridge['nextPeerLinkDelayMs'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.nextPeerLinkDelayMs(...args)
}
export const refreshPeerLinkNow: MineBridge['refreshPeerLinkNow'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.refreshPeerLinkNow(...args)
}
export const kickPeerLinkRefresh: MineBridge['kickPeerLinkRefresh'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.kickPeerLinkRefresh(...args)
}
export const acquirePeerLinkPolling: MineBridge['acquirePeerLinkPolling'] = (...args) => (installed ? installed.acquirePeerLinkPolling(...args) : () => {})
export const noteNeedSameNetwork: MineBridge['noteNeedSameNetwork'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.noteNeedSameNetwork(...args)
}
export const openSameNetworkModal: MineBridge['openSameNetworkModal'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.openSameNetworkModal(...args)
}
export const showSameNetworkModal: MineBridge['showSameNetworkModal'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.showSameNetworkModal(...args)
}
export const dismissSameNetworkModal: MineBridge['dismissSameNetworkModal'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.dismissSameNetworkModal(...args)
}
export const clearNeedSameNetwork: MineBridge['clearNeedSameNetwork'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearNeedSameNetwork(...args)
}
export const claimPeerLinkDialogs: MineBridge['claimPeerLinkDialogs'] = (...args) => (installed ? installed.claimPeerLinkDialogs(...args) : () => {})
export const resetPeerLinkStoreForTests: MineBridge['resetPeerLinkStoreForTests'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.resetPeerLinkStoreForTests(...args)
}
export const connectScannedPeer: MineBridge['connectScannedPeer'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.connectScannedPeer(...args)
}
export const currentHostOrigin: MineBridge['currentHostOrigin'] = (...args) => (installed ? installed.currentHostOrigin(...args) : '')
export const peerFrameLoadedHostPage: MineBridge['peerFrameLoadedHostPage'] = (...args) => (installed ? installed.peerFrameLoadedHostPage(...args) : false)
export const peerFrameUrl: MineBridge['peerFrameUrl'] = (...args) => (installed ? installed.peerFrameUrl(...args) : null)
export const getPeerSpaceSurface: MineBridge['getPeerSpaceSurface'] = (...args) => (installed ? installed.getPeerSpaceSurface(...args) : null)
export const subscribePeerSpaceSurface: MineBridge['subscribePeerSpaceSurface'] = (...args) => (installed ? installed.subscribePeerSpaceSurface(...args) : () => {})
export const setPeerSpaceSurface: MineBridge['setPeerSpaceSurface'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.setPeerSpaceSurface(...args)
}
export const clearPeerSpaceSurface: MineBridge['clearPeerSpaceSurface'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearPeerSpaceSurface(...args)
}
export const resetPeerSpaceSurfaceForTests: MineBridge['resetPeerSpaceSurfaceForTests'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.resetPeerSpaceSurfaceForTests(...args)
}
export const setMinePeerOriginTestOverride: MineBridge['setMinePeerOriginTestOverride'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.setMinePeerOriginTestOverride(...args)
}
export const mineDeviceForPeerOrigin: MineBridge['mineDeviceForPeerOrigin'] = (...args) => (installed ? installed.mineDeviceForPeerOrigin(...args) : null)
export const isMinePeerOrigin: MineBridge['isMinePeerOrigin'] = (...args) => (installed ? installed.isMinePeerOrigin(...args) : false)
export const isMinePeerDeviceId: MineBridge['isMinePeerDeviceId'] = (...args) => (installed ? installed.isMinePeerDeviceId(...args) : false)
export const registerMineSyncNativeHints: MineBridge['registerMineSyncNativeHints'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.registerMineSyncNativeHints(...args)
}
export const listMineExportablePackageKeysForPeer: MineBridge['listMineExportablePackageKeysForPeer'] = (...args) => (installed ? installed.listMineExportablePackageKeysForPeer(...args) : Promise.resolve([]))
export const syncMinePeerStorage: MineBridge['syncMinePeerStorage'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.syncMinePeerStorage(...args)
}
export const pushMineSharedPackages: MineBridge['pushMineSharedPackages'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.pushMineSharedPackages(...args)
}
export const syncMinePeerAfterJoin: MineBridge['syncMinePeerAfterJoin'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.syncMinePeerAfterJoin(...args)
}
export const scheduleSyncMinePeers: MineBridge['scheduleSyncMinePeers'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.scheduleSyncMinePeers(...args)
}
export const syncAllOnlineMinePeers: MineBridge['syncAllOnlineMinePeers'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.syncAllOnlineMinePeers(...args)
}
export const noteMineLocalStorageWrite: MineBridge['noteMineLocalStorageWrite'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.noteMineLocalStorageWrite(...args)
}
export const applyMineSyncedBag: MineBridge['applyMineSyncedBag'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.applyMineSyncedBag(...args)
}
export const newMineRev: MineBridge['newMineRev'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.newMineRev(...args)
}
export const commitMineRecord: MineBridge['commitMineRecord'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.commitMineRecord(...args)
}
export const applyMineRecordRemote: MineBridge['applyMineRecordRemote'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.applyMineRecordRemote(...args)
}
export const markMineRecordDelivered: MineBridge['markMineRecordDelivered'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.markMineRecordDelivered(...args)
}
export const resolveMineRecordConflict: MineBridge['resolveMineRecordConflict'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.resolveMineRecordConflict(...args)
}
export const getMineRecordTip: MineBridge['getMineRecordTip'] = (...args) => (installed ? installed.getMineRecordTip(...args) : null)
export const setMineRecordTip: MineBridge['setMineRecordTip'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.setMineRecordTip(...args)
}
export const clearMineRecordTips: MineBridge['clearMineRecordTips'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearMineRecordTips(...args)
}
export const abortSignalAfter: MineBridge['abortSignalAfter'] = (...args) => (installed ? installed.abortSignalAfter(...args) : AbortSignal.abort())
export const probePeerSpaceMenuHome: MineBridge['probePeerSpaceMenuHome'] = (...args) => (installed ? installed.probePeerSpaceMenuHome(...args) : Promise.resolve(false))
export const fetchPeerSpaceMenus: MineBridge['fetchPeerSpaceMenus'] = (...args) => (installed ? installed.fetchPeerSpaceMenus(...args) : Promise.resolve(null))
export const fetchPeerSpaceOpen: MineBridge['fetchPeerSpaceOpen'] = (...args) => (installed ? installed.fetchPeerSpaceOpen(...args) : Promise.resolve({ ok: false, reason: 'unreachable', error: '' }))
export const startMineClaimRequest: MineBridge['startMineClaimRequest'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.startMineClaimRequest(...args)
}
export const subscribeMineDevices: MineBridge['subscribeMineDevices'] = (...args) => (installed ? installed.subscribeMineDevices(...args) : () => {})
export const loadMineDevicesStore: MineBridge['loadMineDevicesStore'] = (...args) => (installed ? installed.loadMineDevicesStore(...args) : EMPTY_STORE)
export const saveMineDevicesStore: MineBridge['saveMineDevicesStore'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.saveMineDevicesStore(...args)
}
export const upsertMineDevice: MineBridge['upsertMineDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.upsertMineDevice(...args)
}
export const renameMineDevice: MineBridge['renameMineDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.renameMineDevice(...args)
}
export const getMineDevice: MineBridge['getMineDevice'] = (...args) => (installed ? installed.getMineDevice(...args) : null)
export const listMineCircleDevices: MineBridge['listMineCircleDevices'] = (...args) => (installed ? installed.listMineCircleDevices(...args) : [])
export const notePeerOwnerBind: MineBridge['notePeerOwnerBind'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.notePeerOwnerBind(...args)
}
export const removeMineDevice: MineBridge['removeMineDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.removeMineDevice(...args)
}
export const ensureLocalMineDevice: MineBridge['ensureLocalMineDevice'] = (...args) => (installed ? installed.ensureLocalMineDevice(...args) : EMPTY_DEVICE)
export const noteOtherPeerDevice: MineBridge['noteOtherPeerDevice'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.noteOtherPeerDevice(...args)
}
export const circleForDeviceId: MineBridge['circleForDeviceId'] = (...args) => (installed ? installed.circleForDeviceId(...args) : 'other')
export const isMineDeviceId: MineBridge['isMineDeviceId'] = (...args) => (installed ? installed.isMineDeviceId(...args) : false)
export const pocketAppFromScopeCache: MineBridge['pocketAppFromScopeCache'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.pocketAppFromScopeCache(...args)
}
export const cachePeerAppFromPackJson: MineBridge['cachePeerAppFromPackJson'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.cachePeerAppFromPackJson(...args)
}
export const storageBagDigest: MineBridge['storageBagDigest'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.storageBagDigest(...args)
}
export const isScopeCacheStorageDirty: MineBridge['isScopeCacheStorageDirty'] = (...args) => (installed ? installed.isScopeCacheStorageDirty(...args) : false)
export const normalizePeerId: MineBridge['normalizePeerId'] = (...args) => (installed ? installed.normalizePeerId(...args) : '')
export const scopeCacheKey: MineBridge['scopeCacheKey'] = (...args) => (installed ? installed.scopeCacheKey(...args) : '')
export const scopeCacheAppId: MineBridge['scopeCacheAppId'] = (...args) => (installed ? installed.scopeCacheAppId(...args) : '')
export const isScopeCacheAppId: MineBridge['isScopeCacheAppId'] = (...args) => (installed ? installed.isScopeCacheAppId(...args) : false)
export const parseScopeCacheAppId: MineBridge['parseScopeCacheAppId'] = (...args) => (installed ? installed.parseScopeCacheAppId(...args) : null)
export const promoteScopeCacheToLocal: MineBridge['promoteScopeCacheToLocal'] = (...args) => {
  if (!installed) return Promise.reject(new Error(UNAVAILABLE))
  return installed.promoteScopeCacheToLocal(...args)
}
export const getScopeCache: MineBridge['getScopeCache'] = (...args) => (installed ? installed.getScopeCache(...args) : null)
export const getScopeCacheByAppId: MineBridge['getScopeCacheByAppId'] = (...args) => (installed ? installed.getScopeCacheByAppId(...args) : null)
export const listScopeCache: MineBridge['listScopeCache'] = (...args) => (installed ? installed.listScopeCache(...args) : [])
export const putScopeCache: MineBridge['putScopeCache'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.putScopeCache(...args)
}
export const removeScopeCache: MineBridge['removeScopeCache'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.removeScopeCache(...args)
}
export const clearDirtyAfterSync: MineBridge['clearDirtyAfterSync'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearDirtyAfterSync(...args)
}
export const peerEditionFromPack: MineBridge['peerEditionFromPack'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.peerEditionFromPack(...args)
}
export const decideAlign: MineBridge['decideAlign'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.decideAlign(...args)
}
export const resolveBaseEdition: MineBridge['resolveBaseEdition'] = (...args) => (installed ? installed.resolveBaseEdition(...args) : null)
export const readPendingIndex: MineBridge['readPendingIndex'] = (...args) => (installed ? installed.readPendingIndex(...args) : [])
export const markPendingInIndex: MineBridge['markPendingInIndex'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.markPendingInIndex(...args)
}
export const clearPendingInIndex: MineBridge['clearPendingInIndex'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.clearPendingInIndex(...args)
}
export const holdPeerDiverge: MineBridge['holdPeerDiverge'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.holdPeerDiverge(...args)
}
export const loadPendingMergeView: MineBridge['loadPendingMergeView'] = (...args) => (installed ? installed.loadPendingMergeView(...args) : null)
export const confirmMerge: MineBridge['confirmMerge'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.confirmMerge(...args)
}
export const classifyFile: MineBridge['classifyFile'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.classifyFile(...args)
}
export const buildThreeWayRows: MineBridge['buildThreeWayRows'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.buildThreeWayRows(...args)
}
export const unresolvedConflictPaths: MineBridge['unresolvedConflictPaths'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.unresolvedConflictPaths(...args)
}
export const buildPendingMergeView: MineBridge['buildPendingMergeView'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.buildPendingMergeView(...args)
}
export const materializeMergedFiles: MineBridge['materializeMergedFiles'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.materializeMergedFiles(...args)
}
export const pickSideFiles: MineBridge['pickSideFiles'] = (...args) => {
  if (!installed) throw new Error(UNAVAILABLE)
  return installed.pickSideFiles(...args)
}

function serverPeerLinkSnapshot(): PeerLinkSnapshot {
  return EMPTY_LINK
}

export function usePeerLinkSnapshot(): PeerLinkSnapshot {
  return useSyncExternalStore(subscribePeerLinkStore, getPeerLinkSnapshot, serverPeerLinkSnapshot)
}
