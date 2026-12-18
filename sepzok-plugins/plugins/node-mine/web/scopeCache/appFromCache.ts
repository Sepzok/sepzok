import type { PocketApp } from '../../../../src/types.ts'
import type { ScopeCacheEntry } from './types.ts'

/** Build an in-memory PocketApp for Run — not written to listApps. */
export function pocketAppFromScopeCache(entry: ScopeCacheEntry): PocketApp {
  return {
    id: entry.appId,
    name: entry.name,
    description: entry.description || '',
    files: { ...entry.files },
    entry: entry.entry || 'index.html',
    messages: [],
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    role: 'app',
    packageKey: entry.packageKey,
    packageVersion: entry.packageVersion,
    icon: entry.icon,
  }
}
