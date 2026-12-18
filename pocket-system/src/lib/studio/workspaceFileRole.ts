import { t } from '../i18n/runtime.ts'

export const WORKSPACE_FILE_ROLE_IDS = [
  'pageFrame',
  'look',
  'logic',
  'page',
  'styles',
  'script',
  'data',
  'ui',
  'picture',
  'appInfo',
  'plan',
  'spec',
] as const

export type WorkspaceFileRoleId = (typeof WORKSPACE_FILE_ROLE_IDS)[number]

const BASENAME_ROLES: Record<string, WorkspaceFileRoleId> = {
  'index.html': 'pageFrame',
  'index.htm': 'pageFrame',
  'styles.css': 'look',
  'style.css': 'look',
  'main.js': 'logic',
  'app.js': 'logic',
  'store.js': 'data',
  'storage.js': 'data',
  'data.js': 'data',
  'ui.js': 'ui',
  'sepzok.json': 'appInfo',
  'app.json': 'appInfo',
  'page.theme.json': 'look',
  'page.data.json': 'data',
  'index.md': 'page',
}

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'])

function cleanWorkspacePath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.\//, '').trim()
}

function fileBasename(path: string): string {
  const trimmed = cleanWorkspacePath(path)
  if (!trimmed) return ''
  const parts = trimmed.split('/')
  return (parts[parts.length - 1] || '').toLowerCase()
}

const PLAN_RUN_PATH_RE = /^(?:plans|plan)\/\d+\.md$/i

export function workspaceFileRoleId(
  path: string,
): WorkspaceFileRoleId | null {
  const cleaned = cleanWorkspacePath(path)
  if (!cleaned) return null
  if (cleaned.toLowerCase() === 'plan.md') return 'spec'
  if (PLAN_RUN_PATH_RE.test(cleaned)) return 'plan'
  const name = fileBasename(cleaned)
  if (!name) return null
  const named = BASENAME_ROLES[name]
  if (named) return named
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot) : ''
  if (ext === '.html' || ext === '.htm') return 'page'
  if (ext === '.css') return 'styles'
  if (ext === '.js' || ext === '.mjs') return 'script'
  if (IMAGE_EXT.has(ext)) return 'picture'
  return null
}

export function workspaceFileRoleLabel(
  path: string,
  tr: (key: string) => string = t,
): string {
  const id = workspaceFileRoleId(path)
  return id ? tr(`studio.fileRole.${id}`) : ''
}
