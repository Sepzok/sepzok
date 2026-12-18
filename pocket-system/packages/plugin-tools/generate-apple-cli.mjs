/**
 * Writes and checks Apple channel outputs. Loaded only when generate-apple.mjs
 * is the process entry, so the model module stays importable on its own.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { join, relative } from 'node:path'
import { podsXcconfigName } from './lib/apple-render-xcode.mjs'
import { openChannelCopiesDir } from './apple-exclusions.mjs'
import {
  applyApple,
  iosDir,
  macDir,
  macReplicaSwiftNames,
  MAC_REPLICA_PLUGIN,
  pruneOpenOutputs,
  refreshMacLinks,
  renderPbxproj,
  renderRegister,
  sourceList,
  writeIfChanged,
} from './generate-apple.mjs'

export function linkExternalPodsXcconfigs(model) {
  const asm = model.roots.assemblyRoot
  if (!asm) return
  const iosShell = iosDir(model.roots.openRoot)
  for (const home of ['assembly', 'open']) {
    const channelsDir = home === 'open' ? openChannelCopiesDir(asm) : join(asm, 'generated/apple/ios/channels')
    const linkDir = join(channelsDir, 'pods')
    const names = model.channels
      .filter((channel) => channel.platform === 'ios' && channel.home === home)
      .flatMap((channel) => ['debug', 'release'].map((variant) =>
        podsXcconfigName(channel.id, variant, model.scheme.iosSchemeChannel)))
    mkdirSync(linkDir, { recursive: true })
    for (const entry of readdirSync(linkDir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() && /^Pods-Sepzok\..+\.xcconfig$/.test(entry.name) && !names.includes(entry.name)) {
        rmSync(join(linkDir, entry.name))
      }
    }
    for (const name of names) {
      rmSync(join(channelsDir, name), { force: true })
      const link = join(linkDir, name)
      rmSync(link, { force: true })
      symlinkSync(
        relative(linkDir, join(iosShell, 'Pods/Target Support Files/Pods-Sepzok', name)),
        link,
      )
    }
  }
}

function writeAll() {
  const applied = applyApple()
  for (const file of applied.files) writeIfChanged(file.path, file.contents)
  writeIfChanged(join(iosDir(applied.model.roots.openRoot), 'Sepzok.xcodeproj/project.pbxproj'), applied.pbx)
  writeIfChanged(join(iosDir(applied.model.roots.openRoot), 'Sepzok/Info.plist'), applied.iosPlist)
  writeIfChanged(join(macDir(applied.model.roots.openRoot), 'Sources/SepzokStore/Info.plist'), applied.plist)
  pruneOpenOutputs(applied.model.roots.openRoot, applied.files, applied.model.roots.assemblyRoot)
  refreshMacLinks(applied.model)
  linkExternalPodsXcconfigs(applied.model)
}

function injectCommercial() {
  const applied = applyApple()
  if (!applied.model.roots.assemblyRoot) throw new Error('no assembly tree to inject')
  for (const file of applied.files) writeIfChanged(file.path, file.contents)
  writeIfChanged(join(iosDir(applied.model.roots.openRoot), 'Sepzok.xcodeproj/project.pbxproj'), applied.fullPbx)
  const pod = applied.files.find((file) => file.path.endsWith('generated/apple/ios/Podfile'))
  if (!pod) throw new Error('missing commercial Podfile snapshot')
  writeIfChanged(join(iosDir(applied.model.roots.openRoot), 'Podfile'), pod.contents)
  refreshMacLinks(applied.model)
  linkExternalPodsXcconfigs(applied.model)
}

function macLinkDrift(model) {
  /** @type {string[]} */
  const drift = []
  const root = model.roots.openRoot
  for (const channel of model.channels.filter((row) => row.platform === 'macos')) {
    const listPath = join(channel.outRoot, `channels/${channel.id}/plugins/sources.txt`)
    const present = existsSync(listPath) ? readFileSync(listPath, 'utf8') : null
    if (present !== sourceList(channel)) drift.push(relative(root, listPath))
    const dir = join(macDir(root), `Generated/targets/${channel.id}/ChannelPlugins`)
    const label = `apps/macos-store/Generated/targets/${channel.id}/ChannelPlugins`
    if (!existsSync(dir)) {
      drift.push(label)
      continue
    }
    const names = readdirSync(dir).filter((name) => name.endsWith('.swift')).sort()
    const taken = new Set(channel.sources.map((file) => file.name))
    const replicaExtra = (channel.plugins || []).includes(MAC_REPLICA_PLUGIN)
      ? macReplicaSwiftNames(root).filter((name) => !taken.has(name))
      : []
    const want = [...channel.sources.map((file) => file.name), ...replicaExtra].sort()
    const broken = names.filter((name) => {
      const link = join(dir, name)
      return !lstatSync(link).isSymbolicLink() || !existsSync(link)
    })
    if (names.join('\n') !== want.join('\n') || broken.length) drift.push(label)
    const register = join(macDir(root), `Generated/targets/${channel.id}/AppleChannelPlugins.swift`)
    const registerOk = existsSync(register)
      && lstatSync(register).isSymbolicLink()
      && readFileSync(register, 'utf8') === renderRegister(channel, 'mac')
    if (!registerOk) drift.push(`apps/macos-store/Generated/targets/${channel.id}/AppleChannelPlugins.swift`)
  }
  return drift
}

