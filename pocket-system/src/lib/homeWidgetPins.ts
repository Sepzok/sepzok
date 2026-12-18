import type { HomeWidgetSize, PocketApp } from '../types.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import {
  hasDeclaredHomeWidget,
  parseHomeWidgetMeta,
} from './homeWidget.ts'

export const HOME_WIDGET_PINS_KEY = 'sepzok.home.widgets.v1'

export type HomeWidgetPin = {
  appId: string
  size: HomeWidgetSize
  addedAt: number
}

export type HomeWidgetPinStore = {
  pins: HomeWidgetPin[]
  removed: string[]
}

function emptyStore(): HomeWidgetPinStore {
  return { pins: [], removed: [] }
}

export function normalizeHomeWidgetPinStore(raw: unknown): HomeWidgetPinStore {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyStore()
  const rec = raw as Record<string, unknown>
  const pins: HomeWidgetPin[] = []
  const seen = new Set<string>()
  if (Array.isArray(rec.pins)) {
    for (const row of rec.pins) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue
      const item = row as Record<string, unknown>
      if (typeof item.appId !== 'string' || !item.appId.trim()) continue
      if (item.size !== 's' && item.size !== 'm' && item.size !== 'l') continue
      const addedAt =
        typeof item.addedAt === 'number' && Number.isFinite(item.addedAt)
          ? item.addedAt
          : 0
      if (seen.has(item.appId)) continue
      seen.add(item.appId)
      pins.push({ appId: item.appId, size: item.size, addedAt })
    }
  }
  const removed: string[] = []
  if (Array.isArray(rec.removed)) {
    for (const id of rec.removed) {
      if (typeof id !== 'string' || !id.trim()) continue
      if (removed.includes(id)) continue
      removed.push(id)
    }
  }
  pins.sort((a, b) => {
    if (a.addedAt !== b.addedAt) return a.addedAt - b.addedAt
    return a.appId.localeCompare(b.appId)
  })
  return { pins, removed }
}

export function loadHomeWidgetPins(): HomeWidgetPinStore {
  try {
    const raw = hostStorageGet(HOME_WIDGET_PINS_KEY)
    if (!raw) return emptyStore()
    return normalizeHomeWidgetPinStore(JSON.parse(raw))
  } catch {
    return emptyStore()
  }
}

/** @returns false when storage write failed. */
export function saveHomeWidgetPins(store: HomeWidgetPinStore): boolean {
  const next = normalizeHomeWidgetPinStore(store)
  try {
    hostStorageSet(HOME_WIDGET_PINS_KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

/**
 * First time an app declares a valid homeWidget, append it.
 * Removed ids are never auto-added. Existing pin sizes stay.
 */
export function syncHomeWidgetPins(
  apps: readonly Pick<PocketApp, 'id' | 'homeWidget'>[],
  store: HomeWidgetPinStore = loadHomeWidgetPins(),
  now = Date.now(),
): HomeWidgetPinStore {
  const next = normalizeHomeWidgetPinStore(store)
  const pinned = new Set(next.pins.map((row) => row.appId))
  const removed = new Set(next.removed)
  let added = 0
  for (const app of apps) {
    if (!hasDeclaredHomeWidget(app)) continue
    if (pinned.has(app.id) || removed.has(app.id)) continue
    const meta = parseHomeWidgetMeta(app.homeWidget)
    if (!meta) continue
    next.pins.push({ appId: app.id, size: meta.size, addedAt: now + added })
    pinned.add(app.id)
    added += 1
  }
  next.pins.sort((a, b) => {
    if (a.addedAt !== b.addedAt) return a.addedAt - b.addedAt
    return a.appId.localeCompare(b.appId)
  })
  return next
}

export function pinHomeWidget(
  store: HomeWidgetPinStore,
  input: { appId: string; size: HomeWidgetSize; addedAt?: number },
): HomeWidgetPinStore {
  const next = normalizeHomeWidgetPinStore(store)
  next.removed = next.removed.filter((id) => id !== input.appId)
  next.pins = next.pins.filter((row) => row.appId !== input.appId)
  next.pins.push({
    appId: input.appId,
    size: input.size,
    addedAt: input.addedAt ?? Date.now(),
  })
  next.pins.sort((a, b) => {
    if (a.addedAt !== b.addedAt) return a.addedAt - b.addedAt
    return a.appId.localeCompare(b.appId)
  })
  return next
}

export function unpinHomeWidget(
  store: HomeWidgetPinStore,
  appId: string,
): HomeWidgetPinStore {
  const next = normalizeHomeWidgetPinStore(store)
  next.pins = next.pins.filter((row) => row.appId !== appId)
  if (!next.removed.includes(appId)) next.removed.push(appId)
  return next
}

export function resizeHomeWidgetPin(
  store: HomeWidgetPinStore,
  appId: string,
  size: HomeWidgetSize,
): HomeWidgetPinStore {
  const next = normalizeHomeWidgetPinStore(store)
  next.pins = next.pins.map((row) =>
    row.appId === appId ? { ...row, size } : row,
  )
  return next
}

/** Pins whose app still declares a valid homeWidget. */
export function visibleHomeWidgetPins(
  store: HomeWidgetPinStore,
  apps: readonly Pick<PocketApp, 'id' | 'homeWidget'>[],
): HomeWidgetPin[] {
  const byId = new Map(apps.map((app) => [app.id, app]))
  return store.pins.filter((pin) => {
    const app = byId.get(pin.appId)
    return Boolean(app && hasDeclaredHomeWidget(app))
  })
}

export function addableHomeWidgetApps<T extends Pick<PocketApp, 'id' | 'homeWidget'>>(
  apps: readonly T[],
  store: HomeWidgetPinStore,
): T[] {
  const pinned = new Set(store.pins.map((row) => row.appId))
  return apps.filter(
    (app) => hasDeclaredHomeWidget(app) && !pinned.has(app.id),
  )
}
