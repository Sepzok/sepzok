/**
 * External-creation app versions — same on-disk layout as DurableTree /
 * Studio `list_app_versions` / `commit_app_version` / `restore_app_version`.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import {
  emptyVersionIndex,
  pushAppVersion,
  restoreAppVersion,
  recordSettingsFor,
  sanitizeVersionId,
  snapshotAppVersion,
} from '../../src/lib/appVersions.ts'
import { applyMigrationsToward } from '../../src/lib/appDataMigrate.ts'
import { loadAppWorkspaceFromRoot } from './sepzok-data-app-files.mjs'

function writeAtomic(abs, text) {
  mkdirSync(dirname(abs), { recursive: true })
  const tmp = `${abs}.tmp`
  writeFileSync(tmp, text)
  if (existsSync(abs)) unlinkSync(abs)
  renameSync(tmp, abs)
}

function writeJsonAtomic(abs, value) {
  writeAtomic(abs, `${JSON.stringify(value, null, 2)}\n`)
}

function readJson(abs, fallback) {
  if (!existsSync(abs)) return fallback
  try {
    return JSON.parse(readFileSync(abs, 'utf8'))
  } catch {
    return fallback
  }
}

/**
 * @param {string} root
 * @param {string} appId
 */
export function fsAppVersionStore(root, appId) {
  const id = String(appId || '').trim()
  const versionsDir = join(root, 'apps', id, 'versions')
  const indexPath = join(versionsDir, 'index.json')
  return {
    async readIndex() {
      const raw = readJson(indexPath, null)
      if (!raw || !Array.isArray(raw.versions)) return emptyVersionIndex()
      return {
        versions: raw.versions.filter(
          (row) =>
            row && typeof row.id === 'string' && typeof row.createdAt === 'number',
        ),
      }
    },
    async writeIndex(index) {
      mkdirSync(versionsDir, { recursive: true })
      writeJsonAtomic(indexPath, { versions: index.versions })
    },
    async writeRecord(record) {
      const safe = sanitizeVersionId(record.id)
      if (!safe) throw new Error('invalid version id')
      mkdirSync(versionsDir, { recursive: true })
      writeJsonAtomic(join(versionsDir, `${safe}.json`), record)
    },
    async readRecord(versionId) {
      const safe = sanitizeVersionId(versionId)
      if (!safe) return null
      const raw = readJson(join(versionsDir, `${safe}.json`), null)
      if (!raw || typeof raw.id !== 'string' || !raw.files) return null
      return raw
    },
    async deleteRecord(versionId) {
      const safe = sanitizeVersionId(versionId)
      if (!safe) return
      const path = join(versionsDir, `${safe}.json`)
      if (existsSync(path)) unlinkSync(path)
    },
  }
}

function readStorage(root, appId) {
  const path = join(root, 'apps', appId, 'storage.json')
  const raw = readJson(path, {})
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  /** @type {Record<string, string>} */
  const out = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string') out[k] = v
  }
  return out
}

function writeStorage(root, appId, storage) {
  writeJsonAtomic(join(root, 'apps', appId, 'storage.json'), storage || {})
}

/**
 * Replace filesDir contents with map (posix-relative paths).
 * @param {string} filesDir
 * @param {Record<string, string>} previous
 * @param {Record<string, string>} files
 */
function writeFilesTree(filesDir, previous, files) {
  mkdirSync(filesDir, { recursive: true })
  const nextKeys = new Set(
    Object.keys(files || {}).map((p) =>
      String(p || '')
        .replace(/^\/+/, '')
        .split('\\')
        .join('/'),
    ),
  )
  for (const rel of Object.keys(previous || {})) {
    const clean = String(rel || '')
      .replace(/^\/+/, '')
      .split('\\')
      .join('/')
    if (!clean || clean.includes('..') || nextKeys.has(clean)) continue
    const abs = join(filesDir, clean)
    if (existsSync(abs)) {
      try {
        unlinkSync(abs)
      } catch {
        /* keep going */
      }
    }
  }
  for (const [rel, body] of Object.entries(files || {})) {
    const clean = String(rel || '')
      .replace(/^\/+/, '')
      .split('\\')
      .join('/')
    if (!clean || clean.includes('..')) continue
    writeAtomic(join(filesDir, clean), String(body ?? ''))
  }
}

/**
 * @param {string[]} argv
 */
