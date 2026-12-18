import { openDB, type DBSchema } from 'idb'

// A single bounded, atomic document per app and surface. Never copied into
// srcdoc, exports, public albums or settings snapshots.
interface Documents extends DBSchema {
  documents: { key: [string, number]; value: string }
}
function open() {
  return openDB<Documents>('sepzok-private-documents-v1', 1, {
    upgrade(db) { db.createObjectStore('documents') },
  })
}

export async function privateDocument(
  appId: string | undefined, preview: boolean, method: string, value?: unknown,
) {
  if (!appId?.trim()) throw new Error('Missing app identity')
  if (method === 'writePrivate' && (typeof value !== 'string' ||
      value.length > 12 * 1024 * 1024 || new Blob([value]).size > 12 * 1024 * 1024)) {
    throw new Error('Expected a private document up to 12 MiB')
  }
  const key: [string, number] = [appId, preview ? 1 : 0]
  const db = await open()
  try {
    switch (method) {
      case 'readPrivate': return (await db.get('documents', key)) ?? null
      case 'writePrivate': await db.put('documents', value as string, key); break
      case 'removePrivate': await db.delete('documents', key); break
      default: throw new Error('Unknown private document operation')
    }
    return true
  } finally { db.close() }
}

export async function deletePrivateDocuments(appId: string | null) {
  const db = await open()
  try {
    if (appId === null) await db.clear('documents')
    else await db.delete('documents', IDBKeyRange.bound([appId, 0], [appId, 1]))
  } finally { db.close() }
}
