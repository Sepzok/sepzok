import fs from 'node:fs'
import path from 'node:path'

/**
 * Applied workspace id under a sepzok-data durable root (macOS / contemporary tree).
 * @param {string} root
 */
export function readAppliedWorkspaceId(root) {
  const metaPath = path.join(root, 'workspace.json')
  if (!fs.existsSync(metaPath)) return 'anonymous'
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    const raw = typeof meta.applied === 'string' ? meta.applied.trim() : ''
    if (!raw || raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
      return 'anonymous'
    }
    return raw
  } catch {
    return 'anonymous'
  }
}

/**
 * Apps directory for a durable root.
 * Contemporary / macOS: `workspaces/<applied>/apps`.
 * Flat web tree: `apps/`.
 * @param {string} root
 */
export function resolveAppsDir(root) {
  const base = path.resolve(String(root || '').trim())
  const workspacesDir = path.join(base, 'workspaces')
  if (fs.existsSync(workspacesDir)) {
    return path.join(workspacesDir, readAppliedWorkspaceId(base), 'apps')
  }
  return path.join(base, 'apps')
}

/**
 * List light apps under a sepzok-data root.
 * @param {string} root
 * @returns {{ id: string, name: string, icon: string | null, updatedAt: number, spaceId: string | null, quickActions: { id: string, label?: string }[] }[]}
 */
export function listLightAppsAtRoot(root) {
  const base = path.resolve(String(root || '').trim())
  if (!base || !fs.existsSync(base)) {
    throw new Error(`数据目录不存在：${root || '(空)'}`)
  }
  const appsDir = resolveAppsDir(base)
  if (!fs.existsSync(appsDir)) return []
  const entries = fs.readdirSync(appsDir, { withFileTypes: true })
  /** @type {{ id: string, name: string, icon: string | null, updatedAt: number, spaceId: string | null, quickActions: { id: string, label?: string }[] }[]} */
  const out = []
  for (const ent of entries) {
    if (!ent.isDirectory()) continue
    const id = ent.name
    // Preview / peel leaves use `id::preview` — skip for the product grid.
    if (!id || id.startsWith('.') || id.includes('::')) continue
    const metaPath = path.join(appsDir, id, 'meta.json')
    if (!fs.existsSync(metaPath)) continue
    let meta = {}
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    } catch (err) {
      throw new Error(
        `读取 meta 失败：${id}（${err instanceof Error ? err.message : String(err)}）`,
      )
    }
    const name =
      (typeof meta.name === 'string' && meta.name.trim()) ||
      (typeof meta.title === 'string' && meta.title.trim()) ||
      id
    const icon =
      typeof meta.icon === 'string' && meta.icon.trim() ? meta.icon.trim() : null
    const spaceId =
      typeof meta.spaceId === 'string' && meta.spaceId.trim()
        ? meta.spaceId.trim()
        : null
    /** @type {{ id: string, label?: string }[]} */
    const quickActions = []
    if (Array.isArray(meta.quickActions)) {
      for (const qa of meta.quickActions) {
        if (!qa || typeof qa !== 'object') continue
        const qid = typeof qa.id === 'string' ? qa.id.trim() : ''
        if (!qid) continue
        quickActions.push({
          id: qid,
          label:
            typeof qa.label === 'string' && qa.label.trim()
              ? qa.label.trim()
              : undefined,
        })
      }
    }
    let updatedAt = 0
    try {
      updatedAt = fs.statSync(metaPath).mtimeMs
    } catch {
      updatedAt = 0
    }
    out.push({ id, name, icon, updatedAt, spaceId, quickActions })
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  return out
}
