/** Fired after transferWorkspace restores live chrome / voice / home snapshot. */
export const WORKSPACE_LIVE_APPLIED_EVENT = 'sepzok-workspace-live-applied'

export function emitWorkspaceLiveApplied(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(WORKSPACE_LIVE_APPLIED_EVENT))
}

export function subscribeWorkspaceLiveApplied(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(WORKSPACE_LIVE_APPLIED_EVENT, onChange)
  return () => window.removeEventListener(WORKSPACE_LIVE_APPLIED_EVENT, onChange)
}
