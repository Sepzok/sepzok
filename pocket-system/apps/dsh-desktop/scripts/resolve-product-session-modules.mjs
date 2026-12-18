/**
 * Product session-data modules for DSH Apps catalog.
 *
 * Public dsh-session-data never hardcodes product paths (start-detached).
 * This desktop helper is the **only** product entry into RECORD_STORE_MODULES:
 *   - apps/dsh-desktop/modules/sepzok（必有）
 *   - 同级仓根目录带 module.json 的一律并入（自动发现，不靠手写兄弟仓名单）
 *
 * 新空间模块：在同级仓放 module.json（+ data.json），再跑 start:session-data。
 * Cordis-only 插件（无 module.json）不会被扫进来。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(pluginRoot, '../..')
const siblingsRoot = path.resolve(repoRoot, '..')

/** In-tree module under this plugin. */
const IN_TREE = [path.join(pluginRoot, 'modules', 'sepzok')]

/**
 * Sibling dirs next to pocket-system whose root has module.json.
 * @param {string} [root]
 * @returns {string[]}
 */
export function discoverSiblingModuleDirs(root = siblingsRoot) {
  /** @type {string[]} */
  const out = []
  let names
  try {
    names = fs.readdirSync(root)
  } catch {
    return out
  }
  for (const name of names) {
    if (!name || name.startsWith('.')) continue
    const dir = path.join(root, name)
    let st
    try {
      st = fs.statSync(dir)
    } catch {
      continue
    }
    if (!st.isDirectory()) continue
    if (fs.existsSync(path.join(dir, 'module.json'))) out.push(path.resolve(dir))
  }
  return out.sort()
}

/**
 * Read module.json id; missing/invalid → null.
 * @param {string} dir
 * @returns {string | null}
 */
export function readModuleId(dir) {
  const manifestPath = path.join(dir, 'module.json')
  if (!fs.existsSync(manifestPath)) return null
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    const id = typeof manifest?.id === 'string' ? manifest.id.trim() : ''
    return id || null
  } catch {
    return null
  }
}

/**
 * Keep first path per module id (caller must put env/explicit dirs before
 * auto-discovered siblings). Later dirs with the same id are skipped so a
 * sibling clone cannot override an explicit RECORD_STORE_MODULES entry.
 * @param {string[]} dirs
 * @param {{ onSkip?: (id: string, kept: string, skipped: string) => void }} [opts]
 * @returns {string[]}
 */
export function dedupeModuleDirsById(dirs, opts = {}) {
  /** @type {Map<string, string>} */
  const byId = new Map()
  for (const dir of dirs) {
    const resolved = path.resolve(dir)
    const id = readModuleId(resolved)
    if (!id) {
      throw new Error(`模块目录缺少有效 module.json id：${resolved}`)
    }
    const prev = byId.get(id)
    if (prev) {
      if (prev !== resolved && typeof opts.onSkip === 'function') {
        opts.onSkip(id, prev, resolved)
      }
      continue
    }
    byId.set(id, resolved)
  }
  return [...byId.values()]
}

/**
 * @param {{ envModules?: string, requireSepzok?: boolean, siblingsRoot?: string }} [opts]
 * @returns {string[]} absolute module roots for RECORD_STORE_MODULES
 */
export function resolveProductSessionModules(opts = {}) {
  const requireSepzok = opts.requireSepzok !== false
  const fromEnv = String(opts.envModules ?? process.env.RECORD_STORE_MODULES ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((p) => path.resolve(p))

  const product = []
  for (const dir of IN_TREE) {
    if (fs.existsSync(path.join(dir, 'module.json'))) product.push(path.resolve(dir))
    else if (requireSepzok) {
      throw new Error(`缺少 sepzok 模块：${dir}`)
    }
  }
  for (const dir of discoverSiblingModuleDirs(opts.siblingsRoot ?? siblingsRoot)) {
    product.push(dir)
  }

  // Env first so an explicit RECORD_STORE_MODULES list wins over sibling clones.
  return dedupeModuleDirsById([...new Set([...fromEnv, ...product])], {
    onSkip(id, kept, skipped) {
      console.warn(
        `[resolve-product-session-modules] skip duplicate module id ${id}: keep ${kept}; skip ${skipped}`,
      )
    },
  })
}

export function productSessionModulesCsv(opts) {
  return resolveProductSessionModules(opts).join(',')
}

/**
 * Cordis package roots that declare dshPlugin (custom UI modules).
 * Nested modules (e.g. modules/sepzok) resolve to the package that owns package.json.
 * @param {string[]} [moduleDirs]
 * @returns {string[]} absolute package roots for `dsh plugin add`
 */
export function resolveDualPluginPackageRoots(moduleDirs) {
  const dirs = moduleDirs || resolveProductSessionModules()
  /** @type {string[]} */
  const out = []
  for (const dir of dirs) {
    const manifestPath = path.join(dir, 'module.json')
    if (!fs.existsSync(manifestPath)) continue
    let manifest
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    } catch {
      continue
    }
    const dshPlugin =
      typeof manifest.dshPlugin === 'string' ? manifest.dshPlugin.trim() : ''
    if (!dshPlugin) continue
    const candidates = [dir, path.dirname(dir), path.resolve(dir, '..', '..')]
    for (const root of candidates) {
      const pkgPath = path.join(root, 'package.json')
      if (!fs.existsSync(pkgPath)) continue
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
        if (pkg?.name === dshPlugin) {
          out.push(path.resolve(root))
          break
        }
      } catch {
        /* skip */
      }
    }
  }
  return [...new Set(out)]
}