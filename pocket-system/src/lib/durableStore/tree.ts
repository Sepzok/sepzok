import type { ChatMessage, PocketApp } from '../../types.ts'
import type {
  AppVersionIndex,
  AppVersionRecord,
  AppVersionStore,
} from '../appVersions.ts'
import { emptyVersionIndex, sanitizeVersionId } from '../appVersions.ts'
import { shouldPreserveDiskFiles } from '../studio/emptyStarter.ts'
import { isPreviewStorageAppId } from '../studio/previewStorageId.ts'
import { hasUsableCreatePlan } from '../studio/createPlan.ts'
import {
  hydrateCreatePlanFromFiles,
  syncPlanDocumentsToFiles,
} from '../studio/planSync.ts'
import type { AppAccessGrant } from '../appAccess/types.ts'
import type { HarnessChatSession, HarnessRule } from '../harness/types.ts'
import type { PocketScene } from '../scene/types.ts'
import type { UserSkinRecord } from '../../types.ts'
import { appNameKey, claimsAppName, uniqueAppName } from '../appNames.ts'
import { assertSafeRelPath, joinRel } from './paths.ts'
import {
  DURABLE_SCHEMA_VERSION,
  joinApp,
  splitApp,
  toIndexEntry,
  type AppIndexFile,
  type DurableAlert,
  type DurableBatchId,
  type DurableManifest,
  type DurableNotifySnapshot,
  type DurableReminder,
  type ExtrasSnapshot,
  type LibraryChrome,
  type PocketAppMeta,
} from './types.ts'
import {
  ensureDir,
  readJson,
  readText,
  writeBytesAtomic,
  writeJsonAtomic,
  writeText,
  type Vfs,
} from './vfs.ts'
import {
  RESTORE_POINT_PEEL_BATCH,
  toListAppRow,
  yieldListPeel,
} from '../appListRow.ts'

/** Parallel per-id meta reads when batch listAppMetas is unavailable. */
const LIST_APPS_READ_CONCURRENCY = 8

async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  if (!items.length) return []
  const out = new Array<R>(items.length)
  let next = 0
  const workers = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    async () => {
      while (true) {
        const i = next++
        if (i >= items.length) return
        out[i] = await fn(items[i]!, i)
      }
    },
  )
  await Promise.all(workers)
  return out
}
import {
  conversationFromChatText,
  conversationFromMessages,
} from '../library/conversationMeta.ts'
import {
  decodeChatBytes,
  persistableChatMessage,
  writeChatJsonl,
} from './persistChat.ts'

function fileKeyToRel(appId: string, key: string): string {
  return joinRel('apps', appId, 'files', assertSafeRelPath(key))
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(out).set(bytes)
  return out
}

export class DurableTree {
  readonly vfs: Vfs
  private index: AppIndexFile | null = null
  private appCache = new Map<string, PocketApp>()
  /** One storage.json read-modify-write at a time per app. */
  private storageChain = new Map<string, Promise<void>>()
  /** One object-store (db/) mutation chain per app. */
  private dbChain = new Map<string, Promise<void>>()
  /**
   * One putApp body at a time per app. Overlapping meta writes used to read
   * the starter tree, then delete app files a peer write had just landed.
   */
  private appPutChain = new Map<string, Promise<void>>()
  /** Serializes writes that claim an app name (see putAppBody). */
  private nameClaimChain: Promise<void> = Promise.resolve()

  constructor(vfs: Vfs) {
    this.vfs = vfs
  }

  async readManifest(): Promise<DurableManifest | null> {
    return readJson<DurableManifest>(this.vfs, 'manifest.json')
  }

  async writeManifest(next: DurableManifest): Promise<void> {
    await writeJsonAtomic(this.vfs, 'manifest.json', next)
  }

  async markBatch(
    id: DurableBatchId,
    state: DurableManifest['batches'][DurableBatchId],
  ): Promise<void> {
    const prev = (await this.readManifest()) || {
      schemaVersion: DURABLE_SCHEMA_VERSION,
      batches: {},
    }
    prev.schemaVersion = DURABLE_SCHEMA_VERSION
    prev.batches = { ...prev.batches, [id]: state }
    await this.writeManifest(prev)
  }

  batchOk(manifest: DurableManifest | null, id: DurableBatchId): boolean {
    return manifest?.batches?.[id]?.ok === true
  }

  private async loadIndex(): Promise<AppIndexFile> {
    const hit = await readJson<AppIndexFile>(this.vfs, 'index.json')
    const fromFile = hit && Array.isArray(hit.apps) ? hit : { apps: [] }
    const merged = await this.mergeIndexFromDisk(fromFile)
    this.index = merged
    if (merged.apps.length > fromFile.apps.length) {
      await this.saveIndex()
    }
    return this.index
  }

  /**
   * Index.json is rewritten on every putApp. A dest-missing window used to
   * persist `{ apps: [just the app being saved] }`. Folders on disk still
   * have meta.json — put those rows back. Do not drop index entries when a
   * meta read fails (that file is also replaced atomically).
   */
  private async mergeIndexFromDisk(idx: AppIndexFile): Promise<AppIndexFile> {
    const names = await this.vfs.list('apps').catch(() => [])
    if (!names.length) return idx
    const byId = new Map(idx.apps.map((row) => [row.id, row]))
    let added = false
    for (const name of names) {
      if (!name || name.includes('::') || byId.has(name)) continue
      const meta = await readJson<PocketApp>(
        this.vfs,
        joinRel('apps', name, 'meta.json'),
      )
      if (!meta || typeof meta.id !== 'string' || meta.id !== name) continue
      if (typeof meta.name !== 'string' || typeof meta.updatedAt !== 'number') {
        continue
      }
      byId.set(name, toIndexEntry(meta))
      added = true
    }
    if (!added) return idx
    const apps = [...byId.values()]
    apps.sort((a, b) => b.updatedAt - a.updatedAt)
    return { apps }
  }

