// pocket-desktop-agent-kit: create-app
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const DEFAULT_EMPTY_APP_HINT =
  '在对话里描述你想要的功能，Sepzok 会生成可直接运行的代码。'

export const MAX_CREATE_APP_NAME_LEN = 64

export const EMPTY_STARTER_ATTR = 'data-pocket-empty-starter'

/** Default catalog icon; agents replace id with a topic-fit /app-icons name. */
export const STARTER_APP_ICON = Object.freeze({
  kind: 'catalog',
  id: 'note',
  color: '#1a2a3a',
  background: '#e8f0f5',
})

export function normalizeCreateAppName(raw) {
  const name = String(raw ?? '').trim()
  if (!name) throw new Error('名称不能为空')
  if (name.length > MAX_CREATE_APP_NAME_LEN) {
    throw new Error(`名称最多 ${MAX_CREATE_APP_NAME_LEN} 个字`)
  }
  return name
}

export function parseCreateAppCliArgs(argv) {
  let name
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--id' || arg.startsWith('--id=')) {
      return { ok: false, error: '不要传入 --id，由 Sepzok 分配' }
    }
    if (arg === '--name') {
      name = argv[i + 1]
      i += 1
      continue
    }
    if (arg.startsWith('--name=')) {
      name = arg.slice('--name='.length)
      continue
    }
    if (arg.startsWith('-')) {
      return { ok: false, error: `不支持参数 ${arg}` }
    }
    return { ok: false, error: `不支持参数 ${arg}` }
  }
  if (name == null) return { ok: false, error: '请用 --name 指定应用名称' }
  try {
    return { ok: true, name: normalizeCreateAppName(name) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function inferCreateRoot(metaUrl, env = process.env) {
  const file = fileURLToPath(metaUrl)
  if (basename(file) === 'create-app.mjs') {
    try {
      return dirname(realpathSync(file))
    } catch {
      return dirname(file)
    }
  }
  // Standalone copy of resolvePocketDataDir — this file is copied to the
  // data root as create-app.mjs and must not import repo siblings.
  for (const key of ['SEPZOK_DATA_DIR']) {
    const raw = String(env[key] || '').trim()
    if (raw) return resolve(raw)
  }
  const home = homedir()
  const generations = [['.sepzok', 'sepzok-data']]
  for (const parts of generations) {
    const path = join(home, ...parts)
    try {
      if (existsSync(path) && statSync(path).isDirectory()) return path
    } catch {
      /* keep scanning */
    }
  }
  return join(home, ...generations[0])
}

/**
 * Same contract as scripts/lib/sepzok-data-workspace.mjs resolveWorkspaceTreeRoot.
 * Inlined so the seeded create-app.mjs stays free of repo imports.
 * @param {string} dataRoot
 */
export function resolveWorkspaceTreeRoot(dataRoot) {
  const root = resolve(dataRoot)
  const metaPath = join(root, 'workspace.json')
  if (!existsSync(metaPath)) return root
  let applied = 'anonymous'
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    if (typeof meta?.applied === 'string' && meta.applied.trim()) {
      const n = meta.applied.trim()
      if (n === 'anonymous') {
        applied = n
      } else if (n.startsWith('cloud_')) {
        const rest = n.slice('cloud_'.length)
        if (rest && /^[a-zA-Z0-9._-]+$/.test(rest) && !rest.includes('..')) {
          applied = n
        } else {
          return root
        }
      } else {
        return root
      }
    }
  } catch {
    return root
  }
  const dest = join(root, 'workspaces', applied)
  mkdirSync(dest, { recursive: true })
  return dest
}

function newAppId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function emptyStarterFiles(name, hint) {
  return {
    'index.html': `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <title>${name}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app" ${EMPTY_STARTER_ATTR}="1">
    <h1>${name}</h1>
    <p>${hint}</p>
  </main>
  <script src="./main.js"></script>
</body>
</html>`,
    'styles.css': `:root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#f6f7f9;color:#111;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}`,
    'main.js': `var el = document.getElementById('app');\nconsole.log('Sepzok app ready', el);\n`,
  }
}

function writeAtomic(abs, text) {
  mkdirSync(dirname(abs), { recursive: true })
  const tmp = `${abs}.tmp`
  writeFileSync(tmp, text)
  if (existsSync(abs)) unlinkSync(abs)
  renameSync(tmp, abs)
}

function writeJsonAtomic(abs, value) {
  writeAtomic(abs, `${JSON.stringify(value)}\n`)
}

function readIndex(root) {
  const path = join(root, 'index.json')
  if (!existsSync(path)) return { apps: [] }
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'))
    return raw && Array.isArray(raw.apps) ? raw : { apps: [] }
  } catch {
    return { apps: [] }
  }
}

