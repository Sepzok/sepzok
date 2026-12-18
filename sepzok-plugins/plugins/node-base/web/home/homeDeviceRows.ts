/**
 * Unified home device menu rows: 我的设备 / 互联.
 * Navigation only — sync / open-mode live in cross-device layer.
 */

import { isMineDeviceId, listMineHomePeerDevices, loadMineDevicesStore, mineHomePeerOrigin, type MineDevice } from '../../../../src/lib/mineBridge.ts'
import type { HomeDeviceRow, HomeDeviceRowId } from '../../../../src/lib/home/homeDeviceRow.ts'

export type { HomeDeviceKind, HomeDeviceRow, HomeDeviceRowId } from '../../../../src/lib/home/homeDeviceRow.ts'

function normalizeOrigin(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\/+$/, '')
}

export function homeDeviceRowIdForMine(device: MineDevice): HomeDeviceRowId {
  return `mine:${device.deviceId}`
}

export function homeDeviceRowIdForOther(origin: string): HomeDeviceRowId {
  return `other:${normalizeOrigin(origin)}`
}

/** Mine-circle peers for the menu (OAP only; cloud-cap live library is retired). */
export function listMineDeviceRows(): HomeDeviceRow[] {
  return listMineHomePeerDevices().map((d) => ({
    id: homeDeviceRowIdForMine(d),
    kind: 'mine' as const,
    name: d.name || d.deviceId,
    origin: d.origin ? mineHomePeerOrigin(d) : undefined,
    providerId: d.providerId,
    transport: d.transport ?? 'oap',
    deviceId: d.deviceId,
  }))
}

/**
 * Linked (other) peers: paired origins that are not already mine-circle.
 * Caller passes the live paired list from replica status.
 */
export function listOtherDeviceRows(
  paired: Array<{ origin: string; label: string }>,
): HomeDeviceRow[] {
  const out: HomeDeviceRow[] = []
  const seen = new Set<string>()
  for (const p of paired) {
    const origin = normalizeOrigin(p.origin)
    if (!origin || seen.has(origin)) continue
    seen.add(origin)
    const deviceId =
      loadMineDevicesStore().devices.find(
        (d) => d.origin && normalizeOrigin(d.origin) === origin,
      )?.deviceId || origin
    if (isMineDeviceId(deviceId)) continue
    // Also skip if any mine device shares this origin.
    const mineHit = listMineHomePeerDevices().some(
      (d) => d.origin && mineHomePeerOrigin(d) === origin,
    )
    if (mineHit) continue
    out.push({
      id: homeDeviceRowIdForOther(origin),
      kind: 'other',
      name: p.label || origin,
      origin,
      transport: 'oap',
      deviceId,
    })
  }
  return out
}

export function buildHomeDeviceMenuRows(opts: {
  localName: string
  pairedOthers: Array<{ origin: string; label: string }>
}): HomeDeviceRow[] {
  const local: HomeDeviceRow = {
    id: 'local',
    kind: 'local',
    name: opts.localName,
    transport: 'oap',
    deviceId: loadMineDevicesStore().localDeviceId,
  }
  return [...[local], ...listMineDeviceRows(), ...listOtherDeviceRows(opts.pairedOthers)]
}

/** Flag rows whose origin is in the offline set; local is always online. */
export function markOfflineDeviceRows(
  rows: HomeDeviceRow[],
  offlineOrigins: ReadonlySet<string>,
): HomeDeviceRow[] {
  return rows.map((row) => {
    if (row.kind === 'local' || !row.origin) return row
    return offlineOrigins.has(row.origin) || offlineOrigins.has(normalizeOrigin(row.origin))
      ? { ...row, offline: true }
      : row
  })
}

export function currentHomeDeviceRow(opts: {
  homeScope: 'mine' | 'linked'
  minePeerOrigin: string
  linkedPeerOrigin: string
  localName: string
  pairedOthers: Array<{ origin: string; label: string }>
}): HomeDeviceRow {
  const rows = buildHomeDeviceMenuRows({
    localName: opts.localName,
    pairedOthers: opts.pairedOthers,
  })
  if (opts.homeScope === 'mine') {
    if (!opts.minePeerOrigin) {
      return rows.find((r) => r.id === 'local') ?? rows[0]!
    }
    const o = normalizeOrigin(opts.minePeerOrigin)
    return (
      rows.find(
        (r) =>
          r.kind === 'mine' &&
          ((r.origin && normalizeOrigin(r.origin) === o) ||
            (r.providerId && `cloud:${r.providerId}` === o) ||
            r.deviceId === o),
      ) ??
      rows.find((r) => r.id === 'local') ??
      rows[0]!
    )
  }
  const o = normalizeOrigin(opts.linkedPeerOrigin)
  if (o) {
    const hit = rows.find(
      (r) => r.kind === 'other' && r.origin && normalizeOrigin(r.origin) === o,
    )
    if (hit) return hit
  }
  return (
    rows.find((r) => r.kind === 'other') ?? {
      id: homeDeviceRowIdForOther(''),
      kind: 'other',
      name: opts.localName,
    }
  )
}
