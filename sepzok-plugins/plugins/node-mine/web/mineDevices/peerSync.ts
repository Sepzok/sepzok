/**
 * Mine-device OAP align: always mineSpaceOnly (E6).
 * Local writes commit a tip + notify open viewers; peers get a debounced align.
 * Each peer only receives packages allowed by that peer's share scope.
 */

import {
  mayExportAppRecords,
  mayExportAppToMinePeer,
  mineAppPackageKey,
} from './mineSpace.ts'
import {
  commitMineRecord,
  applyMineRecordRemote,
  newMineRev,
  type MineRecordRevision,
} from './recordSync.ts'
import { notifyOpenMineRecord } from './openRecordLive.ts'
import { getMineRecordTip, setMineRecordTip } from './recordTips.ts'
import {
  listMineCircleDevices,
  loadMineDevicesStore,
  isMineDeviceId,
} from './store.ts'
import { mineHomePeerOrigin } from './mineHomePeers.ts'
import type { MineDevice } from './types.ts'
import {
  alignMinePeerStorage,
  grantLinkedStorage,
  isOpenAppReplicaAvailable,
  pushPeerPackage,
  replaceMineSpacePackagesNative,
  setMinePeerOrigin,
  setNativeLinkedStorage,
  syncAppStorageWithPeer,
} from '../../../../src/lib/replicaBridge.ts'

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '')
}

/** DEV / e2e: Node replica hosts have no localStorage mine circle. */
let minePeerOriginTestOverride: Set<string> | null = null

/** Mark origins as mine peers for allowStorage / isMinePeerOrigin (tests only). */
export function setMinePeerOriginTestOverride(
  origins: string[] | null,
): void {
  if (!origins || origins.length === 0) {
    minePeerOriginTestOverride = null
    return
  }
  minePeerOriginTestOverride = new Set(
    origins.map((o) => normalizeOrigin(o)).filter(Boolean),
  )
}

/** Resolve confirmed mine device for a peer origin (OAP or cloud-cap). */
export function mineDeviceForPeerOrigin(origin: string): MineDevice | null {
  const o = normalizeOrigin(origin)
  if (!o) return null
  return (
    listMineCircleDevices().find((d) => mineHomePeerOrigin(d) === o) ?? null
  )
}

/** Copy packages allowed for this peer into the native linked store before align. */
async function seedNativeMineSpaceFromApps(
  setLinked: (packageKey: string, key: string, value: string) => Promise<void>,
  peerDeviceId: string,
): Promise<{ skippedOtherTier: number }> {
  const { getAppStorageSnapshot, listApps } = await import('../../../../src/lib/db.ts')
  const apps = await listApps()
  let skippedOtherTier = 0
  for (const app of apps) {
    const pk = mineAppPackageKey(app)
    if (!pk || !mayExportAppToMinePeer(pk, peerDeviceId)) continue
    // Stream one app at a time: snapshot → send → drop the bag before the next.
    const bag = await getAppStorageSnapshot(app.id)
    for (const [key, value] of Object.entries(bag)) {
      try {
        await setLinked(pk, key, String(value))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (/another sync|already on|other (?:sync )?tier/i.test(msg)) {
          skippedOtherTier += 1
          continue
        }
        throw err
      }
    }
  }
  return { skippedOtherTier }
}

/** Write aligned mine-space bags back onto the light-app store and open viewers. */
async function writeMineBagsToApps(
  byPackage: Record<string, Record<string, string>>,
  peerDeviceId: string,
): Promise<void> {
  const { replaceAppStorage, listApps } = await import('../../../../src/lib/db.ts')
  const apps = await listApps()
  for (const app of apps) {
    const pk = mineAppPackageKey(app)
    if (!pk || !Object.prototype.hasOwnProperty.call(byPackage, pk)) continue
    if (!mayExportAppToMinePeer(pk, peerDeviceId)) continue
    const bag = byPackage[pk] ?? {}
    await replaceAppStorage(app.id, bag)
    applyMineSyncedBag(pk, bag)
  }
}

/** True when this peer origin is a confirmed mine device. */
export function isMinePeerOrigin(origin: string): boolean {
  const o = normalizeOrigin(origin)
  if (o && minePeerOriginTestOverride?.has(o)) return true
  return mineDeviceForPeerOrigin(origin) != null
}

export function isMinePeerDeviceId(deviceId: string): boolean {
  return isMineDeviceId(deviceId)
}

/**
 * Register mine peer + seed native mine_packages with the union of all
 * exportable packages (mode !== none). Per-peer push limits go on alignNow.
 */
