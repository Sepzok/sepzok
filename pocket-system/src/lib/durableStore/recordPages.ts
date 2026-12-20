import { joinRel } from './paths.ts'
import { readJson, writeJsonAtomic, type Vfs } from './vfs.ts'
import type { StoreRecord } from './appObjectStore.ts'

// One ordered index per collection. Page reads resolve only the selected row bodies.
// The logical backup contains ordinary collections, never these physical paths.
export type Entry = { id: string; table: string; createdAt: number }
export type PageIndex = { layout: 'records-v2'; entries: Entry[] }
export function invalidData(): never {
  throw Object.assign(new Error('记录或附件不完整'), { code: 'store_corrupt' })
}
function rowPath(appId: string, collection: string, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) invalidData()
  return joinRel('apps', appId, 'db', 'pages', collection, id)
}
export function entriesOf(value: unknown) {
  const page = value as PageIndex
  if (page?.layout !== 'records-v2' || !Array.isArray(page.entries)) invalidData()
  const seen = new Set<string>()
  for (const item of page.entries) {
    if (!item?.id || seen.has(item.id) || !Number.isFinite(item.createdAt)) invalidData()
    seen.add(item.id)
  }
  return page.entries
}
export function pages(vfs: Vfs, appId: string, collection: 'records' | 'sz_tables') {
  const path = joinRel('apps', appId, 'db', 'collections', collection + '.json')
  function entry(row: StoreRecord): Entry {
    return {
      id: row.id, table: collection === 'records' ? 'records' : String(row.table),
      createdAt: typeof row.createdAt === 'number' ? row.createdAt : 0,
    }
  }
  async function read(item: Entry) {
    const row = await readJson<StoreRecord>(vfs, rowPath(appId, collection, item.id))
    if (!row || row.id !== item.id || entry(row).table !== item.table || entry(row).createdAt !== item.createdAt) invalidData()
    return row
  }
  function put(row: StoreRecord) {
    return writeJsonAtomic(vfs, rowPath(appId, collection, row.id), row)
  }
  function save(entries: Entry[]) {
    // Stable sort retains insertion order for ties, newest insertion first.
    entries.sort((a, b) => b.createdAt - a.createdAt)
    return writeJsonAtomic(vfs, path, { layout: 'records-v2', entries })
  }
  async function rebuild(rows: StoreRecord[]) {
    for (const row of rows) await put({ ...row, __revision: row.__revision ?? crypto.randomUUID() })
    await save(rows.map(entry))
  }
  async function load() {
    if (!(await vfs.exists(path))) return []
    const raw = await readJson<unknown>(vfs, path)
    if (Array.isArray(raw)) {
      // A prior single-file collection is converted only on an explicit migration.
      if (raw.length) invalidData()
      return []
    }
    return entriesOf(raw)
  }
  return { entry, read, put, save, load, rebuild,
    erase: (id: string) => vfs.delete(rowPath(appId, collection, id)) }
}
