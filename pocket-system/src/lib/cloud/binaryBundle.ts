import { crc32 } from './backupCodec.ts'
import { sha256Hex } from '../bytes.ts'
import { saveLocalStream } from '../localBackup.ts'
import { bindAttachmentSlices, prepareRestoreSnapshot } from '../durableStore/appDbTree.ts'
import { writeZip, indexZip, invalidArchive } from './archiveZip.ts'
import { mergeBackupDocuments, type BackupZipApp, type BackupZipManifest } from './backupBundle.ts'
import {
  gzipUserBackup, gunzipToText, parseUserBackup,
  type BuildUserBackupOptions, type UserBackupDocument, type UserBackupProgress,
} from './userBackup.ts'

const manifestLimit = 16 * 1024 * 1024

type ArchiveApp = BackupZipApp & { attachmentBytes?: number }
type Manifest = Omit<BackupZipManifest, 'version' | 'apps'> & { version: 1 | 2 | 3; apps: ArchiveApp[] }

function partName(index: number, id: string) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(id)) invalidArchive()
  return 'parts/' + index + '/' + id + '.bin'
}

export function saveBinaryBackup(
  name: string,
  build: (emit: NonNullable<BuildUserBackupOptions['writeAttachment']>) => Promise<UserBackupDocument>,
  report?: (event: UserBackupProgress) => void,
) {
  return saveLocalStream(name, write => writeZip(write, async put => {
    const sizes = new Map<number, number>()
    const doc = await build(async (index, id, bytes) => {
      await put(partName(index, id), bytes)
      sizes.set(index, (sizes.get(index) ?? 0) + bytes.length)
    })
    const apps: ArchiveApp[] = []
    for (const entry of doc.apps) {
      const appId =
        entry.localAppId || entry.package.app.id || entry.package.app.name || `app-${apps.length}`
      const playPackages = (doc.playPackages || []).filter((row) => row.appId === appId)
      const voxelPackages = (doc.voxelPackages || []).filter((row) => row.appId === appId)
      const one: UserBackupDocument = {
        format: doc.format,
        version: doc.version,
        exportedAt: doc.exportedAt,
        deviceHint: doc.deviceHint,
        apps: [entry],
        ...(playPackages.length ? { playPackages } : {}),
        ...(voxelPackages.length ? { voxelPackages } : {}),
      }
      const packed = await gzipUserBackup(one, {
        maxBytes: null,
        onProgress: report,
      })
      const file = 'apps/' + apps.length + '.gz'
      await put(file, packed.body)
      apps.push({
        file,
        sizeBytes: packed.body.length,
        sha256: await sha256Hex(packed.body),
        attachmentBytes: sizes.get(apps.length) ?? 0,
        appId,
        name: entry.package.app.name || appId,
      })
    }
    let hostGz: Uint8Array | null = null
    const placed = new Set(apps.map((app) => app.appId))
    const hostDoc: UserBackupDocument = {
      ...doc,
      apps: [],
      playPackages: (doc.playPackages || []).filter((row) => !placed.has(row.appId)),
      voxelPackages: (doc.voxelPackages || []).filter((row) => !placed.has(row.appId)),
    }
    if (!hostDoc.playPackages?.length) delete hostDoc.playPackages
    if (!hostDoc.voxelPackages?.length) delete hostDoc.voxelPackages
    const hasHost = [
      hostDoc.scenes,
      hostDoc.skins,
      hostDoc.playPackages,
      hostDoc.voxelPackages,
      hostDoc.harnessSessions,
      hostDoc.harnessRules,
      hostDoc.grants,
      hostDoc.library,
      hostDoc.hostSettings,
      hostDoc.hostChrome,
      hostDoc.reminders,
      hostDoc.alerts,
      hostDoc.journal,
      hostDoc.gateway,
      hostDoc.siblingWorks,
    ].some((value) => value != null)
    if (hasHost) {
      const hostPacked = await gzipUserBackup(hostDoc, {
        maxBytes: null,
        onProgress: report,
      })
      hostGz = hostPacked.body
    }
    if (hostGz) await put('host.gz', hostGz)
    const manifest: Manifest = {
      format: doc.version === 4 ? 'sepzok-record-backup-zip' : 'sepzok-backup-zip',
      version: sizes.size ? 3 : doc.version === 4 ? 2 : 1,
      apps,
      host: hostGz ? { file: 'host.gz', sizeBytes: hostGz.length, sha256: await sha256Hex(hostGz) } : null,
    }
    const bytes = new TextEncoder().encode(JSON.stringify(manifest))
    if (bytes.length > manifestLimit) throw Error('备份过大，请分批导出')
    await put('manifest.json', bytes)
  }))
}

