import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { canonicalCheckout, stableCheckoutPath } from '../worktree-path.mjs'
import { currentIosIdentityChannelIds } from './apple-model.mjs'
const here = dirname(dirname(fileURLToPath(import.meta.url)))
const openRoot = join(here, '../..')

const OPEN_APPLE_IDENTITY = {
  appGroup: 'group.com.sepzok.app',
  keychainSecure: 'app.sepzok.ios.secure',
  keychainCredentialsLegacy: '',
  keychainSessionLegacy: '',
  gatewayQueue: 'app.sepzok.ios.gateway.stream',
}

const MAC_SECURE = 'apps/macos-store/Sources/SepzokStore/HostCore/Store/SecureStoreCore.swift'
const MAC_GATEWAY_STORE = 'apps/macos-store/Sources/SepzokStore/HostCore/Gateway/GatewayStore.swift'
const MAC_GATEWAY_CORE = 'apps/macos-store/Sources/SepzokStore/HostCore/Gateway/GatewayCore.swift'
const MAC_APP_GROUP = 'group.com.sepzok.app'

function quotedAssignment(source, lhs) {
  const escaped = lhs.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = source.match(new RegExp(`${escaped} = "([^"]+)"`))
  if (!match) throw new Error(`missing mac identity constant ${lhs}`)
  return match[1]
}

function readMacRuntimeIdentity(root) {
  const secure = readFileSync(join(root, MAC_SECURE), 'utf8')
  const store = readFileSync(join(root, MAC_GATEWAY_STORE), 'utf8')
  const core = readFileSync(join(root, MAC_GATEWAY_CORE), 'utf8')
  const queue = core.match(/DispatchQueue\(label: "([^"]+)"/)
  if (!queue) throw new Error('missing mac gateway queue label')
  return {
    appGroup: MAC_APP_GROUP,
    keychainSecure: quotedAssignment(secure, 'private static let service'),
    keychainCredentialsLegacy: quotedAssignment(store, 'static let credentialsServiceLegacy'),
    keychainSessionLegacy: quotedAssignment(store, 'static let sessionServiceLegacy'),
    gatewayQueue: queue[1],
  }
}

