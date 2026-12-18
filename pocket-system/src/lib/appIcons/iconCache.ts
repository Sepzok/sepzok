/** Default Lucide collection id prefix (kept for Agent result text). */
export const ICONIFY_PREFIX = 'lucide'

const ICON_ID_RE = /^[a-z][a-z0-9-]*$/
const MAX_PATHS_CHARS = 48_000
const SEARCH_LIMIT = 24

const memory = new Map<string, string>()
const inflight = new Map<string, Promise<string>>()

/** Register builtin catalog paths (called from catalog.ts). */
export function registerSeedIcon(id: string, paths: string): void {
  const nid = id.trim()
  if (!ICON_ID_RE.test(nid)) return
  assertSafeIconMarkup(paths)
  memory.set(nid, paths)
}

let reseedForTests: (() => void) | null = null

/** catalog.ts installs the reseed callback after registering seeds. */
export function setIconCacheReseedForTests(fn: (() => void) | null): void {
  reseedForTests = fn
}

/** Test hook: clear memory (not IndexedDB) and re-seed builtins. */
export function resetIconCacheMemoryForTests(): void {
  memory.clear()
  inflight.clear()
  reseedForTests?.()
}

export function isValidIconIdFormat(id: string): boolean {
  return ICON_ID_RE.test(id.trim())
}

export function normalizeIconId(id: string): string {
  const t = id.trim()
  if (!ICON_ID_RE.test(t)) {
    throw new Error(
      `非法图标 id（仅小写字母、数字、连字符）：${t.slice(0, 48)}`,
    )
  }
  return t
}

function assertSafeIconMarkup(paths: string): void {
  if (!paths || typeof paths !== 'string') {
    throw new Error('图标数据为空')
  }
  if (paths.length > MAX_PATHS_CHARS) {
    throw new Error('图标数据过大，已拒绝')
  }
  if (/<script|javascript:|on[a-z]+\s*=/i.test(paths)) {
    throw new Error('图标数据不安全，已拒绝')
  }
}

/** Sync lookup (seed + in-memory local Lucide cache). */
export function getCachedIconPaths(id: string): string | undefined {
  const t = id.trim()
  if (!t) return undefined
  return memory.get(t)
}

export function hasCachedIconId(id: string): boolean {
  return getCachedIconPaths(id) !== undefined
}

async function readFromIdb(id: string): Promise<string | undefined> {
  try {
    // Dynamic import: keeps Node unit tests from loading full db.ts graph.
    const { getCachedIconRow } = await import('../db.ts')
    const row = await getCachedIconRow(id)
    if (!row?.paths) return undefined
    assertSafeIconMarkup(row.paths)
    memory.set(id, row.paths)
    return row.paths
  } catch {
    return undefined
  }
}

async function writeCache(id: string, paths: string): Promise<void> {
  assertSafeIconMarkup(paths)
  memory.set(id, paths)
  try {
    const { putCachedIconRow } = await import('../db.ts')
    await putCachedIconRow({ id, paths, updatedAt: Date.now() })
  } catch {
    /* memory-only (tests / private mode) */
  }
}

async function loadLocalLucideBody(id: string): Promise<string> {
  const { loadLucideBody, resolveLucideId } = await import('./lucideLocal.ts')
  const canonical = resolveLucideId(id)
  const body = await loadLucideBody(canonical)
  if (typeof body === 'string' && body.trim()) return body
  throw new Error(`无此图标 id：${id}。请先 search_icons。`)
}

/**
 * Ensure icon SVG paths are in memory (and IDB). Seeds and local Lucide
 * never hit the network. Throws on invalid id or unknown Lucide id.
 */
export async function ensureIconPaths(id: string): Promise<string> {
  const nid = normalizeIconId(id)
  const mem = memory.get(nid)
  if (mem) return mem

  const pending = inflight.get(nid)
  if (pending) return pending

  const work = (async () => {
    const fromDb = await readFromIdb(nid)
    if (fromDb) return fromDb
    const { resolveLucideId } = await import('./lucideLocal.ts')
    const canonical = resolveLucideId(nid)
    if (canonical !== nid) {
      const canonMem = memory.get(canonical)
      if (canonMem) {
        memory.set(nid, canonMem)
        return canonMem
      }
      const fromCanonDb = await readFromIdb(canonical)
      if (fromCanonDb) {
        memory.set(nid, fromCanonDb)
        return fromCanonDb
      }
    }
    const body = await loadLocalLucideBody(nid)
    assertSafeIconMarkup(body)
    await writeCache(canonical, body)
    if (canonical !== nid) memory.set(nid, body)
    return body
  })()

  inflight.set(nid, work)
  try {
    return await work
  } finally {
    inflight.delete(nid)
  }
}

export interface IconSearchHit {
  id: string
  /** Qualified name, e.g. lucide:alarm-clock */
  qualified: string
}

/** Search the bundled Lucide catalog. No network. */
export async function searchIconifyIcons(
  query: string,
  limit = SEARCH_LIMIT,
): Promise<IconSearchHit[]> {
  const q = query.trim()
  if (!q) {
    throw new Error('search_icons 需要非空 query')
  }
  const { searchLucideLocal } = await import('./lucideLocal.ts')
  return searchLucideLocal(q, limit)
}

export function formatIconSearchResults(hits: IconSearchHit[], query: string): string {
  if (hits.length === 0) {
    return `未找到与「${query}」匹配的 ${ICONIFY_PREFIX} 图标。换个关键词再 search_icons，或 list_icons 看内置种子。`
  }
  const lines = hits.map((h) => `- ${h.id}`)
  return [
    `搜索「${query}」共 ${hits.length} 条（集合 ${ICONIFY_PREFIX}）。把 id 写进 update_create_plan.icon。`,
    ...lines,
  ].join('\n')
}
