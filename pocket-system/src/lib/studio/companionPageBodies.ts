/**
 * Host-side React bodies for companion-page ids.
 * Capability core only stores id/title/opaque — rendering stays in the view layer.
 */
import type { ReactNode } from 'react'

type BodyFactory = () => ReactNode

const bodies = new Map<string, BodyFactory>()
const listeners = new Set<() => void>()
/** Bump so useSyncExternalStore getSnapshot stays referentially stable only when unchanged. */
let bodiesRevision = 0

function notify(): void {
  bodiesRevision += 1
  for (const fn of listeners) fn()
}

export function getCompanionPageBodiesRevision(): number {
  return bodiesRevision
}

export function registerCompanionPageBody(
  pageId: string,
  factory: BodyFactory,
): () => void {
  bodies.set(pageId, factory)
  notify()
  return () => {
    if (bodies.get(pageId) === factory) {
      bodies.delete(pageId)
      notify()
    }
  }
}

export function getCompanionPageBody(pageId: string): ReactNode {
  return bodies.get(pageId)?.() ?? null
}

export function subscribeCompanionPageBodies(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetCompanionPageBodiesForTests(): void {
  bodies.clear()
}
