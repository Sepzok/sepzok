import { channelCatalogAvailable } from './channel-catalog.mjs'
/**
 * Validate plugin manifests and reconcile channel manifests with the legacy matrix.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { join, dirname, relative, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { coverageErrors } from '../../scripts/check-source-coverage.mjs'
import { canonicalCheckout, loadCommercialCatalog, resolveAssemblyRoot, assemblyPathForGeneratedFiles } from './assembly-root.mjs'
import {
  ensureChannelCatalogLoaded,
  externalAndroidDrift,
  openAndroidDrift,
  openGeneratedDocuments,
} from './android-channel-build.mjs'
import {
  loadMatrixSync,
  pluginToolExtensionPresent,
} from './commercial-extension.mjs'
import {
  allPlugins,
  committedOpenPlugins,
  WIP_CAPABILITIES,
  androidHostPluginModuleSource,
  servedPlatform,
} from './catalog.mjs'
import { ondeviceModelCatalogErrors } from './generate-ondevice-models.mjs'
import { ondevicePackCatalogErrors } from './generate-ondevice-packs.mjs'
import { SPEECH_BRIDGE_TS, speechBridgeErrors } from './generate-speech-bridge.mjs'
import { absentCatalogErrors } from './generate-absent.mjs'
import { bridgeRoleErrors, externalBridgeErrors } from './bridge-roles.mjs'
import { centralRegistryErrors } from './central-registry.mjs'
import { kernelDriftErrors, diffNames } from './guards/kernel-diff.mjs'
import { modeCallErrors } from './guards/mode-calls.mjs'
import { appleShippingBakeErrors, appleTargetErrors } from './apple-target-check.mjs'
export { appleShippingBakeErrors, appleTargetErrors }
import {
  STORE_CHANNELS,
  dependencyCycles,
  validateChannel,
  validatePlugin,
} from './contract.mjs'
import { guardErrors } from './guards/index.mjs'
import { legacyIdErrors, legacyIdsDriftErrors } from './legacy-ids.mjs'
import { playerSourceCopierInstallsModules } from './player-copier-guard.mjs'
import { mappedAbs, platformsFor } from './generate-apple.mjs'
import { pluginGuardErrors } from './plugin-guards.mjs'
import { capabilityTableForChannel } from '../../scripts/lib/channel-surface.mjs'
import { distributionTierErrors, pluginLockCommitErrors, rootTier } from './plugin-lock.mjs'
import { loadAllChannels, loadAllPlugins, loadPluginsByRoot, lockCarrierPaths, pluginDirs, pluginRoots } from './plugin-roots.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const openRoot = join(here, '../..')
const assemblyRoot = resolveAssemblyRoot()
const ASSEMBLER = 'src/lib/capability/hostPlugins.assembled.ts'
const CAPABILITY_ROWS = 'src/lib/capability/modules/pluginCapabilityRows.assembled.ts'
const ROUTE_ROWS = 'src/lib/capability/pluginRouteRows.assembled.ts'
const DRAW_SCREEN = 'plugins/module-draw/web/DrawScreen.tsx'
const DRAW_SCREEN_ASM = 'src/lib/capability/drawScreen.assembled.tsx'
const DRAW_ENTRY = 'src/views/drawEntry.ts'
const PROTOCOL_WIRES = 'src/lib/llm/protocolWires.generated.ts'
const PRESET_INDEX = 'src/lib/llm/presets.generated.ts'
const REGISTRARS_ASSEMBLED = 'src/lib/capability/registrars.assembled.ts'
function walkTs(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (name === 'node_modules' || name === 'dist') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkTs(path, out)
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path)
  }
}

function importSpecs(source) {
  return [...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1])
}

function resolvesUnder(file, spec, dir) {
  if (!spec.startsWith('.')) return false
  const target = normalize(join(dirname(file), spec))
  const root = normalize(dir)
  return target === root || target.startsWith(`${root}/`)
}

export function kernelImportErrors(openRoot) {
  /** @type {string[]} */
  const errors = []
  const pluginsRoot = join(openRoot, 'plugins')
  const srcRoot = join(openRoot, 'src')
  /** @type {string[]} */
  const srcFiles = []
  walkTs(srcRoot, srcFiles)
  const gatewayLib = join(openRoot, 'gateway/lib')
  walkOwnedSources(gatewayLib, (file) => {
    if (file.endsWith('.mjs')) srcFiles.push(file)
  })
  for (const file of srcFiles) {
    const rel = relative(openRoot, file)
    if (/\.test\.(ts|tsx)$/.test(rel)) continue
    if (
      rel === ASSEMBLER ||
      rel.startsWith('src/lib/capability/hostPlugins.bundle-') ||
      rel.startsWith('src/lib/capability/modules/pluginCapabilityRows.') ||
      rel.startsWith('src/lib/capability/pluginRouteRows.') ||
      rel === DRAW_SCREEN_ASM ||
      rel === PROTOCOL_WIRES ||
      rel === PRESET_INDEX ||
      rel === REGISTRARS_ASSEMBLED ||
      rel === 'src/lib/capability/modules/pluginModules.assembled.ts' ||
      rel === SPEECH_BRIDGE_TS ||
      (rel.startsWith('src/lib/capability/registrars.bundle-') && rel.endsWith('.generated.ts'))
    ) {
      continue
    }
    for (const spec of importSpecs(readFileSync(file, 'utf8'))) {
      if (resolvesUnder(file, spec, pluginsRoot)) {
        errors.push(`${rel} imports a plugin; only a generated index may`)
      }
    }
  }
  return errors
}

function exportedNames(source) {
  const names = new Set()
  for (const match of source.matchAll(/^export (?:async )?(?:type |function |const |class )(\w+)/gm)) {
    names.add(match[1])
  }
  for (const match of source.matchAll(/^export (?:type )?\{([^}]+)\}/gm)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^type /, '').split(/\s+as\s+/).pop()
      if (name) names.add(name)
    }
  }
  return [...names].sort()
}

export function publicSurface(openRoot) {
  const index = readFileSync(join(openRoot, 'packages/plugin-api/src/index.ts'), 'utf8')
  const points = readFileSync(join(openRoot, 'packages/plugin-api/src/points.ts'), 'utf8')
  return {
    exports: exportedNames(index),
    extensionPoints: [...points.matchAll(/id: '([^']+)'/g)].map((match) => match[1]),
  }
}

export function surfaceErrors(openRoot) {
  const path = join(openRoot, 'docs/plugin-contract/public-surface.json')
  let recorded = ''
  try {
    recorded = readFileSync(path, 'utf8')
  } catch {
    return [`missing ${path}`]
  }
  const next = `${JSON.stringify(publicSurface(openRoot), null, 2)}\n`
  if (recorded !== next) return [`public surface report drifted from plugin-api: ${path}`]
  return []
}

