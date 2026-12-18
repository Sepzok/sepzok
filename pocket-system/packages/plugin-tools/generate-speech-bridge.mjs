/**
 * Generated speech bridge: the kernel's single door to the speech plugins.
 *
 * Kernel files must not import `plugins/` directly (see kernelImportErrors in
 * check.mjs) and must not name plugin vocabulary (see kernel-mentions.mjs).
 * They import from `src/lib/speech/speechBridge.generated.ts` instead; this
 * file re-exports the exact names kernel consumes from the bridged plugin
 * modules. The surface is derived from kernel usage, rendered from the
 * plugin sources' own export tables — nothing is hand-listed twice.
 *
 * Run `node packages/plugin-tools/write-generated.mjs` to rewrite it.
 * `speechBridgeErrors` in check.mjs fails on drift.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'

export const SPEECH_BRIDGE_TS = 'src/lib/speech/speechBridge.generated.ts'

/**
 * Plugin modules the kernel may consume through the bridge. Extending this
 * list to a module that lives in a channel-excluded plugin is safe (the Vite
 * absent aliases still apply inside the bridge); anything kernel imports from
 * `plugins/` outside this list fails kernelImportErrors.
 */
export const SPEECH_BRIDGE_MODULES = [
  'plugins/composition-input/web/imeHost.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/emotionEngine.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/engine.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/infer.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/packLayout.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/packs.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts',
  'plugins/ondevice-engine-sherpa/web/ondevice/routes.ts',
  'plugins/speech-capture/web/gatewaySpeechInvoke.ts',
  'plugins/speech-capture/web/hostRecord.ts',
  'plugins/speech-capture/web/recordWav.ts',
  'plugins/speech-capture/web/useHostSpeech.ts',
  'plugins/speech-synthesis/web/playHostTts.ts',
  'plugins/speech-synthesis/web/ttsClipCache.ts',
]

/**
 * Names consumed through the bridge by assembly plugins outside the kernel
 * usage scan root (official provider host units). Kernel usage drives the
 * bridge; these declared names keep the assembly tree importing the same
 * single door, so nothing outside the kernel needs the deleted shim paths.
 */
export const SPEECH_BRIDGE_EXTRA_NAMES = [
  'SpeechRecognizeInvokeArgs',
  'SpeechSynthesisInvokeArgs',
  'ttsClipCacheAppIdFromArgs',
  'withTtsClipCache',
]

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

/** Files exempted from kernelImportErrors today stay out of the usage scan. */
const GENERATED_INDEX_EXEMPT = (rel) =>
  rel === 'src/lib/capability/hostPlugins.assembled.ts' ||
  rel.startsWith('src/lib/capability/hostPlugins.bundle-') ||
  rel.startsWith('src/lib/capability/modules/pluginCapabilityRows.') ||
  rel.startsWith('src/lib/capability/pluginRouteRows.') ||
  rel === 'src/lib/capability/drawScreen.assembled.tsx' ||
  rel === 'src/lib/llm/protocolWires.generated.ts' ||
  rel === 'src/lib/llm/presets.generated.ts' ||
  rel === 'src/lib/capability/registrars.assembled.ts' ||
  rel === 'src/lib/capability/modules/pluginModules.assembled.ts' ||
  (rel.startsWith('src/lib/capability/registrars.bundle-') && rel.endsWith('.generated.ts'))

function resolvesTo(file, spec, relTarget, root) {
  if (!spec.startsWith('.')) return false
  const target = normalize(join(dirname(file), spec))
  return normalize(join(root, relTarget)) === target
}

function parseNameList(inner) {
  return inner
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const typeOnly = /^type\s+/.test(part)
      const rest = part.replace(/^type\s+/, '')
      const alias = rest.split(/\s+as\s+/)
      return { name: alias[0].trim(), exportedAs: (alias[1] || alias[0]).trim(), typeOnly }
    })
    .filter((item) => item.name && item.name !== 'default')
}

/**
 * Export table of one plugin module.
 * `table`: name -> 'value' | 'type'.
 * `reexportOf`: name -> absolute path of the module it is re-exported from
 * (absent for names defined in this module, so a defining owner always beats
 * a re-exporting one when a name is exported by two bridged modules).
 * @param {string} abs
 * @param {Set<string>} seen
 */
