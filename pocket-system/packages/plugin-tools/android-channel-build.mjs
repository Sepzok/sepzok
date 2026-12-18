/**
 * Channel manifests become one Gradle input per region.
 * Open regions land in the Android project's generated directory.
 * Commercial regions, repository URLs, and identity pairings land in the assembly repo.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { canonicalCheckout, stableCheckoutPath } from './worktree-path.mjs'
import { DEV_SESSION_FILE_NAME, downloadStopAction } from './channel-ids.mjs'
import { loadAllPlugins, loadChannelsByRoot, loadPluginsByRoot, pluginRoots } from './plugin-roots.mjs'
import { rootTier } from './plugin-lock.mjs'
import { WIP_CAPABILITIES } from './catalog.mjs'
import { capabilityTableForChannel } from '../../scripts/lib/channel-surface.mjs'
import { loadChannelCatalog } from './channel-catalog.mjs'

function identityCapabilities(capabilities) {
  return capabilities || {}
}

let commercialCapabilityKeysForGradle = () => {
  throw new Error('Commercial Android channel build needs the shipping profiles extension (assembly checkout).')
}
let partitionCapabilities = (openRoot, assemblyRoot) => {
  if (assemblyRoot) {
    throw new Error('Commercial shipping profiles extension is not loaded. Set SEPZOK_ASSEMBLY_ROOT.')
  }
  return { allIds: [], openIds: [], commercialIds: [] }
}
let stripCommercialCapabilityFields = (capabilities) => identityCapabilities(capabilities)
let catalogReady = false

export async function ensureChannelCatalogLoaded() {
  if (catalogReady) return
  const sp = await loadChannelCatalog()
  if (sp.ensureShippingMatrixBindings) await sp.ensureShippingMatrixBindings()
  commercialCapabilityKeysForGradle = sp.commercialCapabilityKeysForGradle
  partitionCapabilities = sp.partitionCapabilities
  stripCommercialCapabilityFields = sp.stripCommercialCapabilityFields
  catalogReady = true
}

export { downloadStopAction }

const OPEN_REGIONS = new Set(['oss', 'oss-x'])
const FLAVORS = ['full', 'store', 'dev', 'player']
const ARCHIVE_FLAVORS = ['store', 'full']
const BUILD_FIELDS = new Set([
  'fullManifest',
  'fullExtraRes',
  'storeExtraRes',
  'devResFirst',
  'devShareManifest',
  'embedPackTemplate',
  'updateHost',
])
export const OFFICIAL_HOST_SUFFIX_FILE = 'android/generated/official-host-suffixes.json'
const REFUSE_PROFILE_ID = 'android-oss-sideload'

export function devSessionFileName() {
  return DEV_SESSION_FILE_NAME
}

/** Gradle dev flavor + debug build type. */
export function resolveDevDebugProfileId(region) {
  if (region === 'oss-x') return 'android-oss-x-dev'
  if (region === 'oss') return 'android-oss-dev'
  if (region === 'intl') return 'android-intl-dev'
  if (region === 'cn') return 'android-cn-dev'
  throw new Error(
    `resolveDevDebugProfileId 需要 region（cn、intl、oss、oss-x），收到 ${JSON.stringify(region ?? '')}`,
  )
}

