/**
 * Host-side content-addressed TTS clip cache.
 * Key includes resolved text + voice + emotion + style + speed + backend.
 * Light apps must not store audio in iframe localStorage.
 */

export const HOST_TTS_CACHE_APP_ID = '__host__'
export const TTS_CLIP_CACHE_APP_BYTES = 12 * 1024 * 1024
export const TTS_CLIP_CACHE_APP_ENTRIES = 200
export const TTS_CLIP_CACHE_GLOBAL_BYTES = 64 * 1024 * 1024

const IDB_NAME = 'pocket-tts-clip-v1'
const IDB_STORE = 'clips'

export type TtsClipCacheKeyInput = {
  text: string
  speaker?: string
  emotion?: string
  style?: string
  speed?: number
  backendId: string
}

export type TtsClipCacheRow = {
  appId: string
  key: string
  audioBase64: string
  mimeType: string
  speaker?: string
  pinned: boolean
  lastAccess: number
  bytes: number
}

export type TtsClipCacheSynthResult = {
  audioBase64: string
  mimeType: string
  speaker?: string
  played?: boolean
}

export type TtsClipCacheStore = {
  get(appId: string, key: string): Promise<TtsClipCacheRow | undefined>
  put(row: TtsClipCacheRow): Promise<void>
  delete(appId: string, key: string): Promise<void>
  list(): Promise<TtsClipCacheRow[]>
}

export type TtsClipCacheLimits = {
  appBytes: number
  appEntries: number
  globalBytes: number
}

const DEFAULT_LIMITS: TtsClipCacheLimits = {
  appBytes: TTS_CLIP_CACHE_APP_BYTES,
  appEntries: TTS_CLIP_CACHE_APP_ENTRIES,
  globalBytes: TTS_CLIP_CACHE_GLOBAL_BYTES,
}

type Flight = {
  pin: boolean
  promise: Promise<TtsClipCacheSynthResult>
}

const inflight = new Map<string, Flight>()
let limits: TtsClipCacheLimits = { ...DEFAULT_LIMITS }
let nowFn: () => number = () => Date.now()
let store: TtsClipCacheStore = createDefaultTtsClipCacheStore()

export function normalizeTtsClipText(text: string): string {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
}

function formatSpeed(speed: number | undefined): string {
  if (typeof speed !== 'number' || !Number.isFinite(speed)) return ''
  return String(speed)
}

export function ttsClipCacheKeyMaterial(input: TtsClipCacheKeyInput): string {
  return [
    normalizeTtsClipText(input.text),
    String(input.speaker || ''),
    String(input.emotion || ''),
    String(input.style || ''),
    formatSpeed(input.speed),
    String(input.backendId || ''),
  ].join('\x1f')
}

export async function ttsClipCacheKey(input: TtsClipCacheKeyInput): Promise<string> {
  const material = ttsClipCacheKeyMaterial(input)
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(material),
  )
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function canStoreTtsClip(result: TtsClipCacheSynthResult): boolean {
  return Boolean(result.audioBase64)
}

export function ttsClipCacheAppIdFromArgs(args: { appId?: string }): string {
  const id = String(args.appId || '').trim()
  return id || HOST_TTS_CACHE_APP_ID
}

export function createMemoryTtsClipCacheStore(): TtsClipCacheStore {
  const rows = new Map<string, TtsClipCacheRow>()
  const idOf = (appId: string, key: string) => `${appId}\x1f${key}`
  return {
    async get(appId, key) {
      const row = rows.get(idOf(appId, key))
      return row ? { ...row } : undefined
    },
    async put(row) {
      rows.set(idOf(row.appId, row.key), { ...row })
    },
    async delete(appId, key) {
      rows.delete(idOf(appId, key))
    },
    async list() {
      return [...rows.values()].map((row) => ({ ...row }))
    },
  }
}

function createIdbTtsClipCacheStore(): TtsClipCacheStore {
  let dbPromise: Promise<IDBDatabase> | null = null
  const open = () => {
    if (dbPromise) return dbPromise
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error || new Error('tts clip cache idb'))
    })
    return dbPromise
  }
  const idOf = (appId: string, key: string) => `${appId}\x1f${key}`
  return {
    async get(appId, key) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(idOf(appId, key))
        req.onsuccess = () => {
          const row = req.result as (TtsClipCacheRow & { id: string }) | undefined
          if (!row) {
            resolve(undefined)
            return
          }
          const { id: _id, ...rest } = row
          void _id
          resolve(rest)
        }
        req.onerror = () => reject(req.error)
      })
    },
    async put(row) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const req = db
          .transaction(IDB_STORE, 'readwrite')
          .objectStore(IDB_STORE)
          .put({ ...row, id: idOf(row.appId, row.key) })
        req.onsuccess = () => resolve()
        req.onerror = () => reject(req.error)
      })
    },
    async delete(appId, key) {
      const db = await open()
      return new Promise((resolve, reject) => {
        const req = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).delete(idOf(appId, key))
        req.onsuccess = () => resolve()
        req.onerror = () => reject(req.error)
      })
    },
    async list() {
      const db = await open()
      return new Promise((resolve, reject) => {
        const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).getAll()
        req.onsuccess = () => {
          const rows = (req.result || []) as (TtsClipCacheRow & { id: string })[]
          resolve(
            rows.map((row) => {
              const { id: _id, ...rest } = row
              void _id
              return rest
            }),
          )
        }
        req.onerror = () => reject(req.error)
      })
    },
  }
}

