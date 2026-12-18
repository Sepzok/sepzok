import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  buildAppleModel,
  generatedFiles,
  openAppPluginSourceNames,
  openKeyboardSourceNames,
  renderKernelKeyboardXcconfig,
  renderKernelXcconfig,
  renderKeyboardXcconfig,
  renderPbxproj,
} from './generate-apple.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

const identity = {
  appGroup: 'group.example.legacy',
  keychainSecure: 'example.secure',
  keychainCredentialsLegacy: 'example.credentials',
  keychainSessionLegacy: 'example.session',
  gatewayQueue: 'example.queue',
}

const macIdentity = {
  appGroup: 'group.example.mac',
  keychainSecure: 'example.mac.secure',
  keychainCredentialsLegacy: 'example.mac.credentials',
  keychainSessionLegacy: 'example.mac.session',
  gatewayQueue: 'example.mac.queue',
}

const profiles = [
  { id: 'ios-open', legalPack: 'en' },
  { id: 'ios-paid', legalPack: 'zh-CN' },
  { id: 'mac-paid', legalPack: 'zh-CN' },
]

const channels = [
  {
    id: 'ios-open',
    platform: 'ios',
    region: 'oss',
    home: 'open',
    applicationId: 'com.sepzok.app',
    plugins: ['oauth-demo'],
  },
  {
    id: 'ios-paid',
    platform: 'ios',
    region: 'cn',
    home: 'assembly',
    applicationId: 'com.example.paid',
    plugins: ['carrier', 'oauth-demo'],
  },
  {
    id: 'mac-paid',
    platform: 'macos',
    region: 'cn',
    home: 'assembly',
    applicationId: 'app.example.mac',
    plugins: ['carrier'],
  },
]

function file(pluginId, name, rel, platforms, installTypes = []) {
  return { pluginId, name, abs: `/${rel}`, rel, platforms, installTypes }
}

const files = [
  file('carrier', 'CarrierHost.swift', 'asm/carrier/ios/CarrierHost.swift', ['ios'], ['CarrierPlugin']),
  file('oauth-demo', 'OauthDemo.swift', 'plugins/oauth-demo/apple/OauthDemo.swift', ['ios', 'macos'], ['OauthDemoPlugin']),
]

const roots = { openRoot: '/open', assemblyRoot: '/asm' }

function excludedNames(text) {
  const match = text.match(/^EXCLUDED_SOURCE_FILE_NAMES = (.*)$/m)
  return match ? match[1].trim().split(/\s+/) : []
}

function keyboardModel() {
  return buildAppleModel({
    channels: [
      { ...channels[0], plugins: ['composition-input', 'oauth-demo'] },
      channels[1],
      channels[2],
    ],
    profiles,
    files: [
      ...files,
      file('composition-input', 'KeyboardViewController.swift', 'plugins/composition-input/apple/KeyboardViewController.swift', ['ios']),
      file('composition-input', 'ImeStore.swift', 'plugins/composition-input/apple/ImeStore.swift', ['ios', 'macos']),
      file('composition-input', 'ImeCore.swift', 'plugins/composition-input/apple/ImeCore.swift', ['ios']),
    ],
    plugins: new Map([
      ['carrier', { provides: ['carrier-cap'] }],
      ['oauth-demo', { provides: ['oauth-cap'] }],
    ]),
    pluginXcode: new Map([
      ['composition-input', { keyboardSources: ['KeyboardViewController.swift', 'ImeStore.swift'] }],
    ]),
    commercialIdentity: { ios: identity },
    macIdentity,
    capabilityIds: ['carrier-cap', 'oauth-cap'],
    roots,
  })
}

