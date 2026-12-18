/**
 * Host-side React foots for companion-page ids: what the host sheet shows in its
 * foot while that page is the face (composer, confirm actions).
 */
import type { ReactNode } from 'react'

type FootFactory = () => ReactNode

const foots = new Map<string, FootFactory>()
const listeners = new Set<() => void>()
let footsRevision = 0

function notify(): void {
  footsRevision += 1
  for (const fn of listeners) fn()
}

export function getCompanionPageFootsRevision(): number {
  return footsRevision
}

export function registerCompanionPageFoot(
  pageId: string,
  factory: FootFactory,
): () => void {
  foots.set(pageId, factory)
  notify()
  return () => {
    if (foots.get(pageId) === factory) {
      foots.delete(pageId)
      notify()
    }
  }
}

export function getCompanionPageFoot(pageId: string): ReactNode {
  return foots.get(pageId)?.() ?? null
}

export function subscribeCompanionPageFoots(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetCompanionPageFootsForTests(): void {
  foots.clear()
}