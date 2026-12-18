import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { appleBakedIdentityErrors, applyApple, iosConfigurationName } from './generate-apple.mjs'
import { openChannelCopiesDir } from './apple-exclusions.mjs'

export function collectApplePluginFiles(pluginRoot) {
  /** @type {{ pluginId: string, name: string, platforms: string[] }[]} */
  const files = []
  if (!existsSync(pluginRoot)) return files
  for (const pluginId of readdirSync(pluginRoot)) {
    for (const sub of ['apple', 'ios', 'macos']) {
      const dir = join(pluginRoot, pluginId, sub)
      if (!existsSync(dir) || !statSync(dir).isDirectory()) continue
      for (const name of readdirSync(dir)) {
        if (!name.endsWith('.swift')) continue
        const abs = join(dir, name)
        if (!statSync(abs).isFile()) continue
        files.push({
          pluginId,
          name,
          platforms: appleFilePlatforms(sub, readFileSync(abs, 'utf8')),
        })
      }
    }
  }
  return files
}

function appleFilePlatforms(subdir, source) {
  if (/^import AppKit\b/m.test(source)) return ['macos']
  if (subdir === 'macos') return ['macos']
  if (subdir === 'ios' || /^import UIKit\b/m.test(source)) return ['ios']
  return ['ios', 'macos']
}

export function channelPluginSet(roots, id) {
  for (const dir of [join(roots.openRoot, 'channels'), join(roots.assemblyRoot, 'channels')]) {
    const path = join(dir, `${id}.json`)
    if (!existsSync(path)) continue
    try {
      return { set: new Set(JSON.parse(readFileSync(path, 'utf8')).plugins || []) }
    } catch {
      return { error: `${id} channel is not valid JSON` }
    }
  }
  return { error: `missing channel ${id}` }
}

export function xcconfigList(text, key) {
  const match = text.match(new RegExp(`^${key} = (.*)$`, 'm'))
  if (!match || !match[1].trim()) return []
  return match[1].trim().split(/\s+/)
}

export function appleMembershipErrors(label, channelId, listed, files, compiled) {
  /** @type {string[]} */
  const errors = []
  const platform = label === 'macos' ? 'macos' : 'ios'
  for (const file of files) {
    if (!file.platforms.includes(platform)) continue
    const on = compiled.has(file.name)
    if (listed.has(file.pluginId) && !on) {
      errors.push(`${label} ${channelId} lists ${file.pluginId} but does not compile ${file.name}`)
    }
    if (!listed.has(file.pluginId) && on) {
      errors.push(`${label} ${channelId} compiles ${file.name} without listing ${file.pluginId}`)
    }
  }
  return errors
}

export function macTargetNames(dir) {
  if (!existsSync(dir)) return { missing: true, names: [], broken: [] }
  /** @type {string[]} */
  const names = []
  /** @type {string[]} */
  const broken = []
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.swift')) continue
    const link = join(dir, name)
    if (!lstatSync(link).isSymbolicLink() || !existsSync(link)) broken.push(name)
    else names.push(name)
  }
  return { missing: false, names, broken }
}

export function macPackageErrors(text) {
  /** @type {string[]} */
  const errors = []
  if (!text.includes('Generated/targets/\\(channel)')) {
    errors.push('Package.swift does not compile the channel target')
  }
  if (!text.includes('Generated/active-Info.plist')) {
    errors.push('Package.swift does not use the active channel Info.plist')
  }
  if (/Generated\/channels\/\$\(channel\)-Info\.plist/.test(text) || /macos-(cn|intl)-Info\.plist/.test(text)) {
    errors.push('Package.swift bakes a channel Info.plist')
  }
  return errors
}

export function bakedAppleScriptErrors(openRoot) {
  const pkgPath = join(openRoot, 'package.json')
  if (!existsSync(pkgPath)) return ['missing package.json']
  const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts || {}
  /** @type {string[]} */
  const errors = []
  for (const name of ['build:ios', 'build:macos']) {
    if (String(scripts[name] || '').includes('VITE_SHIPPING_PROFILE_ID=')) {
      errors.push(`${name} still bakes a shipping profile`)
    }
  }
  return errors
}

