/**
 * Stable digest of sources that affect the embedded Android WebView bundle.
 * Used to detect stale apps/mobile-shell/android/app/src/full/assets without rebuilding.
 */

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '../..')

const INPUT_PATHS = [
  'package-lock.json',
  'package.json',
  'vite.config.ts',
  'tsconfig.json',
  'tsconfig.app.json',
  'index.html',
  'src',
  'public',
  'plugins/help-media/doc_assets',
]

async function walkFiles(absDir, out) {
  let entries
  try {
    entries = await readdir(absDir, { withFileTypes: true })
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return
    }
    throw err
  }
  for (const entry of entries) {
    const abs = path.join(absDir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue
      await walkFiles(abs, out)
      continue
    }
    if (!entry.isFile()) continue
    out.push(abs)
  }
}

async function hashFile(absPath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(absPath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

export async function collectAndroidWebInputFiles() {
  const files = []
  for (const rel of INPUT_PATHS) {
    const abs = path.join(ROOT, rel)
    let info
    try {
      info = await stat(abs)
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
        continue
      }
      throw err
    }
    if (info.isDirectory()) {
      await walkFiles(abs, files)
    } else if (info.isFile()) {
      files.push(abs)
    }
  }
  files.sort()
  return files
}

export async function computeAndroidWebInputDigest() {
  const files = await collectAndroidWebInputFiles()
  const hash = createHash('sha256')
  for (const abs of files) {
    const rel = path.relative(ROOT, abs).split(path.sep).join('/')
    hash.update(rel)
    hash.update('\0')
    hash.update(await hashFile(abs))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export function androidAssetsKind() {
  const kind = (process.env.ASSETS_KIND || 'full').trim()
  if (kind === 'player' || kind === 'store') return kind
  return 'full'
}

export function androidAssetsDir(kind = androidAssetsKind()) {
  const segment = kind === 'player' ? 'player' : kind === 'store' ? 'store' : 'full'
  return path.join(ROOT, 'apps/mobile-shell/android/app/src', segment, 'assets')
}

export function androidSyncManifestPath() {
  return path.join(androidAssetsDir(), '.pocket-android-sync.json')
}

export async function readAndroidSyncManifest() {
  try {
    const raw = await readFile(androidSyncManifestPath(), 'utf8')
    return JSON.parse(raw)
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
      return null
    }
    throw err
  }
}
