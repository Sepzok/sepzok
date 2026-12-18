/**
 * Workspace files stay inside the space directory the node resolved.
 * A caller-supplied path that leaves that directory is rejected.
 */
import path from 'node:path'
import { realpathSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

/**
 * @param {string} cwd
 * @param {string} rel
 */
export function resolveInsideWorkspace(cwd, rel) {
  const root = path.resolve(String(cwd || ''))
  const raw = String(rel || '')
    .replace(/\\/g, '/')
    .trim()
  if (!root || !raw || raw.includes('\0')) {
    const err = new Error('path_required')
    err.status = 400
    throw err
  }
  if (raw.startsWith('/') || /^[A-Za-z]:/.test(raw)) {
    const err = new Error('path_escapes_workspace')
    err.status = 403
    throw err
  }
  const target = path.resolve(root, raw)
  const out = path.relative(root, target)
  if (
    !out ||
    out === '..' ||
    out.startsWith(`..${path.sep}`) ||
    path.isAbsolute(out)
  ) {
    const err = new Error('path_escapes_workspace')
    err.status = 403
    throw err
  }
  return realPathInside(root, target)
}

/**
 * Follow the deepest existing ancestor. A symlink that leaves the workspace is rejected.
 * @param {string} root
 * @param {string} target
 */
function realPathInside(root, target) {
  let realRoot
  try {
    realRoot = realpathSync(root)
  } catch {
    const err = new Error('path_escapes_workspace')
    err.status = 403
    throw err
  }
  let cursor = target
  /** @type {string[]} */
  const tail = []
  while (true) {
    try {
      const real = realpathSync(cursor)
      const rel = path.relative(realRoot, real)
      if (
        rel === '..' ||
        rel.startsWith(`..${path.sep}`) ||
        path.isAbsolute(rel)
      ) {
        const err = new Error('path_escapes_workspace')
        err.status = 403
        throw err
      }
      return tail.length ? path.join(real, ...tail) : real
    } catch (err) {
      if (err && err.status === 403) throw err
      if (!err || err.code !== 'ENOENT') {
        const wrapped = new Error('path_escapes_workspace')
        wrapped.status = 403
        throw wrapped
      }
      tail.unshift(path.basename(cursor))
      const parent = path.dirname(cursor)
      if (parent === cursor) {
        const escape = new Error('path_escapes_workspace')
        escape.status = 403
        throw escape
      }
      cursor = parent
    }
  }
}

/**
 * @param {string} rel
 */
function contentTypeFor(rel) {
  const lower = String(rel || '').toLowerCase()
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.wav')) return 'audio/wav'
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.json')) {
    return 'text/plain'
  }
  return 'application/octet-stream'
}

/**
 * @param {string} cwd
 * @param {string} rel
 * @param {Buffer} bytes
 */
export async function writeWorkspaceFile(cwd, rel, bytes) {
  const target = resolveInsideWorkspace(cwd, rel)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, bytes)
  return target
}

/**
 * @param {string} cwd
 * @param {string} rel
 */
export async function readWorkspaceAsset(cwd, rel) {
  const target = resolveInsideWorkspace(cwd, rel)
  const buf = await readFile(target)
  const contentType = contentTypeFor(rel)
  const text = contentType === 'text/plain' ? buf.toString('utf8') : ''
  return {
    pathname: String(rel).replace(/\\/g, '/'),
    contentType,
    bytes: buf.length,
    base64: buf.toString('base64'),
    text,
  }
}
