import { renderNativePods, renderAdsCnPod } from './apple-pods.mjs'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { openChannelCopiesDir } from '../apple-exclusions.mjs'
import { loadIosPrivacyTemplate, mergeIosPrivacyPlist } from '../ios-info-plist.mjs'
import {
  iosConfigurationName,
  iosDir,
  macDir,
  mappedAbs,
  openRoot,
} from './apple-identity.mjs'
import {
  loadAppleModel,
  openAppPluginSourceNames,
  openKeyboardSourceNames,
} from './apple-model.mjs'
import {
  renderIosXcconfig,
  renderKernelKeyboardXcconfig,
  renderKernelXcconfig,
  renderKeyboardXcconfig,
  renderMacXcconfig,
  renderRegister,
} from './apple-render-xcode.mjs'
import {
  iosChannelInfoPlistRel,
  renderIosChannelPlist,
  renderPbxproj,
  shippingPlist,
  stripShippingPlist,
} from './apple-render-pbx.mjs'
function writeIfChanged(path, contents) {
  if (existsSync(path) && readFileSync(path, 'utf8') === contents) return false
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, contents)
  return true
}

function sourceList(channel) {
  const lines = channel.sources.map((file) => file.rel).sort()
  return lines.length ? `${lines.join('\n')}\n` : ''
}

function renderPodConfigurations(channelIds, schemeChannel = '') {
  const rows = ["  'Debug' => :debug", "  'Release' => :release"]
  for (const id of [...channelIds].sort()) {
    for (const variant of ['debug', 'release']) {
      const name = iosConfigurationName(id, variant, schemeChannel)
      if (name === 'Debug' || name === 'Release') continue
      rows.push(`  '${name}' => :${variant}`)
    }
  }
  return [
    '# BEGIN APPLE CHANNEL POD CONFIGS',
    "project 'Sepzok.xcodeproj',",
    rows.join(',\n'),
    '# END APPLE CHANNEL POD CONFIGS',
  ].join('\n')
}

function renderPodfile(text, channelIds, schemeChannel = '', adsConfigurations = []) {
  const block = renderPodConfigurations(channelIds, schemeChannel)
  if (!text.includes('# BEGIN APPLE CHANNEL POD CONFIGS')) {
    throw new Error('Podfile is missing the channel configuration marker')
  }
  const withConfigs = text.replace(
    /# BEGIN APPLE CHANNEL POD CONFIGS[\s\S]*?# END APPLE CHANNEL POD CONFIGS/,
    block,
  )
  return renderNativePods(withConfigs, adsConfigurations)
}

function manifestChannels(channels) {
  return channels.map((channel) => ({
    id: channel.id,
    platform: channel.platform,
    home: channel.home,
    region: channel.region,
    legalPack: channel.legalPack,
    applicationId: channel.applicationId,
    capabilities: channel.capabilities,
    sources: channel.sources.map((file) => file.rel).sort(),
    excluded: channel.excluded,
    installTypes: channel.installTypes,
  }))
}

