import type { PocketApp } from '../../types'

type Snapshot = Pick<PocketApp, 'id' | 'files' | 'entry'>
type Listener = (app: Snapshot) => void

// Parked run pages outlive a Studio edit. Publish only the settled snapshot,
// never streamed file writes or an intermediate preview.
const listeners = new Set<Listener>()

export function subscribeCompletedRun(listener: Listener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function publishCompletedRun(app: Snapshot): void {
  for (const listener of listeners) listener(app)
}

export function changedRunDocument(previous: Snapshot, next: Snapshot): boolean {
  if (previous.id !== next.id) return false
  if (previous.entry !== next.entry) return true
  if (previous.files === next.files) return false
  const paths = Object.keys(previous.files)
  return paths.length !== Object.keys(next.files).length ||
    paths.some(path => previous.files[path] !== next.files[path])
}
