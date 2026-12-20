export type DurableBackend = 'native' | 'http' | 'memory' | 'indexeddb'

/**
 * The development server exposes sepzok-data over HTTP. The static community
 * build uses IndexedDB without a data service. Installed apps use native storage.
 */
export function chooseDurableBackend(input: {
  hasNative: boolean
  hasLocalData: boolean
}): DurableBackend {
  if (input.hasNative) return 'native'
  if (input.hasLocalData) return 'http'
  return 'memory'
}

export function shouldMigrateFromIdb(backend: DurableBackend): boolean {
  return backend === 'native'
}
