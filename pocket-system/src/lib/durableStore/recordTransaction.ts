import { base64ToBytes, sha256Hex, sha256HexText } from '../bytes.ts'
import { conflict } from '../../../packages/record-contract/index.js'
import { storeError, type DbSchema } from './appObjectStore.ts'
import { readText, type Vfs } from './vfs.ts'
import { joinRel } from './paths.ts'

type Ref = { file: string; hash: string }
type Index = Record<string, Ref>
export type Head = {
  initializing?: string
  restoreId?: string
  retired?: string[]
  cleanup?: string[]
  schemaVersion: number
  layoutVersion?: 1
  revision?: string
  index?: Ref
  schema?: DbSchema
}
const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const gen = () => crypto.randomUUID()
function corrupt(): never {
  throw storeError('store_corrupt', '应用记录不完整，请从备份恢复')
}
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )
}
function additive(before: DbSchema, after: DbSchema) {
  for (const [name, col] of Object.entries(before.collections)) {
    const next = after.collections[name]
    if (!next || !!next.allowClientId !== !!col.allowClientId) return false
    for (const [k, v] of Object.entries(col.fields))
      if (canonical(next.fields[k]) !== canonical(v)) return false
    for (const [k, v] of Object.entries(next.fields))
      if (!(k in col.fields) && v.required) return false
  }
  return true
}