export function createDefaultTtsClipCacheStore(): TtsClipCacheStore {
  if (typeof indexedDB === 'undefined') return createMemoryTtsClipCacheStore()
  return createIdbTtsClipCacheStore()
}

export function setTtsClipCacheStoreForTests(next: TtsClipCacheStore | null): void {
  store = next ?? createMemoryTtsClipCacheStore()
}

export function setTtsClipCacheLimitsForTests(next: Partial<TtsClipCacheLimits> | null): void {
  limits = next ? { ...DEFAULT_LIMITS, ...next } : { ...DEFAULT_LIMITS }
}

export function setTtsClipCacheNowForTests(next: (() => number) | null): void {
  nowFn = next ?? (() => Date.now())
}

export function resetTtsClipCacheForTests(): void {
  inflight.clear()
  store = createMemoryTtsClipCacheStore()
  limits = { ...DEFAULT_LIMITS }
  nowFn = () => Date.now()
}

export async function listTtsClipCache(): Promise<TtsClipCacheRow[]> {
  return store.list()
}

export async function ttsClipCacheBytesByAppId(): Promise<Map<string, number>> {
  const rows = await store.list()
  const map = new Map<string, number>()
  for (const row of rows) {
    map.set(row.appId, (map.get(row.appId) ?? 0) + row.bytes)
  }
  return map
}

/** Clear clips for one appId, or all clips when appId is omitted. Includes pinned rows. */
export async function clearTtsClipCache(opts?: { appId?: string }): Promise<number> {
  const rows = await store.list()
  const target =
    typeof opts?.appId === 'string' ? rows.filter((row) => row.appId === opts.appId) : rows
  for (const row of target) {
    await store.delete(row.appId, row.key)
  }
  return target.length
}

function pickEvictionVictim(
  rows: TtsClipCacheRow[],
  preferUnpinned: boolean,
): TtsClipCacheRow | null {
  const pool = preferUnpinned ? rows.filter((row) => !row.pinned) : rows
  if (!pool.length) return null
  return pool.reduce((oldest, row) =>
    row.lastAccess < oldest.lastAccess ? row : oldest,
  )
}

async function evictForPut(incoming: TtsClipCacheRow): Promise<void> {
  let rows = await store.list()
  const others = () => rows.filter((row) => !(row.appId === incoming.appId && row.key === incoming.key))

  const evictOne = async (row: TtsClipCacheRow) => {
    await store.delete(row.appId, row.key)
    rows = rows.filter((item) => !(item.appId === row.appId && item.key === row.key))
  }

  const appRows = () => others().filter((row) => row.appId === incoming.appId)
  const appBytes = () =>
    appRows().reduce((sum, row) => sum + row.bytes, 0) + incoming.bytes
  const globalBytes = () =>
    others().reduce((sum, row) => sum + row.bytes, 0) + incoming.bytes

  while (
    appRows().length + 1 > limits.appEntries ||
    appBytes() > limits.appBytes
  ) {
    const victim =
      pickEvictionVictim(appRows(), true) || pickEvictionVictim(appRows(), false)
    if (!victim) break
    await evictOne(victim)
  }

  while (globalBytes() > limits.globalBytes) {
    const victim =
      pickEvictionVictim(others(), true) || pickEvictionVictim(others(), false)
    if (!victim) break
    await evictOne(victim)
  }
}

async function touchOrPin(appId: string, key: string, pin: boolean): Promise<void> {
  const row = await store.get(appId, key)
  if (!row) return
  await store.put({
    ...row,
    pinned: row.pinned || pin,
    lastAccess: nowFn(),
  })
}

export async function withTtsClipCache<T extends TtsClipCacheSynthResult>(input: {
  appId: string
  backendId: string
  text: string
  speaker?: string
  emotion?: string
  style?: string
  speed?: number
  pin?: boolean
  synthesize: () => Promise<T>
}): Promise<T> {
  const appId = ttsClipCacheAppIdFromArgs({ appId: input.appId })
  const pin = input.pin === true
  const key = await ttsClipCacheKey({
    text: input.text,
    speaker: input.speaker,
    emotion: input.emotion,
    style: input.style,
    speed: input.speed,
    backendId: input.backendId,
  })
  const flightId = `${appId}\x1f${key}`
  const existing = inflight.get(flightId)
  if (existing) {
    existing.pin = existing.pin || pin
    const shared = (await existing.promise) as T
    if (pin) await touchOrPin(appId, key, true)
    return shared
  }

  const promise = (async () => {
    const hit = await store.get(appId, key)
    if (hit) {
      await store.put({
        ...hit,
        pinned: hit.pinned || pin,
        lastAccess: nowFn(),
      })
      return {
        audioBase64: hit.audioBase64,
        mimeType: hit.mimeType,
        speaker: hit.speaker,
      } as T
    }
    const result = await input.synthesize()
    if (canStoreTtsClip(result)) {
      const row: TtsClipCacheRow = {
        appId,
        key,
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        speaker: result.speaker,
        pinned: pin,
        lastAccess: nowFn(),
        bytes: result.audioBase64.length,
      }
      await evictForPut(row)
      await store.put(row)
    }
    return result
  })()

  inflight.set(flightId, { pin, promise })
  try {
    return (await promise) as T
  } finally {
    inflight.delete(flightId)
  }
}
