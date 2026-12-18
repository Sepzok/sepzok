/**
 * DSH web spaceId = workspace UUID from ~/.dsh/storages/workspace.json.
 * Folder name `pocket-system` is not a space.
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/** @param {string} repoRoot */
export function resolveSpaceId(repoRoot, env = process.env) {
  const fromEnv = String(env.DSH_SPACE_ID || '').trim()
  if (fromEnv === 'pocket-system') {
    throw new Error(
      'DSH_SPACE_ID=pocket-system 是文件夹名，不是工作区 UUID。请 unset DSH_SPACE_ID，让脚本从 workspace.json 解析。',
    )
  }
  if (fromEnv) return fromEnv

  const storePath = join(homedir(), '.dsh', 'storages', 'workspace.json')
  let raw
  try {
    raw = readFileSync(storePath, 'utf8')
  } catch {
    throw new Error(
      `未设置 DSH_SPACE_ID，且读不到 ${storePath}。在 DSH 打开本仓工作区后重试，或手动传入 UUID。`,
    )
  }
  /** @type {{ tables?: { workspaces?: Record<string, { path?: string, title?: string }> } }} */
  let doc
  try {
    doc = JSON.parse(raw)
  } catch {
    throw new Error(`解析失败：${storePath}`)
  }
  const workspaces = doc?.tables?.workspaces || {}
  const repoNorm = resolve(repoRoot)
  const hits = Object.entries(workspaces).filter(([, w]) => {
    const p = w?.path ? resolve(String(w.path)) : ''
    return p === repoNorm
  })
  if (hits.length === 1) return hits[0][0]
  if (hits.length > 1) {
    throw new Error(
      `workspace.json 里有多条 path=${repoNorm}：${hits.map(([id]) => id).join(', ')}。请设 DSH_SPACE_ID。`,
    )
  }
  throw new Error(
    `workspace.json 里没有 path=${repoNorm} 的工作区。在 DSH 打开本仓后重试，或设 DSH_SPACE_ID=<uuid>。`,
  )
}

/** @param {string} repoRoot */
export function tryResolveSpaceId(repoRoot, env = process.env) {
  try {
    return { ok: true, spaceId: resolveSpaceId(repoRoot, env) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