function cap(value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function mergeTask(flavor, type) {
  return `merge${cap(flavor)}${cap(type)}Assets`
}

export function loadBuildExtras(assemblyRoot) {
  const path = join(assemblyRoot, 'android/build-extras.json')
  if (!existsSync(path)) throw new Error(`missing ${path}`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function loadShelf(assemblyRoot, extras) {
  const rel = extras.shelfHostFile
  if (!rel) throw new Error('build extras missing shelfHostFile')
  const path = join(assemblyRoot, rel)
  if (!existsSync(path)) throw new Error(`missing ${path}`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** Suffixes for the open channel build. Empty when no assembly shelf is present. */
export function injectedHostSuffixes(assemblyRoot) {
  if (!assemblyRoot) return []
  const shelf = loadShelf(assemblyRoot, loadBuildExtras(assemblyRoot))
  return hostSuffixList(shelf)
}

function hostSuffixList(shelf) {
  if (!Array.isArray(shelf?.hostSuffixes)) throw new Error('host suffixes must be a list')
  return shelf.hostSuffixes
}

function posixRelative(fromDir, absPath) {
  const rel = relative(fromDir, absPath).split('\\').join('/')
  return rel.startsWith('.') ? rel : `./${rel}`
}

function emittedRoots(openRoot, assemblyRoot) {
  const canon = canonicalCheckout(openRoot)
  const android = join(canon, 'apps/mobile-shell/android')
  if (!assemblyRoot) return { android, assembly: assemblyRoot }
  const real = existsSync(assemblyRoot) ? realpathSync(assemblyRoot) : assemblyRoot
  return { android, assembly: stableCheckoutPath(real, canon) }
}

function channelBuild(profile) {
  if (profile.build == null) return {}
  if (typeof profile.build !== 'object' || Array.isArray(profile.build)) {
    throw new Error(`${profile.id} build must be an object`)
  }
  for (const key of Object.keys(profile.build)) {
    if (!BUILD_FIELDS.has(key)) throw new Error(`${profile.id} build has unknown field ${key}`)
  }
  return profile.build
}

function overlayFor(profile, extras) {
  const build = channelBuild(profile)
  const row = {}
  if (typeof build.fullManifest === 'string' && build.fullManifest) row.fullManifest = build.fullManifest
  if (Array.isArray(build.fullExtraRes)) row.fullExtraRes = [...build.fullExtraRes]
  if (Array.isArray(build.storeExtraRes)) row.storeExtraRes = [...build.storeExtraRes]
  if (typeof build.devResFirst === 'string' && build.devResFirst) row.devResFirst = build.devResFirst
  if (typeof build.devShareManifest === 'string' && build.devShareManifest) {
    row.devShareManifest = build.devShareManifest
  }
  if (build.embedPackTemplate === true) row.embedPackTemplate = true
  if (typeof build.updateHost === 'string' && build.updateHost) row.updateHostDefault = build.updateHost
  const regionExtra = extras.regions?.[profile.region] || {}
  if (regionExtra.updateHostDefault) {
    throw new Error(`${profile.region} update host belongs on the channel build.updateHost`)
  }
  if (regionExtra.updateHostEnv) row.updateHostEnv = regionExtra.updateHostEnv
  if (regionExtra.ignoreManifestUrlEnv === true) row.ignoreManifestUrlEnv = true
  const prefix = profile.updatePrefix ? String(profile.updatePrefix).replace(/^\/+|\/+$/g, '') : ''
  if (prefix && !row.updateHostDefault) {
    throw new Error(`${profile.id} has update prefix ${prefix} and no build.updateHost`)
  }
  if (!prefix && OPEN_REGIONS.has(profile.region)) row.updateUrlEmpty = true
  if (!row.updateHostEnv && !row.updateUrlEmpty && extras.defaultUpdateHostEnv) {
    row.updateHostEnv = extras.defaultUpdateHostEnv
  }
  return row
}

function extraManifests(kind, overlay, commercial, extras, openRoot, assemblyRoot) {
  if (!commercial) return []
  /** @type {string[]} */
  const rels = []
  if (kind === 'dev' && extras.legacyDevManifest) rels.push(extras.legacyDevManifest)
  if (kind === 'full' && !overlay.fullManifest && extras.legacyFullManifest) {
    rels.push(extras.legacyFullManifest)
  }
  const emitted = emittedRoots(openRoot, assemblyRoot)
  return rels.map((rel) => posixRelative(emitted.android, join(emitted.assembly, rel)))
}

function distributionRow(profile, kind, fullProfile, overlay, extras, openRoot, assemblyRoot) {
  let applicationId = String(profile.applicationId || '')
  if (kind === 'store' && fullProfile && profile.id === fullProfile.id) {
    applicationId = `${applicationId}.unused.store`
  }
  const prefix = profile.updatePrefix ? String(profile.updatePrefix).replace(/^\/+|\/+$/g, '') : ''
  const commercial = !OPEN_REGIONS.has(profile.region)
  if (Array.isArray(profile.officialHostSuffixes) && profile.officialHostSuffixes.length > 0) {
    throw new Error(`${profile.id} must not embed officialHostSuffixes`)
  }
  const refuse = profile.id === REFUSE_PROFILE_ID
  const bridgeIds = extras.identityBridgeApplicationIds || []
  let capabilities = profile.capabilities || {}
  let commercialCapabilityKeys = {}
  const { commercialIds } = partitionCapabilities(openRoot, assemblyRoot)
  if (OPEN_REGIONS.has(profile.region)) {
    capabilities = stripCommercialCapabilityFields(capabilities, commercialIds)
    commercialCapabilityKeys = {}
  } else {
    commercialCapabilityKeys = commercialCapabilityKeysForGradle(capabilities, commercialIds)
  }
  return {
    profileId: profile.id,
    tier: profile.tier || '',
    applicationId,
    versionSuffix: profile.versionSuffix || '',
    capabilities,
    commercialCapabilityKeys,
    legalPack: profile.legalPack || '',
    launcherGlyph: profile.launcherGlyph || null,
    updatePrefix: prefix,
    updateHostDefault: overlay.updateHostDefault || '',
    bakedHost: overlay.updateUrlEmpty ? '' : overlay.updateHostDefault || '',
    updateHostEnv: overlay.updateHostEnv || '',
    manifestUrlEnv: overlay.updateUrlEmpty ? '' : extras.manifestUrlEnv || '',
    ignoreManifestUrlEnv: overlay.ignoreManifestUrlEnv === true,
    updateUrlEmpty: overlay.updateUrlEmpty === true,
    fullManifest: overlay.fullManifest || '',
    fullExtraRes: overlay.fullExtraRes || [],
    storeExtraRes: overlay.storeExtraRes || [],
    devResFirst: overlay.devResFirst || '',
    devShareManifest: overlay.devShareManifest || '',
    embedPackTemplate: overlay.embedPackTemplate === true,
    extraManifests: extraManifests(kind, overlay, commercial, extras, openRoot, assemblyRoot),
    officialHostSuffixes: [],
    officialHostRefuseProfile: refuse ? profile.id : '',
    identityBridge: bridgeIds.includes(applicationId),
  }
}

function insideOpenTree(openRoot, androidRoot, projectDir) {
  const root = resolve(openRoot)
  const abs = resolve(androidRoot, String(projectDir || ''))
  if (abs === root || abs.startsWith(`${root}/`)) return true
  // The community checkout mounts its public plugins from the sibling repository.
  const mount = join(root, 'plugins')
  return existsSync(mount) && existsSync(abs) &&
    realpathSync(abs).startsWith(realpathSync(mount) + '/')
}

function testPlugins(moduleMap, included, androidRoot, openRoot) {
  /** @type {Record<string, { projectDir: string }>} */
  const out = {}
  for (const id of Object.keys(moduleMap).sort()) {
    if (included[id]) continue
    const spec = moduleMap[id]
    if (!insideOpenTree(openRoot, androidRoot, spec.projectDir)) continue
    out[id] = { projectDir: spec.projectDir }
  }
  return out
}

function pluginsFor(moduleMap, profileIds, adsOmitIds) {
  /** @type {Record<string, any>} */
  const out = {}
  for (const id of Object.keys(moduleMap).sort()) {
    const spec = moduleMap[id]
    const channels = (spec.channels || []).filter((channel) => profileIds.has(channel))
    if (!channels.length) continue
    const row = {
      channels,
      projectDir: spec.projectDir,
      register: spec.register,
    }
    if (adsOmitIds.has(id)) row.adsNetwork = true
    out[id] = row
  }
  return out
}

/** The shipping-absence check belongs to the private assembly checkout; an open-only build has nothing to check. */
function archiveGuards(embedPackTemplate, absenceCheck, region) {
  /** @type {any[]} */
  const rows = []
  for (const flavor of ARCHIVE_FLAVORS) {
    for (const buildType of ['debug', 'release']) {
      rows.push({
        action: 'assemble',
        flavor,
        buildType,
        glob: `outputs/apk/${flavor}/${buildType}/*.apk`,
        elf16k: flavor === 'store',
        engines: true,
        absence: absenceCheck,
        noPackTemplate: flavor === 'store' || !embedPackTemplate,
        noExternalFileImport:
          absenceCheck && region === 'cn' && flavor === 'store',
      })
    }
  }
  rows.push({
    action: 'bundle',
    flavor: 'store',
    buildType: 'release',
    glob: `outputs/bundle/store${cap('release')}/*.aab`,
    elf16k: true,
    engines: true,
    absence: absenceCheck,
    noPackTemplate: true,
    noExternalFileImport: absenceCheck && region === 'cn',
  })
  return rows
}

function assetMergeTasks() {
  /** @type {string[]} */
  const names = []
  for (const flavor of ['full', 'store', 'dev']) {
    for (const type of ['debug', 'release']) names.push(mergeTask(flavor, type))
  }
  return names
}

function installSessionTasks() {
  return ['full', 'store', 'dev']
}

/** Open dev-debug rows have no channel file. Commercial rows are passed in by the catalog owner. */
const OPEN_DEV_DEBUG_PROFILES = [
  {
    id: 'android-oss-dev',
    platform: 'android',
    region: 'oss',
    tier: 'dev',
    channel: 'dev',
    applicationId: 'com.sepzok.app.oss.debug',
    versionSuffix: '-o-d',
    legalPack: 'en',
  },
  {
    id: 'android-oss-x-dev',
    platform: 'android',
    region: 'oss-x',
    tier: 'dev',
    channel: 'dev',
    applicationId: 'com.sepzok.app.oss.x.debug',
    versionSuffix: '-ox-d',
    legalPack: 'en',
  },
]

/**
 * @param {object} input
 * @param {string} input.region
 * @param {any[]} input.profiles
 * @param {Record<string, Record<string, string>>} input.resolve
 * @param {Record<string, any>} input.moduleMap
 * @param {any} input.extras
 * @param {any} input.shelf
 * @param {string} input.androidRoot
 * @param {string} input.assemblyRoot
 * @param {string} input.openRoot
 */
export function regionDocument(input) {
  const { region, profiles, resolve: profileResolve, moduleMap, extras, androidRoot, assemblyRoot, openRoot, extraProfiles, partial, optionalDev } = input
  const byId = new Map()
  for (const profile of [...OPEN_DEV_DEBUG_PROFILES, ...(extraProfiles || []), ...profiles]) {
    if (profile.platform === 'android') byId.set(profile.id, profile)
  }
  /** @type {Record<string, any>} */
  const distributions = {}
  /** @type {Set<string>} */
  const profileIds = new Set()
  for (const kind of FLAVORS) {
    const id = profileResolve[kind]?.[region]
    // A partial document (one external channel) carries only the flavors it claims.
    if (!id && partial) continue
    // Preview manifests live in the assembly checkout, so an open-only document has no dev flavor.
    if (!id && optionalDev && kind === 'dev') continue
    if (!id) throw new Error(`resolve has no ${region} profile for ${kind}`)
    const profile = byId.get(id)
    if (!profile) throw new Error(`catalog missing ${id}`)
    profileIds.add(id)
    const fullId = profileResolve.full?.[region]
    const fullProfile = fullId ? byId.get(fullId) : null
    distributions[kind] = distributionRow(
      profile,
      kind,
      fullProfile,
      overlayFor(profile, extras),
      extras,
      openRoot,
      assemblyRoot,
    )
  }
  const devDist = distributions.dev
  if (devDist) {
    const debugId = profileResolve.dev?.debug?.[region]
    if (!debugId) throw new Error(`resolve has no ${region} devDebug profile for dev distribution`)
    const debugProfile = byId.get(debugId)
    if (!debugProfile) throw new Error(`catalog missing devDebug profile ${debugId}`)
    const applicationId = String(debugProfile.applicationId || '').trim()
    if (!applicationId) throw new Error(`${debugId} has no applicationId for devDebug`)
    devDist.devDebug = {
      profileId: debugProfile.id,
      applicationId,
      versionSuffix: debugProfile.versionSuffix || '',
      tier: debugProfile.tier || '',
      channel: debugProfile.channel || '',
    }
  }
  const commercial = !OPEN_REGIONS.has(region)
  const embed = distributions.full?.embedPackTemplate === true
  const adsOmitIds = new Set(extras.adsOmitPluginIds || [])
  const emitted = emittedRoots(openRoot, assemblyRoot)
  return {
    region,
    repositories: commercial ? extras.repositories || [] : [],
    devSessionFile: devSessionFileName(),
    downloadStopLlm: downloadStopAction('llm'),
    downloadStopImage: downloadStopAction('image'),
    handoverPairings: commercial ? extras.handoverPairings || [] : [],
    contractSources: commercial
      ? [posixRelative(emitted.android, join(emitted.assembly, 'android/generated/kotlin'))]
      : [],
    plugins: pluginsFor(moduleMap, profileIds, adsOmitIds),
    testPlugins: testPlugins(
      moduleMap,
      pluginsFor(moduleMap, profileIds, adsOmitIds),
      androidRoot,
      openRoot,
    ),
    distributions,
    assetMergeTasks: assetMergeTasks(),
    installSessionTasks: installSessionTasks(),
    archiveGuards: archiveGuards(embed, Boolean(assemblyRoot), region),
  }
}

export function outputPath(roots, region) {
  if (region === 'oss') {
    return join(roots.openRoot, 'apps/mobile-shell/android/generated/channel-build.json')
  }
  if (region === 'oss-x') {
    return join(roots.openRoot, 'apps/mobile-shell/android/generated/channel-build-oss-x.json')
  }
  return join(roots.assemblyRoot, 'android/generated', `channel-build-${region}.json`)
}

function bridgeDocument(cnDocument, extras) {
  const id = (extras.identityBridgeApplicationIds || [])[0]
  if (!id) throw new Error('build extras missing identityBridgeApplicationIds')
  const next = JSON.parse(JSON.stringify(cnDocument))
  next.distributions.full.applicationId = id
  next.distributions.full.identityBridge = true
  return next
}

function withChannelBuild(roots, profiles) {
  const builds = new Map()
  // External channels keep their own `build` on the profile; committed lookups never read external roots.
  const rows = pluginRoots({
    openRoot: roots.openRoot,
    assemblyRoot: roots.assemblyRoot ?? null,
    includeExternal: false,
  })
  for (const channel of rows.flatMap((row) => readChannelFiles(join(row.path, 'channels')))) {
    if (channel.build == null) continue
    builds.set(channel.id, channel.build)
  }
  return profiles.map((profile) => {
    if (!builds.has(profile.id)) return profile
    return { ...profile, build: builds.get(profile.id) }
  })
}

export function documentsFor(roots, moduleMap, profiles, resolve, injected = null) {
  const extras = injected?.extras ?? loadBuildExtras(roots.assemblyRoot)
  const shelf = injected?.shelf ?? loadShelf(roots.assemblyRoot, extras)
  profiles = withChannelBuild(roots, profiles)
  const androidRoot = join(roots.openRoot, 'apps/mobile-shell/android')
  const regions = [...new Set(profiles.filter((profile) => profile.platform === 'android').map((profile) => profile.region))].sort()
  /** @type {{ path: string, document: any }[]} */
  const files = []
  let cn = null
  for (const region of regions) {
    const document = regionDocument({
      region,
      profiles,
      resolve,
      moduleMap,
      extras,
      shelf,
      androidRoot,
      assemblyRoot: roots.assemblyRoot,
      openRoot: roots.openRoot,
      extraProfiles: injected?.extraProfiles,
      partial: injected?.partial === true,
      optionalDev: injected?.optionalDev === true,
    })
    if (region === 'cn') cn = document
    files.push({ path: outputPath(roots, region), document })
  }
  if (cn && roots.assemblyRoot) {
    files.push({
      path: join(roots.assemblyRoot, 'android/generated/channel-build-id-bridge.json'),
      document: bridgeDocument(cn, extras),
    })
  } else if (regions.some((region) => !OPEN_REGIONS.has(region))) {
    throw new Error('missing cn channel document')
  }
  return files
}

export function readChannelFiles(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')))
}

export function channelEdition(profile, resolve) {
  if (profile.platform !== 'android') return null
  const gradleFlavors = FLAVORS.filter((flavor) => resolve[flavor]?.[profile.region] === profile.id)
  if (gradleFlavors.length === 0) return null
  const legalPack = profile.legalPack || ''
  if (!legalPack) throw new Error(`${profile.id} has no legalPack`)
  if (!profile.capabilities || typeof profile.capabilities !== 'object') {
    throw new Error(`${profile.id} has no capabilities`)
  }
  return {
    legalPack,
    launcherGlyph: profile.launcherGlyph ?? null,
    updatePrefix: profile.updatePrefix || '',
    capabilities: profile.capabilities,
    gradleFlavors,
  }
}

function requireEdition(channel) {
  if (!channel.legalPack) throw new Error(`${channel.id} has no legalPack`)
  if (!channel.capabilities || typeof channel.capabilities !== 'object') {
    throw new Error(`${channel.id} has no capabilities`)
  }
  if (!Array.isArray(channel.gradleFlavors) || channel.gradleFlavors.length === 0) {
    throw new Error(`${channel.id} has no gradleFlavors`)
  }
}

/**
 * An open channel without a recorded `capabilities` snapshot takes its cells from
 * `plugins` and each plugin's `provides`, the same derivation the open surface uses.
 * Committed documents read the open and assembly roots only; an external channel
 * (`external: true`) also reads external plugins so its own plugins derive the same way.
 */
function withDerivedCapabilities(channel, roots, external) {
  if (channel.distribution !== 'open') return channel
  if (channel.capabilities !== undefined && roots.assemblyRoot) return channel
  const plugins = new Map()
  for (const row of loadPluginsByRoot({
    openRoot: roots.openRoot,
    assemblyRoot: null,
    includeExternal: external,
    includeCommercialExternal: false,
  })) {
    if (rootTier(row) !== 'open') continue
    for (const [id, plugin] of row.plugins) plugins.set(id, plugin)
  }
  if (channel.capabilities === undefined) {
    return { ...channel, capabilities: capabilityTableForChannel(channel, plugins) }
  }
  // An open checkout has no private partition. Keep only capabilities owned
  // by its plugins (including external ones for an external build) or reserved.
  const provided = new Set(WIP_CAPABILITIES)
  for (const plugin of plugins.values()) {
    for (const id of plugin.provides) provided.add(id)
  }
  const capabilities = {}
  for (const [id, state] of Object.entries(channel.capabilities)) {
    if (provided.has(id)) capabilities[id] = state
    else if (state !== 'off') throw new Error(`${channel.id} enables unknown capability ${id}`)
  }
  return { ...channel, capabilities }
}

export function documentsFromChannels(roots, moduleMap, channels, options = {}) {
  const external = options.external === true
  const android = channels.filter((channel) => channel.platform === 'android')
  const edition = []
  for (const raw of android) {
    const flavored = Array.isArray(raw.gradleFlavors) && raw.gradleFlavors.length > 0
    if (!flavored && !OPEN_REGIONS.has(raw.region)) continue
    const channel = withDerivedCapabilities(raw, roots, external)
    requireEdition(channel)
    edition.push(channel)
  }
  const resolve = { full: {}, store: {}, dev: {}, player: {} }
  for (const channel of edition) {
    for (const flavor of channel.gradleFlavors) {
      if (!Object.prototype.hasOwnProperty.call(resolve, flavor)) {
        throw new Error(`${channel.id} unknown gradle flavor ${flavor}`)
      }
      const taken = resolve[flavor][channel.region]
      if (taken) throw new Error(`${channel.region} ${flavor} is claimed by ${taken} and ${channel.id}`)
      resolve[flavor][channel.region] = channel.id
    }
  }
  resolve.dev.debug = {}
  for (const region of ['cn', 'intl', 'oss', 'oss-x']) {
    resolve.dev.debug[region] = resolveDevDebugProfileId(region)
  }
  const commercial = edition.some((channel) => !OPEN_REGIONS.has(channel.region))
  let extras
  let shelf
  if (commercial) {
    if (!roots.assemblyRoot) throw new Error('commercial android channels need an assembly root')
    extras = loadBuildExtras(roots.assemblyRoot)
    shelf = loadShelf(roots.assemblyRoot, extras)
  } else {
    if (options.hostSuffixes != null) {
      throw new Error('host suffixes belong in the assembly shelf, not the channel document call')
    }
    extras = {
      regions: {},
      adsOmitPluginIds: [],
      identityBridgeApplicationIds: [],
      handoverPairings: [],
      repositories: [],
    }
    shelf = { hostSuffixes: [], primary: {} }
  }
  return documentsFor(roots, moduleMap, edition, resolve, {
    extras,
    shelf,
    extraProfiles: options.extraProfiles,
    partial: external,
    optionalDev: !roots.assemblyRoot && !external,
  })
}

export function openAndroidChannels(openRoot, assemblyRoot = null) {
  const own = readChannelFiles(join(openRoot, 'channels')).filter(
    (channel) => channel.platform === 'android' && OPEN_REGIONS.has(channel.region),
  )
  if (!assemblyRoot) return own
  const preview = readChannelFiles(join(assemblyRoot, 'channels')).filter(
    (channel) =>
      channel.platform === 'android' &&
      channel.distribution === 'open' &&
      channel.channel === 'release' &&
      OPEN_REGIONS.has(channel.region),
  )
  const ids = new Set(own.map((channel) => channel.id))
  for (const channel of preview) {
    if (ids.has(channel.id)) {
      throw new Error(`${channel.id} preview manifest is in the public channel root and the assembly checkout`)
    }
  }
  return [...own, ...preview]
}

function compareDocuments(files) {
  /** @type {string[]} */
  const errors = []
  for (const file of files) {
    const next = stableJson(file.document)
    const now = existsSync(file.path) ? readFileSync(file.path, 'utf8') : ''
    if (now !== next) errors.push(`channel build drift ${file.path}`)
  }
  return errors
}

export function officialHostSuffixDocument(assemblyRoot) {
  if (!assemblyRoot) throw new Error('official host suffixes need an assembly root')
  return {
    profileId: REFUSE_PROFILE_ID,
    suffixes: injectedHostSuffixes(assemblyRoot),
  }
}

function openChannelFiles(openRoot, moduleMap, assemblyRoot = null) {
  const channels = openAndroidChannels(openRoot, assemblyRoot)
  const ownIds = new Set(loadAllPlugins({ openRoot, assemblyRoot: null, includeExternal: false }).keys())
  for (const channel of channels) {
    for (const id of channel.plugins || []) {
      if (moduleMap[id] && !ownIds.has(id)) {
        throw new Error(`${channel.id} open channel names plugin ${id} from outside the open tree; name it in its own channel`)
      }
    }
  }
  return documentsFromChannels({ openRoot, assemblyRoot: assemblyRoot ?? null }, moduleMap, channels)
}

export function syncOpenAndroidFiles(writeJson, writeText, openRoot, moduleMap, openPlugins, assemblyRoot = null) {
  const files = openChannelFiles(openRoot, moduleMap, assemblyRoot)
  for (const file of files) writeJson(file.path, file.document)
  if (assemblyRoot) {
    writeJson(join(assemblyRoot, OFFICIAL_HOST_SUFFIX_FILE), officialHostSuffixDocument(assemblyRoot))
  }
  const sessionFile = devSessionFileName()
  const xmlDir = join(openRoot, 'apps/mobile-shell/android/generated/backup-rules/xml')
  writeText(join(xmlDir, 'backup_rules.xml'), backupRulesXml(sessionFile))
  writeText(join(xmlDir, 'data_extraction_rules.xml'), extractionRulesXml(sessionFile))
  writeText(
    join(
      openRoot,
      'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/GeneratedContracts.kt',
    ),
    contractKotlin('GeneratedContracts', methodMapOf(openPlugins, openRoot), false),
  )
}

/** Open channel documents as written to disk, for the denylist scan that runs where the oss tooling exists. */
export function openGeneratedDocuments(openRoot, moduleMap, assemblyRoot = null) {
  const sessionFile = devSessionFileName()
  const xmlDir = join(openRoot, 'apps/mobile-shell/android/generated/backup-rules/xml')
  return [
    ...openChannelFiles(openRoot, moduleMap, assemblyRoot).map((file) => ({
      path: file.path,
      text: stableJson(file.document),
    })),
    { path: join(xmlDir, 'backup_rules.xml'), text: backupRulesXml(sessionFile) },
    { path: join(xmlDir, 'data_extraction_rules.xml'), text: extractionRulesXml(sessionFile) },
  ]
}

export function openAndroidDrift(openRoot, moduleMap, openPlugins, assemblyRoot = null) {
  /** @type {string[]} */
  const errors = []
  let files = []
  try {
    files = openChannelFiles(openRoot, moduleMap, assemblyRoot)
    errors.push(...compareDocuments(files))
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  if (assemblyRoot) {
    const suffixPath = join(assemblyRoot, OFFICIAL_HOST_SUFFIX_FILE)
    const next = stableJson(officialHostSuffixDocument(assemblyRoot))
    const now = existsSync(suffixPath) ? readFileSync(suffixPath, 'utf8') : ''
    if (now !== next) errors.push(`official host suffix drift ${suffixPath}`)
  }
  const sessionFile = devSessionFileName()
  const xmlDir = join(openRoot, 'apps/mobile-shell/android/generated/backup-rules/xml')
  for (const [name, text] of [
    ['backup_rules.xml', backupRulesXml(sessionFile)],
    ['data_extraction_rules.xml', extractionRulesXml(sessionFile)],
  ]) {
    const path = join(xmlDir, name)
    const now = existsSync(path) ? readFileSync(path, 'utf8') : ''
    if (now !== text) errors.push(`backup rules drift ${path}`)
  }
  const kotlinPath = join(
    openRoot,
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/GeneratedContracts.kt',
  )
  const kotlin = contractKotlin('GeneratedContracts', methodMapOf(openPlugins, openRoot), false)
  const now = existsSync(kotlinPath) ? readFileSync(kotlinPath, 'utf8') : ''
  if (now !== kotlin) errors.push(`contract drift ${kotlinPath}`)
  return errors
}

export function commercialAndroidDocuments(roots, moduleMap, extraProfiles = []) {
  const channels = [
    ...readChannelFiles(join(roots.openRoot, 'channels')),
    ...readChannelFiles(join(roots.assemblyRoot, 'channels')),
  ]
  return documentsFromChannels(roots, moduleMap, channels, { extraProfiles }).filter(
    (file) => !OPEN_REGIONS.has(file.document.region),
  )
}

export function commercialAndroidDrift(roots, moduleMap, extraProfiles = []) {
  try {
    return compareDocuments(commercialAndroidDocuments(roots, moduleMap, extraProfiles))
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
}

/**
 * Android channels declared in external roots, with the root that owns each file.
 * @returns {{ root: string, channel: any }[]}
 */
export function externalAndroidChannels(roots) {
  const assemblyRoot = roots.assemblyRoot ?? null
  /** @type {Set<string> | null} */
  const skipCommercialRoots = !assemblyRoot
    ? new Set(
        pluginRoots({ openRoot: roots.openRoot, assemblyRoot })
          .filter((row) => row.role === 'external' && row.tier === 'commercial')
          .map((row) => row.path),
      )
    : null
  /** @type {{ root: string, channel: any }[]} */
  const out = []
  for (const row of loadChannelsByRoot({ openRoot: roots.openRoot, assemblyRoot })) {
    if (row.role !== 'external') continue
    if (skipCommercialRoots?.has(row.root)) continue
    for (const channel of row.channels) {
      if (channel.platform === 'android') out.push({ root: row.root, channel })
    }
  }
  return out
}

/** Contract for an external Android channel. Empty when the channel is valid. */
export function externalAndroidChannelErrors(channel) {
  const id = channel?.id || 'channel'
  /** @type {string[]} */
  const errors = []
  if (channel?.distribution !== 'open') {
    errors.push(`${id} external Android channel needs distribution "open", found ${JSON.stringify(channel?.distribution ?? null)}`)
  }
  if (!OPEN_REGIONS.has(channel?.region)) {
    errors.push(
      `${id} external Android channel uses region ${JSON.stringify(channel?.region ?? null)}; external channels build only oss or oss-x (commercial regions need the assembly root)`,
    )
  }
  if (!Array.isArray(channel?.gradleFlavors) || channel.gradleFlavors.length === 0) {
    errors.push(`${id} external Android channel needs a non-empty gradleFlavors list, for example ["full"]`)
  } else {
    for (const flavor of channel.gradleFlavors) {
      if (!FLAVORS.includes(flavor)) errors.push(`${id} unknown gradle flavor ${flavor}`)
    }
  }
  return errors
}

/**
 * The build document for one external Android channel, isolated from the open and assembly channels.
 * Returns the file path under the owning external root and the document.
 */
export function externalAndroidDocument(roots, moduleMap, channelId) {
  const found = externalAndroidChannels(roots)
  const hit = found.find((row) => row.channel.id === channelId)
  if (!hit) {
    const known = found.map((row) => row.channel.id).sort()
    throw new Error(
      `no external Android channel ${channelId}; external Android channels found: ${known.length ? known.join(', ') : 'none'}`,
    )
  }
  const errors = externalAndroidChannelErrors(hit.channel)
  if (errors.length) throw new Error(errors.join('\n'))
  const [file] = documentsFromChannels({ openRoot: roots.openRoot, assemblyRoot: null }, moduleMap, [hit.channel], {
    external: true,
  })
  return {
    path: join(hit.root, 'generated/android', `channel-build-${channelId}.json`),
    document: overlayOnRegionDocument(roots, moduleMap, hit.channel.region, file.document),
    gradleFlavors: hit.channel.gradleFlavors,
  }
}

/**
 * The Android build configures every flavor of a document, so an external channel ships as its
 * open region's document with the flavors it claims replaced and its plugin modules added.
 * The flavors it leaves alone keep the open region's rows and stay unbuilt.
 */
function overlayOnRegionDocument(roots, moduleMap, region, external) {
  const base = openChannelFiles(roots.openRoot, moduleMap, roots.assemblyRoot ?? null).find((file) => file.document.region === region)
  if (!base) throw new Error(`no open ${region} Android document to build an external channel on`)
  const document = JSON.parse(JSON.stringify(base.document))
  Object.assign(document.distributions, external.distributions)
  const plugins = { ...document.plugins }
  for (const [id, row] of Object.entries(external.plugins)) {
    const prior = plugins[id]
    plugins[id] = prior
      ? { ...prior, channels: [...new Set([...prior.channels, ...row.channels])].sort() }
      : row
  }
  document.plugins = Object.fromEntries(Object.entries(plugins).sort(([a], [b]) => a.localeCompare(b)))
  document.testPlugins = Object.fromEntries(
    Object.entries(document.testPlugins || {}).filter(([id]) => !document.plugins[id]),
  )
  return document
}

/** Drift of every external Android channel document; a missing file counts as drift. */
export function externalAndroidDrift(roots, moduleMap) {
  /** @type {string[]} */
  const errors = []
  for (const { channel } of externalAndroidChannels(roots)) {
    try {
      const file = externalAndroidDocument(roots, moduleMap, channel.id)
      for (const error of compareDocuments([file])) {
        errors.push(`${error}; run npm run android:external -- ${channel.id} --write-only`)
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }
  return errors
}

export function stableJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`
}

export function writeChannelDocuments(files) {
  for (const file of files) {
    mkdirSync(dirname(file.path), { recursive: true })
    writeFileSync(file.path, stableJson(file.document))
  }
}

export function channelBuildDrift(roots, moduleMap, profiles, resolve) {
  /** @type {string[]} */
  const errors = []
  let files = []
  try {
    files = documentsFor(roots, moduleMap, profiles, resolve)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  for (const file of files) {
    const next = stableJson(file.document)
    const now = existsSync(file.path) ? readFileSync(file.path, 'utf8') : ''
    if (now !== next) errors.push(`channel build drift ${file.path}`)
  }
  return errors
}

export function methodMapOf(plugins, openRoot = null) {
  /** @type {Record<string, string[]>} */
  const out = {}
  for (const plugin of plugins) {
    let names = (plugin.api?.methods || []).map((method) => method.name)
    if (!names.length && openRoot) {
      const apiPath = join(openRoot, 'plugins', plugin.id, 'api.json')
      if (!existsSync(apiPath)) continue
      const doc = JSON.parse(readFileSync(apiPath, 'utf8'))
      names = (doc.methods || []).map((method) => method.name).filter(Boolean)
    }
    if (names.length) out[plugin.id] = names
  }
  return out
}

export function contractKotlin(objectName, methodMap, install) {
  const lines = Object.keys(methodMap)
    .sort()
    .map((id) => `        "${id}" to setOf(${methodMap[id].map((name) => `"${name}"`).join(', ')}),`)
  const installFn = install
    ? `
    fun install() {
        ContractExtras.methods = methods
        ContractExtras.absentJson = CommercialAbsent.JSON
    }
`
    : ''
  return `package app.sepzok.plugin

/** Generated from plugin api.json. Do not edit. */
object ${objectName} {
    val methods: Map<String, Set<String>> = mapOf(
${lines.join('\n')}
    )${installFn}
}
`
}

function backupExcludes(sessionFile) {
  return [
    ['sharedpref', 'pocket_secure_store.xml'],
    ['sharedpref', 'open_app_replica.xml'],
    ['sharedpref', 'sepzok_mine.xml'],
    ['file', 'pocket-gateway'],
    ['file', 'pocket-gateway/credentials.json'],
    ['file', 'pocket-gateway/session.json'],
    ['file', sessionFile],
    ['file', 'dev-llm.json'],
    ['root', 'app_webview'],
  ]
}

function excludeTags(sessionFile) {
  return backupExcludes(sessionFile)
    .map(([domain, path]) => `    <exclude domain="${domain}" path="${path}" />`)
    .join('\n')
}

export function backupRulesXml(sessionFile) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  Auto Backup rules for Android 11 and lower.
  Paths come from SecureStoreCore, GatewayStore, OpenAppReplicaCore, WebViewBackup, and the dev session file.
  sharedpref path is the SharedPreferences file (preference name + .xml).
  file paths are relative to Context.getFilesDir().
-->
<full-backup-content>
${excludeTags(sessionFile)}
</full-backup-content>
`
}

export function extractionRulesXml(sessionFile) {
  const tags = excludeTags(sessionFile)
  return `<?xml version="1.0" encoding="utf-8"?>
<!--
  Cloud backup and device transfer for Android 12 and higher.
  A missing device-transfer section would transfer every app file.
  Paths match backup_rules.xml.
-->
<data-extraction-rules>
    <cloud-backup>
${tags}
    </cloud-backup>
    <device-transfer>
${tags}
    </device-transfer>
</data-extraction-rules>
`
}

export function writeBackupRules(openRoot) {
  const dir = join(openRoot, 'apps/mobile-shell/android/generated/backup-rules/xml')
  mkdirSync(dir, { recursive: true })
  const sessionFile = devSessionFileName()
  writeFileSync(join(dir, 'backup_rules.xml'), backupRulesXml(sessionFile))
  writeFileSync(join(dir, 'data_extraction_rules.xml'), extractionRulesXml(sessionFile))
}