function pluginExportTable(abs, seen = new Set()) {
  const table = new Map()
  const reexportOf = new Map()
  const locallyDefined = new Set()
  if (seen.has(abs)) return { table, reexportOf }
  seen.add(abs)
  const source = existsSync(abs) ? readFileSync(abs, 'utf8') : ''
  const put = (name, kind) => {
    if (!name || name === 'default') return
    if (kind === 'value') table.set(name, 'value')
    else if (!table.has(name)) table.set(name, kind)
  }
  const resolve = (spec) => {
    if (!spec.startsWith('.')) return null
    const target = normalize(join(dirname(abs), spec))
    return existsSync(target) ? target : null
  }
  const importSource = (name) => {
    for (const match of source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/gs)) {
      for (const item of parseNameList(match[1])) {
        if (item.name === name) return resolve(match[2])
      }
    }
    return null
  }
  // Re-exports and star exports resolve through their target files.
  for (const match of source.matchAll(/^export\s*(type\s+)?(?:\{([^}]*)\}|(\*))\s*from\s*['"]([^'"]+)['"]/gm)) {
    const statementTypeOnly = Boolean(match[1])
    const target = resolve(match[4])
    if (!target) continue
    const inner = pluginExportTable(target, seen)
    if (match[3]) {
      for (const [name, kind] of inner.table) {
        put(name, statementTypeOnly ? 'type' : kind)
        if (!reexportOf.has(name)) reexportOf.set(name, target)
      }
    } else {
      for (const item of parseNameList(match[2] || '')) {
        const kind = statementTypeOnly || item.typeOnly ? 'type' : (inner.table.get(item.name) ?? 'value')
        put(item.exportedAs, kind)
        reexportOf.set(item.exportedAs, target)
      }
    }
  }
  // Local export blocks: a name is a type only with declaration evidence in
  // this file, or an explicit `import type` / inline `type` import. A plain
  // `import { X }` says nothing about its kind.
  const typeDeclared = (name) =>
    new RegExp(`(?:interface|type)\\s+${name}\\b`).test(source) ||
    new RegExp(`^import\\s+type\\s*\\{[^}]*\\b${name}\\b`, 'm').test(source) ||
    new RegExp(`^import\\s*\\{[^}]*\\btype\\s+${name}\\b`, 'm').test(source)
  for (const match of source.matchAll(/^export(?!\s+type\s*\{)\s*\{([^}]*)\}(?!\s*from)/gm)) {
    for (const item of parseNameList(match[1])) {
      put(item.exportedAs, item.typeOnly || typeDeclared(item.name) ? 'type' : 'value')
      const from = importSource(item.name)
      if (from) reexportOf.set(item.exportedAs, from)
    }
  }
  for (const match of source.matchAll(/^export\s+type\s*\{([^}]*)\}/gm)) {
    for (const item of parseNameList(match[1])) put(item.exportedAs, 'type')
  }
  // Direct declarations.
  for (const match of source.matchAll(
    /^export\s+(?:declare\s+)?(type|interface)\s+(\w+)/gm,
  )) {
    put(match[2], 'type')
    locallyDefined.add(match[2])
  }
  for (const match of source.matchAll(
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|enum|namespace)\s*\*?\s*(\w+)/gm,
  )) {
    put(match[1], 'value')
    locallyDefined.add(match[1])
  }
  for (const match of source.matchAll(/^export\s+(?:declare\s+)?abstract\s+class\s+(\w+)/gm)) {
    put(match[1], 'value')
    locallyDefined.add(match[1])
  }
  for (const name of locallyDefined) reexportOf.delete(name)
  return { table, reexportOf }
}

/**
 * Names kernel expects from the bridge: static `from '<bridge>'` imports and
 * destructured dynamic `import('<bridge>')` bindings.
 * @returns {Set<string>}
 */
