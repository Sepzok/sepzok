export type DockHoldHeard = {
  userText: string
  assistantText: string
  recognizing: boolean
  active: boolean
}

const EMPTY: DockHoldHeard = {
  userText: '',
  assistantText: '',
  recognizing: false,
  active: false,
}

let snapshot: DockHoldHeard = EMPTY
const listeners = new Set<() => void>()

export function readDockHoldHeard(): DockHoldHeard {
  return snapshot
}

export function subscribeDockHoldHeard(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

function sameHeard(a: DockHoldHeard, b: DockHoldHeard): boolean {
  return (
    a.userText === b.userText &&
    a.assistantText === b.assistantText &&
    a.recognizing === b.recognizing &&
    a.active === b.active
  )
}

export function publishDockHoldHeard(next: DockHoldHeard): void {
  const userText = String(next.userText || '').trim()
  const assistantText = String(next.assistantText || '').trim()
  const recognizing = Boolean(next.recognizing)
  const active = Boolean(next.active)
  const resolved =
    userText || assistantText || recognizing || active
      ? { userText, assistantText, recognizing, active }
      : EMPTY
  if (sameHeard(snapshot, resolved)) return
  snapshot = resolved
  for (const fn of listeners) fn()
}

export function clearDockHoldHeard(): void {
  publishDockHoldHeard(EMPTY)
}
