export type DurableBackend = 'native' | 'http' | 'memory'

/**
 * Web default is never OPFS. Desktop `npm run dev` / `vite preview` must use
 * HTTP → disk `sepzok-data` so third-party agents open the same folder
 * (`AGENTS.md`, `create-app.mjs`). A browser without that service stays on
 * memory and does not persist. Installed app uses native.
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