const GRADLE_MODULE_FILES = [
  'apps/mobile-shell/android/settings.gradle.kts',
  'apps/mobile-shell/android/app/build.gradle.kts',
]

/** Gradle reads this map. It must not also name the module in the build scripts. */
export function androidModuleMap(roots) {
  const channels = loadAllChannels(roots)
  const plugins = [...loadAllPlugins(roots).values()].sort((a, b) => a.id.localeCompare(b.id))
  /** @type {Record<string, { channels: string[], entry: string, projectDir: string, register: string }>} */
  const expected = {}
  /** @type {string[]} */
  const errors = []
  for (const plugin of plugins) {
    if (!plugin.androidEntry) continue
    const projectDir = moduleProjectDir(roots, plugin.id)
    if (!projectDir) {
      errors.push(`${plugin.id} sets androidEntry but has no android/build.gradle.kts`)
      continue
    }
    const register =
      typeof plugin.androidRegister === 'string' && plugin.androidRegister.trim()
        ? plugin.androidRegister.trim()
        : `${plugin.androidEntry}.register(host)`
    expected[plugin.id] = {
      channels: channels
        .filter((channel) => (channel.plugins || []).includes(plugin.id))
        .map((channel) => channel.id)
        .sort(),
      entry: plugin.androidEntry,
      projectDir,
      register,
    }
  }
  const playerCopiesPlugins = playerSourceCopierInstallsModules(roots.openRoot)
  for (const channel of channels) {
    if (!String(channel.id).includes('player')) continue
    for (const id of Object.keys(expected)) {
      if ((channel.plugins || []).includes(id) && !playerCopiesPlugins) {
        errors.push(
          `${channel.id} includes Android module ${id}; the pack template copier does not copy its sources`,
        )
      }
    }
  }
  return { expected, errors }
}

function rebaseToCheckout(abs, fromRoot, toRoot) {
  let target = abs
  try {
    target = realpathSync(abs)
  } catch {
    return abs
  }
  if (!fromRoot || !toRoot) return target
  let from = fromRoot
  try {
    from = realpathSync(fromRoot)
  } catch {
    return target
  }
  const prefix = from.endsWith('/') ? from : `${from}/`
  if (target !== from && !target.startsWith(prefix)) return target
  const tail = target === from ? '' : target.slice(prefix.length)
  return tail ? join(toRoot, tail) : toRoot
}

function moduleProjectDir(roots, pluginId) {
  // Anchor both sides on the main checkouts so the Gradle path stays stable
  // when this command runs from a linked worktree.
  const androidRoot = mappedAbs(join(roots.openRoot, 'apps/mobile-shell/android'), roots.openRoot)
  const candidates = pluginDirs(roots).map((dir) => join(dir, pluginId, 'android'))
  const linkAssembly = roots.assemblyRoot ? canonicalCheckout(roots.assemblyRoot, 'apple/ROOT') : ''
  for (const dir of candidates) {
    if (!existsSync(join(dir, 'build.gradle.kts'))) continue
    // Only the assembly checkout is rebased. Other roots keep their own real path.
    const source = isUnderRoot(dir, roots.assemblyRoot)
      ? rebaseToCheckout(dir, roots.assemblyRoot, linkAssembly)
      : realOrSelf(dir)
    const stable = mappedAbs(source, roots.openRoot)
    let rel = relative(androidRoot, stable).split('\\').join('/')
    if (!rel.startsWith('.')) rel = `./${rel}`
    return rel
  }
  return ''
}

