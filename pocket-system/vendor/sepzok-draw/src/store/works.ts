import { nextId } from '../doc/id.ts'
import { emptyDoc, parseDrawDoc } from '../doc/ops.ts'
import { DEFAULT_DOC_SIZE, type DrawDoc, type DrawKind } from '../doc/types.ts'

export const WORKS_INDEX_KEY = 'sepzok-draw.works.v1'
const WORKS_INDEX_LEFTOVERS = [] as const

export type DrawWorkMeta = {
  id: string
  name: string
  updatedAt: number
  kind: DrawKind
  width: number
  height: number
  thumb?: string
}

export type DrawWorksIndex = {
  version: 1
  activeId: string | null
  items: DrawWorkMeta[]
}

export function workDocKey(id: string): string {
  return `sepzok-draw.work.${id}`
}

function workDocKeyLeftovers(_id: string): string[] {
  return []
}

function emptyIndex(): DrawWorksIndex {
  return { version: 1, activeId: null, items: [] }
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* private mode */
  }
}

function readIndexRaw(): unknown {
  const next = readJson(WORKS_INDEX_KEY)
  if (next) return next
  for (const key of WORKS_INDEX_LEFTOVERS) {
    const old = readJson(key)
    if (old) return old
  }
  return null
}

function readWorkDocRaw(id: string): unknown {
  const next = readJson(workDocKey(id))
  if (next) return next
  for (const key of workDocKeyLeftovers(id)) {
    const old = readJson(key)
    if (old) return old
  }
  return null
}

export function loadWorksIndex(): DrawWorksIndex {
  const parsed = readIndexRaw()
  if (!parsed || typeof parsed !== 'object') return emptyIndex()
  const row = parsed as DrawWorksIndex
  if (row.version !== 1 || !Array.isArray(row.items)) return emptyIndex()
  return {
    version: 1,
    activeId: typeof row.activeId === 'string' ? row.activeId : null,
    items: row.items.filter((item): item is DrawWorkMeta => Boolean(item && typeof item.id === 'string')),
  }
}

export function saveWorksIndex(index: DrawWorksIndex): void {
  writeJson(WORKS_INDEX_KEY, index)
}

export function readWorkDoc(id: string): DrawDoc | null {
  const parsed = readWorkDocRaw(id)
  if (!parsed || typeof parsed !== 'object') return null
  try {
    return parseDrawDoc(parsed)
  } catch {
    return null
  }
}

export function writeWorkDoc(id: string, doc: DrawDoc): void {
  writeJson(workDocKey(id), doc)
}

export function kindLabel(kind: DrawKind): string {
  if (kind === 'icon') return '图标'
  if (kind === 'sheet') return '图集'
  if (kind === 'actor-parts') return '分层'
  return '精灵'
}

export function upsertWork(index: DrawWorksIndex, doc: DrawDoc, id: string, thumb?: string): DrawWorksIndex {
  const meta: DrawWorkMeta = {
    id,
    name: doc.name || '未命名画稿',
    updatedAt: Date.now(),
    kind: doc.kind,
    width: doc.width,
    height: doc.height,
    thumb: thumb ?? index.items.find((item) => item.id === id)?.thumb,
  }
  writeWorkDoc(id, doc)
  const next = { version: 1 as const, activeId: id, items: [meta, ...index.items.filter((item) => item.id !== id)] }
  saveWorksIndex(next)
  return next
}

export function createWork(kind: DrawKind = 'sprite'): { id: string; doc: DrawDoc; index: DrawWorksIndex } {
  const id = nextId('w')
  const doc = emptyDoc({ name: '未命名画稿', kind, width: DEFAULT_DOC_SIZE, height: DEFAULT_DOC_SIZE })
  return { id, doc, index: upsertWork(loadWorksIndex(), doc, id) }
}

export function deleteWork(id: string): DrawWorksIndex {
  try {
    localStorage.removeItem(workDocKey(id))
    for (const key of workDocKeyLeftovers(id)) localStorage.removeItem(key)
  } catch {
    /* private mode */
  }
  const index = loadWorksIndex()
  const items = index.items.filter((item) => item.id !== id)
  const next = { version: 1 as const, activeId: index.activeId === id ? items[0]?.id ?? null : index.activeId, items }
  saveWorksIndex(next)
  return next
}

export function duplicateWork(id: string): { id: string; doc: DrawDoc; index: DrawWorksIndex } | null {
  const doc = readWorkDoc(id)
  if (!doc) return null
  const copy = parseDrawDoc({ ...doc, name: `${doc.name || '未命名'} 副本` })
  const nextIdValue = nextId('w')
  return { id: nextIdValue, doc: copy, index: upsertWork(loadWorksIndex(), copy, nextIdValue) }
}

export function importHostDoc(doc: DrawDoc): { id: string; doc: DrawDoc; index: DrawWorksIndex } {
  const id = nextId('w')
  return { id, doc, index: upsertWork(loadWorksIndex(), doc, id) }
}
