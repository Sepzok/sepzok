import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { resolveAssemblyRoot } from '../assembly-root.mjs'
import { excludedFor, keyboardExcludedFor } from '../apple-exclusions.mjs'
import { deriveCapabilities, loadChannels, loadPlugins } from '../contract.mjs'
import { channelCatalogAvailable, loadChannelCatalog } from '../channel-catalog.mjs'
import { canonicalAssemblyRoot, canonicalOpenRoot, installTypes, loadAppleScheme, loadCommercialIdentity, mappedAbs, openRoot, platformsFor } from './apple-identity.mjs'
import { OPEN_APPLE_IDENTITY, readMacRuntimeIdentity } from './apple-identity.mjs'

// Android-only tooling imports shared Apple path helpers in public checkouts.
const externalCatalog = channelCatalogAvailable()
  ? await loadChannelCatalog()
  : null

function catalogForApple() {
  if (!externalCatalog) throw new Error('Apple generation requires the shipping catalog. Set SEPZOK_ASSEMBLY_ROOT.')
  return externalCatalog.buildCatalog()
}
function discoverAppleFiles(roots) {
  /** @type {any[]} */
  const files = []
  for (const root of [roots.openRoot, roots.assemblyRoot].filter(Boolean)) {
    const pluginsDir = join(root, 'plugins')
    if (!existsSync(pluginsDir)) continue
    for (const pluginId of readdirSync(pluginsDir).sort()) {
      for (const sub of ['apple', 'ios', 'macos']) {
        const dir = join(pluginsDir, pluginId, sub)
        if (!existsSync(dir) || !statSync(dir).isDirectory()) continue
        for (const name of readdirSync(dir).sort()) {
          if (!name.endsWith('.swift')) continue
          const abs = join(dir, name)
          if (!statSync(abs).isFile()) continue
          const source = readFileSync(abs, 'utf8')
          files.push({
            pluginId,
            name,
            abs,
            rel: relative(canonicalOpenRoot(roots.openRoot), mappedAbs(abs, roots.openRoot)),
            sub,
            platforms: platformsFor(sub, source),
            installTypes: installTypes(source),
          })
        }
      }
    }
  }
  return files
}

function isSwiftFilename(name) {
  return typeof name === 'string' && /^[^/\s]+\.swift$/.test(name) && !name.includes('..')
}

/** @param {any} spec @param {string} pluginId */
function keyboardSourceNames(spec, pluginId) {
  if (!spec || spec.keyboardSources == null) return []
  if (!Array.isArray(spec.keyboardSources)) {
    throw new Error(`${pluginId} keyboardSources must be an array of swift filenames`)
  }
  /** @type {string[]} */
  const names = []
  for (const name of spec.keyboardSources) {
    if (!isSwiftFilename(name)) {
      throw new Error(`${pluginId} keyboardSources must be an array of swift filenames`)
    }
    if (names.includes(name)) throw new Error(`${pluginId} lists keyboard source ${name} twice`)
    names.push(name)
  }
  return names
}

function readPluginXcode(pluginDir) {
  for (const sub of ['ios', 'apple', 'macos']) {
    const path = join(pluginDir, sub, 'xcode.json')
    if (!existsSync(path)) continue
    const spec = JSON.parse(readFileSync(path, 'utf8'))
    if (spec.embedScript) spec.embedScriptAbs = join(pluginDir, sub, spec.embedScript)
    keyboardSourceNames(spec, basename(pluginDir))
    return spec
  }
  return null
}

function pluginSpec(pluginId, plugins, pluginXcode) {
  const mapped = pluginXcode?.get?.(pluginId)
  if (mapped) return mapped
  const dir = plugins?.get?.(pluginId)?.dir
  return dir ? readPluginXcode(dir) : null
}

/**
 * Filenames declared for the keyboard extension, resolved to ios sources of plugins this channel lists.
 * @param {any} channel
 * @param {any[]} sources
 */
function resolveKeyboardSources(channel, sources, plugins, pluginXcode) {
  /** @type {any[]} */
  const picked = []
  const seen = new Set()
  for (const id of [...(channel.plugins || [])].sort()) {
    const spec = pluginSpec(id, plugins, pluginXcode)
    for (const name of keyboardSourceNames(spec, id)) {
      const file = sources.find((row) => row.pluginId === id && row.name === name)
      if (!file) throw new Error(`${channel.id} keyboard source ${name} is not an ios source of ${id}`)
      if (seen.has(name)) throw new Error(`${channel.id} keyboard source ${name} is listed twice`)
      seen.add(name)
      picked.push(file)
    }
  }
  return picked
}