function generatedFiles(model, macTemplate, scheme, iosPrivacy) {
  /** @type {{ path: string, contents: string, home: string }[]} */
  const files = []
  const roots = model.roots
  const shell = iosDir(roots.openRoot)
  const kernelPluginSources = openAppPluginSourceNames(model)
  const kernelKeyboardSources = openKeyboardSourceNames(model)
  for (const variant of ['debug', 'release']) {
    files.push({
      home: 'open',
      path: join(shell, `Generated/channels/kernel.${variant}.xcconfig`),
      contents: renderKernelXcconfig(variant, kernelPluginSources),
    })
    files.push({
      home: 'open',
      path: join(shell, `Generated/channels/kernel.${variant}.keyboard.xcconfig`),
      contents: renderKernelKeyboardXcconfig(kernelKeyboardSources),
    })
  }
  files.push({
    home: 'open',
    path: join(shell, 'Generated/apple-assemble.json'),
    contents: `${JSON.stringify({
      iosSchemeChannel: '',
      macosLinkedChannel: '',
      channels: manifestChannels(model.channels.filter((channel) => channel.home === 'open')),
    }, null, 2)}\n`,
  })
  if (roots.assemblyRoot) {
    files.push({
      home: 'assembly',
      path: join(roots.assemblyRoot, 'generated/apple/apple-assemble.json'),
      contents: `${JSON.stringify({
        iosSchemeChannel: scheme.iosSchemeChannel,
        macosLinkedChannel: scheme.macosLinkedChannel,
        channels: manifestChannels(model.channels.filter((channel) => channel.home === 'assembly')),
      }, null, 2)}\n`,
    })
  }
  for (const channel of model.channels) {
    if (channel.platform === 'ios') {
      const infoPlistRel = iosPrivacy ? iosChannelInfoPlistRel(channel, roots.openRoot) : ''
      if (iosPrivacy) {
        files.push({
          home: channel.home,
          path: join(channel.outRoot, `channels/${channel.id}-Info.plist`),
          contents: renderIosChannelPlist(iosPrivacy.stripped, channel, iosPrivacy.catalog),
        })
      }
      for (const variant of ['debug', 'release']) {
        const xcPath = join(channel.outRoot, `channels/${channel.id}.${variant}.xcconfig`)
        files.push({
          home: channel.home,
          path: xcPath,
          contents: renderIosXcconfig(channel, variant, {
            schemeChannel: scheme.iosSchemeChannel,
            fromFile: xcPath,
            iosShell: shell,
            infoPlistRel,
          }),
        })
        files.push({
          home: channel.home,
          path: join(channel.outRoot, `channels/${channel.id}.${variant}.keyboard.xcconfig`),
          contents: renderKeyboardXcconfig(channel),
        })
      }
      files.push({
        home: channel.home,
        path: join(channel.outRoot, `register/${channel.registerName}`),
        contents: renderRegister(channel, 'ios'),
      })
      if (roots.assemblyRoot && channel.home === 'open') {
        // Same channel, assembly-side copy: the full project's exclusion list, not the open one.
        const full = { ...channel, excluded: channel.fullExcluded, keyboardExcluded: channel.fullKeyboardExcluded }
        const copies = openChannelCopiesDir(roots.assemblyRoot)
        for (const variant of ['debug', 'release']) {
          const xcPath = join(copies, `${channel.id}.${variant}.xcconfig`)
          files.push({
            home: 'assembly',
            path: xcPath,
            contents: renderIosXcconfig(full, variant, {
              schemeChannel: scheme.iosSchemeChannel, fromFile: xcPath, iosShell: shell, infoPlistRel,
            }),
          })
          files.push({
            home: 'assembly',
            path: join(copies, `${channel.id}.${variant}.keyboard.xcconfig`),
            contents: renderKeyboardXcconfig(full),
          })
        }
      }
    } else {
      files.push({
        home: channel.home,
        path: join(channel.outRoot, `channels/${channel.id}.xcconfig`),
        contents: renderMacXcconfig(channel),
      })
      files.push({
        home: channel.home,
        path: join(channel.outRoot, `channels/${channel.id}-Info.plist`),
        contents: shippingPlist(macTemplate, channel),
      })
      files.push({
        home: channel.home,
        path: join(channel.outRoot, `channels/${channel.registerName}`),
        contents: renderRegister(channel, 'mac'),
      })
      const listDir = join(channel.outRoot, `channels/${channel.id}/plugins`)
      files.push({
        home: channel.home,
        path: join(listDir, 'channel.txt'),
        contents: `${channel.id}\n`,
      })
      files.push({
        home: channel.home,
        path: join(listDir, 'sources.txt'),
        contents: sourceList(channel),
      })
    }
  }
  return files
}