export async function registerMineSyncNativeHints(
  peerOrigin?: string,
): Promise<string[]> {
  const allowed: string[] = []
  try {
    if (!isOpenAppReplicaAvailable()) return allowed
    const origin = peerOrigin ? normalizeOrigin(peerOrigin) : ''
    if (origin) {
      await setMinePeerOrigin(origin, true)
    }
    const { listApps } = await import('../../../../src/lib/db.ts')
    const apps = await listApps()
    for (const app of apps) {
      const pk = mineAppPackageKey(app)
      if (!pk || !mayExportAppRecords(pk)) continue
      allowed.push(pk)
    }
    await replaceMineSpacePackagesNative(allowed)
    for (const pk of allowed) {
      try {
        await grantLinkedStorage(pk)
      } catch {
        /* grant may fail off-device */
      }
    }
  } catch {
    /* web without replica */
  }
  return allowed
}

/** Package keys this peer may receive (scans local apps + share scope). */
export async function listMineExportablePackageKeysForPeer(
  peerDeviceId: string,
): Promise<string[]> {
  const peer = peerDeviceId.trim()
  if (!peer) return []
  const { listApps } = await import('../../../../src/lib/db.ts')
  const apps = await listApps()
  const out: string[] = []
  for (const app of apps) {
    const pk = mineAppPackageKey(app)
    if (!pk || !mayExportAppToMinePeer(pk, peer)) continue
    out.push(pk)
  }
  return out
}

/**
 * Align storage with one mine peer (mineSpaceOnly).
 * Native path uses alignNow; web path needs ownerToken via opts.
 */
export async function syncMinePeerStorage(opts: {
  peerOrigin: string
  ownerToken?: string
  localBaseUrl?: string
}): Promise<
  | { ok: true; applied?: number; exported?: number }
  | { ok: false; error: string }