function realOrSelf(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/** True when `dir` is `root` or lies under it. A missing root matches nothing. */
function isUnderRoot(dir, root) {
  if (!root) return false
  const base = realOrSelf(root)
  const target = realOrSelf(dir)
  return target === base || target.startsWith(`${base}/`)
}

/** Plugin roots this repository and external roots own. The assembly root is excluded. */
function ownPluginDirs(openRoot) {
  return pluginDirs({ openRoot, assemblyRoot: null })
}

/**
 * Every plugin directory entry (`<root>/plugins/<id>`) across the own roots, sorted by id.
 * The same id in two roots throws.
 * @returns {{ id: string, dir: string }[]}
 */
function ownPluginEntries(openRoot) {
  /** @type {Map<string, string>} */
  const seen = new Map()
  /** @type {{ id: string, dir: string }[]} */
  const out = []
  for (const pluginsDir of ownPluginDirs(openRoot)) {
    for (const id of readdirSync(pluginsDir)) {
      if (!statSync(join(pluginsDir, id)).isDirectory()) continue
      const prior = seen.get(id)
      if (prior) throw new Error(`plugin ${id} is declared in two roots: ${prior} and ${pluginsDir}`)
      seen.set(id, pluginsDir)
      out.push({ id, dir: join(pluginsDir, id) })
    }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

function channelsInScope(roots) {
  return loadAllChannels(roots)
}

function commercialSourceLeakErrors(openRoot) {
  const commercial = loadCommercialCatalog()
  if (!commercial) return []
  const errors = []
  for (const rel of commercial.forbiddenOpenPaths || []) {
    if (existsSync(join(openRoot, rel))) errors.push(`${rel} belongs in the assembly repo`)
  }
  for (const dir of commercial.forbiddenSourceSets || []) {
    const src = join(openRoot, 'apps/mobile-shell/android/app/src', dir)
    if (existsSync(src)) errors.push(`app/src/${dir} belongs in the assembly repo`)
  }
  const fusionLibs = join(openRoot, 'apps/mobile-shell/android/app/libs/fusion')
  if (existsSync(fusionLibs)) errors.push('app/libs/fusion belongs in the assembly repo')
  const gradle = readFileSync(join(openRoot, 'apps/mobile-shell/android/app/build.gradle.kts'), 'utf8')
  if ((commercial.forbiddenGradleSnippets || []).some((snippet) => gradle.includes(snippet))) {
    errors.push('app/build.gradle.kts still switches ads, account, or billing with a source set or a vendor SDK')
  }
  const playerGradlePath = join(openRoot, 'apps/mobile-shell/android/player-template/build.gradle.kts')
  if (existsSync(playerGradlePath)) {
    const playerGradle = readFileSync(playerGradlePath, 'utf8')
    if ((commercial.playerGradleSnippets || []).some((snippet) => playerGradle.includes(snippet))) {
      errors.push('player-template still links WeChat or Alipay')
    }
  }
  for (const rel of commercial.forbiddenAppPaths || []) {
    if (existsSync(join(openRoot, rel))) errors.push(`${rel} belongs in the assembly repo`)
  }
  return errors
}

function accountChannelErrors(roots) {
  if (!roots.assemblyRoot) return []
  const commercial = loadCommercialCatalog()
  if (!commercial) return []
  const channels = channelsInScope(roots)
  const cnId = commercial.productAccountByRegion?.cn
  const intlId = commercial.productAccountByRegion?.intl
  const errors = []
  for (const channel of channels) {
    const plugins = channel.plugins || []
    const cn = plugins.includes(cnId)
    const intl = plugins.includes(intlId)
    if (channel.distribution === 'open' && (cn || intl)) {
      errors.push(`${channel.id} open channel includes an account plugin`)
    }
    if (channel.tier === 'player' && (cn || intl)) {
      errors.push(`${channel.id} player channel includes an account plugin`)
    }
    const product = channel.tier !== 'player' && channel.distribution !== 'open'
    if (product && channel.region === 'cn' && (!cn || intl)) {
      errors.push(`${channel.id} must include the domestic account plugin only`)
    }
    if (product && channel.region === 'intl' && (!intl || cn)) {
      errors.push(`${channel.id} must include the overseas account plugin only`)
    }
  }
  return errors
}

function pluginTypeLeakErrors(openRoot) {
  const declared = new Set()
  for (const { dir } of ownPluginEntries(openRoot)) {
    collectTypeNames(join(dir, 'android/src/main'), declared)
  }
  /** @type {string[]} */
  const errors = []
  const appRoot = join(openRoot, 'apps/mobile-shell/android/app/src')
  if (!existsSync(appRoot) || declared.size === 0) return errors
  const names = [...declared]
  const runtimeOnly = ['ai.onnxruntime', 'ai.djl.']
  walkTextFiles(appRoot, (file) => {
    const text = readFileSync(file, 'utf8')
    const inMain = file.includes('/src/main/')
    if (inMain) {
      for (const name of names) {
        if (new RegExp(`\\b${name}\\b`).test(text)) {
          errors.push(`${relative(openRoot, file)} names plugin type ${name}`)
        }
      }
    }
    for (const token of runtimeOnly) {
      if (text.includes(token)) {
        errors.push(`${relative(openRoot, file)} imports ${token}; that library stays on the engine plugin`)
      }
    }
  })
  return errors
}

function collectTypeNames(dir, out) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      collectTypeNames(full, out)
      continue
    }
    if (!name.endsWith('.kt') && !name.endsWith('.java')) continue
    const text = readFileSync(full, 'utf8')
    const pkg = text.match(/^package ([^\s]+)/m)?.[1] ?? ''
    if (!pkg.startsWith('app.sepzok.runtime.')) continue
    for (const match of text.matchAll(
      /^(?:(?:public|internal|data|enum|sealed|open|abstract)\s+)*(?:class|object|interface) ([A-Z][A-Za-z0-9_]*)/gm,
    )) {
      out.add(match[1])
    }
  }
}

function walkTextFiles(dir, visit) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) {
      walkTextFiles(full, visit)
      continue
    }
    if (name.endsWith('.kt') || name.endsWith('.java')) visit(full)
  }
}

function androidModuleErrors(roots) {
  const { expected, errors } = androidModuleMap(roots)
  const hostIdsPath = join(roots.openRoot, 'src/lib/androidHostPlugins.generated.ts')
  let hostIds = ''
  try {
    hostIds = readFileSync(hostIdsPath, 'utf8')
  } catch {
    errors.push(`missing ${hostIdsPath}; run node packages/plugin-tools/write-android-modules.mjs`)
  }
  if (hostIds && hostIds !== androidHostPluginModuleSource()) {
    errors.push(`${hostIdsPath} drifted; run node packages/plugin-tools/write-android-modules.mjs`)
  }
  const openPlugins = committedOpenPlugins(roots)
  errors.push(
    ...openAndroidDrift(roots.openRoot, expected, openPlugins, roots.assemblyRoot).map(
      (error) => `${error}; run node packages/plugin-tools/write-android-modules.mjs`,
    ),
  )
  errors.push(...externalAndroidDrift(roots, expected))
  errors.push(...pluginTypeLeakErrors(roots.openRoot))
  errors.push(...commercialSourceLeakErrors(roots.openRoot))
  errors.push(...pluginGuardErrors(roots))
  errors.push(...accountChannelErrors(roots))
  for (const rel of [
    'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
    'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
    ...GRADLE_MODULE_FILES,
  ]) {
    const text = readFileSync(join(roots.openRoot, rel), 'utf8')
    if (text.includes('RemindCore') || text.includes('AppUpdateCore')) {
      errors.push(`${rel} names a plugin type; the channel module registers it`)
    }
    for (const spec of Object.values(expected)) {
      if (text.includes(spec.entry)) {
        errors.push(`${rel} names ${spec.entry}; the channel build config selects it`)
      }
    }
  }
  return errors
}

export function assemblerOrderErrors(order, importIds) {
  /** @type {string[]} */
  const errors = []
  if (importIds.length !== order.length) {
    errors.push(`host plugin index has ${importIds.length} rows; the order list has ${order.length}`)
  }
  const limit = Math.max(order.length, importIds.length)
  for (let i = 0; i < limit; i += 1) {
    if (importIds[i] !== order[i]) {
      errors.push(`host plugin index position ${i + 1} is ${importIds[i] ?? 'missing'}, expected ${order[i] ?? 'nothing'}`)
      break
    }
  }
  return errors
}

/** Import path from the generated index at `indexRel` (repo relative) to a plugin file. */
function indexImportPath(openRoot, indexRel, file) {
  const rel = relative(dirname(join(openRoot, indexRel)), file).split('\\').join('/')
  return rel.startsWith('.') ? rel : `./${rel}`
}

function protocolWireSource(openRoot) {
  const files = ownPluginEntries(openRoot)
    .map(({ dir }) => join(dir, 'web', 'wire.ts'))
    .filter((file) => existsSync(file))
  const imports = files.map(
    (file, i) =>
      `import { protocolWire as wire${i} } from '${indexImportPath(openRoot, PROTOCOL_WIRES, file)}'`,
  )
  const names = files.map((_, i) => `wire${i}`).join(', ')
  return `${[
    '/** Generated wire index. Do not edit. */',
    "import type { ProtocolWire } from './protocolWireRegistry.ts'",
    ...imports,
    '',
    `export const PROTOCOL_WIRES: readonly ProtocolWire[] = [${names}]`,
  ].join('\n')}\n`
}

