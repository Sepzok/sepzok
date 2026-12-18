import { createHash } from 'node:crypto'
import { dirname, join, relative } from 'node:path'
import { OPEN_APPLE_IDENTITY, iosConfigurationName, iosDir, openRoot } from './apple-identity.mjs'
import { isSwiftFilename } from './apple-model.mjs'
function xid(seed) {
  return createHash('sha256').update(`sepzok-apple:${seed}`).digest('hex').slice(0, 24).toUpperCase()
}

function pbxQuote(name) {
  return /^[A-Za-z0-9_]+$/.test(name) ? name : `"${name}"`
}

function renderRegister(channel, indent) {
  const pad = indent === 'mac' ? '  ' : '    '
  const calls = (channel.installTypes || []).map((type) => `${pad}${pad}${type}.install()`)
  const body = calls.length ? `\n${calls.join('\n')}\n${pad}` : ''
  return `// Generated from channel manifests. Do not edit.\nenum AppleChannelPlugins {\n${pad}static func install() {${body}}\n}\n`
}

function identityLines(channel) {
  const idn = channel.identity || OPEN_APPLE_IDENTITY
  return [
    `SEPZOK_CHANNEL_ID = ${channel.id}`,
    `SEPZOK_PAGE_REGION = ${channel.region || ''}`,
    `SEPZOK_LEGAL_PACK = ${channel.legalPack || ''}`,
    `SEPZOK_CAPABILITIES = ${(channel.capabilities || []).join(' ')}`,
    `SEPZOK_APP_GROUP = ${idn.appGroup}`,
    `SEPZOK_KEYCHAIN_SECURE = ${idn.keychainSecure}`,
    `SEPZOK_KEYCHAIN_CREDENTIALS_LEGACY = ${idn.keychainCredentialsLegacy}`,
    `SEPZOK_KEYCHAIN_SESSION_LEGACY = ${idn.keychainSessionLegacy}`,
    `SEPZOK_GATEWAY_QUEUE = ${idn.gatewayQueue}`,
  ]
}

export function podsXcconfigName(channelId, variant, schemeChannel) {
  const config = channelId ? iosConfigurationName(channelId, variant, schemeChannel) : variant
  return `Pods-Sepzok.${config.toLowerCase()}.xcconfig`
}

function podsXcconfigInclude(variant, fromFile, iosShell, channelId = '', schemeChannel = '') {
  const pods = podsXcconfigName(channelId, variant, schemeChannel)
  const leaf = `Pods/Target Support Files/Pods-Sepzok/${pods}`
  const shell = iosShell ? String(iosShell).replace(/\/$/, '') : ''
  const fromDir = fromFile ? dirname(fromFile) : ''
  if (shell && fromDir && fromDir !== shell && !fromDir.startsWith(`${shell}/`)) {
    // #include does not expand build settings. A channel file outside the project
    // follows the sibling pods link.
    return `#include "pods/${pods}"`
  }
  if (shell && fromDir) {
    const rel = relative(fromDir, join(shell, leaf)).split('\\').join('/')
    return `#include "${rel}"`
  }
  return `#include "${leaf}"`
}

function renderIosXcconfig(channel, variant, paths) {
  const lines = [
    '// Generated from channel manifests. Do not edit.',
    podsXcconfigInclude(variant, paths?.fromFile, paths?.iosShell, channel.id, paths?.schemeChannel),
    ...identityLines(channel),
  ]
  if (channel.applicationId) lines.push(`SEPZOK_HOST_BUNDLE_ID = ${channel.applicationId}`)
  const flags = []
  if (variant === 'debug') flags.push('DEBUG')
  for (const cond of channel.conditions || []) flags.push(cond)
  if (flags.length) lines.push(`SWIFT_ACTIVE_COMPILATION_CONDITIONS = ${flags.join(' ')}`)
  if (channel.excluded?.length) lines.push(`EXCLUDED_SOURCE_FILE_NAMES = ${channel.excluded.join(' ')}`)
  for (const line of channel.xcconfigLines || []) lines.push(line)
  if (channel.embedScriptRel) lines.push(`SEPZOK_CHANNEL_EMBED_SCRIPT = $(PROJECT_DIR)/${channel.embedScriptRel}`)
  lines.push(`INFOPLIST_FILE = $(PROJECT_DIR)/${paths?.infoPlistRel || 'Sepzok/Info.plist'}`)
  return `${lines.join('\n')}\n`
}

function renderMacXcconfig(channel) {
  const lines = [
    '// Generated from channel manifests. Do not edit.',
    ...identityLines(channel),
  ]
  if (channel.applicationId) lines.push(`SEPZOK_HOST_BUNDLE_ID = ${channel.applicationId}`)
  if (channel.sources?.length) {
    lines.push(`SEPZOK_COMPILE_SWIFT = ${channel.sources.map((file) => file.name).join(' ')}`)
  }
  return `${lines.join('\n')}\n`
}

function excludedSourceLine(names) {
  if (names == null) return ''
  if (!Array.isArray(names)) throw new Error('excluded source names must be an array of swift filenames')
  /** @type {string[]} */
  const list = []
  for (const name of names) {
    if (!isSwiftFilename(name)) throw new Error(`excluded source name ${String(name)} is not a swift filename`)
    if (!list.includes(name)) list.push(name)
  }
  list.sort()
  return list.length ? `EXCLUDED_SOURCE_FILE_NAMES = ${list.join(' ')}` : ''
}

function renderKeyboardXcconfig(channel) {
  const lines = [
    '// Generated from channel manifests. Do not edit.',
    ...identityLines(channel),
  ]
  if (channel.applicationId) lines.push(`SEPZOK_HOST_BUNDLE_ID = ${channel.applicationId}`)
  const excluded = excludedSourceLine(channel.keyboardExcluded)
  if (excluded) lines.push(excluded)
  return `${lines.join('\n')}\n`
}

function kernelChannel() {
  return {
    id: '',
    region: '',
    legalPack: '',
    capabilities: [],
    identity: OPEN_APPLE_IDENTITY,
    applicationId: 'com.sepzok.app',
  }
}

function renderKernelXcconfig(variant, pluginSourceNames = []) {
  const channel = kernelChannel()
  const shell = iosDir(openRoot)
  const lines = [
    '// Generated kernel configuration. Open channels replace these values; commercial channels are assembled separately.',
    podsXcconfigInclude(variant, join(shell, `Generated/channels/kernel.${variant}.xcconfig`), shell),
    ...identityLines(channel),
    `SEPZOK_HOST_BUNDLE_ID = ${channel.applicationId}`,
  ]
  if (variant === 'debug') lines.push('SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG')
  const excluded = excludedSourceLine(pluginSourceNames)
  if (excluded) lines.push(excluded)
  return `${lines.join('\n')}\n`
}

function renderKernelKeyboardXcconfig(keyboardSourceNames = []) {
  const lines = [
    '// Generated kernel configuration. Do not edit.',
    ...identityLines(kernelChannel()),
    'SEPZOK_HOST_BUNDLE_ID = com.sepzok.app',
  ]
  const excluded = excludedSourceLine(keyboardSourceNames)
  if (excluded) lines.push(excluded)
  return `${lines.join('\n')}\n`
}

export { xid, pbxQuote, renderRegister, identityLines, podsXcconfigInclude, renderIosXcconfig, renderMacXcconfig, excludedSourceLine, renderKeyboardXcconfig, kernelChannel, renderKernelXcconfig, renderKernelKeyboardXcconfig }
