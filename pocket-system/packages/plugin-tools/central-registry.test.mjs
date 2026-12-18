import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  GENERATED_JSON,
  GENERATED_REGISTRARS,
  GENERATED_TS,
  centralRegistryErrors,
  collectCentralRegistry,
  writeCentralRegistry,
} from './central-registry.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

const GATEWAY_BLOCKED = [
  'account.session',
  'agent.runtime',
  'chat.ondevice',
  'chat.reply',
  'cloud.api',
  'cloud.official',
  'cloud.selfhost',
  'device.orientation',
  'harness.rules',
  'llm.chat',
  'llm.local',
  'llm.online',
  'module.draw',
  'module.p3d',
  'module.play',
  'module.voxel',
  'runtime.light-app',
  'speech.asr',
  'speech.asr.cloud',
  'speech.asr.ondevice-light',
  'speech.asr.ondevice-multilang',
  'speech.asr.ondevice-zh',
  'speech.mic',
  'speech.tts',
  'speech.tts.cloud',
  'speech.tts.ondevice-express',
  'speech.tts.ondevice-instruct',
  'speech.tts.ondevice-quality',
  'speech.tts.ondevice-xiaoya',
  'speech.tts.system',
  'studio.harness',
  'studio.surface',
  'ui.accountGate',
  'ui.home',
  'ui.home.header',
  'ui.shell.nav',
  'ui.shell.tabs',
  'ui.skin',
  'ui.studioChrome',
  'ui.tab.app',
  'ui.tab.discover',
  'ui.tab.home',
  'ui.tab.library',
  'ui.tab.settings',
]

const LIGHT_APP_CONNECTIONS = [
  'sepzok-activity',
  'sepzok-camera',
  'sepzok-decision',
  'sepzok-detect',
  'sepzok-gamepad',
  'sepzok-image',
  'sepzok-llm',
  'sepzok-media',
  'sepzok-motion',
  'sepzok-ocr',
  'sepzok-reply',
  'sepzok-shake',
  'sepzok-speech',
  'sepzok-translate',
  'sepzok-video',
  'sepzok-web',
]

const LIGHT_APP_CAPABILITIES = [
  'camera_preview',
  'chat_completions',
  'detect',
  'edit',
  'image_generation',
  'ocr',
  'recognize',
  'speech_recognize',
  'speech_synthesis',
  'video_edit',
  'watch',
  'web_search',
]

const RUNTIME_FIELDS = [
  'activeHomePluginId',
  'activeSkinId',
  'activeStudioChromeId',
  'aiTransport',
  'cloudEnabled',
  'connections',
  'drawGranted',
  'fiberState',
  'hasCloudSession',
  'hasLocalLlmKey',
  'installedLlmModelIds',
  'installedSpeechPackIds',
  'isHostPluginUserEnabled',
  'p3dGranted',
  'preferOfficialCloud',
  'speechAsrPluginId',
  'speechTtsPluginId',
  'voxelGranted',
  'webSearchEngine',
]

test('runtime input fields come from extension-point readers', () => {
  const registry = collectCentralRegistry()
  assert.deepEqual(registry.runtimeFields, RUNTIME_FIELDS)
  const context = readFileSync(join(root, 'src/lib/capability/context.ts'), 'utf8')
  const input = readFileSync(join(root, 'src/lib/capability/input.ts'), 'utf8')
  assert.equal(context.includes('interface HostRuntimeInput'), false)
  assert.equal(context.includes('export type { HostRuntimeInput }'), true)
  assert.equal(input.includes('p3dGranted:'), false)
  assert.equal(input.includes('RUNTIME_FIELDS'), true)
  const open = mkdtempSync(join(tmpdir(), 'runtime-field-'))
  mkdirSync(join(open, 'src/lib'), { recursive: true })
  writeFileSync(
    join(open, 'src/lib/read.ts'),
    'export function readDemo(_ctx) { return true }\n',
  )
  writeFileSync(
    join(open, 'src/lib/demo.point.json'),
    JSON.stringify({
      id: 'demo',
      runtimeFields: [{ name: 'demoFlag', module: './read.ts', export: 'readDemo' }],
    }),
  )
  try {
    const collected = collectCentralRegistry({ openRoot: open, assemblyRoot: join(open, 'missing-assembly') })
    assert.deepEqual(collected.runtimeFields, ['demoFlag'])
    writeFileSync(
      join(open, 'src/lib/demo.point.json'),
      JSON.stringify({ id: 'demo', runtimeFields: [] }),
    )
    assert.deepEqual(collectCentralRegistry({ openRoot: open, assemblyRoot: join(open, 'missing-assembly') }).runtimeFields, [])
    writeFileSync(
      join(open, 'src/lib/demo.point.json'),
      JSON.stringify({
        id: 'demo',
        runtimeFields: [{ name: 'demoFlag', module: './read.ts', export: 'missingExport' }],
      }),
    )
    assert.throws(
      () => collectCentralRegistry({ openRoot: open, assemblyRoot: join(open, 'missing-assembly') }),
      /does not export missingExport/,
    )
  } finally {
    rmSync(open, { recursive: true, force: true })
  }
})