const CHAT_COMPLETIONS_PATH = '/chat/completions'
const CHAT_PATH_ROOTS = ['src', 'apps', 'gateway', 'scripts']
const CHAT_PATH_MIRRORS = new Set([
  'plugins/ai-protocol-openai/android/src/main/kotlin/app/sepzok/plugin/openai/OpenAiWire.kt',
  'plugins/ai-protocol-openai/apple/OpenAiWire.swift',
  'plugins/ai-protocol-openai/gateway/install.mjs',
])

function walkChatSources(dir, out) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (
      name === 'node_modules' ||
      name === 'dist' ||
      name === 'build' ||
      name === '.build' ||
      name === '.gradle' ||
      name === 'assets' ||
      name === 'www'
    ) {
      continue
    }
    const path = join(dir, name)
    const info = lstatSync(path)
    if (info.isSymbolicLink()) continue
    if (info.isDirectory()) walkChatSources(path, out)
    else if (/\.(ts|tsx|kt|swift|mjs|js)$/.test(name)) out.push(path)
  }
}

function chatPathValue(openRoot) {
  const wire = join(openRoot, 'plugins/ai-protocol-openai/web/wire.ts')
  if (!existsSync(wire)) return CHAT_COMPLETIONS_PATH
  const match = readFileSync(wire, 'utf8').match(/OPENAI_CHAT_COMPLETIONS_PATH = '([^']+)'/)
  return match ? match[1] : ''
}

function isChatPathTest(rel) {
  return (
    rel.endsWith('.test.ts') ||
    rel.endsWith('.test.tsx') ||
    rel.includes('/src/test/') ||
    rel.endsWith('Test.kt')
  )
}

/** Host source must use the protocol path, not a copied URL suffix. */
export function chatPathLiteralErrors(openRoot) {
  /** @type {string[]} */
  const errors = []
  const pathValue = chatPathValue(openRoot)
  if (!pathValue) {
    return ['plugins/ai-protocol-openai/web/wire.ts is missing OPENAI_CHAT_COMPLETIONS_PATH']
  }
  /** @type {string[]} */
  const files = []
  for (const rootName of CHAT_PATH_ROOTS) walkChatSources(join(openRoot, rootName), files)
  for (const file of files) {
    const rel = relative(openRoot, file)
    if (isChatPathTest(rel)) continue
    const count = readFileSync(file, 'utf8').split(pathValue).length - 1
    if (CHAT_PATH_MIRRORS.has(rel)) {
      if (count !== 1) {
        errors.push(`${rel} must state ${pathValue} once`)
      }
      continue
    }
    if (count > 0) {
      errors.push(`${rel} copies ${pathValue}; use OPENAI_CHAT_COMPLETIONS_PATH`)
    }
  }
  for (const rel of CHAT_PATH_MIRRORS) {
    if (CHAT_PATH_ROOTS.some((root) => rel.startsWith(`${root}/`))) continue
    const file = join(openRoot, rel)
    if (!existsSync(file)) {
      errors.push(`missing ${rel}`)
      continue
    }
    const count = readFileSync(file, 'utf8').split(pathValue).length - 1
    if (count !== 1) errors.push(`${rel} must state ${pathValue} once`)
  }
  return errors
}

const ANTHROPIC_MODEL_MIRRORS = [
  'plugins/ai-protocol-anthropic/web/wire.ts',
  'plugins/ai-protocol-anthropic/android/src/main/kotlin/app/sepzok/plugin/anthropic/AnthropicWire.kt',
  'plugins/ai-protocol-anthropic/apple/AnthropicWire.swift',
  'plugins/ai-protocol-anthropic/gateway/wire.mjs',
]

function deepseekPresetErrors(openRoot) {
  const manifestPath = join(openRoot, 'plugins/ai-preset-deepseek/plugin.json')
  const kotlinRel =
    'plugins/ai-preset-deepseek/android/src/main/kotlin/app/sepzok/plugin/deepseek/DeepSeekPresetPlugin.kt'
  if (!existsSync(manifestPath)) return [`missing ${manifestPath}`]
  let preset
  try {
    preset = JSON.parse(readFileSync(manifestPath, 'utf8')).preset
  } catch {
    return ['ai-preset-deepseek plugin.json is not valid JSON']
  }
  /** @type {string[]} */
  const errors = []
  const kotlinPath = join(openRoot, kotlinRel)
  if (!existsSync(kotlinPath)) return [`missing ${kotlinRel}`]
  const kotlin = readFileSync(kotlinPath, 'utf8')
  for (const field of ['baseUrl', 'defaultModel']) {
    const value = preset?.[field]
    if (!value) {
      errors.push(`ai-preset-deepseek preset is missing ${field}`)
      continue
    }
    if (kotlin.split(value).length - 1 !== 1) {
      errors.push(`${kotlinRel} must state ${value} once`)
    }
  }
  const appleRel = 'plugins/ai-preset-deepseek/apple/DeepSeekPreset.swift'
  const applePath = join(openRoot, appleRel)
  if (!existsSync(applePath)) {
    errors.push(`missing ${appleRel}`)
  } else {
    const apple = readFileSync(applePath, 'utf8')
    for (const field of ['baseUrl', 'defaultModel']) {
      const value = preset?.[field]
      if (value && apple.split(value).length - 1 !== 1) {
        errors.push(`${appleRel} must state ${value} once`)
      }
    }
  }
  const appRoot = join(openRoot, 'apps/mobile-shell/android/app/src/main')
  if (existsSync(appRoot)) {
    walkTextFiles(appRoot, (file) => {
      const text = readFileSync(file, 'utf8')
      for (const field of ['baseUrl', 'defaultModel']) {
        const value = preset?.[field]
        if (value && text.includes(value)) {
          errors.push(`${relative(openRoot, file)} copies ${value}; the DeepSeek preset owns it`)
        }
      }
    })
  }
  for (const rootName of [
    'apps/ios-shell/Sepzok',
    'apps/macos-store/Sources',
    'gateway/lib',
  ]) {
    walkOwnedSources(join(openRoot, rootName), (file) => {
      if (!file.endsWith('.swift')) return
      const text = readFileSync(file, 'utf8')
      for (const field of ['baseUrl', 'defaultModel']) {
        const value = preset?.[field]
        if (value && text.includes(value)) {
          errors.push(`${relative(openRoot, file)} copies ${value}; the DeepSeek preset owns it`)
        }
      }
    })
  }
  return errors
}

function walkOwnedSources(dir, visit) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    if (name === 'Pods' || name === 'Tests' || name === '.build' || name === 'build') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walkOwnedSources(path, visit)
    else visit(path)
  }
}

