/**
 * Commercial plugin catalog lives in the private assembly repo.
 * SEPZOK_ASSEMBLY_ROOT is the only switch. Unset returns null (open-only).
 * A set value must exist and contain apple/ROOT, otherwise the call throws.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const REL = 'catalog/commercial.json'

/** @type {string | undefined} */
let cachedRoot
/** @type {any} */
let cachedDoc

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')

/**
 * The private assembly checkout from SEPZOK_ASSEMBLY_ROOT.
 * Unset returns null. The open-tree argument is not used to search.
 * @param {string} [_openRoot]
 */
export function resolveAssemblyRoot(_openRoot = openRoot) {
  const raw = process.env.SEPZOK_ASSEMBLY_ROOT
  if (raw == null || String(raw).trim() === '') return null
  const root = String(raw).trim()
  if (!existsSync(root)) {
    throw new Error(`SEPZOK_ASSEMBLY_ROOT does not exist: ${root}. Set it to the assembly checkout.`)
  }
  if (!existsSync(join(root, 'apple', 'ROOT'))) {
    throw new Error(`SEPZOK_ASSEMBLY_ROOT has no apple/ROOT marker: ${root}`)
  }
  return root
}

/**
 * Main checkout of a git worktree, when that checkout contains markerRel.
 * The passed root is returned for a fixture or the main checkout itself.
 * @param {string} root
 * @param {string} markerRel
 */
export function canonicalCheckout(root, markerRel) {
  try {
    const common = execFileSync('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const main = dirname(common)
    if (main !== root && existsSync(join(main, markerRel))) return main
  } catch {
    // A fixture directory is not a git checkout.
  }
  return root
}

export function requireAssemblyRoot() {
  const root = resolveAssemblyRoot()
  if (!root) throw new Error('Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout.')
  return root
}

/**
 * @param {string | null} [assemblyRoot]
 */
export function loadCommercialCatalog(assemblyRoot = resolveAssemblyRoot()) {
  if (!assemblyRoot) return null
  if (cachedRoot === assemblyRoot && cachedDoc !== undefined) return cachedDoc
  const path = join(assemblyRoot, REL)
  if (!existsSync(path)) {
    throw new Error(`SEPZOK_ASSEMBLY_ROOT is set but ${path} is missing`)
  }
  const doc = JSON.parse(readFileSync(path, 'utf8'))
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    throw new Error(`${path} must be a JSON object`)
  }
  cachedRoot = assemblyRoot
  cachedDoc = doc
  return doc
}

/**
 * Generated project files store a relative path to the assembly checkout.
 * When a directory entry above the open repo is the same checkout, use that
 * entry so those relative paths stay stable.
 * @param {string} openRoot
 * @param {string} assemblyRoot
 */
export function assemblyPathForGeneratedFiles(openRoot, assemblyRoot) {
  let target
  try {
    target = realpathSync(assemblyRoot)
  } catch {
    return assemblyRoot
  }
  const ups = []
  let dir = openRoot
  while (true) {
    let names = []
    try {
      names = readdirSync(dir)
    } catch {
      names = []
    }
    for (const name of names) {
      if (name === '.' || name === '..') continue
      try {
        if (realpathSync(join(dir, name)) === target) {
          const linked = join(openRoot, ...ups, name)
          return realpathSync(linked) === target ? linked : assemblyRoot
        }
      } catch {
        // skip entries that cannot be resolved
      }
    }
    const parent = dirname(dir)
    if (parent === dir) return assemblyRoot
    ups.push('..')
    dir = parent
  }
}