// Same rule as src/lib/appNames.ts (parity-tested): a name held by another
// visible app gets the next free number. Inlined — this file is copied to the
// data root and must not import repo siblings.
const TRIAL_APP_ID_PREFIX = 'trial__'

function appNameKey(name) {
  return String(name).trim().normalize('NFC').toLowerCase()
}

function claimsAppName(row) {
  return (
    row.role !== 'home' &&
    !row.archivedAt &&
    !row.createPending &&
    !String(row.id).startsWith(TRIAL_APP_ID_PREFIX)
  )
}

function uniqueAppNameAtRoot(root, desired) {
  const taken = new Set(
    readIndex(root)
      .apps.filter(claimsAppName)
      .map((row) => appNameKey(row.name)),
  )
  if (!taken.has(appNameKey(desired))) return desired
  const base = desired.replace(/\s+\d+$/, '').trim() || desired
  for (let n = 2; ; n += 1) {
    const candidate = `${base} ${n}`
    if (!taken.has(appNameKey(candidate))) return candidate
  }
}

/**
 * Register an empty starter on disk. Same tree as DurableTree.putApp.
 * @param {string} root
 * @param {{ name: string, hint?: string, now?: number }} opts
 */
export function createEmptyAppAtRoot(root, opts) {
  const name = uniqueAppNameAtRoot(root, normalizeCreateAppName(opts.name))
  const hint = opts.hint ?? DEFAULT_EMPTY_APP_HINT
  const now = opts.now ?? Date.now()
  const id = newAppId()
  const files = emptyStarterFiles(name, hint)
  const filesDir = join(root, 'apps', id, 'files')
  mkdirSync(filesDir, { recursive: true })
  for (const [key, body] of Object.entries(files)) {
    writeAtomic(join(filesDir, key), body)
  }
  writeAtomic(join(root, 'apps', id, 'chat.jsonl'), '')
  writeJsonAtomic(join(root, 'apps', id, 'meta.json'), {
    id,
    name,
    description: '',
    entry: 'index.html',
    packageKey: `sepzok.user.${id}`,
    packageVersion: '1.0.0',
    createdAt: now,
    updatedAt: now,
    role: 'app',
    icon: { ...STARTER_APP_ICON },
  })
  const idx = readIndex(root)
  idx.apps = idx.apps.filter((row) => row.id !== id)
  idx.apps.unshift({
    id,
    name,
    updatedAt: now,
    createdAt: now,
    role: 'app',
  })
  idx.apps.sort((a, b) => b.updatedAt - a.updatedAt)
  writeJsonAtomic(join(root, 'index.json'), idx)
  return { id, name, filesRel: `apps/${id}/files` }
}

export function runCreateAppCli(argv, opts) {
  const parsed = parseCreateAppCliArgs(argv)
  if (!parsed.ok) {
    console.error(parsed.error)
    return 1
  }
  const dataRoot = opts.root
  const root = resolveWorkspaceTreeRoot(dataRoot)
  const created = createEmptyAppAtRoot(root, { name: parsed.name })
  process.stdout.write(
    `${JSON.stringify({
      id: created.id,
      name: created.name,
      filesDir: join(root, created.filesRel),
      root,
      dataRoot,
    })}\n`,
  )
  return 0
}

function isMain(metaUrl) {
  if (!process.argv[1]) return false
  try {
    return realpathSync(fileURLToPath(metaUrl)) === realpathSync(process.argv[1])
  } catch {
    return resolve(fileURLToPath(metaUrl)) === resolve(process.argv[1])
  }
}

if (isMain(import.meta.url)) {
  const code = runCreateAppCli(process.argv.slice(2), {
    root: inferCreateRoot(import.meta.url),
  })
  process.exit(code)
}
