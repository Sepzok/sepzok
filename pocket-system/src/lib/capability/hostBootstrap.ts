/**
 * First host-plugin reconcile on app boot — UI gate before inject is authoritative.
 * Persisted prefs remain the fallback inside resolveActive* after bootstrap.
 */

let initialReconcileDone = false

export function isInitialHostReconcilePending(): boolean {
  return !initialReconcileDone
}

export function markInitialHostReconcileComplete(): void {
  initialReconcileDone = true
}

/** @internal test helper */
export function resetHostBootstrapForTests(): void {
  initialReconcileDone = false
}
