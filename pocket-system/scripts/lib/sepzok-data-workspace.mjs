import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ANONYMOUS_ID = 'anonymous'
const ID_OK = /^[a-zA-Z0-9._-]+$/

export function assertWorkspaceId(id) {
  const n = String(id || '').trim()
  if (n === ANONYMOUS_ID) return n
  if (!n.startsWith('cloud_')) throw new Error('invalid workspace id')
  const rest = n.slice('cloud_'.length)
  if (!rest || !ID_OK.test(rest) || rest.includes('..')) {
    throw new Error('invalid workspace id')
  }
  return n
}

/**
 * CLI / createApp writes into the applied workspace after the host has
 * partitioned sepzok-data. Before workspace.json exists, keep writing at
 * the unprefixed root so the first JS boot can still migrate legacy apps/.
 *
 * @param {string} root
 */
export function resolveWorkspaceTreeRoot(root) {
  const metaPath = join(root, 'workspace.json')
  if (!existsSync(metaPath)) return root
  let applied = ANONYMOUS_ID
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    if (typeof meta?.applied === 'string' && meta.applied.trim()) {
      applied = assertWorkspaceId(meta.applied.trim())
    }
  } catch {
    return root
  }
  const dest = join(root, 'workspaces', applied)
  mkdirSync(dest, { recursive: true })
  return dest
}