export function podConfigurationErrors(podfileText, channelIds, podsDir, schemeChannel = '') {
  /** @type {string[]} */
  const errors = []
  if (!podfileText) return ['missing Podfile']
  if (
    /:integrate_targets\s*=>\s*false/.test(podfileText) &&
    !/post_install[\s\S]*copy_resources_script_input_files_path/.test(podfileText)
  ) {
    errors.push('Podfile turns integration off without writing the per-configuration resource lists')
  }
  /** @type {{ name: string, variant: string }[]} */
  const configs = []
  for (const id of channelIds) {
    for (const variant of ['debug', 'release']) {
      configs.push({ name: iosConfigurationName(id, variant, schemeChannel), variant })
    }
  }
  for (const config of configs) {
    const mapped = new RegExp(`'${config.name}'\\s*=>\\s*:${config.variant}`)
    if (!mapped.test(podfileText)) {
      errors.push(`Podfile does not map ${config.name} to :${config.variant}`)
    }
  }
  // CocoaPods omits resource scripts and file lists for an empty target.
  if (!podsDir || !existsSync(podsDir) || !/^\s*pod\s+['"]/m.test(podfileText)) return errors
  const support = join(podsDir, 'Target Support Files/Pods-Sepzok')
  for (const config of configs) {
    for (const kind of ['input', 'output']) {
      const name = `Pods-Sepzok-resources-${config.name}-${kind}-files.xcfilelist`
      if (!existsSync(join(support, name))) {
        errors.push(`missing Pods resource list ${name}`)
      }
    }
  }
  return errors
}

export function appleGeneratedFileDrift(openRoot, file) {
  const disk = existsSync(file.path) ? readFileSync(file.path, 'utf8') : ''
  if (disk === file.contents) return ''
  return `apple generated file was edited: ${relative(openRoot, file.path)}`
}

export function appleGeneratedDrift(roots) {
  const plist = join(roots.openRoot, 'apps/macos-store/Sources/SepzokStore/Info.plist')
  if (!existsSync(plist)) return []
  let rendered
  try {
    rendered = applyApple(roots)
  } catch (err) {
    return [`apple assemble cannot regenerate: ${err.message}`]
  }
  /** @type {string[]} */
  const errors = []
  for (const file of rendered.files) {
    const error = appleGeneratedFileDrift(roots.openRoot, file)
    if (error) errors.push(error)
  }
  const pbxPath = join(roots.openRoot, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')
  if (readFileSync(pbxPath, 'utf8') !== rendered.pbx) {
    errors.push('apple generated file was edited: apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')
  }
  if (readFileSync(plist, 'utf8') !== rendered.plist) {
    errors.push('apple generated file was edited: apps/macos-store/Sources/SepzokStore/Info.plist')
  }
  const iosPlist = join(roots.openRoot, 'apps/ios-shell/Sepzok/Info.plist')
  if (readFileSync(iosPlist, 'utf8') !== rendered.iosPlist) {
    errors.push('apple generated file was edited: apps/ios-shell/Sepzok/Info.plist')
  }
  return errors
}

export function appleShippingBakeErrors(openRoot) {
  const files = [
    'apps/ios-shell/Sepzok/Shell/ChannelBoot.swift',
    'apps/macos-store/Sources/SepzokStore/BridgeScript.swift',
  ]
  /** @type {string[]} */
  const errors = []
  for (const rel of files) {
    const path = join(openRoot, rel)
    if (!existsSync(path)) {
      errors.push(`missing ${rel}`)
      continue
    }
    const text = readFileSync(path, 'utf8')
    if (text.includes('? "ios-full') || text.includes('? "macos-full') || text.includes("? 'ios-full") || text.includes("? 'macos-full")) {
      errors.push(`${rel} still chooses a shipping profile from region`)
    }
  }
  const vitePath = join(openRoot, 'vite.config.ts')
  const vite = existsSync(vitePath) ? readFileSync(vitePath, 'utf8') : ''
  if (/ios-(cn|intl)-(sideload|store|testflight)/.test(vite)) {
    errors.push('vite.config.ts still names an Apple shipping profile')
  }
  if (
    vite.includes('android-cn-sideload') ||
    vite.includes('android-player-') ||
    vite.includes('android-oss-sideload') ||
    vite.includes('android-intl-')
  ) {
    errors.push('vite.config.ts still names an Android shipping profile')
  }
  const spaPath = join(openRoot, 'scripts/run-android-spa-build.mjs')
  if (existsSync(spaPath)) {
    const spa = readFileSync(spaPath, 'utf8')
    if (spa.includes('resolveProfileId') || spa.includes('POCKET_SHIPPING_REGION') || spa.includes("|| 'cn'")) {
      errors.push('android spa build still selects a region or profile')
    }
    if (!spa.includes('VITE_CHANNEL_ID')) {
      errors.push('android spa build does not require VITE_CHANNEL_ID')
    }
  }
  errors.push(...bakedAppleScriptErrors(openRoot))
  const pbxPath = join(openRoot, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')
  const pbx = existsSync(pbxPath) ? readFileSync(pbxPath, 'utf8') : ''
  const stem = 'SHIPPING'
  if (new RegExp(`SEPZOK_(?:CHANNEL_ID|PAGE_REGION|${stem}_PROFILE_ID|${stem}_REGION)\\s*=`).test(pbx)) {
    errors.push('iOS project bakes a shipping profile')
  }
  const macPlistPath = join(openRoot, 'apps/macos-store/Sources/SepzokStore/Info.plist')
  const macPlist = existsSync(macPlistPath) ? readFileSync(macPlistPath, 'utf8') : ''
  const legacy = 'Shipping'
  if (
    /<key>Sepzok(?:ChannelId|PageRegion|LegalPack)<\/key>/.test(macPlist) ||
    new RegExp(`<key>Sepzok${legacy}(?:ProfileId|Region|LegalPack)</key>`).test(macPlist)
  ) {
    errors.push('macOS Info.plist bakes a shipping profile')
  }
  return errors
}

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** One iOS channel xcconfig: it bakes its own channel, and it leaves exactly the channel's files compiled against `names`. */
function iosXcconfigErrors(xcPath, { channel, variant, names, listed, files }) {
  if (!existsSync(xcPath)) return [`missing ${variant} xcconfig for ${channel.id}`]
  const xcconfig = readFileSync(xcPath, 'utf8')
  const errors = []
  const baked = xcconfig.match(/^SEPZOK_CHANNEL_ID = (\S+)$/m)
  if (!baked || baked[1] !== channel.id) {
    errors.push(`ios ${channel.id} ${variant} xcconfig bakes ${baked ? baked[1] : 'no'} shipping profile`)
  }
  const excluded = new Set(xcconfigList(xcconfig, 'EXCLUDED_SOURCE_FILE_NAMES'))
  const compiled = new Set([...names].filter((name) => !excluded.has(name)))
  errors.push(...appleMembershipErrors('ios', channel.id, listed.set, files, compiled))
  return errors
}

function channelOutRoot(roots, channel) {
  if (channel.home === 'assembly') return join(roots.assemblyRoot, 'generated/apple', channel.platform)
  if (channel.platform === 'macos') return join(roots.openRoot, 'apps/macos-store/Generated')
  return join(roots.openRoot, 'apps/ios-shell/Generated')
}

export function appleTargetErrors(roots) {
  /** @type {string[]} */
  const errors = []
  const manifestPath = join(roots.openRoot, 'apps/ios-shell/Generated/apple-assemble.json')
  if (!existsSync(manifestPath)) return ['missing apps/ios-shell/Generated/apple-assemble.json']
  let openManifest
  try {
    openManifest = readJsonFile(manifestPath)
  } catch {
    return ['apps/ios-shell/Generated/apple-assemble.json is not valid JSON']
  }
  const asmManifestPath = roots.assemblyRoot ? join(roots.assemblyRoot, 'generated/apple/apple-assemble.json') : ''
  let asmManifest = { channels: [], iosSchemeChannel: '' }
  if (asmManifestPath && existsSync(asmManifestPath)) {
    try {
      asmManifest = readJsonFile(asmManifestPath)
    } catch {
      return ['generated/apple/apple-assemble.json is not valid JSON']
    }
  }
  const channels = [...(openManifest.channels || []), ...(asmManifest.channels || [])]
  const pbxPath = join(roots.openRoot, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')
  if (!existsSync(pbxPath)) return ['missing iOS project']
  const pbx = readFileSync(pbxPath, 'utf8')
  const asmPbxPath = roots.assemblyRoot ? join(roots.assemblyRoot, 'generated/apple/ios/project.pbxproj') : ''
  const asmPbx = asmPbxPath && existsSync(asmPbxPath) ? readFileSync(asmPbxPath, 'utf8') : ''
  const sourceNames = (text) => new Set([...text.matchAll(/\/\* ([^/*\s]+\.swift) in Sources \*\//g)].map((match) => match[1]))
  const openNames = sourceNames(pbx)
  const asmNames = sourceNames(asmPbx)
  const files = [...collectApplePluginFiles(join(roots.openRoot, 'plugins')), ...collectApplePluginFiles(join(roots.assemblyRoot, 'plugins'))]
  for (const channel of channels) {
    const listed = channelPluginSet(roots, channel.id)
    if (listed.error) {
      errors.push(listed.error)
      continue
    }
    const out = channelOutRoot(roots, channel)
    const pbxNames = channel.home === 'assembly' ? asmNames : openNames
    if (channel.platform === 'ios') {
      for (const variant of ['debug', 'release']) {
        errors.push(...iosXcconfigErrors(join(out, `channels/${channel.id}.${variant}.xcconfig`), {
          channel, variant, names: pbxNames, listed, files,
        }))
        // The assembly project compiles the open channels too, through their assembly-side copies.
        if (channel.home === 'open' && roots.assemblyRoot && asmPbx) {
          errors.push(...iosXcconfigErrors(join(openChannelCopiesDir(roots.assemblyRoot), `${channel.id}.${variant}.xcconfig`), {
            channel, variant, names: asmNames, listed, files,
          }))
        }
      }
    } else if (channel.platform === 'macos') {
      const xcPath = join(out, `channels/${channel.id}.xcconfig`)
      const xcconfig = existsSync(xcPath) ? readFileSync(xcPath, 'utf8') : ''
      if (!xcconfig) errors.push(`missing xcconfig for ${channel.id}`)
      const baked = xcconfig.match(/^SEPZOK_CHANNEL_ID = (\S+)$/m)
      if (xcconfig && (!baked || baked[1] !== channel.id)) {
        errors.push(`macos ${channel.id} xcconfig bakes ${baked ? baked[1] : 'no'} shipping profile`)
      }
      const target = macTargetNames(join(roots.openRoot, `apps/macos-store/Generated/targets/${channel.id}/ChannelPlugins`))
      if (target.missing) errors.push(`missing macOS target for ${channel.id}`)
      for (const name of target.broken) errors.push(`macos ${channel.id} target entry ${name} is not a source symlink`)
      errors.push(...appleMembershipErrors('macos', channel.id, listed.set, files, new Set(target.names)))
    }
  }
  const podPath = join(roots.openRoot, 'apps/ios-shell/Podfile')
  const podText = existsSync(podPath) ? readFileSync(podPath, 'utf8') : ''
  const openIos = channels.filter((row) => row.platform === 'ios' && row.home !== 'assembly').map((row) => row.id)
  const asmIos = channels.filter((row) => row.platform === 'ios' && row.home === 'assembly').map((row) => row.id)
  errors.push(...podConfigurationErrors(podText, openIos, join(roots.openRoot, 'apps/ios-shell/Pods')))
  if (asmIos.length) {
    const asmPod = join(roots.assemblyRoot, 'generated/apple/ios/Podfile')
    const asmText = existsSync(asmPod) ? readFileSync(asmPod, 'utf8') : ''
    errors.push(...podConfigurationErrors(asmText, asmIos, '', asmManifest.iosSchemeChannel || ''))
  }
  const pkgPath = join(roots.openRoot, 'apps/macos-store/Package.swift')
  errors.push(...macPackageErrors(existsSync(pkgPath) ? readFileSync(pkgPath, 'utf8') : ''))
  errors.push(...appleGeneratedDrift(roots))
  errors.push(...appleBakedIdentityErrors(roots.openRoot, roots.assemblyRoot))
  return errors
}
