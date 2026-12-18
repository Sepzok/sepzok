import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * Recursively list files under dir as posix-relative paths → utf8 bodies.
 * @param {string} dir
 * @param {string} [base]
 * @returns {Record<string, string>}
 */
export function readFilesTree(dir, base = dir) {
  /** @type {Record<string, string>} */
  const out = {}
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return out
  for (const name of readdirSync(dir)) {
    if (name === '.' || name === '..') continue
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      Object.assign(out, readFilesTree(abs, base))
      continue
    }
    if (!st.isFile()) continue
    const rel = relative(base, abs).split('\\').join('/')
    out[rel] = readFileSync(abs, 'utf8')
  }
  return out
}

/**
 * Load one app's workspace from a sepzok-data root.
 * @param {string} root
 * @param {string} appId
 */
export function loadAppWorkspaceFromRoot(root, appId) {
  const id = String(appId || '').trim()
  if (!id || id.includes('/') || id.includes('..')) {
    throw new Error('invalid app id')
  }
  const appDir = join(root, 'apps', id)
  const filesDir = join(appDir, 'files')
  const metaPath = join(appDir, 'meta.json')
  if (!existsSync(filesDir) || !statSync(filesDir).isDirectory()) {
    throw new Error(`app files missing: apps/${id}/files`)
  }
  /** @type {{ entry?: string, name?: string }} */
  let meta = {}
  if (existsSync(metaPath)) {
    try {
      meta = JSON.parse(readFileSync(metaPath, 'utf8')) || {}
    } catch {
      meta = {}
    }
  }
  const files = readFilesTree(filesDir)
  const entry = String(meta.entry || 'index.html').replace(/^\/+/, '')
  return {
    id,
    name: String(meta.name || id),
    entry,
    meta,
    files,
    filesDir,
    appDir,
  }
}