  private async saveIndex(): Promise<void> {
    const idx = this.index ?? { apps: [] }
    idx.apps.sort((a, b) => b.updatedAt - a.updatedAt)
    this.index = idx
    await writeJsonAtomic(this.vfs, 'index.json', idx)
  }

  async listAppIds(): Promise<string[]> {
    const idx = await this.loadIndex()
    return idx.apps.map((a) => a.id)
  }

  async listApps(): Promise<PocketApp[]> {
    const ids = await this.listAppIds()
    if (!ids.length) return []

    const fromBatch = new Map<string, PocketApp>()
    let batchFailed: unknown
    if (typeof this.vfs.listAppMetas === 'function') {
      try {
        const metas = await this.vfs.listAppMetas('apps')
        for (const raw of metas) {
          const row = this.finalizeListMeta(raw)
          if (row) fromBatch.set(row.id, row)
        }
      } catch (err) {
        batchFailed = err
      }
    }

    const missing = ids.filter((id) => !fromBatch.has(id))
    if (batchFailed && missing.length) {
      console.warn(
        '[durableStore] listAppMetas failed; falling back to per-id reads',
        batchFailed,
      )
    }
    const fetched = missing.length
      ? await mapPool(missing, LIST_APPS_READ_CONCURRENCY, (id) =>
          this.readListMeta(id),
        )
      : []
    const byId = new Map(fromBatch)
    for (let i = 0; i < missing.length; i += 1) {
      const row = fetched[i]
      if (row) byId.set(missing[i]!, row)
    }

    const out: PocketApp[] = []
    for (const id of ids) {
      const row = byId.get(id)
      if (row) {
        const cached = this.appCache.get(id)
        if (cached) {
          this.appCache.set(id, {
            ...cached,
            ...row,
            files: cached.files,
            messages: cached.messages,
          })
        }
        out.push(row)
        continue
      }
      const cached = this.appCache.get(id)
      if (cached) out.push(toListAppRow(cached))
    }
    return out
  }

  async hasAppMeta(id: string): Promise<boolean> {
    return this.vfs.exists(joinRel('apps', id, 'meta.json'))
  }

  private async readListMeta(id: string): Promise<PocketApp | undefined> {
    const meta = await readJson<PocketApp>(
      this.vfs,
      joinRel('apps', id, 'meta.json'),
    )
    if (!meta || typeof meta.id !== 'string') return undefined
    const { files: _f, messages: _m, restorePoint: _legacy, ...rest } = meta
    return this.finalizeListMeta({ ...rest, id: meta.id })
  }

  /** List path is read-only: conversation must already live on meta (see backfillConversationMeta). */
  private finalizeListMeta(
    raw: Record<string, unknown>,
  ): PocketApp | undefined {
    const id = typeof raw.id === 'string' ? raw.id : ''
    if (!id) return undefined
    const {
      files: _f,
      messages: _m,
      restorePoint: _legacy,
      ...rest
    } = raw
    const base = { ...rest, id } as unknown as PocketApp
    return toListAppRow({
      ...base,
      conversation: base.conversation,
      files: {},
      messages: [],
    })
  }

  /**
   * One-time upgrade: write conversation onto meta.json from chat.jsonl when missing.
   * ListApps must not do this work on every catalog reload.
   */
  async backfillConversationMeta(opts?: { batch?: number }): Promise<{
    filled: number
  }> {
    const batch = opts?.batch ?? RESTORE_POINT_PEEL_BATCH
    const ids = await this.listAppIds()
    let filled = 0
    let sinceYield = 0
    for (const id of ids) {
      if (filled >= batch) break
      const meta = await readJson<PocketApp>(
        this.vfs,
        joinRel('apps', id, 'meta.json'),
      )
      if (!meta || meta.conversation) continue
      const chatText = await readText(
        this.vfs,
        joinRel('apps', id, 'chat.jsonl'),
      )
      const conversation = conversationFromChatText(chatText)
      if (!conversation) continue
      const { files: _f, messages: _m, restorePoint: _legacy, ...rest } = meta
      await writeJsonAtomic(this.vfs, joinRel('apps', id, 'meta.json'), {
        ...rest,
        id: meta.id,
        conversation,
      })
      filled += 1
      sinceYield += 1
      if (sinceYield >= 4) {
        sinceYield = 0
        await yieldListPeel()
      }
    }
    return { filled }
  }

  async peelLegacyRestorePoints(opts?: { batch?: number }): Promise<{
    peeled: number
  }> {
    const batch = opts?.batch ?? RESTORE_POINT_PEEL_BATCH
    const ids = await this.listAppIds()
    let peeled = 0
    let sinceYield = 0
    for (const id of ids) {
      const meta = await readJson<PocketApp>(
        this.vfs,
        joinRel('apps', id, 'meta.json'),
      )
      if (!meta?.restorePoint) continue
      const point = meta.restorePoint
      const { files: _f, messages: _m, restorePoint: _p, ...rest } = meta
      await writeJsonAtomic(
        this.vfs,
        joinRel('apps', id, 'restore-point.json'),
        point,
      )
      await writeJsonAtomic(this.vfs, joinRel('apps', id, 'meta.json'), {
        ...rest,
        restorePointAt: point.createdAt,
      })
      const cached = this.appCache.get(id)
      if (cached) {
        const { restorePoint: _cachedPoint, ...listed } = cached
        this.appCache.set(id, {
          ...listed,
          restorePointAt: point.createdAt,
        })
      }
      peeled += 1
      sinceYield += 1
      if (sinceYield >= batch) {
        sinceYield = 0
        await yieldListPeel()
      }
    }
    return { peeled }
  }

