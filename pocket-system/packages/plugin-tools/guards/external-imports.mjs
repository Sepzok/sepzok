/**
 * External plugin code reaches the host only through `sepzok-plugin-api`. A relative
 * import that climbs out of the plugin's own directory would bind to host internals
 * that an external root does not carry, so it is rejected here. Bare specifiers
 * (`sepzok-plugin-api`, `react`, `node:*`) are outside this check.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { resolveAssemblyRoot } from '../assembly-root.mjs'
import { pluginRoots } from '../plugin-roots.mjs'
import { stripCodeLine } from './kernel-mentions.mjs'

const SOURCE_EXT = /\.(tsx?|jsx?|mjs|cjs)$/
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bimport\s+)(['"])([^'"\n]+)\1/g

/**
 * @param {string} dir
 * @param {string[]} out
 */
function walk(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (SOURCE_EXT.test(name)) out.push(path)
  }
  return out
}

/**
 * @param {string} file
 * @param {string} pluginDir
 * @param {string} externalRoot
 * @returns {string[]}
 */
function fileImportErrors(file, pluginDir, externalRoot) {
  const id = relative(join(externalRoot, 'plugins'), pluginDir)
  const rel = relative(externalRoot, file)
  const text = readFileSync(file, 'utf8')
  /** @type {string[]} */
  const errors = []
  let state = { block: false, quote: null }
  text.split('\n').forEach((line, index) => {
    const stripped = stripCodeLine(line, state)
    state = { block: stripped.block, quote: null }
    for (const match of stripped.code.matchAll(SPECIFIER)) {
      const specifier = match[2]
      if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue
      const target = resolve(dirname(file), specifier.split('?')[0])
      if (target === pluginDir || target.startsWith(`${pluginDir}${sep}`)) continue
      errors.push(
        `${id} imports ${specifier} outside its directory (${rel}:${index + 1}); external plugin code reaches the host through sepzok-plugin-api`,
      )
    }
  })
  return errors
}

/**
 * @param {{ openRoot: string, assemblyRoot?: string | null, env?: Record<string, string | undefined> }} roots
 * @returns {string[]}
 */
export function externalImportErrors(roots) {
  const assemblyRoot = roots.assemblyRoot === undefined ? resolveAssemblyRoot(roots.openRoot) : roots.assemblyRoot
  const rows = pluginRoots(roots).filter((row) => {
    if (row.role !== 'external') return false
    if (!assemblyRoot && row.tier === 'commercial') return false
    return true
  })
  /** @type {string[]} */
  const errors = []
  for (const row of rows) {
    const pluginsDir = join(row.path, 'plugins')
    if (!existsSync(pluginsDir)) continue
    for (const name of readdirSync(pluginsDir).sort()) {
      const pluginDir = join(pluginsDir, name)
      if (!statSync(pluginDir).isDirectory()) continue
      for (const file of walk(pluginDir, []).sort()) {
        errors.push(...fileImportErrors(file, pluginDir, row.path))
      }
    }
  }
  return errors
}
