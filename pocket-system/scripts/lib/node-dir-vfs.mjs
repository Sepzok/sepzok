import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { renameReplaceSync } from './sepzok-data-host.mjs'

function assertSafeRel(rel) {
  const n = String(rel || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
  if (!n) throw new Error('invalid durable path')
  for (const part of n.split('/')) {
    if (!part || part === '.' || part === '..' || part.includes('\0')) {
      throw new Error('invalid durable path')
    }
  }
  return n
}

/** Disk VFS for Node CLI / tests. Empty path lists the root. */
export function nodeDirVfs(root) {
  const abs = (rel) => {
    if (!rel) return root
    return join(root, ...assertSafeRel(rel).split('/'))
  }
  return {
    async readBytes(path) {
      const file = abs(path)
      if (!existsSync(file) || statSync(file).isDirectory()) return null
      return new Uint8Array(readFileSync(file))
    },
    async writeBytes(path, bytes) {
      const file = abs(path)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, bytes)
    },
    async delete(path) {
      const file = abs(path)
      if (existsSync(file)) rmSync(file, { recursive: true, force: true })
    },
    async list(dir) {
      const file = dir ? abs(dir) : root
      if (!existsSync(file) || !statSync(file).isDirectory()) return []
      return readdirSync(file)
    },
    async mkdir(dir) {
      mkdirSync(abs(dir), { recursive: true })
    },
    async exists(path) {
      return existsSync(abs(path))
    },
    async rmrf(dir) {
      const file = abs(dir)
      if (existsSync(file)) rmSync(file, { recursive: true, force: true })
    },
    async rename(from, to) {
      const dest = abs(to)
      mkdirSync(dirname(dest), { recursive: true })
      renameReplaceSync(abs(from), dest)
    },
  }
}