function plistString(text, key) {
  const match = text.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`))
  return match ? match[1] : null
}

function appleBakedIdentityErrors(openRoot, assemblyRoot) {
  if (!assemblyRoot) return []
  /** @type {string[]} */
  const errors = []
  let mac
  try {
    mac = readMacRuntimeIdentity(openRoot)
  } catch (err) {
    return [err instanceof Error ? err.message : String(err)]
  }
  const ios = loadCommercialIdentity(assemblyRoot)?.ios
  if (!ios?.keychainSecure) return [...errors, 'missing commercial apple identity for ios']
  const macDir = join(assemblyRoot, 'generated/apple/macos/channels')
  if (!existsSync(macDir)) errors.push('missing generated macos channel plists')
  else {
    const macKeys = {
      SepzokAppGroup: mac.appGroup,
      SepzokKeychainSecure: mac.keychainSecure,
      SepzokKeychainCredentialsLegacy: mac.keychainCredentialsLegacy,
      SepzokKeychainSessionLegacy: mac.keychainSessionLegacy,
      SepzokGatewayQueue: mac.gatewayQueue,
    }
    const files = readdirSync(macDir).filter((name) => name.endsWith('-Info.plist')).sort()
    if (!files.length) errors.push('no macos channel Info.plist')
    for (const name of files) {
      const text = readFileSync(join(macDir, name), 'utf8')
      for (const [key, value] of Object.entries(macKeys)) {
        const baked = plistString(text, key)
        if (baked !== value) errors.push(`macos ${name} ${key} is ${baked === null ? 'missing' : baked}`)
      }
    }
  }
  const iosDir = join(assemblyRoot, 'generated/apple/ios/channels')
  if (!existsSync(iosDir)) errors.push('missing generated ios channel configs')
  else {
    const currentIds = currentIosIdentityChannelIds(openRoot, assemblyRoot)
    const files = readdirSync(iosDir).filter((name) => name.endsWith('.debug.xcconfig')).sort()
    if (!files.length) errors.push('no ios channel xcconfig')
    for (const name of files) {
      const text = readFileSync(join(iosDir, name), 'utf8')
      const channelId = name.slice(0, -'.debug.xcconfig'.length)
      const expected = currentIds.has(channelId) ? OPEN_APPLE_IDENTITY : ios
      const iosKeys = {
        SEPZOK_APP_GROUP: expected.appGroup,
        SEPZOK_KEYCHAIN_SECURE: expected.keychainSecure,
        SEPZOK_KEYCHAIN_CREDENTIALS_LEGACY: expected.keychainCredentialsLegacy,
        SEPZOK_KEYCHAIN_SESSION_LEGACY: expected.keychainSessionLegacy,
        SEPZOK_GATEWAY_QUEUE: expected.gatewayQueue,
      }
      for (const [key, value] of Object.entries(iosKeys)) {
        const match = text.match(new RegExp(`^${key} = (.*)$`, 'm'))
        const baked = match ? match[1] : null
        if (baked !== value) errors.push(`ios ${name} ${key} is ${baked === null ? 'missing' : baked}`)
      }
    }
  }
  return errors
}

const MARKERS = [
  'APPLE CHANNEL BUILD FILES',
  'APPLE CHANNEL FILE REFS',
  'APPLE CHANNEL GROUP',
  'APPLE CHANNEL GROUP REF',
  'APPLE SHELL REFS',
  'APPLE CHANNEL SOURCES',
  'APPLE CHANNEL KEYBOARD SOURCES',
  'APPLE CHANNEL CONFIGS',
]

function canonicalOpenRoot(root) {
  return canonicalCheckout(root)
}

function canonicalAssemblyRoot(openRoot, assemblyRoot) {
  let target
  try {
    target = realpathSync(assemblyRoot)
  } catch {
    return assemblyRoot
  }
  const parent = dirname(canonicalOpenRoot(openRoot))
  let names = []
  try {
    names = readdirSync(parent)
  } catch {
    return assemblyRoot
  }
  for (const name of names) {
    if (name === '.' || name === '..') continue
    const dir = join(parent, name)
    try {
      if (realpathSync(dir) === target) return dir
    } catch {
      // skip entries that cannot be resolved
    }
  }
  return assemblyRoot
}

function mappedAbs(abs, root) {
  const canon = canonicalOpenRoot(root)
  let next = abs
  if (canon !== root) {
    const prefix = root.endsWith('/') ? root : `${root}/`
    if (abs === root) next = canon
    else if (abs.startsWith(prefix)) next = join(canon, abs.slice(prefix.length))
  }
  return stableCheckoutPath(next, canon)
}

function loadAppleScheme(assemblyRoot) {
  const empty = { iosSchemeChannel: '', macosLinkedChannel: '' }
  if (!assemblyRoot) return empty
  const path = join(assemblyRoot, 'apple/scheme.json')
  if (!existsSync(path)) return empty
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return {
    iosSchemeChannel: typeof raw.iosSchemeChannel === 'string' ? raw.iosSchemeChannel : '',
    macosLinkedChannel: typeof raw.macosLinkedChannel === 'string' ? raw.macosLinkedChannel : '',
  }
}

function loadCommercialIdentity(assemblyRoot) {
  if (!assemblyRoot) return null
  const path = join(assemblyRoot, 'apple/commercial-identity.json')
  if (!existsSync(path)) return null
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** Xcode configuration name. The scheme channel keeps Debug and Release. */
function iosConfigurationName(channelId, variant, schemeChannel = '') {
  if (schemeChannel && channelId === schemeChannel) return variant === 'debug' ? 'Debug' : 'Release'
  const prefix = variant === 'debug' ? 'Debug' : 'Release'
  return `${prefix}-${channelId}`
}

function iosDir(root) {
  return join(root, 'apps/ios-shell')
}

function macDir(root) {
  return join(root, 'apps/macos-store')
}

function platformsFor(subdir, source) {
  const appKit = /^import AppKit\b/m.test(source)
  const uiKit = /^import UIKit\b/m.test(source)
  if (subdir === 'macos' || appKit) return ['macos']
  if (subdir === 'ios' || uiKit) return ['ios']
  return ['ios', 'macos']
}

function installTypes(source) {
  /** @type {string[]} */
  const found = []
  let current = ''
  for (const line of source.split('\n')) {
    const decl = line.match(/^(?:public )?(?:final )?(?:enum|struct|class) ([A-Za-z_][A-Za-z0-9_]*)\b/)
    if (decl) current = decl[1]
    if (current && line.includes('static func install()')) {
      found.push(current)
      current = ''
    }
  }
  return found
}

export { quotedAssignment, readMacRuntimeIdentity, plistString, appleBakedIdentityErrors, canonicalOpenRoot, canonicalAssemblyRoot, mappedAbs, loadAppleScheme, loadCommercialIdentity, iosConfigurationName, iosDir, macDir, platformsFor, installTypes, openRoot, OPEN_APPLE_IDENTITY, MAC_APP_GROUP, MARKERS }