  async getApp(
    id: string,
    opts?: { restorePoint?: boolean },
  ): Promise<PocketApp | undefined> {
    const includePoint = opts?.restorePoint === true
    const meta = await readJson<PocketApp>(
      this.vfs,
      joinRel('apps', id, 'meta.json'),
    )
    if (!meta || typeof meta.id !== 'string') return undefined
    // File bodies: disk is the source of truth on every full get.
    // Cache may hold a peeled subset after releaseCachedFileBodies; never
    // return that as if it were the whole app. List/catalog paths must not
    // call getApp for every id (see durable-app-files-disk-truth rule).
    const files = await this.readAppFiles(id)
    const messages = await this.readChat(id)
    const { files: _f, messages: _m, restorePoint: legacyPoint, ...rest } = meta
    const app = this.withHydratedCreatePlan(joinApp(rest, files, messages))
    this.appCache.set(id, app)
    const healed = await this.healCachedChat(app)
    if (!includePoint) return healed
    const sidecar = await this.readRestorePointFile(id)
    const point = sidecar || legacyPoint
    if (legacyPoint && point) {
      if (!sidecar) {
        await writeJsonAtomic(
          this.vfs,
          joinRel('apps', id, 'restore-point.json'),
          point,
        )
      }
      await writeJsonAtomic(this.vfs, joinRel('apps', id, 'meta.json'), {
        ...rest,
        restorePointAt: point.createdAt,
      })
    }
    if (!point) return healed
    return { ...healed, restorePoint: point, restorePointAt: point.createdAt }
  }

  /** Prefer plans/*.md checklist when meta only kept name/icon (Android race). */
  private withHydratedCreatePlan(app: PocketApp): PocketApp {
    if (hasUsableCreatePlan(app.createPlan)) return app
    const fromFiles = hydrateCreatePlanFromFiles(app.files, app.createPlan)
    if (!fromFiles || fromFiles === app.createPlan) return app
    if (!hasUsableCreatePlan(fromFiles) && app.createPlan) return app
    return { ...app, createPlan: fromFiles }
  }

  private async readRestorePointFile(
    appId: string,
  ): Promise<PocketApp['restorePoint'] | undefined> {
    const raw = await readJson<PocketApp['restorePoint']>(
      this.vfs,
      joinRel('apps', appId, 'restore-point.json'),
    )
    if (!raw || typeof raw !== 'object') return undefined
    if (!raw.files || typeof raw.files !== 'object') return undefined
    if (!raw.appStorage || typeof raw.appStorage !== 'object') return undefined
    if (typeof raw.createdAt !== 'number' || typeof raw.entry !== 'string') {
      return undefined
    }
    return raw
  }

  private async collectFiles(
    absDir: string,
    relPrefix: string,
    out: Record<string, string>,
    names: string[],
  ): Promise<void> {
    for (const name of names) {
      const abs = joinRel(absDir, name)
      const rel = relPrefix ? `${relPrefix}/${name}` : name
      const text = await readText(this.vfs, abs)
      if (text != null) {
        out[rel] = text
        continue
      }
      const kids = await this.vfs.list(abs).catch(() => [])
      if (kids.length) await this.collectFiles(abs, rel, out, kids)
    }
  }

  /**
   * Persist an app. A name another visible app already holds is replaced by
   * the next free numbered name (see `appNames.ts`); the returned app carries
   * the name that was stored, so callers must use it instead of their input.
   */
  async putApp(app: PocketApp): Promise<PocketApp> {
    const prev = this.appPutChain.get(app.id) ?? Promise.resolve()
    const run = prev.then(
      () => this.putAppBody(app),
      () => this.putAppBody(app),
    )
    this.appPutChain.set(
      app.id,
      run.then(
        () => undefined,
        () => undefined,
      ),
    )
    return run
  }

  /** Free name for `desired`, ignoring the row `selfId` (CLI / pre-build use). */
  async resolveUniqueAppName(desired: string, selfId?: string): Promise<string> {
    const idx = await this.loadIndex()
    return uniqueAppName(desired, this.claimedNameKeys(idx, selfId))
  }

  private claimedNameKeys(idx: AppIndexFile, selfId?: string): Set<string> {
    const keys = new Set<string>()
    for (const row of idx.apps) {
      if (row.id === selfId || !claimsAppName(row)) continue
      keys.add(appNameKey(row.name))
    }
    return keys
  }