/** A consistent read view. Changes become visible only after an atomic head replacement. */
export async function recordTransaction<T>(
  disk: Vfs,
  id: string,
  schema: DbSchema | null,
  action: (view: Vfs, additive?: boolean) => Promise<T>,
  mode: 'access' | 'migrate' | 'restore' | 'backup' = 'access',
  request?: {
    key: string
    body: unknown
    reload?: (view: Vfs, id: string) => Promise<unknown>
  },
  options?: {
    preview?: boolean
    scripts?: number[]
    readOnly?: boolean
    attempt?: number
    hasOutput?: () => boolean
    expected?: string | null
    restoreId?: string
  },
): Promise<T> {
  const base = joinRel('apps', id) + '/'
  const meta = base + 'db/meta.json'
  const objects = base + 'db/objects/'
  const raw = await readText(disk, meta)
  if (options?.expected !== undefined && raw !== options.expected) throw conflict()
  if (
    raw === null &&
    (await disk.exists(base + 'db/objects')) &&
    (await disk.list(base + 'db/objects')).length
  ) {
    if ((await readText(disk, meta)) !== null) throw conflict()
    corrupt()
  }
  let head: Head
  try {
    head = raw === null ? { schemaVersion: 1 } : JSON.parse(raw)
  } catch {
    corrupt()
  }
  if (
    !head ||
    !Number.isSafeInteger(head.schemaVersion) ||
    head.schemaVersion < 1 ||
    (head.layoutVersion !== undefined &&
      (head.layoutVersion !== 1 || !head.index || !head.revision))
  )
    corrupt()
  // A restore may have staged objects before the first commit failed.
  // Its placeholder carries no data or schema belonging to the installed app.
  const empty = raw === null || (!!head.initializing && !head.layoutVersion && !head.index)
  const same = schema && head.schema && canonical(head.schema) === canonical(schema)
  if (mode === 'migrate' && same && head.schemaVersion === schema.version)
    return { changed: false, from: schema.version, to: schema.version } as T
  if (mode === 'access' && head.schema && !same)
    throw storeError('store_schema_mismatch', '数据格式已更改，请重新打开应用')
  if (
    mode === 'backup' &&
    schema &&
    !empty &&
    (schema.version !== head.schemaVersion || (head.schema && !same))
  )
    throw storeError('store_schema_mismatch', '请先完成应用升级再备份')
  const staged: string[] = []
  let commitStarted = false
  try {
    async function load(ref: Ref) {
      if (!ref || !/^[0-9a-f-]{36}$/.test(ref.file)) corrupt()
      const bytes = await disk.readBytes(objects + ref.file)
      if (!bytes || (await sha256Hex(bytes)) !== ref.hash) corrupt()
      return bytes
    }
    const index: Index = Object.create(null)
    const slices = new Map<string, { slice: Blob; hash: string }>()
    // Decoded attachments must not accumulate alongside the base64 backup.
    const legacy = new Set<string>()
    const pending = new Map<string, Uint8Array | string>()
    const materialize = (part: Uint8Array | string) =>
      typeof part === 'string' ? base64ToBytes(part) : part
    if (head.index) {
      const entries = JSON.parse(new TextDecoder().decode(await load(head.index)))
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) corrupt()
      Object.assign(index, entries)
    } else if (mode !== 'restore') {
      for (const dir of ['db/collections', 'blobs']) {
        if (!(await disk.exists(base + dir))) continue
        for (const name of await disk.list(base + dir)) {
          if (!/^[a-zA-Z0-9_-]+(?:\.meta)?(?:\.json)?$/.test(name)) corrupt()
          const key = dir + '/' + name
          if (mode === 'backup') {
            if (!raw) corrupt()
            legacy.add(key)
            continue
          }
          const value = await disk.readBytes(base + key)
          if (!value || !raw) corrupt()
          pending.set(key, value)
        }
      }
    }
    const previous = [head.index, ...Object.values(index)].filter((ref): ref is Ref => !!ref)
    const keyOf = (path: string) => {
      if (!path.startsWith(base)) throw Error('invalid record path')
      return path.slice(base.length)
    }
    const names = () => new Set([...Object.keys(index), ...pending.keys(), ...slices.keys(), ...legacy])
    let version = empty && schema ? schema.version : head.schemaVersion
    let changed = false
    const discard = (key: string) => {
      slices.delete(key)
      pending.delete(key)
      delete index[key]
      changed = true
    }
    const view: Vfs = {
      writeBackupPart(path, base64) {
        pending.set(keyOf(path), base64)
        changed = true
      },
      writeSlice(path, slice, hash) {
        slices.set(keyOf(path), { slice, hash })
        changed = true
      },
      async readBytes(path) {
        if (path === meta) return encode({ schemaVersion: version })
        const key = keyOf(path)
        const part = slices.get(key)
        if (part) return new Uint8Array(await part.slice.arrayBuffer())
        const value = pending.get(key)
        if (value !== undefined) return materialize(value)
        if (legacy.has(key)) return disk.readBytes(base + key)
        return index[key] ? load(index[key]!) : null
      },
      async writeBytes(path, data) {
        pending.set(keyOf(path), data)
        changed = true
      },
      async rename(from, to) {
        const key = keyOf(from)
        const data = pending.get(key)
        if (!data) corrupt()
        if (to === meta) version = JSON.parse(new TextDecoder().decode(materialize(data))).schemaVersion
        else pending.set(keyOf(to), data)
        discard(key)
      },
      async list(path) {
        const prefix = keyOf(path) + '/'
        return [...names()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length))
      },
      async exists(path) {
        const k = keyOf(path)
        return path === meta || names().has(k) || [...names()].some((p) => p.startsWith(k + '/'))
      },
      async delete(path) {
        discard(keyOf(path))
      },
      async mkdir() {},
      async rmrf() {
        throw Error('record transaction cannot remove directories')
      },
    }
    // Group immutable operation markers by hash prefix. Keep long-delayed
    // retries idempotent without an index entry or a copy of each row per write.
    const token = request ? await sha256HexText(request.key) : ''
    const bucket = base + 'db/dedupe/' + token.slice(0, 2)
    const digest = request ? await sha256HexText(canonical(request.body)) : null
    const markers = request ? JSON.parse((await readText(view, bucket)) ?? '{}') : null
    if (request) {
      const prior = markers[token] ?? JSON.parse((await readText(view, base + 'db/receipts/' + token)) ?? 'null')
      if (prior) {
        if (prior.digest !== digest) throw conflict()
        if (!request.reload) return prior.result
        const target = prior.id ?? prior.result?.id ?? prior.result?.record?.id
        if (typeof target !== 'string') throw conflict()
        const current = await request.reload(view, target)
        const expectedHash = prior.hash ?? await sha256HexText(canonical(prior.result))
        if (!current || await sha256HexText(canonical(current)) !== expectedHash) throw conflict()
        return current as T
      }
    }
    if (mode === 'restore') for (const key of names()) discard(key)
    const compatible = !!(
      schema &&
      head.schema &&
      schema.version > head.schemaVersion &&
      additive(head.schema, schema)
    )
    if (mode === 'migrate' && schema && head.schema && !same) {
      if (schema.version === head.schemaVersion)
        throw storeError('store_schema_mismatch', '结构变化需要更新版本')
      if (
        compatible &&
        !(schema.collections.sz_parts && !head.schema.collections.sz_parts) &&
        !options?.scripts?.some((n) => n > head.schemaVersion && n <= schema.version)
      )
        version = schema.version
    }
    const result = await action(view, compatible)
    if (options?.hasOutput?.() && (await readText(disk, meta)) !== raw) throw conflict()
    if (options?.preview) return result
    if (!changed && mode !== 'migrate') return result
    if (mode === 'migrate' && !changed && same) return result
    if (!disk.commitHead) throw storeError('store_unavailable', '当前环境无法保存记录')
    if (request) {
      const saved = result as { id?: string; record?: { id: string } }
      markers[token] = request.reload
        ? { digest, id: saved.id ?? saved.record?.id, hash: await sha256HexText(canonical(result)) }
        : { digest, result }
      pending.set(keyOf(bucket), encode(markers))
    }
    let expected = raw
    if (raw === null) {
      // Establish a valid empty baseline before staging the very first object.
      const initial = JSON.stringify({ schemaVersion: version, initializing: options?.restoreId })
      const first = base + 'db/' + gen() + '.tmp'
      await disk.mkdir(base + 'db')
      staged.push(first)
      await disk.writeBytes(first, new TextEncoder().encode(initial))
      if (!(await disk.commitHead(first, meta, null))) throw conflict()
      expected = initial
    }
    await disk.mkdir(base + 'db/objects')
    async function stage(bytes: Uint8Array) {
      const ref = { file: gen(), hash: await sha256Hex(bytes) }
      staged.push(objects + ref.file)
      await disk.writeBytes(objects + ref.file, bytes)
      await load(ref)
      return ref
    }
    for (const [key, part] of slices) {
      const ref = await stage(new Uint8Array(await part.slice.arrayBuffer()))
      if (ref.hash !== part.hash) corrupt()
      index[key] = ref
    }
    for (const [key, value] of pending) index[key] = await stage(materialize(value))
    const next: Head = {
      restoreId: options?.restoreId ?? head.restoreId,
      layoutVersion: 1,
      revision: gen(),
      schemaVersion: version,
      index: await stage(encode(index)),
    }
    const retained = new Set(Object.values(index).map((r) => r.file))
    next.retired = previous.filter((r) => !retained.has(r.file)).map((r) => r.file)
    // Journal eligible objects in the same CAS that makes them reclaimable.
    // Never scan the directory: another writer may still be staging its files.
    const protectedFiles = new Set([...retained, next.index!.file, ...previous.map(r => r.file)])
    const eligible = (name: string) =>
      typeof name === 'string' && /^[a-f0-9-]{36}$/.test(name) && !protectedFiles.has(name)
    const cleanup = new Set((head.retired ?? []).filter(eligible))
    for (const name of head.cleanup ?? []) {
      if (!eligible(name)) continue
      try {
        if (await disk.exists(objects + name)) cleanup.add(name)
      } catch {
        // A transient lookup error must not lose the pending deletion.
        cleanup.add(name)
      }
    }
    if (cleanup.size) next.cleanup = [...cleanup]
    if (schema && schema.version === version) next.schema = schema
    const file = base + 'db/' + next.revision + '.tmp'
    staged.push(file)
    await disk.writeBytes(file, encode(next))
    // A thrown commit may already be visible. Only collect known uncommitted objects.
    commitStarted = true
    if (!(await disk.commitHead(file, meta, expected))) {
      commitStarted = false
      throw conflict()
    }
    // The previous generation remains available to in-flight readers.
    for (const name of cleanup) {
      try {
        await disk.delete(objects + name)
      } catch {
        console.warn('record object cleanup deferred')
      }
    }
    return result
  } catch (err) {
    if (!commitStarted) {
      for (const path of staged) {
        try { await disk.delete(path) } catch { console.warn('record staging cleanup deferred') }
      }
    }
    // Replaying a callback after a ZIP entry was emitted would corrupt the archive.
    if (options?.hasOutput?.()) throw err
    const attempt = options?.attempt ?? 0
    if ((mode === 'backup' || options?.readOnly) && (await readText(disk, meta)) !== raw) {
      if (attempt >= 2) throw conflict()
      return recordTransaction(disk, id, schema, action, mode, request, {
        ...options,
        attempt: attempt + 1,
      })
    }
    throw err
  }
}
