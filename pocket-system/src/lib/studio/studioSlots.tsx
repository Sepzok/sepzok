/**
 * Keyed foot and preview-stage contributions, one set per session host.
 * Withdrawing one id leaves the others. The host paints whatever remains, in order.
 */
import { Fragment, useCallback, useSyncExternalStore, type ReactNode } from 'react'
import type { StudioPluginHost } from './studioPluginHost.ts'

type Slot = {
  id: string
  order: number
  render: () => ReactNode
}

const feet = new Map<StudioPluginHost, Map<string, Slot>>()
const stages = new Map<StudioPluginHost, Map<string, Slot>>()
const rails = new Map<StudioPluginHost, Map<string, Slot>>()
const footListeners = new Map<StudioPluginHost, Set<() => void>>()
const stageListeners = new Map<StudioPluginHost, Set<() => void>>()
const railListeners = new Map<StudioPluginHost, Set<() => void>>()
const footRevision = new Map<StudioPluginHost, number>()
const stageRevision = new Map<StudioPluginHost, number>()
const railRevision = new Map<StudioPluginHost, number>()

function bucket(map: Map<StudioPluginHost, Map<string, Slot>>, host: StudioPluginHost): Map<string, Slot> {
  let inner = map.get(host)
  if (!inner) {
    inner = new Map()
    map.set(host, inner)
  }
  return inner
}

function listeners(
  map: Map<StudioPluginHost, Set<() => void>>,
  host: StudioPluginHost,
): Set<() => void> {
  let set = map.get(host)
  if (!set) {
    set = new Set()
    map.set(host, set)
  }
  return set
}

function bump(map: Map<StudioPluginHost, number>, host: StudioPluginHost): void {
  map.set(host, (map.get(host) ?? 0) + 1)
}

function notify(
  revision: Map<StudioPluginHost, number>,
  subs: Map<StudioPluginHost, Set<() => void>>,
  host: StudioPluginHost,
): void {
  bump(revision, host)
  const set = subs.get(host)
  if (!set) return
  for (const fn of set) fn()
}

function dropEmpty(
  map: Map<StudioPluginHost, Map<string, Slot>>,
  host: StudioPluginHost,
): void {
  const inner = map.get(host)
  if (inner && inner.size === 0) map.delete(host)
}

export function registerStudioFoot(host: StudioPluginHost, slot: Slot): () => void {
  bucket(feet, host).set(slot.id, slot)
  notify(footRevision, footListeners, host)
  return () => {
    const inner = feet.get(host)
    if (inner?.get(slot.id) === slot) {
      inner.delete(slot.id)
      dropEmpty(feet, host)
      notify(footRevision, footListeners, host)
    }
  }
}

export function registerPreviewStage(host: StudioPluginHost, slot: Slot): () => void {
  bucket(stages, host).set(slot.id, slot)
  notify(stageRevision, stageListeners, host)
  return () => {
    const inner = stages.get(host)
    if (inner?.get(slot.id) === slot) {
      inner.delete(slot.id)
      dropEmpty(stages, host)
      notify(stageRevision, stageListeners, host)
    }
  }
}

/** A control on the preview's side rail, next to the built-in rail buttons. */
export function registerPreviewRail(host: StudioPluginHost, slot: Slot): () => void {
  bucket(rails, host).set(slot.id, slot)
  notify(railRevision, railListeners, host)
  return () => {
    const inner = rails.get(host)
    if (inner?.get(slot.id) === slot) {
      inner.delete(slot.id)
      dropEmpty(rails, host)
      notify(railRevision, railListeners, host)
    }
  }
}

function ordered(map: Map<string, Slot> | undefined): Slot[] {
  if (!map) return []
  return [...map.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

export function previewStageIds(host: StudioPluginHost): string[] {
  return ordered(stages.get(host)).map((slot) => slot.id)
}

function subscribe(
  map: Map<StudioPluginHost, Set<() => void>>,
  host: StudioPluginHost,
  fn: () => void,
): () => void {
  listeners(map, host).add(fn)
  return () => {
    const set = map.get(host)
    set?.delete(fn)
    if (set && set.size === 0) map.delete(host)
  }
}

export function useStudioFootNodes(host: StudioPluginHost): ReactNode[] {
  const subscribeFoot = useCallback(
    (fn: () => void) => subscribe(footListeners, host, fn),
    [host],
  )
  const revision = useSyncExternalStore(
    subscribeFoot,
    () => footRevision.get(host) ?? 0,
    () => 0,
  )
  void revision
  return ordered(feet.get(host)).map((slot) => slot.render())
}

export function usePreviewStageNode(host: StudioPluginHost): ReactNode {
  const subscribeStage = useCallback(
    (fn: () => void) => subscribe(stageListeners, host, fn),
    [host],
  )
  const revision = useSyncExternalStore(
    subscribeStage,
    () => stageRevision.get(host) ?? 0,
    () => 0,
  )
  void revision
  const nodes = ordered(stages.get(host)).map((slot) => slot.render())
  if (nodes.length === 0) return null
  return <>{nodes}</>
}

export function usePreviewRailNodes(host: StudioPluginHost): ReactNode[] {
  const subscribeRail = useCallback(
    (fn: () => void) => subscribe(railListeners, host, fn),
    [host],
  )
  const revision = useSyncExternalStore(
    subscribeRail,
    () => railRevision.get(host) ?? 0,
    () => 0,
  )
  void revision
  return ordered(rails.get(host)).map((slot) => (
    <Fragment key={slot.id}>{slot.render()}</Fragment>
  ))
}

/** Drop this session's slots so a closed session does not stay in the maps. */
export function releaseStudioSlots(host: StudioPluginHost): void {
  feet.delete(host)
  stages.delete(host)
  rails.delete(host)
  railListeners.delete(host)
  railRevision.delete(host)
  footListeners.delete(host)
  stageListeners.delete(host)
  footRevision.delete(host)
  stageRevision.delete(host)
}

export function resetStudioSlotsForTests(): void {
  feet.clear()
  stages.clear()
  rails.clear()
  railListeners.clear()
  railRevision.clear()
  footListeners.clear()
  stageListeners.clear()
  footRevision.clear()
  stageRevision.clear()
}