  private async putAppBody(incoming: PocketApp): Promise<PocketApp> {
    if (!claimsAppName(incoming)) {
      await this.writeAppBody(incoming)
      return incoming
    }
    const idx = await this.loadIndex()
    const prevEntry = idx.apps.find((a) => a.id === incoming.id)
    if (
      prevEntry &&
      claimsAppName(prevEntry) &&
      appNameKey(prevEntry.name) === appNameKey(incoming.name)
    ) {
      // Already holds this name: nothing to claim.
      await this.writeAppBody(incoming)
      return incoming
    }
    // Claiming writes run one at a time tree-wide: index.json is re-read from
    // disk per call, so two concurrent claims of one name would both win.
    const run = this.nameClaimChain.then(
      () => this.claimNameAndWrite(incoming),
      () => this.claimNameAndWrite(incoming),
    )
    this.nameClaimChain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private async claimNameAndWrite(incoming: PocketApp): Promise<PocketApp> {
    const idx = await this.loadIndex()
    const name = uniqueAppName(
      incoming.name,
      this.claimedNameKeys(idx, incoming.id),
    )
    const app = name === incoming.name ? incoming : { ...incoming, name }
    await this.writeAppBody(app)
    return app
  }

  private async writeAppBody(app: PocketApp): Promise<void> {
    const { meta, files: rawFiles, messages } = splitApp(app)
    // createPlan meta without plans/*.md twins used to vanish on the next
    // full-replace putApp (native wrote the md, JS putApp of app code deleted it).
    const files = hasUsableCreatePlan(meta.createPlan)
      ? syncPlanDocumentsToFiles(rawFiles, meta.createPlan, meta.appSpec)
      : rawFiles
    const pointPath = joinRel('apps', app.id, 'restore-point.json')
    if (app.restorePoint) {
      meta.restorePointAt = app.restorePoint.createdAt
      await writeJsonAtomic(this.vfs, pointPath, app.restorePoint)
    } else {
      const existing = await this.readRestorePointFile(app.id)
      if (existing) meta.restorePointAt = existing.createdAt
      else if (app.restorePointAt) meta.restorePointAt = app.restorePointAt
    }
    await ensureDir(this.vfs, joinRel('apps', app.id, 'files'))
    const diskFiles = await this.readAppFiles(app.id)
    const incomingEmptyFiles = shouldPreserveDiskFiles(files, diskFiles)
    const incomingEmptyMessages = messages.length === 0
    let keptMessages = incomingEmptyMessages
      ? []
      : messages.map((row) => persistableChatMessage(row))
    if (incomingEmptyFiles && incomingEmptyMessages) {
      keptMessages = await this.readChat(app.id)
    }
    const conversation =
      conversationFromMessages(keptMessages) ??
      (incomingEmptyMessages ? meta.conversation : undefined)
    const metaOut = { ...meta }
    if (conversation) metaOut.conversation = conversation
    else delete metaOut.conversation
    await writeJsonAtomic(this.vfs, joinRel('apps', app.id, 'meta.json'), metaOut)
    if (!incomingEmptyFiles) {
      // Full replace vs live disk. Callers that must not touch bodies use
      // touchAppOpen / putAppPreserveDiskFiles / empty files.
      for (const key of Object.keys(diskFiles)) {
        if (Object.prototype.hasOwnProperty.call(files, key)) continue
        await this.vfs.delete(fileKeyToRel(app.id, key)).catch(() => undefined)
      }
      for (const [key, body] of Object.entries(files)) {
        if (diskFiles[key] === body) continue
        await writeText(this.vfs, fileKeyToRel(app.id, key), body)
      }
    }
    if (!incomingEmptyFiles || !incomingEmptyMessages) {
      await writeChatJsonl(
        this.vfs,
        joinRel('apps', app.id, 'chat.jsonl'),
        messages,
      )
    }
    const idx = await this.loadIndex()
    idx.apps = idx.apps.filter((a) => a.id !== app.id)
    idx.apps.unshift(toIndexEntry(app))
    await this.saveIndex()
    const keptFiles = await this.readAppFiles(app.id)
    const { restorePoint: _cachedPoint, ...listed } = app
    this.appCache.set(app.id, {
      ...listed,
      files: keptFiles,
      messages: keptMessages,
      conversation,
      restorePointAt: app.restorePoint?.createdAt ?? app.restorePointAt,
    })
  }

  /** Bump open usage without rewriting files or chat. */
  async touchAppOpen(id: string, at = Date.now()): Promise<void> {
    const metaPath = joinRel('apps', id, 'meta.json')
    const meta = await readJson<PocketAppMeta>(this.vfs, metaPath)
    if (!meta?.id) return
    const {
      createPending: _pending,
      createDraft: _draft,
      restorePoint: _point,
      ...rest
    } = meta as PocketAppMeta & {
      createPending?: unknown
      createDraft?: unknown
      restorePoint?: unknown
    }
    const nextMeta: PocketAppMeta = {
      ...rest,
      lastOpenedAt: at,
      openCount: (meta.openCount ?? 0) + 1,
    }
    await writeJsonAtomic(this.vfs, metaPath, nextMeta)
    const idx = await this.loadIndex()
    idx.apps = idx.apps.filter((a) => a.id !== id)
    idx.apps.unshift(toIndexEntry(nextMeta))
    await this.saveIndex()
    const cached = this.appCache.get(id)
    if (cached) {
      this.appCache.set(id, {
        ...cached,
        ...nextMeta,
        files: cached.files,
        messages: cached.messages,
      })
      return
    }
    // No cache yet — mirror disk so a following getApp is cheap to reconcile.
    const files = await this.readAppFiles(id)
    const messages = await this.readChat(id)
    this.appCache.set(id, {
      ...nextMeta,
      files,
      messages,
      conversation:
        conversationFromMessages(messages) ?? nextMeta.conversation,
    })
  }

  private async healCachedChat(app: PocketApp): Promise<PocketApp> {
    let dirty = false
    const messages = (app.messages || []).map((row) => {
      const slim = persistableChatMessage(row)
      if (slim !== row) dirty = true
      return slim
    })
    if (!dirty) return app
    await writeChatJsonl(
      this.vfs,
      joinRel('apps', app.id, 'chat.jsonl'),
      messages,
    )
    const next = { ...app, messages }
    this.appCache.set(app.id, next)
    return next
  }

  private async readChat(id: string): Promise<ChatMessage[]> {
    const path = joinRel('apps', id, 'chat.jsonl')
    const { messages, dirty } = decodeChatBytes(await this.vfs.readBytes(path))
    if (dirty) await writeChatJsonl(this.vfs, path, messages)
    return messages
  }

  private async readAppFiles(id: string): Promise<Record<string, string>> {
    const files: Record<string, string> = {}
    const fileNames = await this.vfs
      .list(joinRel('apps', id, 'files'))
      .catch(() => [])
    await this.collectFiles(joinRel('apps', id, 'files'), '', files, fileNames)
    return files
  }

  async readAppFile(id: string, path: string): Promise<string | null> {
    const text = await readText(this.vfs, fileKeyToRel(id, path))
    return text
  }

  async writeAppFile(id: string, path: string, body: string): Promise<void> {
    await writeText(this.vfs, fileKeyToRel(id, path), body)
    const cached = this.appCache.get(id)
    if (cached) {
      this.appCache.set(id, {
        ...cached,
        files: { ...cached.files, [path]: body },
      })
    }
  }

  async writeAppFiles(id: string, files: Record<string, string>): Promise<void> {
    for (const [path, body] of Object.entries(files)) {
      await this.writeAppFile(id, path, body)
    }
  }

  /**
   * Drop cached bodies except keepPaths. Disk is unchanged. Next full getApp
   * must call reloadAppFiles or the cache is treated as incomplete.
   */
  releaseCachedFileBodies(id: string, keepPaths: Iterable<string>): void {
    const cached = this.appCache.get(id)
    if (!cached) return
    const keep = new Set(keepPaths)
    const files: Record<string, string> = {}
    for (const path of Object.keys(cached.files || {})) {
      if (keep.has(path)) files[path] = cached.files[path] ?? ''
    }
    this.appCache.set(id, { ...cached, files })
  }

  async reloadAppFiles(id: string): Promise<Record<string, string>> {
    const files = await this.readAppFiles(id)
    const cached = this.appCache.get(id)
    if (cached) this.appCache.set(id, { ...cached, files })
    return files
  }

  async deleteApp(id: string, options?: { rollbackRestore: boolean }): Promise<void> {
    await this.enqueueAppDb(id,async()=>{
      const journal=joinRel('record-restores',id)
      if (!options?.rollbackRestore && await this.vfs.exists(journal)) await this.vfs.rmrf(journal)
      await this.vfs.rmrf(joinRel('apps',id))
    })
    const idx = await this.loadIndex()
    idx.apps = idx.apps.filter((a) => a.id !== id)
    await this.saveIndex()
    this.appCache.delete(id)
  }

  async getAppStorageSnapshot(appId: string): Promise<Record<string, string>> {
    const hit = await readJson<Record<string, string>>(
      this.vfs,
      joinRel('apps', appId, 'storage.json'),
    )
    return hit && typeof hit === 'object' ? hit : {}
  }

  async replaceAppStorage(
    appId: string,
    storage: Record<string, string>,
  ): Promise<void> {
    await this.enqueueAppStorage(appId, async () => {
      const next: Record<string, string> = {}
      for (const [key, value] of Object.entries(storage)) {
        if (typeof value === 'string') next[key] = value
      }
      await ensureDir(this.vfs, joinRel('apps', appId))
      await writeJsonAtomic(
        this.vfs,
        joinRel('apps', appId, 'storage.json'),
        next,
      )
    })
  }

  async applyAppStorageMutation(
    appId: string,
    mutation:
      | { method: 'setItem'; key: string; value: string }
      | { method: 'removeItem'; key: string }
      | { method: 'clear' },
  ): Promise<void> {
    await this.enqueueAppStorage(appId, async () => {
      if (mutation.method === 'clear') {
        await writeJsonAtomic(this.vfs, joinRel('apps', appId, 'storage.json'), {})
        return
      }
      const cur = await this.getAppStorageSnapshot(appId)
      if (mutation.method === 'removeItem') delete cur[mutation.key]
      else cur[mutation.key] = mutation.value
      await writeJsonAtomic(this.vfs, joinRel('apps', appId, 'storage.json'), cur)
    })
  }

  private enqueueAppStorage<T>(appId: string, job: () => Promise<T>): Promise<T> {
    const prev = this.storageChain.get(appId) ?? Promise.resolve()
    const run = prev.then(job, job)
    this.storageChain.set(
      appId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    )
    return run
  }

  private enqueueAppDb<T>(appId: string, job: () => Promise<T>): Promise<T> {
    const prev = this.dbChain.get(appId) ?? Promise.resolve()
    const run = prev.then(job, job)
    this.dbChain.set(
      appId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    )
    return run
  }

  /** Only the Studio leave path may reset records. A storage.clear() must not. */
  async clearPreviewObjectStore(previewId: string): Promise<'protected' | 'failed' | 'cleared'> {
    if (!isPreviewStorageAppId(previewId)) return 'protected'
    return this.enqueueAppDb(previewId, async () => {
      if (await this.hasAppMeta(previewId)) return 'protected'
      let failed = false
      for (const dir of ['db', 'blobs']) {
        try {
          await this.vfs.rmrf(joinRel('apps', previewId, dir))
        } catch {
          failed = true
          console.warn('Studio preview cleanup failed for ' + dir)
        }
      }
      return failed ? 'failed' : 'cleared'
    })
  }

  /**
   * Run one sepzok.store method against apps/{appId}/db/.
   * Schema comes from the app workspace files (db-schema.json), not from bag storage.
   */
  async runAppObjectStore(
    appId: string,
    files: Record<string, string>,
    method: import('../runtime/storeContract.ts').StoreMethod,
    params: Record<string, unknown> | undefined,
    caps: import('./appObjectStore.ts').StoreCaps,
  ): Promise<unknown> {
    // Reserve queue order before loading modules so leave cannot overtake a write.
    return this.enqueueAppDb(appId, async () => {
      const { requireDbSchema } = await import('./appObjectStore.ts')
      const { executeStore } = await import('./recordsV2.ts')
      return executeStore(this.vfs, appId, requireDbSchema(files), method, params, caps)
    })
  }

  async migrateAppDb(
    appId: string,
    files: Record<string, string>,
    preview=false,
  ): Promise<{ changed: boolean; from: number; to: number }> {
    return this.enqueueAppDb(appId, async () => {
      const { listDbMigrationPaths, migrationNumberFromDbPath } = await import('../appDbMigrate.ts')
      const scripts = listDbMigrationPaths(files).map(p => migrationNumberFromDbPath(p)!)
      const { migrateAppDbOnVfs } = await import('../appDbHost.ts')
      const { recordTransaction } = await import('./recordTransaction.ts')
      const { requireDbSchema } = await import('./appObjectStore.ts')
      return recordTransaction(
        this.vfs, appId, requireDbSchema(files),
        (view, compatible) => migrateAppDbOnVfs(view, appId, files, compatible),
        'migrate', undefined, { preview, scripts },
      )
    })
  }

  async runAppDbMigrationTo(
    appId: string,
    files: Record<string, string>,
    target: number,
  ): Promise<{ changed: boolean; from: number; to: number }> {
    const {requireDbSchema}=await import('./appObjectStore.ts')
    if(target!==requireDbSchema(files).version) throw Error('请先选择与目标版本匹配的应用文件')
    return this.migrateAppDb(appId,files,true)
  }

  async exportAppDbBackup(
    appId: string,
    files: Record<string, string>,
    emit?: import('./appDbTree.ts').AttachmentWriter,
  ): Promise<import('./appDbTree.ts').AppDbBackupPayload | null> {
    const { exportAppDbForBackup } = await import('./appDbTree.ts')
    const { recordTransaction } = await import('./recordTransaction.ts')
    const { requireDbSchema } = await import('./appObjectStore.ts')
    let started = false
    const write: typeof emit = emit && (async (id, bytes) => {
      started = true
      await emit(id, bytes)
    })
    return this.enqueueAppDb(appId, () =>
      recordTransaction(this.vfs, appId, requireDbSchema(files), view =>
        exportAppDbForBackup(view, appId, files, write), 'backup', undefined, { hasOutput: () => started }),
    )
  }

  async importAppDbBackup(
    appId: string,
    payload: import('./appDbTree.ts').AppDbBackupPayload,
    journal?:{expected:string|null,restoreId:string},
  ): Promise<void> {
    const { importAppDbFromBackup, prepareRestoreSnapshot, verifyRestoredSnapshot } = await import('./appDbTree.ts')
    const { recordTransaction } = await import('./recordTransaction.ts')
    const { requireDbSchema } = await import('./appObjectStore.ts')
    const app = await this.getApp(appId)
    const schema=requireDbSchema(app?.files ?? {})
    const snapshot = await prepareRestoreSnapshot(app!.files, payload, false)
    return this.enqueueAppDb(appId, () =>
      recordTransaction(this.vfs,appId,schema,async view => {
        await importAppDbFromBackup(view, appId, snapshot)
        await verifyRestoredSnapshot(view, appId, app!.files, snapshot)
      },'restore',undefined,journal),
    )
  }

  async getPlayPackage(appId: string): Promise<ArrayBuffer | undefined> {
    const bytes = await this.vfs.readBytes(joinRel('apps', appId, 'play.pplay'))
    if (!bytes) return undefined
    return toArrayBuffer(bytes)
  }

  async putPlayPackage(appId: string, pplay: ArrayBuffer): Promise<void> {
    await ensureDir(this.vfs, joinRel('apps', appId))
    await writeBytesAtomic(
      this.vfs,
      joinRel('apps', appId, 'play.pplay'),
      new Uint8Array(pplay),
    )
  }

  async deletePlayPackage(appId: string): Promise<void> {
    await this.vfs.delete(joinRel('apps', appId, 'play.pplay')).catch(() => {})
  }

  async getVoxelPackage(appId: string): Promise<ArrayBuffer | undefined> {
    const bytes = await this.vfs.readBytes(joinRel('apps', appId, 'world.pvox'))
    if (!bytes) return undefined
    return toArrayBuffer(bytes)
  }

  async putVoxelPackage(appId: string, pvox: ArrayBuffer): Promise<void> {
    await ensureDir(this.vfs, joinRel('apps', appId))
    await writeBytesAtomic(
      this.vfs,
      joinRel('apps', appId, 'world.pvox'),
      new Uint8Array(pvox),
    )
  }

  async deleteVoxelPackage(appId: string): Promise<void> {
    await this.vfs.delete(joinRel('apps', appId, 'world.pvox')).catch(() => {})
  }

  private versionIndexPath(appId: string): string {
    return joinRel('apps', appId, 'versions', 'index.json')
  }

  private versionRecordPath(appId: string, versionId: string): string {
    const id = sanitizeVersionId(versionId)
    if (!id) throw new Error('invalid durable path')
    return joinRel('apps', appId, 'versions', `${id}.json`)
  }

  appVersionStore(appId: string): AppVersionStore {
    return {
      readIndex: () => this.readAppVersionIndex(appId),
      writeIndex: (index) => this.writeAppVersionIndex(appId, index),
      writeRecord: (record) => this.writeAppVersionRecord(appId, record),
      readRecord: (id) => this.readAppVersionRecord(appId, id),
      deleteRecord: (id) => this.deleteAppVersionRecord(appId, id),
    }
  }

  async readAppVersionIndex(appId: string): Promise<AppVersionIndex> {
    const raw = await readJson<AppVersionIndex>(
      this.vfs,
      this.versionIndexPath(appId),
    )
    if (!raw || !Array.isArray(raw.versions)) return emptyVersionIndex()
    return {
      versions: raw.versions.filter(
        (row) => row && typeof row.id === 'string' && typeof row.createdAt === 'number',
      ),
    }
  }

  async writeAppVersionIndex(
    appId: string,
    index: AppVersionIndex,
  ): Promise<void> {
    await ensureDir(this.vfs, joinRel('apps', appId, 'versions'))
    await writeJsonAtomic(this.vfs, this.versionIndexPath(appId), {
      versions: index.versions,
    })
  }

  async readAppVersionRecord(
    appId: string,
    versionId: string,
  ): Promise<AppVersionRecord | null> {
    if (!sanitizeVersionId(versionId)) return null
    const raw = await readJson<AppVersionRecord>(
      this.vfs,
      this.versionRecordPath(appId, versionId),
    )
    if (!raw || typeof raw.id !== 'string' || !raw.files) return null
    return raw
  }

  async writeAppVersionRecord(
    appId: string,
    record: AppVersionRecord,
  ): Promise<void> {
    await ensureDir(this.vfs, joinRel('apps', appId, 'versions'))
    await writeJsonAtomic(
      this.vfs,
      this.versionRecordPath(appId, record.id),
      record,
    )
  }

  async deleteAppVersionRecord(appId: string, versionId: string): Promise<void> {
    if (!sanitizeVersionId(versionId)) return
    await this.vfs
      .delete(this.versionRecordPath(appId, versionId))
      .catch(() => {})
  }

  async listScenes(): Promise<PocketScene[]> {
    return this.listJsonRecords<PocketScene>('scenes')
  }

  async getScene(id: string): Promise<PocketScene | undefined> {
    return (
      (await readJson<PocketScene>(this.vfs, joinRel('scenes', `${id}.json`))) ||
      undefined
    )
  }

  async putScene(scene: PocketScene): Promise<void> {
    await ensureDir(this.vfs, 'scenes')
    await writeJsonAtomic(this.vfs, joinRel('scenes', `${scene.id}.json`), scene)
  }

  async deleteScene(id: string): Promise<void> {
    await this.vfs.delete(joinRel('scenes', `${id}.json`)).catch(() => {})
  }

  async listSkins(): Promise<UserSkinRecord[]> {
    return this.listJsonRecords<UserSkinRecord>('skins')
  }

  async getSkin(id: string): Promise<UserSkinRecord | undefined> {
    return (
      (await readJson<UserSkinRecord>(this.vfs, joinRel('skins', `${id}.json`))) ||
      undefined
    )
  }

  async putSkin(record: UserSkinRecord): Promise<void> {
    await ensureDir(this.vfs, 'skins')
    await writeJsonAtomic(this.vfs, joinRel('skins', `${record.id}.json`), record)
  }

  async deleteSkin(id: string): Promise<void> {
    await this.vfs.delete(joinRel('skins', `${id}.json`)).catch(() => {})
  }

  async removeRetiredMascotDir(): Promise<void> {
    await this.vfs.rmrf('mascots').catch(() => {})
  }

  async cutLiveChatSegment(app: PocketApp): Promise<
    import('../chatTimeline/cut.ts').CutLiveChatResult
  > {
    const { cutLiveChatSegmentOnVfs } = await import('../chatTimeline/cut.ts')
    const result = await cutLiveChatSegmentOnVfs(this.vfs, app, {
      readSession: (id) => this.getSession(id),
      writeSession: (session) => this.putSession(session),
    })
    if (result.cut) {
      const files = result.app.files
      this.appCache.set(app.id, { ...result.app, files, messages: [] })
    }
    return result
  }

  async listChatSegmentIndex(
    app: PocketApp,
  ): Promise<import('../chatTimeline/types.ts').ChatSegmentIndexRow[]> {
    const { listChatSegmentIndex } = await import('../chatTimeline/cut.ts')
    return listChatSegmentIndex(this.vfs, app)
  }

  async readChatSegment(
    appId: string,
    startedAt: number,
  ): Promise<import('../../types').ChatMessage[]> {
    const { readChatSegmentMessages } = await import('../chatTimeline/cut.ts')
    return readChatSegmentMessages(this.vfs, appId, startedAt)
  }

  async noteChatSegmentEvolve(sessionId: string): Promise<void> {
    const { noteSegmentEvolve } = await import('../chatTimeline/idle.ts')
    await noteSegmentEvolve(this.vfs, sessionId)
  }

  /** One archived file or one queued distillation. True when more remains. */
  async runChatSegmentIdle(): Promise<boolean> {
    const { runChatSegmentIdleStep } = await import('../chatTimeline/idle.ts')
    return runChatSegmentIdleStep(this.vfs, {
      getSession: (id) => this.getSession(id),
      putSession: (session) => this.putSession(session),
    })
  }

  async listSessions(): Promise<HarnessChatSession[]> {
    return this.listJsonRecords<HarnessChatSession>('harness/sessions')
  }

  async getSession(id: string): Promise<HarnessChatSession | undefined> {
    return (
      (await readJson<HarnessChatSession>(
        this.vfs,
        joinRel('harness', 'sessions', `${id}.json`),
      )) || undefined
    )
  }

  async putSession(session: HarnessChatSession): Promise<void> {
    await ensureDir(this.vfs, joinRel('harness', 'sessions'))
    await writeJsonAtomic(
      this.vfs,
      joinRel('harness', 'sessions', `${session.id}.json`),
      session,
    )
  }

  async deleteSession(id: string): Promise<void> {
    await this.vfs
      .delete(joinRel('harness', 'sessions', `${id}.json`))
      .catch(() => {})
    await this.deleteLlmTrace(id)
  }

  llmTraceRel(sessionId: string): string {
    return joinRel('harness', 'llm-traces', `${assertSafeRelPath(sessionId)}.jsonl`)
  }

  async getLlmTrace(sessionId: string): Promise<string | undefined> {
    return (await readText(this.vfs, this.llmTraceRel(sessionId))) || undefined
  }

  async putLlmTrace(sessionId: string, text: string): Promise<void> {
    await ensureDir(this.vfs, joinRel('harness', 'llm-traces'))
    await writeText(this.vfs, this.llmTraceRel(sessionId), text)
  }

  async deleteLlmTrace(sessionId: string): Promise<void> {
    await this.vfs.delete(this.llmTraceRel(sessionId)).catch(() => {})
  }

  async listLlmTraces(): Promise<
    Array<{ sessionId: string; text: string; updatedAt: number }>
  > {
    const names = await this.vfs.list(joinRel('harness', 'llm-traces')).catch(() => [])
    const out: Array<{ sessionId: string; text: string; updatedAt: number }> = []
    for (const name of names) {
      if (!name.endsWith('.jsonl')) continue
      const sessionId = name.slice(0, -'.jsonl'.length)
      const text = await readText(this.vfs, joinRel('harness', 'llm-traces', name))
      if (!text) continue
      let updatedAt = 0
      try {
        const first = text.split('\n').find((line) => line.trim())
        if (first) {
          const parsed = JSON.parse(first) as { updatedAt?: unknown }
          if (typeof parsed.updatedAt === 'number') updatedAt = parsed.updatedAt
        }
      } catch {
        updatedAt = 0
      }
      out.push({ sessionId, text, updatedAt })
    }
    return out
  }

  async listRules(): Promise<HarnessRule[]> {
    return this.listJsonRecords<HarnessRule>('harness/rules')
  }

  async getRule(id: string): Promise<HarnessRule | undefined> {
    return (
      (await readJson<HarnessRule>(
        this.vfs,
        joinRel('harness', 'rules', `${id}.json`),
      )) || undefined
    )
  }

  async putRule(rule: HarnessRule): Promise<void> {
    await ensureDir(this.vfs, joinRel('harness', 'rules'))
    await writeJsonAtomic(
      this.vfs,
      joinRel('harness', 'rules', `${rule.id}.json`),
      rule,
    )
  }

  async deleteRule(id: string): Promise<void> {
    await this.vfs.delete(joinRel('harness', 'rules', `${id}.json`)).catch(() => {})
  }

  async replaceRules(rules: HarnessRule[]): Promise<void> {
    await this.vfs.rmrf(joinRel('harness', 'rules')).catch(() => {})
    await ensureDir(this.vfs, joinRel('harness', 'rules'))
    for (const rule of rules) await this.putRule(rule)
  }

  async listGrants(): Promise<AppAccessGrant[]> {
    return this.listJsonRecords<AppAccessGrant>('grants')
  }

  async getGrant(id: string): Promise<AppAccessGrant | undefined> {
    return (
      (await readJson<AppAccessGrant>(this.vfs, joinRel('grants', `${id}.json`))) ||
      undefined
    )
  }

  async putGrant(grant: AppAccessGrant): Promise<void> {
    await ensureDir(this.vfs, 'grants')
    await writeJsonAtomic(this.vfs, joinRel('grants', `${grant.id}.json`), grant)
  }

  async deleteGrant(id: string): Promise<void> {
    await this.vfs.delete(joinRel('grants', `${id}.json`)).catch(() => {})
  }

  async readLibrary(): Promise<LibraryChrome> {
    return (
      (await readJson<LibraryChrome>(this.vfs, 'library.json')) || {}
    )
  }

  async writeLibrary(chrome: LibraryChrome): Promise<void> {
    await writeJsonAtomic(this.vfs, 'library.json', chrome)
  }

  async writeExtrasSnapshot(snap: ExtrasSnapshot): Promise<void> {
    await this.vfs.rmrf('scenes').catch(() => {})
    await this.vfs.rmrf('skins').catch(() => {})
    await this.vfs.rmrf('harness').catch(() => {})
    await this.vfs.rmrf('grants').catch(() => {})
    for (const s of snap.scenes) await this.putScene(s)
    for (const s of snap.skins) await this.putSkin(s)
    for (const s of snap.sessions) await this.putSession(s)
    for (const s of snap.rules) await this.putRule(s)
    for (const s of snap.grants) await this.putGrant(s)
    for (const row of snap.llmTraces || []) {
      await this.putLlmTrace(row.sessionId, row.text)
    }
    await this.writeLibrary(snap.library)
  }

  async extrasCount(): Promise<number> {
    const [scenes, skins, sessions, rules, grants, traces] =
      await Promise.all([
        this.listScenes(),
        this.listSkins(),
        this.listSessions(),
        this.listRules(),
        this.listGrants(),
        this.listLlmTraces(),
      ])
    return (
      scenes.length +
      skins.length +
      sessions.length +
      rules.length +
      grants.length +
      traces.length
    )
  }

  async listReminders(): Promise<DurableReminder[]> {
    return this.listJsonRecords<DurableReminder>('reminders')
  }

  async putReminder(record: DurableReminder): Promise<void> {
    await ensureDir(this.vfs, 'reminders')
    await writeJsonAtomic(this.vfs, joinRel('reminders', `${record.id}.json`), record)
  }

  async deleteReminder(id: string): Promise<void> {
    await this.vfs.delete(joinRel('reminders', `${id}.json`)).catch(() => {})
  }

  async listAlerts(): Promise<DurableAlert[]> {
    return this.listJsonRecords<DurableAlert>('alerts')
  }

  async putAlert(record: DurableAlert): Promise<void> {
    await ensureDir(this.vfs, 'alerts')
    await writeJsonAtomic(this.vfs, joinRel('alerts', `${record.id}.json`), record)
  }

  async deleteAlert(id: string): Promise<void> {
    await this.vfs.delete(joinRel('alerts', `${id}.json`)).catch(() => {})
  }

  async writeNotifySnapshot(snap: DurableNotifySnapshot): Promise<void> {
    await this.vfs.rmrf('reminders').catch(() => {})
    await this.vfs.rmrf('alerts').catch(() => {})
    for (const row of snap.reminders) await this.putReminder(row)
    for (const row of snap.alerts) await this.putAlert(row)
  }

  async notifyCount(): Promise<number> {
    const [reminders, alerts] = await Promise.all([
      this.listReminders(),
      this.listAlerts(),
    ])
    return reminders.length + alerts.length
  }

  async clearAllWorks(): Promise<void> {
    if(await this.vfs.exists('record-restores'))await this.vfs.rmrf('record-restores')
    await this.vfs.rmrf('apps').catch(() => {})
    await this.vfs.rmrf('scenes').catch(() => {})
    await this.vfs.rmrf('skins').catch(() => {})
    await this.vfs.rmrf('harness').catch(() => {})
    await this.vfs.rmrf('grants').catch(() => {})
    await this.vfs.rmrf('reminders').catch(() => {})
    await this.vfs.rmrf('alerts').catch(() => {})
    await this.vfs.delete('index.json').catch(() => {})
    await this.vfs.delete('library.json').catch(() => {})
    await this.vfs.delete('manifest.json').catch(() => {})
    await this.vfs.delete('chrome.json').catch(() => {})
    this.index = { apps: [] }
    this.appCache.clear()
  }

  private async listJsonRecords<T>(dir: string): Promise<T[]> {
    const names = await this.vfs.list(dir).catch(() => [])
    const out: T[] = []
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const row = await readJson<T>(this.vfs, joinRel(dir, name))
      if (row) out.push(row)
    }
    out.sort((a, b) => stamp(b) - stamp(a))
    return out
  }
}

function stamp(row: unknown): number {
  if (!row || typeof row !== 'object') return 0
  const n = (row as { updatedAt?: unknown }).updatedAt
  return typeof n === 'number' ? n : 0
}
