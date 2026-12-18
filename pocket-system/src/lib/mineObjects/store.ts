import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import type { MineObject, MineObjectStatus, MineObjectsStore } from './types.ts'

export const MINE_OBJECTS_KEY = 'sepzok.mineObjects.v1'

function fingerprintToken(token: string): string {
  let h = 0
  for (let i = 0; i < token.length; i += 1) {
    h = (Math.imul(31, h) + token.charCodeAt(i)) | 0
  }
  return `acct_${(h >>> 0).toString(16)}`
}

/** Account bucket for the current official session, or null when logged out. */
export function currentMineObjectsAccountKey(): string | null {
  const token = getCloudSessionToken()
  if (!token || !token.trim()) return null
  return fingerprintToken(token.trim())
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '')
  }
  return `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
}

function normalizeObject(raw: unknown): MineObject | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  const id = typeof row.id === 'string' ? row.id.trim() : ''
  const name = typeof row.name === 'string' ? row.name.trim() : ''
  const deviceId = typeof row.deviceId === 'string' ? row.deviceId.trim() : ''
  const status: MineObjectStatus =
    row.status === 'disabled' ? 'disabled' : 'active'
  const createdAt = Number(row.createdAt)
  if (!id || !name || !deviceId || !Number.isFinite(createdAt) || createdAt <= 0) {
    return null
  }
  const origin =
    typeof row.origin === 'string' && row.origin.trim()
      ? row.origin.trim().replace(/\/+$/, '')
      : undefined
  const disabledAt = Number(row.disabledAt)
  return {
    id,
    name: name.slice(0, 64),
    status,
    deviceId,
    ...(origin ? { origin } : {}),
    createdAt,
    ...(status === 'disabled' && Number.isFinite(disabledAt) && disabledAt > 0
      ? { disabledAt }
      : {}),
  }
}

export function loadMineObjectsStore(): MineObjectsStore {
  const accountKey = currentMineObjectsAccountKey() || ''
  try {
    const raw = hostStorageGet(MINE_OBJECTS_KEY)
    if (!raw) return { accountKey, objects: [] }
    const parsed = JSON.parse(raw) as Partial<MineObjectsStore>
    const storedKey =
      typeof parsed.accountKey === 'string' ? parsed.accountKey.trim() : ''
    if (!accountKey || storedKey !== accountKey) {
      return { accountKey, objects: [] }
    }
    const objects: MineObject[] = []
    if (Array.isArray(parsed.objects)) {
      for (const row of parsed.objects) {
        const o = normalizeObject(row)
        if (o) objects.push(o)
      }
    }
    return { accountKey, objects }
  } catch {
    return { accountKey, objects: [] }
  }
}

function saveMineObjectsStore(store: MineObjectsStore): void {
  hostStorageSet(MINE_OBJECTS_KEY, JSON.stringify(store))
}

export function listMineObjects(opts?: {
  includeDisabled?: boolean
}): MineObject[] {
  const { objects } = loadMineObjectsStore()
  if (opts?.includeDisabled) return objects.slice()
  return objects.filter((o) => o.status === 'active')
}

export function getMineObject(id: string): MineObject | null {
  const want = id.trim()
  if (!want) return null
  return loadMineObjectsStore().objects.find((o) => o.id === want) || null
}

export function createMineObject(input: {
  name: string
  origin?: string
}): MineObject {
  const accountKey = currentMineObjectsAccountKey()
  if (!accountKey) throw new Error('mine object: login required')
  const name = input.name.trim().slice(0, 64)
  if (!name) throw new Error('mine object: name required')
  const store = loadMineObjectsStore()
  const deviceId = newId()
  const origin =
    typeof input.origin === 'string' && input.origin.trim()
      ? input.origin.trim().replace(/\/+$/, '')
      : undefined
  const object: MineObject = {
    id: newId(),
    name,
    status: 'active',
    deviceId,
    ...(origin ? { origin } : {}),
    createdAt: Date.now(),
  }
  store.accountKey = accountKey
  store.objects = [object, ...store.objects]
  saveMineObjectsStore(store)
  return object
}

export function disableMineObject(id: string): MineObject {
  const accountKey = currentMineObjectsAccountKey()
  if (!accountKey) throw new Error('mine object: login required')
  const want = id.trim()
  if (!want) throw new Error('mine object: id required')
  const store = loadMineObjectsStore()
  if (store.accountKey !== accountKey) {
    throw new Error('mine object: login required')
  }
  const idx = store.objects.findIndex((o) => o.id === want)
  if (idx < 0) throw new Error('mine object: not found')
  const prev = store.objects[idx]!
  if (prev.status === 'disabled') return prev
  const next: MineObject = {
    ...prev,
    status: 'disabled',
    disabledAt: Date.now(),
  }
  store.objects = store.objects.slice()
  store.objects[idx] = next
  saveMineObjectsStore(store)
  return next
}