const MAC_SHELL_SKIP = new Set([
  'Info.plist',
  'StoreModel.swift',
  'AppRunner.swift',
  'AppleChannelPlugins.swift',
  'OpenAppReplicaRpc.swift',
])

const MAC_REPLICA_PLUGIN = 'node-nearby'

function macReplicaSwiftNames(root) {
  const dir = join(macDir(root), 'Sources/SepzokStoreReplica')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith('.swift'))
    .sort()
}

function linkMacReplicaSources(channel, plugins, root) {
  if (!(channel.plugins || []).includes(MAC_REPLICA_PLUGIN)) return
  const taken = new Set(channel.sources.map((file) => file.name))
  const replicaDir = join(macDir(root), 'Sources/SepzokStoreReplica')
  for (const name of macReplicaSwiftNames(root)) {
    if (taken.has(name)) continue
    linkRelative(plugins, join(replicaDir, name), name)
  }
}

function linkRelative(fromDir, absTarget, name) {
  const link = join(fromDir, name)
  symlinkSync(relative(fromDir, absTarget), link)
}

function mirrorMacShell(src, dest) {
  mkdirSync(dest, { recursive: true })
  for (const name of readdirSync(src)) {
    if (name === 'ChannelPlugins' || name === 'www' || MAC_SHELL_SKIP.has(name)) continue
    const from = join(src, name)
    if (lstatSync(from).isDirectory()) mirrorMacShell(from, join(dest, name))
    else linkRelative(dest, from, name)
  }
}

function refreshMacLinks(model) {
  const root = model.roots.openRoot
  const shell = join(macDir(root), 'Sources/SepzokStore')
  const macChannels = model.channels.filter((row) => row.platform === 'macos')
  for (const channel of macChannels) {
    const target = join(macDir(root), `Generated/targets/${channel.id}`)
    rmSync(target, { recursive: true, force: true })
    mirrorMacShell(shell, target)
    linkRelative(target, join(shell, 'www'), 'www')
    const plugins = join(target, 'ChannelPlugins')
    mkdirSync(plugins, { recursive: true })
    for (const file of channel.sources) {
      linkRelative(plugins, file.abs || join(root, file.rel), file.name)
    }
    linkMacReplicaSources(channel, plugins, root)
    linkRelative(target, join(channel.outRoot, `channels/${channel.registerName}`), 'AppleChannelPlugins.swift')
  }
  const activePath = join(macDir(root), 'Generated/active-channel.txt')
  const link = join(macDir(root), 'Generated/active-Info.plist')
  rmSync(link, { force: true })
  // A fresh community checkout starts the macOS headless host from Vite.
  // Only select a target when the open manifest identifies exactly one.
  if (!existsSync(activePath)) {
    if (model.roots.assemblyRoot || macChannels.length !== 1) return
    writeFileSync(activePath, macChannels[0].id + '\n')
  }
  const id = readFileSync(activePath, 'utf8').trim()
  const channel = macChannels.find((row) => row.id === id)
  if (!channel) return
  symlinkSync(relative(dirname(link), join(channel.outRoot, `channels/${channel.id}-Info.plist`)), link)
}

function pruneDir(dir, keep) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    if (keep.has(name)) continue
    rmSync(join(dir, name), { recursive: true, force: true })
  }
}

function keepNames(files, dir) {
  const keep = new Set()
  const prefix = `${dir}/`
  for (const file of files) {
    if (!file.path.startsWith(prefix)) continue
    keep.add(file.path.slice(prefix.length).split('/')[0])
  }
  return keep
}

