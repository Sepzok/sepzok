import type { AppFileMap } from '../../types.ts'
import type { WorkspaceIndexEntry } from './workspaceCrossing.ts'

export type LazyWorkspaceFiles = {
  files: AppFileMap
  dirtyPaths: Set<string>
  deletedPaths: Set<string>
}

/**
 * Path index + on-demand reader. `Object.keys` lists every known path without
 * loading bodies. Writes stay local until the caller builds a dirty patch.
 */
export function createLazyWorkspaceFiles(
  index: WorkspaceIndexEntry[],
  read: (path: string) => string | null,
): LazyWorkspaceFiles {
  const cache: Record<string, string> = Object.create(null)
  const known = new Set(index.map((row) => row.path).filter(Boolean))
  const dirtyPaths = new Set<string>()
  const deletedPaths = new Set<string>()

  const load = (path: string): string | undefined => {
    if (deletedPaths.has(path)) return undefined
    if (Object.prototype.hasOwnProperty.call(cache, path)) return cache[path]
    if (!known.has(path)) return undefined
    const body = read(path)
    if (body == null) return undefined
    cache[path] = body
    return body
  }

  const files = new Proxy(cache, {
    get(target, prop, receiver) {
      if (typeof prop !== 'string') return Reflect.get(target, prop, receiver)
      if (prop === 'then') return undefined
      return load(prop)
    },
    set(_target, prop, value) {
      if (typeof prop !== 'string') return false
      cache[prop] = String(value)
      known.add(prop)
      deletedPaths.delete(prop)
      dirtyPaths.add(prop)
      return true
    },
    deleteProperty(_target, prop) {
      if (typeof prop !== 'string') return true
      delete cache[prop]
      known.delete(prop)
      deletedPaths.add(prop)
      dirtyPaths.add(prop)
      return true
    },
    has(_target, prop) {
      return typeof prop === 'string' && known.has(prop) && !deletedPaths.has(prop)
    },
    ownKeys() {
      return [...known].filter((path) => !deletedPaths.has(path))
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop !== 'string') return undefined
      if (!known.has(prop) || deletedPaths.has(prop)) return undefined
      return {
        configurable: true,
        enumerable: true,
        writable: true,
        value: load(prop),
      }
    },
  }) as AppFileMap

  return { files, dirtyPaths, deletedPaths }
}