export function userSlotArchErrors(openRoot) {
  const file = join(
    openRoot,
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt',
  )
  if (!existsSync(file)) return ['missing UserModelSlots.kt']
  const text = readFileSync(file, 'utf8')
  const named = ['qwen', 'minicpm', 'gemma', 'llama', 'phi3', 'smollm']
  return named
    .filter((token) => text.includes(token))
    .map((token) => `UserModelSlots.kt still names ${token}; the chat engine plugin owns imported architectures`)
}

export function kernelOnDeviceVisionErrors(openRoot) {
  const root = join(openRoot, 'apps/mobile-shell/android/app/src/main')
  /** @type {string[]} */
  const errors = []
  walkOwnedSources(root, (file) => {
    if (!file.endsWith('.kt') && !file.endsWith('.java')) return
    const text = readFileSync(file, 'utf8')
    if (text.includes('startsWith("qwen")') || text.includes('contains("minicpm"')) {
      errors.push(`${relative(openRoot, file)} decides on-device vision; the chat engine plugin owns that`)
    }
  })
  return errors
}

/** Wire fallbacks must keep the Anthropic preset's default model, and nowhere else. */
export function anthropicDefaultModelErrors(openRoot) {
  const manifestPath = join(openRoot, 'plugins/ai-preset-anthropic/plugin.json')
  if (!existsSync(manifestPath)) return []
  let model = ''
  try {
    model = JSON.parse(readFileSync(manifestPath, 'utf8')).preset?.defaultModel || ''
  } catch {
    return ['ai-preset-anthropic plugin.json is not valid JSON']
  }
  if (!model) return ['ai-preset-anthropic preset is missing defaultModel']
  /** @type {string[]} */
  const errors = []
  const mirrors = new Set(ANTHROPIC_MODEL_MIRRORS)
  for (const rel of ANTHROPIC_MODEL_MIRRORS) {
    const file = join(openRoot, rel)
    if (!existsSync(file)) {
      errors.push(`missing ${rel}`)
      continue
    }
    const count = readFileSync(file, 'utf8').split(model).length - 1
    if (count !== 1) errors.push(`${rel} must state ${model} once`)
  }
  /** @type {string[]} */
  const files = []
  for (const rootName of ['src', 'apps', 'gateway', 'scripts', 'plugins']) {
    walkChatSources(join(openRoot, rootName), files)
  }
  for (const file of files) {
    const rel = relative(openRoot, file)
    if (rel.startsWith('plugins/ai-preset-anthropic/')) continue
    if (mirrors.has(rel) || isChatPathTest(rel) || rel.endsWith('.test.mjs')) continue
    const count = readFileSync(file, 'utf8').split(model).length - 1
    if (count > 0) errors.push(`${rel} copies ${model}; use the Anthropic preset`)
  }
  return errors
}

export function protocolWireErrors(openRoot) {
  const path = join(openRoot, PROTOCOL_WIRES)
  let recorded = ''
  try {
    recorded = readFileSync(path, 'utf8')
  } catch {
    return [`missing ${PROTOCOL_WIRES}`]
  }
  const expected = protocolWireSource(openRoot)
  if (recorded !== expected) {
    return [`${PROTOCOL_WIRES} drifted from plugins/*/web/wire.ts`]
  }
  return []
}

/** Plugin ids that ship a `web/preset.ts` across the own roots, sorted. */
function presetEntries(openRoot) {
  return ownPluginEntries(openRoot).filter(({ dir }) => existsSync(join(dir, 'web', 'preset.ts')))
}

function presetIds(openRoot) {
  return presetEntries(openRoot).map(({ id }) => id)
}

/** Preset plugins listed by at least one channel in this checkout. */
function installedPresetEntries(openRoot) {
  const installed = new Set()
  for (const channel of loadAllChannels({ openRoot, assemblyRoot: null, includeExternal: false })) {
    for (const id of channel.plugins || []) installed.add(id)
  }
  return presetEntries(openRoot).filter(({ id }) => installed.has(id))
}

/** Generated preset index: installed presets only, plus the catalog array. */
export function presetIndexSource(openRoot) {
  const entries = installedPresetEntries(openRoot)
  const lines = ['/** Generated preset index. Do not edit. */']
  const catalogs = entries.filter(({ dir }) => existsSync(join(dir, 'web', 'catalog.ts')))
  if (catalogs.length > 0) {
    lines.push("import type { ByokPresetCatalogEntry } from './byokPresetCatalog.ts'")
    catalogs.forEach(({ dir }, index) => {
      const file = join(dir, 'web', 'catalog.ts')
      lines.push(
        `import { catalogPreset as preset${index} } from '${indexImportPath(openRoot, PRESET_INDEX, file)}'`,
      )
    })
    lines.push('')
  }
  for (const { dir } of entries) {
    const file = join(dir, 'web', 'preset.ts')
    lines.push(`export * from '${indexImportPath(openRoot, PRESET_INDEX, file)}'`)
  }
  if (catalogs.length === 0) {
    lines.push('export const BYOK_PRESETS: readonly [] = []')
  } else {
    const names = catalogs.map((_, index) => `preset${index}`).join(', ')
    lines.push(`export const BYOK_PRESETS: readonly ByokPresetCatalogEntry[] = [${names}]`)
  }
  return `${lines.join('\n')}\n`
}

export function presetIndexErrors(openRoot) {
  const errors = []
  const entries = presetEntries(openRoot)
  const ids = entries.map(({ id }) => id)
  for (const { id, dir } of ownPluginEntries(openRoot)) {
    const manifestPath = join(dir, 'plugin.json')
    if (!existsSync(manifestPath)) continue
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch {
      continue
    }
    const slots = Array.isArray(manifest.slots) ? manifest.slots : []
    if (slots.includes('ai.preset') && !ids.includes(id)) {
      errors.push(`${id} declares ai.preset without web/preset.ts`)
    }
  }
  let defaults = 0
  for (const { id, dir } of entries) {
    const manifestPath = join(dir, 'plugin.json')
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch {
      errors.push(`${id} preset plugin is missing plugin.json`)
      continue
    }
    const slots = Array.isArray(manifest.slots) ? manifest.slots : []
    if (!slots.includes('ai.preset')) errors.push(`${id} has web/preset.ts but does not provide ai.preset`)
    if (!existsSync(join(dir, 'web', 'catalog.ts'))) {
      errors.push(`${id} preset plugin is missing web/catalog.ts`)
    }
    if (manifest.preset?.default === true) defaults += 1
    else if (!manifest.preset) errors.push(`${id} preset plugin has no preset record`)
  }
  if (ids.length > 0 && defaults !== 1) {
    errors.push(`preset plugins need exactly one default, found ${defaults}`)
  }
  const path = join(openRoot, PRESET_INDEX)
  let recorded = ''
  try {
    recorded = readFileSync(path, 'utf8')
  } catch {
    errors.push(`missing ${PRESET_INDEX}`)
    return errors
  }
  if (recorded !== presetIndexSource(openRoot)) {
    errors.push(`${PRESET_INDEX} drifted from plugins/*/web/preset.ts`)
  }
  return errors
}

