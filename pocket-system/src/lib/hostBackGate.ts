/**
 * Process-lifetime Android system-back gate.
 * Survives App unmount / fill error chrome so native never finishes
 * from a missing handler.
 */
import type { ZaogetBackWindow } from './backTrace.ts'

export type HostBackInner = () => boolean
export type HostBackGateResult = boolean | 'home'

let inner: HostBackInner | null = null
let gateRef: (() => HostBackGateResult) | null = null

function pocketWindow(): ZaogetBackWindow | undefined {
  try {
    if (typeof window === 'undefined') return undefined
    return window as ZaogetBackWindow
  } catch {
    return undefined
  }
}

export function runHostBackGate(innerFn: HostBackInner | null): HostBackGateResult {
  if (!innerFn) return 'home'
  return innerFn()
}

export function installHostBackGate(
  target?: ZaogetBackWindow,
): () => void {
  const w = target ?? pocketWindow()
  if (!w) return () => {}
  const gate = (): HostBackGateResult => runHostBackGate(inner)
  gateRef = gate
  w.__sepzokHandleBack = gate
  return () => {
    if (w.__sepzokHandleBack === gate) delete w.__sepzokHandleBack
    if (gateRef === gate) gateRef = null
    inner = null
  }
}

export function registerHostBackInner(fn: HostBackInner): () => void {
  inner = fn
  return () => {
    if (inner === fn) inner = null
  }
}

export function hasHostBackInner(): boolean {
  return inner != null
}

/** Test-only. */
export function __resetHostBackGateForTests(): void {
  inner = null
  gateRef = null
}
