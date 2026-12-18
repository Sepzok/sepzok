import type { PortPayload } from './types.ts'

export type PortLiveEvent = {
  event: string
  [key: string]: unknown
}

export type LiveFrame = {
  appId: string
  packageKey: string
  fullscreen: boolean
  handledPorts: Set<string>
  postEvent: (payload: PortLiveEvent) => void
}

export type PortSubscription = {
  appId: string
  packageKey: string
  portId: string
}

const frames = new Map<string, LiveFrame>()
const subscriptions: PortSubscription[] = []

export function registerLiveFrame(frame: {
  appId: string
  packageKey?: string
  fullscreen: boolean
  postEvent: (payload: PortLiveEvent) => void
}): void {
  const prev = frames.get(frame.appId)
  frames.set(frame.appId, {
    appId: frame.appId,
    packageKey: (frame.packageKey || '').trim(),
    fullscreen: frame.fullscreen,
    handledPorts: prev?.handledPorts ?? new Set<string>(),
    postEvent: frame.postEvent,
  })
}

export function unregisterLiveFrame(appId: string): void {
  frames.delete(appId)
  for (let i = subscriptions.length - 1; i >= 0; i -= 1) {
    if (subscriptions[i].appId === appId) subscriptions.splice(i, 1)
  }
}

export function getLiveFrame(appId: string): LiveFrame | null {
  return frames.get(appId) || null
}

export function findLiveFrameByPackageKey(packageKey: string): LiveFrame | null {
  const key = packageKey.trim()
  if (!key) return null
  for (const frame of frames.values()) {
    if (frame.packageKey === key) return frame
  }
  return null
}

export function getFullscreenLiveAppId(): string | null {
  for (const frame of frames.values()) {
    if (frame.fullscreen) return frame.appId
  }
  return null
}

export function bindLivePortHandler(appId: string, portId: string): void {
  const frame = frames.get(appId)
  if (!frame) return
  frame.handledPorts.add(portId)
}

export function unbindLivePortHandler(appId: string, portId: string): void {
  frames.get(appId)?.handledPorts.delete(portId)
}

export function addPortSubscription(row: PortSubscription): void {
  const exists = subscriptions.some(
    (s) =>
      s.appId === row.appId &&
      s.packageKey === row.packageKey &&
      s.portId === row.portId,
  )
  if (!exists) subscriptions.push(row)
}

export function removePortSubscription(row: PortSubscription): void {
  for (let i = subscriptions.length - 1; i >= 0; i -= 1) {
    const s = subscriptions[i]
    if (
      s.appId === row.appId &&
      s.packageKey === row.packageKey &&
      s.portId === row.portId
    ) {
      subscriptions.splice(i, 1)
    }
  }
}

export function fanoutPortUpdate(update: {
  packageKey: string
  portId: string
  payload: PortPayload
  updatedAt: number
}): void {
  for (const sub of subscriptions) {
    if (sub.packageKey !== update.packageKey || sub.portId !== update.portId) {
      continue
    }
    const frame = frames.get(sub.appId)
    if (!frame) continue
    frame.postEvent({
      event: 'port-update',
      packageKey: update.packageKey,
      portId: update.portId,
      payload: update.payload,
      updatedAt: update.updatedAt,
    })
  }
}

export function resetLiveFramesForTests(): void {
  frames.clear()
  subscriptions.length = 0
}