function xcodeFor(channel, plugins, pluginXcode) {
  /** @type {string[]} */
  const conditions = []
  /** @type {string[]} */
  const lines = []
  let embedScriptAbs = ''
  for (const id of channel.plugins || []) {
    const spec = pluginSpec(id, plugins, pluginXcode)
    if (!spec) continue
    for (const cond of spec.conditions || []) conditions.push(cond)
    for (const line of spec.xcconfig || []) {
      if (/^\s*(\w*EXCLUDED_ARCHS|VALID_ARCHS|ARCHS)\b/.test(line)) {
        throw new Error(
          `${id} xcconfig narrows architectures (${line.trim()}); current simulators only run the host arch, gate device-only SDKs with [sdk=iphoneos*] instead`,
        )
      }
      lines.push(line)
    }
    if (spec.embedScriptAbs) {
      if (embedScriptAbs) throw new Error(`${channel.id} has two channel embed scripts`)
      embedScriptAbs = spec.embedScriptAbs
    }
  }
  return { conditions, lines, embedScriptAbs }
}

function capabilityList(channel, plugins, capabilityIds) {
  const { caps, extras } = deriveCapabilities(channel, plugins || new Map(), capabilityIds || [])
  const on = [
    ...Object.entries(caps).filter(([, value]) => value === 'on').map(([id]) => id),
    ...Object.keys(extras),
  ].sort()
  for (const id of on) {
    if (/[\s'"]/.test(id)) throw new Error(`${channel.id} capability ${id} cannot be baked`)
  }
  return on
}

function outputRoot(channel, roots) {
  if (channel.home === 'assembly') {
    if (!roots.assemblyRoot) throw new Error(`assembly channel ${channel.id} has no assembly root`)
    return join(roots.assemblyRoot, 'generated/apple', channel.platform)
  }
  if (channel.platform === 'macos') return join(roots.openRoot, 'apps/macos-store/Generated')
  return join(roots.openRoot, 'apps/ios-shell/Generated')
}

/**
 * @param {{ channels: any[], profiles: any[], files: any[], plugins?: Map<string, any>, pluginXcode?: Map<string, any>, capabilityIds?: string[], roots?: { openRoot: string, assemblyRoot: string }, commercialIdentity?: any, macIdentity?: ReturnType<typeof readMacRuntimeIdentity> }} input
 */
function buildAppleModel(input) {
  const roots = input.roots || { openRoot, assemblyRoot: resolveAssemblyRoot(openRoot) }
  const profileById = new Map(input.profiles.map((profile) => [profile.id, profile]))
  const apple = input.channels
    .filter((channel) => channel.platform === 'ios' || channel.platform === 'macos')
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
  /** @type {Record<string, any[]>} */
  const pool = { ios: [], macos: [] }
  for (const file of input.files) {
    for (const platform of file.platforms) pool[platform].push(file)
  }
  for (const platform of ['ios', 'macos']) {
    pool[platform].sort((a, b) => a.rel.localeCompare(b.rel) || a.name.localeCompare(b.name))
    const names = pool[platform].map((file) => file.name)
    const dup = names.find((name, index) => names.indexOf(name) !== index)
    if (dup) throw new Error(`two ${platform} plugin sources share the filename ${dup}`)
  }
    const shell = join(canonicalOpenRoot(roots.openRoot), 'apps/ios-shell')
    const channels = apple.map((channel) => {
    const profile = profileById.get(channel.id)
    if (!profile) throw new Error(`missing catalog profile ${channel.id}`)
    if (!profile.legalPack) throw new Error(`${channel.id} catalog profile has no legalPack`)
    const home = channel.home === 'assembly' ? 'assembly' : 'open'
    const selected = new Set(channel.plugins || [])
    const sources = pool[channel.platform].filter((file) => selected.has(file.pluginId))
    const keyboardSources = channel.platform === 'ios'
      ? resolveKeyboardSources(channel, sources, input.plugins, input.pluginXcode).map((file) => ({
        pluginId: file.pluginId,
        name: file.name,
        rel: file.rel,
        abs: file.abs,
      }))
      : []
    const install = [...new Set(sources.flatMap((file) => file.installTypes))].sort()
    const xcode = xcodeFor(channel, input.plugins, input.pluginXcode)
    const identity = identityForChannel(channel, home, input)
    const row = {
      ...channel,
      home,
      legalPack: profile.legalPack,
      applicationId: typeof channel.applicationId === 'string' ? channel.applicationId : null,
      plugins: [...selected].sort(),
      capabilities: capabilityList(channel, input.plugins, input.capabilityIds),
      conditions: xcode.conditions,
      xcconfigLines: xcode.lines,
      embedScriptRel: xcode.embedScriptAbs
        ? relative(shell, mappedAbs(xcode.embedScriptAbs, roots.openRoot)).split('\\').join('/')
        : '',
      identity,
      outRoot: '',
      sources: sources.map((file) => ({
        pluginId: file.pluginId,
        name: file.name,
        rel: file.rel,
        abs: file.abs,
      })),
      keyboardSources,
      installTypes: install,
      registerName: `${channel.id}.swift`,
    }
    row.outRoot = outputRoot(row, roots)
    return row
  })
  for (const platform of ['ios', 'macos']) {
    const rows = channels.filter((channel) => channel.platform === platform)
    const clash = [...new Set(rows.flatMap((channel) => channel.sources.map((file) => file.name)))]
      .find((name) => rows.some((channel) => channel.registerName === name))
    if (clash) throw new Error(`register file ${clash} collides with a plugin source`)
    const openRows = rows.filter((channel) => channel.home === 'open')
    for (const row of rows) {
      // Each home's project compiles only its own rows. The assembly project compiles every row.
      const own = row.home === 'open' ? openRows : rows
      row.excluded = excludedFor(row, own)
      row.fullExcluded = excludedFor(row, rows)
      if (platform === 'ios') {
        row.keyboardExcluded = keyboardExcludedFor(row, own)
        row.fullKeyboardExcluded = keyboardExcludedFor(row, rows)
      }
    }
  }
  return { channels, roots }
}


/** Plugin Swift filenames the open iOS app target compiles. */
function openAppPluginSourceNames(model) {
  return [...new Set(
    (model.channels || [])
      .filter((channel) => channel.platform === 'ios' && channel.home === 'open')
      .flatMap((channel) => (channel.sources || []).map((file) => file.name)),
  )].sort()
}

/** Keyboard Swift filenames the open keyboard target compiles. */
function openKeyboardSourceNames(model) {
  return [...new Set(
    (model.channels || [])
      .filter((channel) => channel.platform === 'ios' && channel.home === 'open')
      .flatMap((channel) => (channel.keyboardSources || []).map((file) => file.name)),
  )].sort()
}

function identityForChannel(channel, home, input) {
  if (channel.platform === 'macos') {
    const mac = input.macIdentity
    if (!mac?.keychainSecure) throw new Error(`missing mac identity for ${channel.id}`)
    return mac
  }
  // A channel that declares the current identity is a new App ID with no
  // previous-generation data, so it must not inherit the commercial stock.
  if (home === 'assembly' && channel.appleIdentity !== 'current') {
    const ios = input.commercialIdentity?.ios
    if (!ios) throw new Error(`missing commercial apple identity for ${channel.id}`)
    return ios
  }
  return OPEN_APPLE_IDENTITY
}

/** iOS channels that use the current identity rather than the commercial stock. */
function currentIosIdentityChannelIds(openRoot, assemblyRoot) {
  const ids = new Set()
  for (const dir of [join(openRoot, 'channels'), join(assemblyRoot, 'channels')]) {
    for (const channel of loadChannels(dir)) {
      if (channel.platform === 'ios' && channel.appleIdentity === 'current') ids.add(channel.id)
    }
  }
  return ids
}

function taggedChannels(dir, home) {
  return loadChannels(dir).map((channel) => ({ ...channel, home }))
}

function loadAppleModel(roots = {}) {
  const open = roots.openRoot || openRoot
  const found = roots.assemblyRoot ?? resolveAssemblyRoot(open)
  const assembly = found ? canonicalAssemblyRoot(open, found) : null
  const resolved = { openRoot: open, assemblyRoot: assembly }
  const channels = [
    ...taggedChannels(join(open, 'channels'), 'open'),
    ...(assembly ? taggedChannels(join(assembly, 'channels'), 'assembly') : []),
  ]
  const plugins = new Map([
    ...loadPlugins(join(open, 'plugins')),
    ...(assembly ? loadPlugins(join(assembly, 'plugins')) : []),
  ])
  const catalog = assembly ? catalogForApple() : { profiles: channels, capabilityIds: [] }
  const scheme = loadAppleScheme(assembly)
  const commercialIdentity = loadCommercialIdentity(assembly)
  const model = buildAppleModel({
    channels,
    profiles: catalog.profiles,
    files: discoverAppleFiles(resolved),
    plugins,
    capabilityIds: catalog.capabilityIds,
    roots: resolved,
    commercialIdentity,
    macIdentity: readMacRuntimeIdentity(open),
  })
  const apple = model.channels
  if (apple.some((channel) => channel.home === 'assembly' && channel.platform === 'ios') && !scheme.iosSchemeChannel) {
    throw new Error('assembly apple scheme is missing an iOS scheme channel')
  }
  if (apple.some((channel) => channel.home === 'assembly' && channel.platform === 'macos') && !scheme.macosLinkedChannel) {
    throw new Error('assembly apple scheme is missing a macOS linked channel')
  }
  for (const id of [scheme.iosSchemeChannel, scheme.macosLinkedChannel].filter(Boolean)) {
    if (!apple.some((channel) => channel.id === id)) throw new Error(`missing scheme channel ${id}`)
  }
  return { ...model, scheme }
}

export { discoverAppleFiles, isSwiftFilename, keyboardSourceNames, readPluginXcode, pluginSpec, resolveKeyboardSources, xcodeFor, capabilityList, outputRoot, buildAppleModel, openAppPluginSourceNames, openKeyboardSourceNames, identityForChannel, currentIosIdentityChannelIds, taggedChannels, loadAppleModel }