describe('keyboard extension sources', () => {
  it('compiles keyboard sources only for a channel that lists composition-input', () => {
    const built = keyboardModel()
    const listed = built.channels.find((channel) => channel.id === 'ios-open')
    const absent = built.channels.find((channel) => channel.id === 'ios-paid')
    assert.equal(listed.sources.some((row) => row.name === 'ImeCore.swift'), true)
    assert.equal(listed.sources.some((row) => row.name === 'ImeStore.swift'), true)
    assert.equal(excludedNames(renderKeyboardXcconfig(listed)).includes('KeyboardViewController.swift'), false)
    assert.equal(excludedNames(renderKeyboardXcconfig(listed)).includes('ImeStore.swift'), false)
    assert.equal(excludedNames(renderKeyboardXcconfig(absent)).includes('KeyboardViewController.swift'), true)
    assert.equal(excludedNames(renderKeyboardXcconfig(absent)).includes('ImeCore.swift'), false)
    const union = openAppPluginSourceNames(built)
    assert.equal(union.includes('ImeCore.swift'), true)
    assert.equal(union.includes('CarrierHost.swift'), false)
    const kernel = renderKernelXcconfig('debug', union)
    assert.equal(excludedNames(kernel).includes('ImeCore.swift'), true)
    assert.match(kernel, /^SEPZOK_CHANNEL_ID = $/m)
    assert.doesNotMatch(kernel, /^SEPZOK_CHANNEL_ID = \S/m)
    const kernelKeyboard = renderKernelKeyboardXcconfig(openKeyboardSourceNames(built))
    assert.equal(excludedNames(kernelKeyboard).includes('KeyboardViewController.swift'), true)
    assert.equal(excludedNames(kernelKeyboard).includes('ImeStore.swift'), true)
    assert.match(kernelKeyboard, /^SEPZOK_CHANNEL_ID = $/m)
    const generated = generatedFiles(built, '<plist><dict>\n</dict></plist>\n', {
      iosSchemeChannel: '',
      macosLinkedChannel: '',
    })
    const kernelApp = generated.find((row) => row.path.endsWith('kernel.debug.xcconfig'))
    const kernelKey = generated.find((row) => row.path.endsWith('kernel.debug.keyboard.xcconfig'))
    assert.equal(kernelApp.contents, kernel)
    assert.equal(kernelKey.contents, kernelKeyboard)
  })

  it('rejects a keyboard filename that is not an ios source of the listed plugin', () => {
    assert.throws(
      () => buildAppleModel({
        channels: [{ ...channels[0], plugins: ['composition-input'] }],
        profiles,
        files: [file('composition-input', 'ImeCore.swift', 'plugins/composition-input/apple/ImeCore.swift', ['ios'])],
        plugins: new Map(),
        pluginXcode: new Map([['composition-input', { keyboardSources: ['Missing.swift'] }]]),
        commercialIdentity: { ios: identity },
        macIdentity,
        capabilityIds: [],
        roots,
      }),
      /keyboard source Missing\.swift/,
    )
  })

  it('adds keyboard sources to the keyboard target and keeps ImeStore in both targets', () => {
    const project = readFileSync(join(repoRoot, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj'), 'utf8')
    const options = { kernel: true, schemeChannel: '', iosDir: join(repoRoot, 'apps/ios-shell') }
    const rendered = renderPbxproj(project, keyboardModel(), options)
    assert.equal(renderPbxproj(rendered, keyboardModel(), options), rendered)
    const phase = (text, id) => {
      const start = text.indexOf(`\t\t${id} /* Sources */ = {`)
      const end = text.indexOf('\n\t\t};', start)
      return text.slice(start, end)
    }
    const appPhase = phase(rendered, 'A10000000000000000000061')
    const keyPhase = phase(rendered, 'A100000000000000000000F1')
    assert.match(appPhase, /ImeCore\.swift in Sources/)
    assert.match(appPhase, /ImeStore\.swift in Sources/)
    assert.match(keyPhase, /KeyboardViewController\.swift in Sources/)
    assert.match(keyPhase, /ImeStore\.swift in Sources/)
    assert.doesNotMatch(keyPhase, /ImeCore\.swift/)
    const appIme = appPhase.match(/([A-F0-9]{24}) \/\* ImeStore\.swift in Sources \*\//)[1]
    const keyIme = keyPhase.match(/([A-F0-9]{24}) \/\* ImeStore\.swift in Sources \*\//)[1]
    assert.notEqual(appIme, keyIme)
    assert.equal(appPhase.includes(keyIme), false)
    assert.equal(keyPhase.includes(appIme), false)
  })

  it('records composition-input keyboard filenames', () => {
    const spec = JSON.parse(readFileSync(join(repoRoot, 'plugins/composition-input/apple/xcode.json'), 'utf8'))
    assert.deepEqual(spec.keyboardSources, ['KeyboardViewController.swift', 'ImeStore.swift'])
  })
})
