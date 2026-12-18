/** Node loader: resolve extensionless relative imports to `.ts` for strip-types.
 * Also supports Vite-style `?raw` imports used by preset file loaders.
 */
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, resolve as resolvePath, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { extraBridgeRolesForDev } from '../packages/plugin-tools/bridge-roles.mjs'
import { renderHostBundleIdsJs } from './lib/extract-host-bundle-ids.mjs'

const openRoot = realpathSync(process.cwd())
let siblingRoot = ''
try {
  const sibling = realpathSync(resolvePath(openRoot, '../pocket-system'))
  if (sibling !== openRoot) siblingRoot = sibling
} catch {
  siblingRoot = ''
}
// Linked worktrees have a .git file. A normal checkout already is its
// own common root, so it need not spawn git in every test process.
if (!siblingRoot && !statSync(resolvePath(openRoot, '.git'), { throwIfNoEntry: false })?.isDirectory()) {
  try {
    const common = execFileSync('git', ['-C', openRoot, 'rev-parse', '--git-common-dir'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    const commonAbs = common.startsWith('/') ? common : resolvePath(openRoot, common)
    const checkout = realpathSync(dirname(commonAbs))
    if (checkout !== openRoot) siblingRoot = checkout
  } catch {
    siblingRoot = ''
  }
}

function assemblyHostIndex() {
  const explicit = (process.env.SEPZOK_HOST_INDEX || '').trim()
  if (explicit) return explicit
  const root = (process.env.SEPZOK_ASSEMBLY_ROOT || '').trim()
  if (!root) return ''
  const index = resolvePath(root, 'generated/host-bundles/hostPlugins.dev.ts')
  if (!existsSync(index)) {
    throw new Error(`SEPZOK_ASSEMBLY_ROOT is set but host index is missing: ${index}`)
  }
  return index
}

let pluginsReal = ''
try {
  pluginsReal = realpathSync(resolvePath(openRoot, 'plugins'))
} catch {
  pluginsReal = ''
}

/** Relative imports in a mounted plugin repo are written against this checkout. */
function hostFacingFile(filePath) {
  if (!pluginsReal) return filePath
  let real = filePath
  try {
    real = realpathSync.native(filePath)
  } catch {
    return filePath
  }
  if (real !== pluginsReal && !real.startsWith(`${pluginsReal}${sep}`)) return filePath
  return `${resolvePath(openRoot, 'plugins')}${real.slice(pluginsReal.length)}`
}

function remapSiblingFile(filePath) {
  if (!siblingRoot) return filePath
  if (filePath !== siblingRoot && !filePath.startsWith(`${siblingRoot}${sep}`)) return filePath
  const mapped = `${openRoot}${filePath.slice(siblingRoot.length)}`
  if (!existsSync(mapped) || mapped === filePath) return filePath
  // node_modules is a symlink of the sibling checkout. Rewriting that URL
  // makes Node import the same CJS file as an empty module namespace.
  try {
    if (realpathSync(mapped) === realpathSync(filePath)) return filePath
  } catch {
    return filePath
  }
  return mapped
}

const require = createRequire(import.meta.url)

function finishResolve(resolved) {
  if (!resolved?.url?.startsWith('file:')) return resolved
  const [bare, query] = resolved.url.split('?')
  const mapped = hostFacingFile(remapSiblingFile(fileURLToPath(bare)))
  if (mapped === fileURLToPath(bare)) return resolved
  return { ...resolved, url: `${pathToFileURL(mapped).href}${query ? `?${query}` : ''}` }
}

/** Node realpaths the plugins symlink before the loader runs. Keep the host path
 * so import.meta.url and createRequire still see this checkout. */
function redirectPluginSpecifier(specifier) {
  let path = ''
  const query = specifier.includes('?') ? `?${specifier.split('?').slice(1).join('?')}` : ''
  const bare = specifier.split('?')[0]
  if (bare.startsWith('file:')) {
    try {
      path = fileURLToPath(bare)
    } catch {
      return ''
    }
  } else if (bare.startsWith('/')) {
    path = bare
  } else {
    return ''
  }
  const faced = hostFacingFile(path)
  if (faced === path) return ''
  return `${pathToFileURL(faced).href}${query}`
}

/** nextResolve looks up the sibling checkout. A file that exists only in this worktree
 * throws before finishResolve can remap it. */
function mappedSiblingUrl(specifier, context) {
  if (!siblingRoot || !context.parentURL?.startsWith('file:')) return ''
  if (!specifier.startsWith('.')) return ''
  const parent = fileURLToPath(context.parentURL)
  const abs = resolvePath(dirname(parent), specifier.split('?')[0])
  const mapped = remapSiblingFile(abs)
  if (mapped === abs || !existsSync(mapped)) return ''
  return pathToFileURL(mapped).href
}

function mappedPluginUrl(specifier, context) {
  if (!pluginsReal || !context.parentURL?.startsWith('file:')) return ''
  if (!specifier.startsWith('.')) return ''
  const parent = fileURLToPath(context.parentURL)
  const faced = hostFacingFile(parent)
  if (faced === parent) return ''
  const abs = resolvePath(dirname(faced), specifier.split('?')[0])
  if (!existsSync(abs)) return ''
  const query = specifier.includes('?') ? `?${specifier.split('?').slice(1).join('?')}` : ''
  return `${pathToFileURL(abs).href}${query}`
}

function resolveOrMap(specifier, context, nextResolve) {
  let facedContext = context
  if (context.parentURL?.startsWith('file:')) {
    const parent = fileURLToPath(context.parentURL)
    const faced = hostFacingFile(parent)
    if (faced !== parent) {
      facedContext = { ...context, parentURL: pathToFileURL(faced).href }
    }
  }
  function onMiss(error) {
    const mapped = mappedPluginUrl(specifier, context) || mappedSiblingUrl(specifier, context)
    if (mapped) return { shortCircuit: true, url: mapped }
    throw error
  }
  // module.register() returns promises, registerHooks() needs plain values.
  try {
    const result = nextResolve(specifier, facedContext)
    return result.then ? result.then(finishResolve, onMiss) : finishResolve(result)
  } catch (error) {
    return onMiss(error)
  }
}

const EMPTY_HOST_MODULE = 'src/lib/vendor/host-module-empty.ts'
const DRAW_ALIAS = {
  'sepzok-draw/shell': 'vendor/sepzok-draw/src/shell/index.ts',
  'sepzok-draw/core': 'vendor/sepzok-draw/src/core/index.ts',
  'sepzok-draw/styles': 'vendor/sepzok-draw/src/styles/app.css',
}
const VOXEL_ALIAS = {
  'sepzok-voxel/shell': 'vendor/sepzok-voxel/src/shell/index.ts',
  'sepzok-voxel/core': 'vendor/sepzok-voxel/src/engine/index.ts',
  'sepzok-voxel/world': 'vendor/sepzok-voxel/src/world/index.ts',
  'sepzok-voxel/agent': 'vendor/sepzok-voxel/src/agent/index.ts',
  'sepzok-voxel/styles': 'vendor/sepzok-voxel/src/shell/styles.css',
}

/** Vite aliases these packages. npm ci does not recreate the node_modules links,
 * and the voxel engine is not in the public tree. */
function vendorAliasUrl(specifier) {
  const draw = DRAW_ALIAS[specifier]
  if (draw) {
    const abs = resolvePath(openRoot, draw)
    if (!existsSync(abs)) throw new Error(`sepzok-draw source missing: ${abs}`)
    return pathToFileURL(abs).href
  }
  if (!Object.hasOwn(VOXEL_ALIAS, specifier)) return ''
  const shell = resolvePath(openRoot, 'vendor/sepzok-voxel/src/shell/index.ts')
  const target = existsSync(shell)
    ? resolvePath(openRoot, VOXEL_ALIAS[specifier])
    : resolvePath(openRoot, EMPTY_HOST_MODULE)
  return pathToFileURL(target).href
}

/** Packages Vite resolves from the project root for every importer (vite.config.ts resolve.dedupe). */
const DEDUPED_PACKAGES = ['react', 'react-dom', 'three']

/** A bare import of a deduped package, from any checkout (assembly plugins live outside this tree). */
function dedupedPackageSpecifier(specifier) {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.includes(':')) return false
  return DEDUPED_PACKAGES.some((name) => specifier === name || specifier.startsWith(`${name}/`))
}

export function resolve(specifier, context, nextResolve) {
  if (dedupedPackageSpecifier(specifier)) {
    const host = pathToFileURL(resolvePath(openRoot, 'package.json')).href
    return resolveOrMap(specifier, { ...context, parentURL: host }, nextResolve)
  }
  const redirected = redirectPluginSpecifier(specifier)
  if (redirected) return { shortCircuit: true, url: redirected }
  const vendored = vendorAliasUrl(specifier)
  if (vendored) return { shortCircuit: true, url: vendored }
  if (specifier === 'sepzok-plugin-api') {
    return {
      shortCircuit: true,
      url: new URL('../packages/plugin-api/src/index.ts', import.meta.url).href,
    }
  }
  if (specifier.endsWith('hostPluginBundleIds.assembled.ts')) {
    const index = assemblyHostIndex()
    if (index) return { shortCircuit: true, url: `${pathToFileURL(index).href}?host-bundle-ids` }
  }
  if (specifier.endsWith('hostPlugins.assembled.ts')) {
    const index = assemblyHostIndex()
    if (index) return { shortCircuit: true, url: pathToFileURL(index).href }
  }
  if ((process.env.SEPZOK_HOST_INDEX || '').trim() && specifier.endsWith('pluginBridgeRoles.extra.ts')) {
    const extra = extraBridgeRolesForDev(openRoot)
    if (extra.length === 1) {
      return { shortCircuit: true, url: pathToFileURL(extra[0][1]).href }
    }
  }
  const rawIdx = specifier.indexOf('?raw')
  if (rawIdx >= 0) {
    const bare = specifier.slice(0, rawIdx)
    const parent = context.parentURL
      ? fileURLToPath(context.parentURL)
      : process.cwd()
    const abs = remapSiblingFile(resolvePath(dirname(parent), bare))
    return {
      shortCircuit: true,
      url: `${pathToFileURL(abs).href}?raw`,
    }
  }

  const isRelative =
    specifier.startsWith('./') ||
    specifier.startsWith('../') ||
    specifier.startsWith('/')
  const hasExt = /\.(?:[cm]?[jt]s|json|mjs|cjs)$/.test(specifier)
  const candidates = []
  if (isRelative && !hasExt) candidates.push(`${specifier}.ts`, `${specifier}.tsx`)
  if (isRelative && specifier.endsWith('.js')) candidates.push(specifier.slice(0, -3) + '.ts')
  function attempt(i) {
    if (i === candidates.length) return resolveOrMap(specifier, context, nextResolve)
    try {
      const result = resolveOrMap(candidates[i], context, nextResolve)
      return result.catch ? result.catch(() => attempt(i + 1)) : result
    } catch {
      return attempt(i + 1)
    }
  }
  return attempt(0)
}

export function transpileTsx(path, source) {
  const ts = require('typescript')
  return ts.transpileModule(source, {
    fileName: path,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText
}

export function load(url, context, nextLoad, compileTsx = transpileTsx) {
  if (url.endsWith('?host-bundle-ids')) {
    const bareUrl = url.slice(0, -'?host-bundle-ids'.length)
    const path = fileURLToPath(bareUrl)
    const source = readFileSync(path, 'utf8')
    return {
      format: 'module',
      shortCircuit: true,
      source: renderHostBundleIdsJs(source, path),
    }
  }
  if (url.endsWith('?raw') || url.includes('?raw')) {
    const bareUrl = url.replace(/\?raw$/, '')
    const path = fileURLToPath(bareUrl)
    const source = readFileSync(path, 'utf8')
    return {
      format: 'module',
      shortCircuit: true,
      source: `export default ${JSON.stringify(source)};`,
    }
  }
  const path = url.startsWith('file:') ? fileURLToPath(url.split('?')[0]) : ''
  if (path.endsWith('.css')) {
    return { format: 'module', shortCircuit: true, source: 'export {}' }
  }
  if (path.endsWith('.tsx')) {
    const source = compileTsx(path, readFileSync(path, 'utf8'))
    return { format: 'module', shortCircuit: true, source }
  }
  return nextLoad(url, context)
}