function assemblerErrors(roots) {
  const openRoot = roots.openRoot
  const orderPath = join(openRoot, 'src/lib/capability/hostPlugins.order.json')
  const assembledPath = join(openRoot, 'src/lib/capability/hostPlugins.assembled.ts')
  /** @type {string[]} */
  const errors = []
  let order
  try {
    order = JSON.parse(readFileSync(orderPath, 'utf8'))
  } catch {
    return [`missing ${orderPath}`]
  }
  const assemblyPresent = Boolean(roots.assemblyRoot) && existsSync(join(roots.assemblyRoot, 'plugins'))
  const openFiles = []
  walkTs(join(openRoot, 'src/lib/capability/kernel-host-units'), openFiles)
  walkTs(join(openRoot, 'plugins'), openFiles)
  const assemblyFiles = []
  if (assemblyPresent) walkTs(join(roots.assemblyRoot, 'plugins'), assemblyFiles)
  const openIds = new Set(
    openFiles
      .filter((file) => file.includes('/host-units/') || file.includes('/kernel-host-units/'))
      .map((file) => file.match(/\/([^/]+)\.ts$/)?.[1])
      .filter(Boolean),
  )
  const assemblyIds = new Set(
    assemblyFiles
      .filter((file) => file.includes('/web/host-units/') && !file.endsWith('.test.ts'))
      .map((file) => file.match(/\/([^/]+)\.ts$/)?.[1])
      .filter(Boolean),
  )
  for (const id of assemblyIds) {
    if (openIds.has(id)) errors.push(`host unit ${id} is declared more than once`)
  }
  const seen = new Set([...openIds, ...assemblyIds])
  for (const id of order) {
    if (seen.has(id)) continue
    if (!assemblyPresent) continue
    errors.push(`host plugin order lists ${id}, but no unit file exports it`)
  }
  let assembled = ''
  try {
    assembled = readFileSync(assembledPath, 'utf8')
  } catch {
    return [`missing ${assembledPath}`]
  }
  if (assembled.includes('commercial-host-units')) {
    errors.push(`${assembledPath} still imports a commercial host unit snapshot`)
  }
  const importIds = [...assembled.matchAll(
    /(?:host-units|kernel-host-units)\/(?:[^'/]+\/)?([^'/]+)\.ts'/g,
  )].map((match) => match[1])
  const openOrder = order.filter((id) => openIds.has(id))
  errors.push(...assemblerOrderErrors(openOrder, importIds))
  return errors
}

function capabilityModuleErrors(openRoot) {
  const files = []
  for (const dir of ownPluginDirs(openRoot)) walkTs(dir, files)
  const modules = files.filter((file) => file.endsWith('/web/capability-modules.ts'))
  const assemblerPath = join(openRoot, CAPABILITY_ROWS)
  let text = ''
  try {
    text = readFileSync(assemblerPath, 'utf8')
  } catch {
    return [`missing ${CAPABILITY_ROWS}`]
  }
  const errors = []
  for (const file of modules) {
    const rel = relative(openRoot, file)
    if (!text.includes(rel)) {
      errors.push(`${rel} is not imported by ${CAPABILITY_ROWS}`)
    }
  }
  const assemblerDir = dirname(assemblerPath)
  for (const spec of importSpecs(text)) {
    if (!spec.includes('/web/capability-modules.ts')) continue
    const target = normalize(join(assemblerDir, spec))
    if (!existsSync(target)) errors.push(`${CAPABILITY_ROWS} imports missing ${spec}`)
  }
  const official = readFileSync(
    join(openRoot, 'src/lib/capability/modules/official.ts'),
    'utf8',
  )
  const mode = readFileSync(join(openRoot, 'src/lib/distribution/mode.ts'), 'utf8')
  for (const id of ['create.image', 'create.video', 'create.3d', 'create.gameAssets']) {
    if (official.includes(id)) {
      errors.push(`official capability modules still name ${id}`)
    }
    if (mode.includes(id)) errors.push(`mode.ts still special-cases ${id}`)
  }
  return errors
}

function pluginRouteErrors(openRoot) {
  const files = []
  for (const dir of ownPluginDirs(openRoot)) walkTs(dir, files)
  const routes = files.filter((file) => file.endsWith('/web/routes.ts'))
  const assemblerPath = join(openRoot, ROUTE_ROWS)
  let text = ''
  try {
    text = readFileSync(assemblerPath, 'utf8')
  } catch {
    return [`missing ${ROUTE_ROWS}`]
  }
  const errors = []
  for (const file of routes) {
    const rel = relative(openRoot, file)
    if (!text.includes(rel)) errors.push(`${rel} is not imported by ${ROUTE_ROWS}`)
    if (/^\s*import /m.test(readFileSync(file, 'utf8'))) {
      errors.push(`${rel} must be route data with no imports`)
    }
  }
  const assemblerDir = dirname(assemblerPath)
  for (const spec of importSpecs(text)) {
    if (!spec.includes('/web/routes.ts')) continue
    const target = normalize(join(assemblerDir, spec))
    if (!existsSync(target)) errors.push(`${ROUTE_ROWS} imports missing ${spec}`)
  }
  for (const rel of ['src/App.tsx', 'src/app/AppRouter.tsx']) {
    const page = readFileSync(join(openRoot, rel), 'utf8')
    for (const id of ['draw', 'voxel']) {
      if (page.includes(`module.${id}`) || page.includes(`isHostModuleEnabled('${id}')`)) {
        errors.push(`${rel} still decides ${id} with a kernel capability check`)
      }
      if (!page.includes(`pluginRouteEnabled('${id}')`)) {
        errors.push(`${rel} does not ask the ${id} plugin route`)
      }
    }
  }
  return errors
}