const HOST_SPACES = {
  accountSession: 'account.session',
  agentRuntime: 'agent.runtime',
  chatOnDevice: 'chat.ondevice',
  chatReply: 'chat.reply',
  cloudApi: 'cloud.api',
  cloudOfficial: 'cloud.official',
  cloudSelfhost: 'cloud.selfhost',
  decisionEngine: 'decision.ondevice',
  deviceActivity: 'device.activity',
  deviceGamepad: 'gamepad.bridge',
  deviceHaptic: 'device.haptic',
  deviceMedia: 'device.media',
  deviceMotion: 'device.motion',
  deviceOrientation: 'device.orientation',
  deviceWake: 'device.wake',
  draw: 'module.draw',
  harnessRules: 'harness.rules',
  http: 'capability.http',
  imageOnDevice: 'image.ondevice',
  imePinyin: 'ime.pinyin',
  lanRooms: 'lan.rooms',
  lightApp: 'runtime.light-app',
  llmChat: 'llm.chat',
  llmLocal: 'llm.local',
  llmOnDevice: 'chat.ondevice',
  llmOnline: 'llm.online',
  mcp: 'capability.mcp',
  nodeBase: 'node.base',
  nodeMesh: 'node.mesh',
  nodeMeshActions: 'node.mesh.actions',
  nodeMeshCompute: 'node.mesh.compute',
  nodeMeshData: 'node.mesh.data',
  nodeMeshSensor: 'node.mesh.sensor',
  nodeMine: 'node.mine',
  nodeNearby: 'node.nearby',
  notifyRemind: 'notify.remind',
  p3d: 'module.p3d',
  play: 'module.play',
  shareSend: 'share.send',
  speechAsr: 'speech.asr',
  speechAsrCloud: 'speech.asr.cloud',
  speechAsrOndeviceLight: 'speech.asr.ondevice-light',
  speechAsrOndeviceMultilang: 'speech.asr.ondevice-multilang',
  speechAsrOndeviceZh: 'speech.asr.ondevice-zh',
  speechIme: 'speech.ime',
  speechMic: 'speech.mic',
  speechTts: 'speech.tts',
  speechTtsCloud: 'speech.tts.cloud',
  speechTtsOndeviceExpress: 'speech.tts.ondevice-express',
  speechTtsOndeviceInstruct: 'speech.tts.ondevice-instruct',
  speechTtsOndeviceQuality: 'speech.tts.ondevice-quality',
  speechTtsOndeviceXiaoya: 'speech.tts.ondevice-xiaoya',
  speechTtsSystem: 'speech.tts.system',
  studioHarness: 'studio.harness',
  studioSurface: 'studio.surface',
  uiAccountGate: 'ui.accountGate',
  uiAgentCompanion: 'ui.agentCompanion',
  uiCompanionPage: 'ui.companionPage',
  uiHome: 'ui.home',
  uiHomeHeader: 'ui.home.header',
  uiQuickCommands: 'ui.quickCommands',
  uiShellNav: 'ui.shell.nav',
  uiShellTabs: 'ui.shell.tabs',
  uiSkin: 'ui.skin',
  uiStudioChrome: 'ui.studioChrome',
  uiTabApp: 'ui.tab.app',
  uiTabDiscover: 'ui.tab.discover',
  uiTabHome: 'ui.tab.home',
  uiTabLibrary: 'ui.tab.library',
  uiTabSettings: 'ui.tab.settings',
  videoEdit: 'video.edit',
  visionDetect: 'vision.detect',
  visionOcr: 'vision.ocr',
  voxel: 'module.voxel',
  webSearch: 'web.search',
}

const HOST_PLUGIN_KINDS = [
  'capability',
  'cloud-api',
  'device-io',
  'home',
  'host-module',
  'light-app-instance',
  'light-app-runtime',
  'llm-provider',
  'notify',
  'share',
  'shell-nav',
  'shell-tab',
  'skin',
  'speech-io',
  'studio-chrome',
  'web-search',
]