function checkAll() {
  const current = applyApple()
  /** @type {string[]} */
  const drift = []
  for (const file of current.files) {
    const disk = existsSync(file.path) ? readFileSync(file.path, 'utf8') : ''
    if (disk !== file.contents) drift.push(relative(current.model.roots.openRoot, file.path))
  }
  const shell = iosDir(current.model.roots.openRoot)
  const pbxPath = join(shell, 'Sepzok.xcodeproj/project.pbxproj')
  if (readFileSync(pbxPath, 'utf8') !== current.pbx) drift.push('apps/ios-shell/Sepzok.xcodeproj/project.pbxproj')
  const plistPath = join(macDir(current.model.roots.openRoot), 'Sources/SepzokStore/Info.plist')
  if (readFileSync(plistPath, 'utf8') !== current.plist) drift.push('apps/macos-store/Sources/SepzokStore/Info.plist')
  const iosPlistPath = join(shell, 'Sepzok/Info.plist')
  if (readFileSync(iosPlistPath, 'utf8') !== current.iosPlist) drift.push('apps/ios-shell/Sepzok/Info.plist')
  const pkg = readFileSync(join(macDir(current.model.roots.openRoot), 'Package.swift'), 'utf8')
  if (!pkg.includes('Generated/targets/\\(channel)') || !pkg.includes('Generated/active-Info.plist')) {
    drift.push('apps/macos-store/Package.swift')
  }
  drift.push(...macLinkDrift(current.model))
  const openModel = { ...current.model, channels: current.model.channels.filter((channel) => channel.home === 'open') }
  const openAgain = renderPbxproj(current.pbx, openModel, { kernel: true, schemeChannel: '', iosDir: shell })
  if (openAgain !== current.pbx) drift.push('open pbxproj is not idempotent')
  const fullAgain = renderPbxproj(current.pbx, current.model, {
    kernel: false,
    schemeChannel: current.model.scheme.iosSchemeChannel,
    iosDir: shell,
  })
  if (fullAgain !== current.fullPbx) drift.push('commercial pbxproj is not idempotent')
  return drift
}

export function runAppleCli() {
  if (process.argv.includes('--inject')) {
    injectCommercial()
    console.log('apple assemble injected')
  } else if (process.argv.includes('--check')) {
    const drift = checkAll()
    if (drift.length) {
      console.error(drift.map((path) => `apple assemble drift: ${path}`).join('\n'))
      process.exit(1)
    }
    console.log('apple assemble ok')
  } else {
    writeAll()
    const drift = checkAll()
    if (drift.length) {
      console.error(drift.map((path) => `apple assemble drift: ${path}`).join('\n'))
      process.exit(1)
    }
    console.log('apple assemble wrote')
  }
}