function drawScreenErrors(openRoot) {
  const errors = []
  const screenPath = join(openRoot, DRAW_SCREEN)
  const asmPath = join(openRoot, DRAW_SCREEN_ASM)
  const entryPath = join(openRoot, DRAW_ENTRY)
  if (!existsSync(screenPath)) errors.push(`missing ${DRAW_SCREEN}`)
  if (!existsSync(asmPath)) errors.push(`missing ${DRAW_SCREEN_ASM}`)
  if (!existsSync(entryPath)) errors.push(`missing ${DRAW_ENTRY}`)
  if (existsSync(join(openRoot, 'src/views/DrawView.tsx'))) {
    errors.push('src/views/DrawView.tsx is back in the kernel')
  }
  const asm = existsSync(asmPath) ? readFileSync(asmPath, 'utf8') : ''
  if (!asm.includes(DRAW_SCREEN)) {
    errors.push(`${DRAW_SCREEN} is not imported by ${DRAW_SCREEN_ASM}`)
  }
  const entry = existsSync(entryPath) ? readFileSync(entryPath, 'utf8') : ''
  const entryPointsAtAsm = importSpecs(entry).some((spec) => {
    if (!spec.startsWith('.')) return false
    return normalize(join(dirname(entryPath), spec)) === normalize(asmPath)
  })
  if (!entryPointsAtAsm) {
    errors.push(`${DRAW_ENTRY} does not re-export ${DRAW_SCREEN_ASM}`)
  }
  const screen = existsSync(screenPath) ? readFileSync(screenPath, 'utf8') : ''
  if (screen.includes('runDrawHostChat') || screen.includes('grantDraw')) {
    errors.push(`${DRAW_SCREEN} calls host services instead of receiving them`)
  }
  const srcFiles = []
  walkTs(join(openRoot, 'src'), srcFiles)
  for (const file of srcFiles) {
    const rel = relative(openRoot, file)
    if (rel === DRAW_SCREEN_ASM || rel === DRAW_ENTRY) continue
    for (const spec of importSpecs(readFileSync(file, 'utf8'))) {
      if (!spec.startsWith('.')) continue
      const target = normalize(join(dirname(file), spec))
      if (target === normalize(asmPath)) {
        errors.push(`${rel} imports the draw screen index`)
      }
    }
  }
  return errors
}

