import {
  existsSync,
  openSync,
  fsyncSync,
  closeSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { createEmptyAppAtRoot } from './sepzok-data-app-create.mjs'
import { resolveWorkspaceTreeRoot } from './sepzok-data-workspace.mjs'

export { resolvePocketDataDir } from './sepzok-data-dir.mjs'

function isExistingFile(path) {
  try {
    return existsSync(path) && statSync(path).isFile()
  } catch {
    return false
  }
}

/** File-to-file rename must not delete dest first — readers would see a hole. */
export function renameReplaceSync(src, dest) {
  if (isExistingFile(src) && (!existsSync(dest) || isExistingFile(dest))) {
    renameSync(src, dest)
    return
  }
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true })
  renameSync(src, dest)
}

export function assertInsideRoot(root, rel) {
  const n = String(rel || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
  if (!n) throw new Error('invalid durable path')
  const parts = n.split('/')
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || part.includes('\0')) {
      throw new Error('invalid durable path')
    }
  }
  const abs = resolve(root, ...parts)
  const relToRoot = relative(root, abs)
  if (!relToRoot || relToRoot.startsWith(`..${sep}`) || relToRoot === '..') {
    throw new Error('invalid durable path')
  }
  return abs
}

function b64ToBytes(b64) {
  return Buffer.from(String(b64 || ''), 'base64')
}

/**
 * Disk store for the desktop Vite data plugin. Paths are relative to root.
 * @param {string} rootDir
 */
export function createPocketDataStore(rootDir) {
  const root = resolve(rootDir)
  mkdirSync(root, { recursive: true })
  /** @type {Map<string, Buffer[]>} */
  const writes = new Map()

  function abs(rel) {
    return assertInsideRoot(root, rel)
  }

  return {
    root,
    stat(rel) {
      const path = abs(rel)
      if (!existsSync(path)) return { missing: true }
      const st = statSync(path)
      return { missing: false, isDir: st.isDirectory(), size: st.isFile() ? st.size : 0 }
    },
    readChunk(rel, offset, max) {
      const path = abs(rel)
      if (!existsSync(path) || !statSync(path).isFile()) {
        return { b64: '', eof: true }
      }
      const start = Math.max(0, Number(offset) || 0)
      const cap = Math.max(1, Number(max) || 180_000)
      const fd = readFileSync(path)
      const slice = fd.subarray(start, start + cap)
      return {
        b64: slice.toString('base64'),
        eof: start + slice.length >= fd.length,
      }
    },
    writeBegin(rel) {
      abs(rel)
      writes.set(rel, [])
    },
    writeChunk(rel, b64) {
      const parts = writes.get(rel)
      if (!parts) throw new Error('write not begun')
      parts.push(b64ToBytes(b64))
    },
    writeEnd(rel) {
      const parts = writes.get(rel)
      if (!parts) throw new Error('write not begun')
      const path = abs(rel)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, Buffer.concat(parts))
      writes.delete(rel)
    },
    delete(rel) {
      const path = abs(rel)
      if (existsSync(path)) rmSync(path, { recursive: true, force: true })
    },
    list(rel) {
      const path = rel ? abs(rel) : root
      if (!existsSync(path) || !statSync(path).isDirectory()) return []
      return readdirSync(path)
    },
    mkdir(rel) {
      mkdirSync(abs(rel), { recursive: true })
    },
    exists(rel) {
      return existsSync(abs(rel))
    },
    rmrf(rel) {
      const path = abs(rel)
      if (existsSync(path)) rmSync(path, { recursive: true, force: true })
    },
    commitHead(from,to,expected) {
      const src=abs(from)
      const dest=abs(to)
      if(!dest.endsWith('/db/meta.json') || dirname(src)!==dirname(dest) || !src.endsWith('.tmp'))throw Error('invalid record commit')
      // SQLite releases the process lock even when the writer is terminated.
      const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
      const lock=new DatabaseSync(dest+'.commit.sqlite')
      try {
        lock.exec('PRAGMA busy_timeout=3000; BEGIN IMMEDIATE')
        if((existsSync(dest)?readFileSync(dest,'utf8'):null)!==expected)return false
        const fd=openSync(src,'r')
        try { fsyncSync(fd) } finally { closeSync(fd) }
        renameSync(src,dest)
        return true
      } finally { lock.close() }
    },
    rename(from, to) {
      const src = abs(from)
      const dest = abs(to)
      mkdirSync(dirname(dest), { recursive: true })
      renameReplaceSync(src, dest)
    },
    listAppMetas(rel) {
      const appsDir = abs(rel || 'apps')
      if (!existsSync(appsDir) || !statSync(appsDir).isDirectory()) {
        return { metas: [] }
      }
      const metas = []
      for (const name of readdirSync(appsDir).sort()) {
        const child = join(appsDir, name)
        if (!statSync(child).isDirectory()) continue
        const metaPath = join(child, 'meta.json')
        if (!existsSync(metaPath) || !statSync(metaPath).isFile()) continue
        try {
          const obj = JSON.parse(readFileSync(metaPath, 'utf8'))
          if (!obj || typeof obj !== 'object') continue
          if (typeof obj.id !== 'string' || !obj.id.trim()) obj.id = name
          delete obj.files
          delete obj.messages
          delete obj.restorePoint
          delete obj.createPlan
          delete obj.createDraft
          delete obj.taskBrief
          delete obj.pendingAsk
          delete obj.liveAsk
          delete obj.pendingContinue
          delete obj.sessionDiagnostics
          delete obj.sessionUsage
          delete obj.sessionModel
          delete obj.sessionModels
          delete obj.sessionProviderId
          delete obj.harnessSession
          // Keep quickActions + ports: list_capabilities / 互联发现靠目录瘦行。
          metas.push(obj)
        } catch {
          /* skip bad meta */
        }
      }
      return { metas }
    },
  }
}

export function handlePocketDataRpc(store, body) {
  const method = String(body.method || '')
  const path = String(body.path || '')
  switch (method) {
    case 'stat':
      return store.stat(path)
    case 'readChunk':
      return store.readChunk(path, body.offset, body.max)
    case 'writeBegin':
      store.writeBegin(path)
      return {}
    case 'writeChunk':
      store.writeChunk(path, body.b64)
      return {}
    case 'writeEnd':
      store.writeEnd(path)
      return {}
    case 'delete':
      store.delete(path)
      return {}
    case 'list':
      return { names: store.list(path) }
    case 'mkdir':
      store.mkdir(path)
      return {}
    case 'exists':
      return { exists: store.exists(path) }
    case 'rmrf':
      store.rmrf(path)
      return {}
    case 'commitHead':
      return {committed:store.commitHead(body.from,body.to,body.expected)}
    case 'rename':
      store.rename(String(body.from || ''), String(body.to || ''))
      return {}
    case 'listAppMetas':
      return store.listAppMetas(path)
    case 'createApp': {
      const treeRoot = resolveWorkspaceTreeRoot(store.root)
      const created = createEmptyAppAtRoot(treeRoot, { name: body.name })
      return {
        id: created.id,
        name: created.name,
        filesRel: created.filesRel,
        filesDir: join(treeRoot, created.filesRel),
        root: treeRoot,
      }
    }
    default:
      throw new Error('unknown sepzok-data method')
  }
}