export function parseVersionCliArgs(argv) {
  let cmd = ''
  let appId = ''
  let versionId = ''
  let label = ''
  let root = ''
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!cmd && !arg.startsWith('-')) {
      cmd = arg.trim()
      continue
    }
    if (arg === '--app') {
      appId = String(argv[++i] || '').trim()
      continue
    }
    if (arg === '--version' || arg === '--id') {
      versionId = String(argv[++i] || '').trim()
      continue
    }
    if (arg === '--label') {
      label = String(argv[++i] || '').trim()
      continue
    }
    if (arg === '--root') {
      root = String(argv[++i] || '').trim()
      continue
    }
    if (arg === '--help' || arg === '-h') {
      return { ok: true, help: true }
    }
  }
  if (!cmd || !['list', 'commit', 'restore'].includes(cmd)) {
    return {
      ok: false,
      error:
        'usage: version-app.mjs list|commit|restore --app <id> [--label …] [--version <id>] [--root <dir>]',
    }
  }
  if (!appId) {
    return { ok: false, error: '--app <id> required' }
  }
  if (cmd === 'restore' && !versionId) {
    return { ok: false, error: 'restore needs --version <id> from list' }
  }
  return {
    ok: true,
    cmd,
    appId,
    versionId,
    label,
    root: root || undefined,
  }
}

/**
 * @param {{ root: string, appId: string }} opts
 */
export async function listVersionsAtRoot(opts) {
  const ws = loadAppWorkspaceFromRoot(opts.root, opts.appId)
  const store = fsAppVersionStore(opts.root, opts.appId)
  const index = await store.readIndex()
  return {
    ok: true,
    appId: ws.id,
    versions: index.versions,
  }
}

/**
 * @param {{ root: string, appId: string, label?: string, now?: number }} opts
 */
export async function commitVersionAtRoot(opts) {
  const ws = loadAppWorkspaceFromRoot(opts.root, opts.appId)
  const store = fsAppVersionStore(opts.root, opts.appId)
  const storage = readStorage(opts.root, opts.appId)
  const label = String(opts.label || '').trim() || '检查点'
  const record = snapshotAppVersion({
    recordSettings: recordSettingsFor({ ...ws.meta, files: ws.files }),
    files: ws.files,
    entry: ws.entry,
    storage,
    packageVersion:
      typeof ws.meta.packageVersion === 'string'
        ? ws.meta.packageVersion
        : undefined,
    label,
    includeStorage: true,
    now: opts.now,
  })
  const meta = await pushAppVersion(store, record)
  const metaPath = join(opts.root, 'apps', opts.appId, 'meta.json')
  const nextMeta = {
    ...ws.meta,
    updatedAt: opts.now ?? Date.now(),
  }
  writeJsonAtomic(metaPath, nextMeta)
  return {
    ok: true,
    appId: ws.id,
    version: meta,
  }
}

/**
 * @param {{ root: string, appId: string, versionId: string, now?: number }} opts
 */
export async function restoreVersionAtRoot(opts) {
  const ws = loadAppWorkspaceFromRoot(opts.root, opts.appId)
  const store = fsAppVersionStore(opts.root, opts.appId)
  const now = opts.now ?? Date.now()
  const app = {
    ...recordSettingsFor({ ...ws.meta, files: ws.files }),
    id: ws.id,
    name: ws.name,
    entry: ws.entry,
    files: ws.files,
    packageKey:
      typeof ws.meta.packageKey === 'string' ? ws.meta.packageKey : undefined,
    packageVersion:
      typeof ws.meta.packageVersion === 'string'
        ? ws.meta.packageVersion
        : undefined,
    role: 'app',
    createdAt:
      typeof ws.meta.createdAt === 'number' ? ws.meta.createdAt : now,
    updatedAt:
      typeof ws.meta.updatedAt === 'number' ? ws.meta.updatedAt : now,
  }
  const restored = await restoreAppVersion(app, opts.versionId, {
    store,
    readRecordHead: () => {
      const path = join(opts.root, 'apps', opts.appId, 'db', 'meta.json')
      return existsSync(path) ? readFileSync(path, 'utf8') : null
    },
    snapshotStorage: async () => readStorage(opts.root, opts.appId),
    replaceStorage: async (_id, storage) => {
      writeStorage(opts.root, opts.appId, storage)
    },
    applyData: (files, storage, target) =>
      applyMigrationsToward(files, storage, target),
    put: async (next) => {
      writeFilesTree(ws.filesDir, ws.files, next.files || {})
      const metaPath = join(opts.root, 'apps', opts.appId, 'meta.json')
      writeJsonAtomic(metaPath, {
        ...ws.meta,
        ...recordSettingsFor(next),
        recordContractVersion: next.recordContractVersion,
        entry: next.entry || ws.entry,
        packageVersion: next.packageVersion ?? ws.meta.packageVersion,
        updatedAt: now,
      })
    },
  })
  return {
    ok: true,
    appId: ws.id,
    versionId: opts.versionId,
    entry: restored.entry,
    fileCount: Object.keys(restored.files || {}).length,
  }
}