export async function openBinaryBackup(file: Blob) {
  const zip = await indexZip(file)
  const raw = await zip.slice('manifest.json')
  if (raw.size > manifestLimit) invalidArchive()
  const bytes = new Uint8Array(await raw.arrayBuffer())
  if (crc32(bytes) !== zip.entries.get('manifest.json')?.crc) invalidArchive()
  const manifest: Manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!Array.isArray(manifest?.apps) ||
      !(manifest.format === 'sepzok-backup-zip' && manifest.version === 1 ||
        manifest.format === 'sepzok-record-backup-zip' && [2, 3].includes(manifest.version))) {
    throw Object.assign(Error('backup_retired'), { code: 'backup_retired' })
  }
  const sizes = new Map<number, number>()
  for (const [name, entry] of zip.entries) {
    if (name === 'manifest.json' || (name === 'host.gz' && manifest.host)) continue
    const app = /^apps\/(0|[1-9]\d*)\.gz$/.exec(name)
    if (app && manifest.apps[Number(app[1])]?.file === name) continue
    const match = /^parts\/(0|[1-9]\d*)\/[a-zA-Z0-9_-]{8,128}\.bin$/.exec(name)
    if (!match || manifest.version !== 3 || !entry.size) invalidArchive()
    const index = Number(match[1])
    if (!manifest.apps[index]) invalidArchive()
    sizes.set(index, (sizes.get(index) ?? 0) + entry.size)
  }
  for (const [i, app] of manifest.apps.entries()) {
    if (app?.file !== 'apps/' + i + '.gz' || zip.entries.get(app.file)?.size !== app.sizeBytes ||
        (app.attachmentBytes ?? 0) !== (sizes.get(i) ?? 0)) invalidArchive()
  }
  if (manifest.host && manifest.host.file !== 'host.gz') invalidArchive()

  async function read(entry: NonNullable<Manifest['host']>) {
    const slice = await zip.slice(entry.file)
    if (slice.size !== entry.sizeBytes) invalidArchive()
    const gz = new Uint8Array(await slice.arrayBuffer())
    if (await sha256Hex(gz) !== entry.sha256) invalidArchive()
    return parseUserBackup(await gunzipToText(gz))
  }

  // Validate all selected attachments before installing even the first app.
  async function select(selected: ReadonlySet<string>) {
    const docs: UserBackupDocument[] = []
    for (const [index, app] of manifest.apps.entries()) {
      if (!selected.has(app.file)) continue
      const doc = await read(app)
      if (doc.apps.length !== 1) invalidArchive()
      const entry = doc.apps[0]!
      const db = entry.appDb
      if (manifest.version === 3) {
        if (doc.version !== 4 || (entry.localAppId && entry.localAppId !== app.appId)) invalidArchive()
        const parts = new Map<string, Blob>()
        let total = 0
        for (const id of Object.keys(db?.blobs ?? {})) {
          const part = await zip.slice(partName(index, id))
          parts.set(id, part)
          total += part.size
        }
        if (total !== (app.attachmentBytes ?? 0)) invalidArchive()
        if (db) bindAttachmentSlices(db, parts)
      }
      if (db) entry.appDb = await prepareRestoreSnapshot(entry.package.app.files, db, doc.version === 4)
      docs.push(doc)
    }
    if (manifest.host && selected.has(manifest.host.file)) {
      const host = await read(manifest.host)
      if (host.apps.length) invalidArchive()
      docs.push(host)
    }
    return mergeBackupDocuments(docs)
  }
  return { manifest, select }
}