test('host spaces and kinds come from extension-point declarations', () => {
  const registry = collectCentralRegistry()
  assert.deepEqual(registry.hostSpaces, HOST_SPACES)
  assert.deepEqual(registry.hostPluginKinds, HOST_PLUGIN_KINDS)
  assert.equal(registry.hostSpaces.chatOnDevice, registry.hostSpaces.llmOnDevice)
  const spaces = readFileSync(join(root, 'src/lib/capability/hostSpaces.ts'), 'utf8')
  const types = readFileSync(join(root, 'src/lib/capability/hostPluginTypes.ts'), 'utf8')
  assert.equal(spaces.includes('lightApp:'), false)
  assert.equal(spaces.includes("export { HOST_SPACES } from './hostSpaces.generated.ts'"), true)
  assert.equal(types.includes("| 'speech-io'"), false)
  assert.equal(types.includes('export type { HostPluginKind }'), true)
  const open = mkdtempSync(join(tmpdir(), 'host-space-'))
  mkdirSync(join(open, 'src/lib'), { recursive: true })
  mkdirSync(join(open, 'plugins/demo'), { recursive: true })
  const point = join(open, 'src/lib/demo.point.json')
  writeFileSync(
    point,
    JSON.stringify({
      id: 'demo',
      hostSpaces: [{ key: 'draw', id: 'module.draw' }],
      hostPluginKinds: ['host-module'],
    }),
  )
  writeFileSync(
    join(open, 'plugins/demo/plugin.json'),
    JSON.stringify({
      id: 'demo',
      contributes: {
        hostSpaces: [{ key: 'draw', id: 'module.draw' }, { key: 'voxel', id: 'module.voxel' }],
        hostPluginKinds: ['host-module', 'capability'],
      },
    }),
  )
  const assembly = join(open, 'missing-assembly')
  try {
    const collected = collectCentralRegistry({ openRoot: open, assemblyRoot: assembly })
    assert.deepEqual(collected.hostSpaces, { draw: 'module.draw', voxel: 'module.voxel' })
    assert.deepEqual(collected.hostPluginKinds, ['capability', 'host-module'])
    writeFileSync(
      point,
      JSON.stringify({
        id: 'demo',
        hostSpaces: [{ key: 'draw', id: 'module.other' }],
      }),
    )
    assert.throws(
      () => collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }),
      /host space draw is declared with two ids/,
    )
    writeFileSync(point, JSON.stringify({ id: 'demo' }))
    const pluginManifest = join(open, 'plugins/demo/plugin.json')
    writeFileSync(
      pluginManifest,
      JSON.stringify({
        id: 'demo',
        contributes: {
          hostSpaces: [{ key: 'voxel', id: 'module.voxel' }],
          hostPluginKinds: ['capability'],
        },
      }),
    )
    writeCentralRegistry(open)
    const kept = collectCentralRegistry({ openRoot: open, assemblyRoot: assembly })
    assert.deepEqual(kept.hostSpaces, { voxel: 'module.voxel' })
    assert.deepEqual(kept.hostPluginKinds, ['capability'])
    rmSync(pluginManifest)
    const errors = centralRegistryErrors(open)
    assert.equal(errors.some((error) => error.includes(GENERATED_TS)), true)
    assert.equal(collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }).hostSpaces.voxel, undefined)
  } finally {
    rmSync(open, { recursive: true, force: true })
  }
})

test('gateway and light-app lists match extension-point declarations', () => {
  const registry = collectCentralRegistry()
  assert.deepEqual(registry.gatewayBlockedSpaces, GATEWAY_BLOCKED)
  assert.deepEqual(registry.lightAppConnections, LIGHT_APP_CONNECTIONS)
  assert.deepEqual(registry.lightAppCapabilities, LIGHT_APP_CAPABILITIES)
  assert.deepEqual(centralRegistryErrors(root), [])
  const manifest = readFileSync(join(root, 'src/lib/capability/hostPluginManifest.ts'), 'utf8')
  const ext = readFileSync(join(root, 'src/lib/extensibility/check.ts'), 'utf8')
  assert.match(manifest, /centralRegistry\.generated\.ts/)
  assert.match(ext, /centralRegistry\.generated\.ts/)
  assert.equal(manifest.includes('HOST_SPACES.uiHome,'), false)
  assert.equal(ext.includes("'sepzok-llm'"), false)
})

test('deleting a declaration drops the item and the check reports the drift', () => {
  const open = mkdtempSync(join(tmpdir(), 'central-registry-'))
  mkdirSync(join(open, 'src/lib'), { recursive: true })
  mkdirSync(join(open, 'plugins/demo'), { recursive: true })
  const point = join(open, 'src/lib/demo.point.json')
  writeFileSync(
    point,
    JSON.stringify({
      id: 'demo',
      gatewayBlockedSpaces: ['runtime.light-app'],
      lightAppConnections: ['sepzok-llm'],
      lightAppCapabilities: ['chat_completions'],
    }),
  )
  writeFileSync(
    join(open, 'plugins/demo/plugin.json'),
    JSON.stringify({
      id: 'demo',
      contributes: { gatewayBlockedSpaces: ['module.draw'] },
    }),
  )
  try {
    writeCentralRegistry(open)
    assert.deepEqual(centralRegistryErrors(open), [])
    rmSync(point)
    const after = collectCentralRegistry({ openRoot: open })
    assert.deepEqual(after.gatewayBlockedSpaces, ['module.draw'])
    assert.deepEqual(after.lightAppConnections, [])
    assert.deepEqual(after.lightAppCapabilities, [])
    const errors = centralRegistryErrors(open)
    assert.equal(errors.some((error) => error.includes(GENERATED_TS)), true)
    assert.equal(errors.some((error) => error.includes(GENERATED_JSON)), true)
  } finally {
    rmSync(open, { recursive: true, force: true })
  }
})