function kernelBridgeUsage(openRoot) {
  const usage = new Set()
  const files = []
  walkTs(join(openRoot, 'src'), files)
  for (const file of files) {
    const rel = relative(openRoot, file)
    if (/\.test\.(ts|tsx)$/.test(rel)) continue
    if (rel === SPEECH_BRIDGE_TS) continue
    if (GENERATED_INDEX_EXEMPT(rel)) continue
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(/import\s+(type\s+)?([\s\S]*?)\s+from\s+(['"])([^'"]+)\3/g)) {
      if (!resolvesTo(file, match[4], SPEECH_BRIDGE_TS, openRoot)) continue
      const clause = (match[2] || '').trim()
      if (clause.startsWith('*')) continue
      const open = clause.indexOf('{')
      const close = clause.indexOf('}')
      if (open < 0 || close < open) continue
      for (const item of parseNameList(clause.slice(open + 1, close))) usage.add(item.name)
    }
    for (const match of source.matchAll(
      /const\s*\{([^}]*)\}\s*=\s*await\s*import\(\s*(['"])([^'"]+)\2\s*\)/g,
    )) {
      if (!resolvesTo(file, match[3], SPEECH_BRIDGE_TS, openRoot)) continue
      for (const part of match[1].split(',')) {
        const name = part.trim().replace(/^type\s+/, '').split(':')[0].trim()
        if (name && name !== '...' && !name.startsWith('...')) usage.add(name)
      }
    }
    for (const match of source.matchAll(
      /^export\s*(type\s+)?\{([^}]*)\}\s*from\s+(['"])([^'"]+)\3/gm,
    )) {
      if (!resolvesTo(file, match[4], SPEECH_BRIDGE_TS, openRoot)) continue
      for (const item of parseNameList(match[2])) usage.add(item.name)
    }
  }
  return usage
}

/**
 * Render the bridge. Returns `{ text, errors }`; `text` is best-effort and
 * must be ignored when `errors` is non-empty.
 */
export function renderSpeechBridge(openRoot) {
  const errors = []
  const usage = kernelBridgeUsage(openRoot)
  for (const name of SPEECH_BRIDGE_EXTRA_NAMES) usage.add(name)
  const tables = new Map()
  for (const rel of SPEECH_BRIDGE_MODULES) {
    const abs = join(openRoot, rel)
    if (!existsSync(abs)) {
      errors.push(`speech bridge module missing: ${rel}`)
      continue
    }
    tables.set(rel, pluginExportTable(abs))
  }
  /** @type {Map<string, { values: Set<string>, types: Set<string> }>} */
  const byModule = new Map()
  for (const name of [...usage].sort()) {
    const owners = [...tables.entries()].filter(([, entry]) => entry.table.has(name))
    if (owners.length === 0) {
      errors.push(`kernel imports ${name} from the speech bridge but no bridged module exports it`)
      continue
    }
    // A re-exporting owner loses to the defining owner it proxies.
    let candidates = owners.filter(
      ([, entry]) => !owners.some(([otherRel]) => entry.reexportOf.get(name) === join(openRoot, otherRel)),
    )
    if (candidates.length === 0) candidates = owners
    if (candidates.length > 1) {
      errors.push(
        `kernel imports ${name} from the speech bridge but ${owners.map(([rel]) => rel).join(', ')} all export it`,
      )
      continue
    }
    const [rel, entry] = candidates[0]
    if (!byModule.has(rel)) byModule.set(rel, { values: new Set(), types: new Set() })
    const bucket = byModule.get(rel)
    if (entry.table.get(name) === 'type') bucket.types.add(name)
    else bucket.values.add(name)
  }
  if (errors.length) return { text: '', errors }
  const bridgeDir = dirname(join(openRoot, SPEECH_BRIDGE_TS))
  const lines = ['/** Generated by packages/plugin-tools/generate-speech-bridge.mjs — do not edit. */']
  for (const rel of [...byModule.keys()].sort()) {
    const { values, types } = byModule.get(rel)
    const spec = relative(bridgeDir, join(openRoot, rel)).split('\\').join('/')
    if (values.size) lines.push(`export { ${[...values].sort().join(', ')} } from '${spec}'`)
    if (types.size) lines.push(`export type { ${[...types].sort().join(', ')} } from '${spec}'`)
  }
  return { text: `${lines.join('\n')}\n`, errors: [] }
}

export function speechBridgeErrors(openRoot) {
  const path = join(openRoot, SPEECH_BRIDGE_TS)
  let recorded = ''
  try {
    recorded = readFileSync(path, 'utf8')
  } catch {
    return [`missing ${SPEECH_BRIDGE_TS}`]
  }
  const { text, errors } = renderSpeechBridge(openRoot)
  if (errors.length) return errors
  if (recorded !== text) {
    return [`${SPEECH_BRIDGE_TS} drifted from kernel bridge usage: run node packages/plugin-tools/write-generated.mjs`]
  }
  return []
}

export function writeSpeechBridge(openRoot) {
  const { text, errors } = renderSpeechBridge(openRoot)
  if (errors.length) throw new Error(errors.join('\n'))
  writeFileSync(join(openRoot, SPEECH_BRIDGE_TS), text)
  return SPEECH_BRIDGE_TS
}