function editionCapErrors(openRoot) {
  const path = join(openRoot, 'docs/plugin-contract/pocket-bridge-edition-caps.json')
  const kotlin = readFileSync(
    join(openRoot, 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt'),
    'utf8',
  )
  const count = [...kotlin.matchAll(/\bEditionCaps\./g)].length
  let recorded
  try {
    recorded = JSON.parse(readFileSync(path, 'utf8')).calls
  } catch {
    return [`missing ${path}`]
  }
  if (count > recorded) {
    return [`PocketBridge EditionCaps calls grew from ${recorded} to ${count}; select the plugin in the channel module map`]
  }
  if (count < recorded) return [`PocketBridge EditionCaps calls fell to ${count}; lower ${path}`]
  return []
}

export function bridgeMethodErrors(openRoot) {
  const path = join(openRoot, 'docs/plugin-contract/bridge-method-count.json')
  const kotlin = readFileSync(
    join(openRoot, 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt'),
    'utf8',
  )
  const count = [...kotlin.matchAll(/@JavascriptInterface/g)].length
  let recorded
  try {
    recorded = JSON.parse(readFileSync(path, 'utf8')).pocketBridge
  } catch {
    return [`missing ${path}`]
  }
  if (count > recorded) return [`PocketBridge JavascriptInterface count grew from ${recorded} to ${count}`]
  if (count < recorded) return [`PocketBridge JavascriptInterface count fell to ${count}; lower ${path}`]
  return []
}

const NATIVE_PLATFORM_ORDER = ['android', 'ios', 'macos']

/**
 * Android module plus every top-level Swift file under apple/, ios/, and macos/.
 * Classification uses platformsFor so a file cannot be dropped from a platform it matches.
 * @param {string} pluginDir
 */
export function nativePlatformSources(pluginDir) {
  /** @type {{ sub: string, name: string, platforms: string[] }[]} */
  const files = []
  for (const sub of ['apple', 'ios', 'macos']) {
    const dir = join(pluginDir, sub)
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue
    for (const name of readdirSync(dir).sort()) {
      if (!name.endsWith('.swift')) continue
      const abs = join(dir, name)
      if (!statSync(abs).isFile()) continue
      files.push({ sub, name, platforms: platformsFor(sub, readFileSync(abs, 'utf8')) })
    }
  }
  const android = existsSync(join(pluginDir, 'android', 'build.gradle.kts'))
  const set = new Set(android ? ['android'] : [])
  for (const file of files) {
    for (const platform of file.platforms) set.add(platform)
  }
  return { android, files, implied: NATIVE_PLATFORM_ORDER.filter((platform) => set.has(platform)) }
}

/**
 * Declared platforms must equal the platforms implied by native sources.
 * A Swift file classified onto a platform that is not declared is an error.
 * @param {any} plugin
 * @returns {string[]}
 */
export function nativePlatformErrors(plugin) {
  if (!plugin?.dir) return []
  const { android, files, implied } = nativePlatformSources(plugin.dir)
  /** @type {string[]} */
  const errors = []
  const hasField = Object.prototype.hasOwnProperty.call(plugin, 'platforms')
  const declared = plugin.platforms
  if (implied.length === 0) {
    if (hasField) errors.push(`${plugin.id} has no native sources and must omit platforms`)
    return errors
  }
  const declaredList = Array.isArray(declared) ? declared : null
  const declaredSet = new Set(declaredList || [])
  for (const file of files) {
    for (const platform of file.platforms) {
      if (!declaredSet.has(platform)) {
        errors.push(
          `${plugin.id} ${file.sub}/${file.name} classifies as ${platform}, which platforms does not declare`,
        )
      }
    }
  }
  if (android && !declaredSet.has('android')) {
    errors.push(`${plugin.id} android/build.gradle.kts requires platforms to include android`)
  }
  if (!declaredList) {
    errors.push(`${plugin.id} must declare platforms ${implied.join(',')}`)
    return errors
  }
  if (new Set(declaredList).size !== declaredList.length) {
    errors.push(`${plugin.id} platforms lists a platform more than once`)
  }
  for (const platform of declaredList) {
    if (!NATIVE_PLATFORM_ORDER.includes(platform)) {
      errors.push(`${plugin.id} platforms has unknown value ${platform}`)
    } else if (!implied.includes(platform)) {
      errors.push(`${plugin.id} declares ${platform} without a source for it`)
    }
  }
  return errors
}

export async function checkPluginContract(roots = { openRoot, assemblyRoot }) {
  if (
    roots.assemblyRoot ||
    channelCatalogAvailable()
  ) {
    await ensureChannelCatalogLoaded()
  }
  if (roots.assemblyRoot) {
    roots = {
      ...roots,
      assemblyRoot: assemblyPathForGeneratedFiles(roots.openRoot, roots.assemblyRoot),
    }
  } else {
    roots = { ...roots, includeCommercialExternal: false }
  }
  /** @type {string[]} */
  const errors = []
  // Open-tier plugins feed the open capability tables. Commercial and staging plugins stay out of them.
  const openPlugins = new Map()
  const pluginsByRoot = loadPluginsByRoot(roots)
  for (const row of pluginsByRoot) {
    if (rootTier(row) !== 'open') continue
    for (const [id, plugin] of row.plugins) openPlugins.set(id, plugin)
  }
  const plugins = loadAllPlugins(roots)
  for (const [id, plugin] of plugins) {
    if (plugin.dir && !plugin.dir.endsWith(`/${id}`) && !plugin.dir.endsWith(`\\${id}`)) {
      errors.push(`${id} directory name must match the plugin id`)
    }
    errors.push(...validatePlugin(plugin, plugins))
    errors.push(...nativePlatformErrors(plugin))
  }
  errors.push(...distributionTierErrors(pluginsByRoot))
  for (const id of WIP_CAPABILITIES) {
    if ([...plugins.values()].some((plugin) => (plugin.provides || []).includes(id))) {
      errors.push(`${id} is unfinished and must not be provided by a plugin`)
    }
  }
  errors.push(...dependencyCycles(plugins))
  if ((roots.env ?? process.env).SEPZOK_PLUGIN_LOCK_VERIFY === '1') {
    errors.push(...pluginLockCommitErrors(lockCarrierPaths(pluginRoots(roots))))
  }
  const channels = loadAllChannels(roots)
  for (const channel of channels) {
    errors.push(...validateChannel(channel, plugins))
    if (channel.distribution === 'open') {
      for (const id of channel.plugins) {
        const plugin = plugins.get(id)
        if (plugin && plugin.distribution !== 'open') {
          errors.push(`${channel.id} open channel includes ${plugin.distribution} plugin ${id}`)
        }
      }
    }
  }
  for (const channel of channels) {
    if (channel.distribution !== 'open') continue
    try {
      capabilityTableForChannel(channel, openPlugins)
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }
  errors.push(...kernelImportErrors(roots.openRoot))
  errors.push(...surfaceErrors(roots.openRoot))
  errors.push(...bridgeMethodErrors(roots.openRoot))
  errors.push(...editionCapErrors(roots.openRoot))
  errors.push(...modeCallErrors(roots.openRoot))
  errors.push(...centralRegistryErrors(roots.openRoot, roots.assemblyRoot ?? null))
  try {
    errors.push(...kernelDriftErrors(diffNames(roots.openRoot)))
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err))
  }
  if (roots.assemblyRoot) {
    errors.push(...bridgeRoleErrors(roots.openRoot, roots.assemblyRoot))
  } else {
    errors.push(...externalBridgeErrors(roots.openRoot, null))
  }
  errors.push(...coverageErrors(roots.openRoot))
  errors.push(...assemblerErrors(roots))
  const { expected, errors: moduleErrors } = androidModuleMap(roots)
  errors.push(...moduleErrors)
  if (roots.assemblyRoot && pluginToolExtensionPresent('matrix-sync.mjs')) {
    const matrix = await loadMatrixSync()
    errors.push(...matrix.matrixContractErrors(roots, expected))
  } else if (pluginToolExtensionPresent('matrix-sync.mjs')) {
    const matrix = await loadMatrixSync()
    const { hostBundleErrors } = await import('./host-bundle-index.mjs')
    errors.push(...hostBundleErrors(roots.openRoot, null, matrix.profilesInScope({ openOnly: true })))
  } else {
    // The public tree ships no shipping catalog, so only external channels have bundles to compare.
    const { externalBundleOnlyErrors } = await import('./host-bundle-index.mjs')
    errors.push(...externalBundleOnlyErrors(roots.openRoot, null))
  }
  const scanFile = join(dirname(fileURLToPath(import.meta.url)), 'channel-build-scan.mjs')
  if (existsSync(scanFile)) {
    const scan = await import('./channel-build-scan.mjs')
    for (const doc of openGeneratedDocuments(roots.openRoot, expected, roots.assemblyRoot ?? null)) {
      errors.push(...scan.generatedChannelDocumentErrors(roots.openRoot, doc.path, doc.text))
    }
  } else {
    console.log('plugin check: no oss tooling; the denylist scan of generated channel documents is out of scope')
  }
  errors.push(...capabilityModuleErrors(roots.openRoot))
  errors.push(...pluginRouteErrors(roots.openRoot))
  errors.push(...drawScreenErrors(roots.openRoot))
  errors.push(...ondeviceModelCatalogErrors(roots.openRoot))
  errors.push(...ondevicePackCatalogErrors(roots.openRoot))
  errors.push(...speechBridgeErrors(roots.openRoot))
  errors.push(...absentCatalogErrors(roots.openRoot, roots.assemblyRoot ?? null))
  errors.push(...protocolWireErrors(roots.openRoot))
  errors.push(...chatPathLiteralErrors(roots.openRoot))
  errors.push(...anthropicDefaultModelErrors(roots.openRoot))
  errors.push(...deepseekPresetErrors(roots.openRoot))
  if (roots.assemblyRoot) errors.push(...appleTargetErrors(roots))
  errors.push(...appleShippingBakeErrors(roots.openRoot))
  errors.push(...kernelOnDeviceVisionErrors(roots.openRoot))
  errors.push(...userSlotArchErrors(roots.openRoot))
  errors.push(...presetIndexErrors(roots.openRoot))
  errors.push(...legacyIdErrors(plugins, roots.openRoot))
  // The generated table is committed in the open tree and covers open-tree plugins only (see write-generated.mjs).
  const legacyScope = loadAllPlugins({ ...roots, assemblyRoot: null, includeExternal: false })
  errors.push(...legacyIdsDriftErrors(roots.openRoot, legacyScope))
  const openPluginIds = new Set(legacyScope.keys())
  for (const [id, plugin] of plugins) {
    if (!openPluginIds.has(id) && Array.isArray(plugin.legacyIds) && plugin.legacyIds.length) {
      errors.push(`${id} declares legacyIds outside the open tree; only open-tree plugins may declare them`)
    }
  }
  errors.push(...androidModuleErrors(roots))
  if (!roots.assemblyRoot) {
    console.log('plugin check: no assembly root; commercial catalog, commercial absent catalogs, matrix contracts, and apple channel targets are out of scope')
  }
  errors.push(...guardErrors(roots))
  return errors
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const errors = await checkPluginContract()
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  console.log('plugin contract ok')
}