function applyApple(roots = {}) {
  const loaded = loadAppleModel(roots)
  const plistPath = join(macDir(loaded.roots.openRoot), 'Sources/SepzokStore/Info.plist')
  const template = readFileSync(plistPath, 'utf8')
  const shell = iosDir(loaded.roots.openRoot)
  const iosPlistPath = join(shell, 'Sepzok/Info.plist')
  const iosPrivacy = loadIosPrivacyTemplate(readFileSync(iosPlistPath, 'utf8'))
  const files = generatedFiles(loaded, template, loaded.scheme, iosPrivacy)
  const kernelIosPlist = mergeIosPrivacyPlist(
    stripShippingPlist(iosPrivacy.stripped),
    { plugins: [] },
    iosPrivacy.catalog,
  )
  files.push({
    home: 'open',
    path: iosPlistPath,
    contents: kernelIosPlist,
  })
  const podPath = join(shell, 'Podfile')
  const podText = readFileSync(podPath, 'utf8')
  const iosChannels = loaded.channels.filter((channel) => channel.platform === 'ios')
  const openIds = iosChannels.filter((channel) => channel.home === 'open').map((channel) => channel.id)
  const allIds = iosChannels.map((channel) => channel.id)
  const schemeChannel = loaded.scheme.iosSchemeChannel
  // This native SDK is mainland-only. Restrict it to mainland channel
  // configurations so overseas store / TestFlight / OSS-X builds never link it.
  const cnConfigs = iosChannels
    .filter((channel) => channel.home === 'assembly' && channel.region === 'cn')
    .flatMap((channel) =>
      ['debug', 'release'].map((variant) =>
        iosConfigurationName(channel.id, variant, schemeChannel),
      ),
    )
  const openPod = renderPodfile(podText, openIds, '', [])
  const fullPod = renderPodfile(podText, allIds, schemeChannel, cnConfigs)
  files.push({ home: 'open', path: podPath, contents: openPod })
  if (loaded.roots.assemblyRoot) {
    files.push({
      home: 'assembly',
      path: join(loaded.roots.assemblyRoot, 'generated/apple/ios/Podfile'),
      contents: fullPod,
    })
  }
  const pbxPath = join(shell, 'Sepzok.xcodeproj/project.pbxproj')
  const pbxText = readFileSync(pbxPath, 'utf8')
  const openModel = { ...loaded, channels: loaded.channels.filter((channel) => channel.home === 'open') }
  const pbx = renderPbxproj(pbxText, openModel, {
    kernel: true,
    schemeChannel: '',
    iosDir: shell,
  })
  const fullPbx = renderPbxproj(pbxText, loaded, {
    kernel: false,
    schemeChannel: loaded.scheme.iosSchemeChannel,
    iosDir: shell,
  })
  if (loaded.roots.assemblyRoot) {
    files.push({
      home: 'assembly',
      path: join(loaded.roots.assemblyRoot, 'generated/apple/ios/project.pbxproj'),
      contents: fullPbx,
    })
  }
  return {
    model: loaded,
    files,
    pbx,
    fullPbx,
    plist: stripShippingPlist(template),
    iosPlist: kernelIosPlist,
  }
}

function pruneOpenOutputs(root, files, assemblyRoot = null) {
  const shell = iosDir(root)
  const mac = macDir(root)
  pruneDir(join(shell, 'Generated/channels'), keepNames(files.filter((file) => file.home === 'open'), join(shell, 'Generated/channels')))
  pruneDir(join(shell, 'Generated/register'), keepNames(files.filter((file) => file.home === 'open'), join(shell, 'Generated/register')))
  pruneDir(join(mac, 'Generated/channels'), keepNames(files.filter((file) => file.home === 'open'), join(mac, 'Generated/channels')))
  if (assemblyRoot) {
    // Stale open-channel copies go when their channel does. The pods link is recreated after this.
    const copies = openChannelCopiesDir(assemblyRoot)
    const keep = keepNames(files, copies)
    keep.add('pods')
    pruneDir(copies, keep)
  }
}

export { writeIfChanged, sourceList, renderPodConfigurations, renderPodfile, renderAdsCnPod, manifestChannels, generatedFiles, macReplicaSwiftNames, linkMacReplicaSources, linkRelative, mirrorMacShell, refreshMacLinks, pruneDir, keepNames, applyApple, pruneOpenOutputs, MAC_REPLICA_PLUGIN }
