/**
 * Host-side React accessories for companion-page heads (trail beside title/close).
 */
import type { ReactNode } from 'react'

type HeadFactory = () => ReactNode

const heads = new Map<string, HeadFactory>()
const listeners = new Set<() => void>()
let headsRevision = 0

function notify(): void {
  headsRevision += 1
  for (const fn of listeners) fn()
}

export function getCompanionPageHeadsRevision(): number {
  return headsRevision
}

export function registerCompanionPageHead(
  pageId: string,
  factory: HeadFactory,
): () => void {
  heads.set(pageId, factory)
  notify()
  return () => {
    if (heads.get(pageId) === factory) {
      heads.delete(pageId)
      notify()
    }
  }
}

export function getCompanionPageHead(pageId: string): ReactNode {
  return heads.get(pageId)?.() ?? null
}

export function subscribeCompanionPageHeads(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function resetCompanionPageHeadsForTests(): void {
  heads.clear()
}