> {
  const peerOrigin = normalizeOrigin(opts.peerOrigin)
  if (!peerOrigin) return { ok: false, error: 'peerOrigin required' }
  // Confirmed mine circle only — never mark/sync an arbitrary origin as mine.
  const peerDevice = mineDeviceForPeerOrigin(peerOrigin)
  if (!peerDevice) {
    return { ok: false, error: 'peer is not a confirmed mine device' }
  }
  const peerDeviceId = peerDevice.deviceId
  // Seed union mine_packages for server filter; peer list limits this align.
  await registerMineSyncNativeHints(peerOrigin)
  const peerPackages = await listMineExportablePackageKeysForPeer(peerDeviceId)

  try {
    if (isOpenAppReplicaAvailable()) {
      await seedNativeMineSpaceFromApps(
        setNativeLinkedStorage,
        peerDeviceId,
      )
      const r = await alignMinePeerStorage(peerOrigin, peerPackages)
      await writeMineBagsToApps(r.byPackage, peerDeviceId)
      return { ok: true, applied: r.applied, exported: r.exported }
    }
  } catch (err) {
    if (!opts.ownerToken) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }

  if (!opts.ownerToken) {
    return { ok: false, error: 'ownerToken required without native replica' }
  }

  try {
    const {
      getAppStorageSnapshot,
      replaceAppStorage,
      listApps,
    } = await import('../../../../src/lib/db.ts')
    const apps = await listApps()
    // Stream slices: one snapshot at a time so peak memory stays one bag.
    const slices = []
    for (const app of apps) {
      const pk = mineAppPackageKey(app)
      if (!pk || !mayExportAppToMinePeer(pk, peerDeviceId)) continue
      slices.push({
        packageKey: pk,
        appStorage: await getAppStorageSnapshot(app.id),
      })
    }
    const localBaseUrl =
      String(opts.localBaseUrl || '').trim() ||
      (typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1')
    const result = await syncAppStorageWithPeer({
      apps: slices,
      peerBaseUrl: peerOrigin,
      ownerToken: opts.ownerToken,
      localBaseUrl,
      mineSpaceOnly: true,
      peerDeviceId,
      writeBack: {
        apps: apps
          .filter((a) => mayExportAppToMinePeer(mineAppPackageKey(a), peerDeviceId))
          .map((a) => ({ id: a.id, packageKey: mineAppPackageKey(a) })),
        replaceBag: async (appId, bag) => {
          const app = apps.find((a) => a.id === appId)
          const pk = app ? mineAppPackageKey(app) : ''
          await replaceAppStorage(appId, bag)
          if (pk) applyMineSyncedBag(pk, bag)
        },
      },
    })
    return {
      ok: true,
      applied: result.applied,
      exported: result.exported,
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }
  }
}

/**
 * Push shared light-app packages to a confirmed mine peer (whole tip replace).
 * Storage align is separate — call syncMinePeerStorage for bags.
 */
export async function pushMineSharedPackages(opts: {
  peerOrigin: string
}): Promise<{ pushed: number; errors: string[] }> {
  const peerOrigin = normalizeOrigin(opts.peerOrigin)
  const errors: string[] = []
  if (!peerOrigin) return { pushed: 0, errors }
  const peerDevice = mineDeviceForPeerOrigin(peerOrigin)
  if (!peerDevice) return { pushed: 0, errors }
  if (!isOpenAppReplicaAvailable()) return { pushed: 0, errors }
  const { listApps, getApp } = await import('../../../../src/lib/db.ts')
  const { pocketAppToOpenAppPack } = await import('../../../../src/lib/openApp/toOpenApp.ts')
  const apps = await listApps()
  let pushed = 0
  for (const row of apps) {
    const pk = mineAppPackageKey(row)
    if (!pk || !mayExportAppToMinePeer(pk, peerDevice.deviceId)) continue
    try {
      // listApps rows are thin (no files); pack from the full record only.
      const app = await getApp(row.id)
      if (!app) throw new Error('app record missing')
      const packJson = JSON.stringify(pocketAppToOpenAppPack(app))
      await pushPeerPackage({ peerOrigin, packJson })
      pushed += 1
    } catch (err) {
      // One refused package must not stop the rest; the caller still sees why.
      errors.push(`${pk}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return { pushed, errors }
}

/** After confirmMineJoin — push shared packages then align storage. */
export async function syncMinePeerAfterJoin(
  device: MineDevice,
): Promise<void> {
  if (!device.origin) return
  try {
    await pushMineSharedPackages({ peerOrigin: device.origin })
  } catch {
    /* packages optional before storage align */
  }
  await syncMinePeerStorage({ peerOrigin: device.origin })
}

let syncTimer: ReturnType<typeof setTimeout> | null = null

/** Debounced align with every mine peer that has an origin. */
export function scheduleSyncMinePeers(): void {
  if (typeof setTimeout === 'undefined') return
  if (syncTimer) clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    syncTimer = null
    void syncAllOnlineMinePeers()
  }, 800)
}

export async function syncAllOnlineMinePeers(): Promise<void> {
  const store = loadMineDevicesStore()
  const peers = listMineCircleDevices().filter(
    (d) => d.origin && d.deviceId !== store.localDeviceId,
  )
  for (const p of peers) {
    if (!p.origin) continue
    try {
      await syncMinePeerStorage({ peerOrigin: p.origin })
    } catch {
      /* peer offline */
    }
  }
}

/**
 * Local light-app setItem for a mine-space package: tip + notify + schedule push.
 */
export function noteMineLocalStorageWrite(input: {
  packageKey: string
  key: string
  value: string
}): MineRecordRevision | null {
  const packageKey = input.packageKey.trim()
  const key = input.key.trim()
  if (!packageKey || !key) return null
  if (!mayExportAppRecords(packageKey)) return null
  const store = loadMineDevicesStore()
  const tip = getMineRecordTip(packageKey, key)
  const rev = commitMineRecord({
    packageKey,
    key,
    value: String(input.value),
    parentRev: tip?.rev ?? null,
    mineDeviceIds: listMineCircleDevices().map((d) => d.deviceId),
    localDeviceId: store.localDeviceId,
  })
  setMineRecordTip(rev)
  notifyOpenMineRecord(rev)
  scheduleSyncMinePeers()
  return rev
}

/** After peer bag write-back: tip + open-record notify for each key. */
export function applyMineSyncedBag(
  packageKey: string,
  bag: Record<string, string>,
): void {
  const pk = packageKey.trim()
  if (!pk || !mayExportAppRecords(pk)) return
  for (const [key, value] of Object.entries(bag)) {
    const tip = getMineRecordTip(pk, key)
    if (tip && tip.value === value && !tip.deletedAt) continue
    const remote: MineRecordRevision = {
      packageKey: pk,
      key,
      value: String(value),
      rev: newMineRev(),
      parentRev: tip?.rev ?? null,
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      pendingDeliver: [],
    }
    const result = applyMineRecordRemote(tip ?? undefined, remote)
    setMineRecordTip(result.record)
  }
}