const REGISTRARS = ['registerChannelRegistrars']

test('official host registrars come from extension points', () => {
  const registry = collectCentralRegistry()
  assert.deepEqual(
    registry.registrars.map((registrar) => registrar.exportName),
    REGISTRARS,
  )
  const official = readFileSync(join(root, 'src/lib/capability/plugins/registerOfficial.ts'), 'utf8')
  assert.equal(official.includes('SKIN_CATALOG'), false)
  assert.equal(official.includes('home-v1'), false)
  assert.equal(official.includes('HOST_CONTRIBUTION_REGISTRARS'), true)
  for (const name of REGISTRARS) {
    if (name === 'registerChannelRegistrars') continue
    assert.equal(official.includes(name), false, name)
  }
  const home = readFileSync(join(root, 'plugins/host-chrome/web/hostChromeRegistrars.ts'), 'utf8')
  const skin = home
  assert.equal(home.includes('HOME_PRESETS'), false)
  assert.match(home, /home-v1/)
  assert.match(skin, /SKIN_CATALOG/)
  assert.match(skin, /user_/)
  const open = mkdtempSync(join(tmpdir(), 'registrars-'))
  mkdirSync(join(open, 'src/lib'), { recursive: true })
  mkdirSync(join(open, 'plugins/demo'), { recursive: true })
  writeFileSync(join(open, 'src/lib/register.ts'), 'export function registerDemo() {}\n')
  const point = join(open, 'src/lib/demo.point.json')
  writeFileSync(
    point,
    JSON.stringify({
      id: 'demo',
      registrars: [{ module: './register.ts', export: 'registerDemo', order: 1 }],
    }),
  )
  writeFileSync(
    join(open, 'plugins/demo/plugin.json'),
    JSON.stringify({
      id: 'demo',
      contributes: {
        registrars: [{ module: './../../src/lib/register.ts', export: 'registerOther', order: 2 }],
      },
    }),
  )
  const assembly = join(open, 'missing-assembly')
  try {
    assert.throws(
      () => collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }),
      /does not export registerOther/,
    )
    writeFileSync(
      join(open, 'src/lib/register.ts'),
      'export function registerDemo() {}\nexport function registerOther() {}\n',
    )
    writeFileSync(
      point,
      JSON.stringify({
        id: 'demo',
        registrars: [{ module: './register.ts', export: 'registerDemo', order: 2 }],
      }),
    )
    assert.throws(
      () => collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }),
      /registrar order 2 is declared more than once/,
    )
    writeFileSync(
      point,
      JSON.stringify({
        id: 'demo',
        registrars: [{ module: './register.ts', export: 'registerDemo', order: 1 }],
      }),
    )
    writeCentralRegistry(open)
    assert.deepEqual(
      collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }).registrars.map((item) => item.exportName),
      ['registerDemo', 'registerOther'],
    )
    rmSync(point)
    const errors = centralRegistryErrors(open)
    assert.equal(errors.some((error) => error.includes(GENERATED_REGISTRARS)), true)
    assert.deepEqual(
      collectCentralRegistry({ openRoot: open, assemblyRoot: assembly }).registrars.map((item) => item.exportName),
      ['registerOther'],
    )
  } finally {
    rmSync(open, { recursive: true, force: true })
  }
})

test('hand-editing the generated registry fails the check', () => {
  const open = mkdtempSync(join(tmpdir(), 'central-registry-edit-'))
  mkdirSync(join(open, 'src/lib'), { recursive: true })
  writeFileSync(
    join(open, 'src/lib/demo.point.json'),
    JSON.stringify({ id: 'demo', gatewayBlockedSpaces: ['runtime.light-app'] }),
  )
  try {
    writeCentralRegistry(open)
    const tsPath = join(open, GENERATED_TS)
    writeFileSync(tsPath, readFileSync(tsPath, 'utf8').replace('runtime.light-app', 'runtime.other'))
    const errors = centralRegistryErrors(open)
    assert.equal(errors.some((error) => error.includes(`${GENERATED_TS} drifted`)), true)
  } finally {
    rmSync(open, { recursive: true, force: true })
  }
})
