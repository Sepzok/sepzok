import { channelCheckout, prepareOpenAndroid } from './lib/test-channel-checkout.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { trackedSourceFiles } from '../../scripts/lib/tracked-source.mjs'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'
import {
  WIP_HOST_UNITS,
  capabilityPluginMap,
  hostPluginMap,
  hostUnitIndex,
} from './catalog.mjs'
import { anthropicDefaultModelErrors, appleTargetErrors, assemblerOrderErrors, chatPathLiteralErrors, checkPluginContract, kernelImportErrors, kernelOnDeviceVisionErrors, nativePlatformErrors, presetIndexErrors, protocolWireErrors, userSlotArchErrors } from './check.mjs'
import { HOST_BUNDLES, hostBundleSources, rewriteSiblingCheckoutImport } from './host-bundle-index.mjs'
import { dependencyCycles, validateChannel, validatePlugin } from './contract.mjs'
import { loadAllPlugins } from './plugin-roots.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assemblyRoot = resolveAssemblyRoot()
const commercial = loadCommercialCatalog()

function capabilityOwner(cap) {
  return capabilityPluginMap()[cap] ?? null
}

async function matrixProfiles() {
  if (!assemblyRoot) return null
  const { loadMatrixSync } = await import('./commercial-extension.mjs')
  const matrix = await loadMatrixSync()
  return matrix.profilesInScope()
}

function matchesOfficialHost(text) {
  const token = commercial?.officialHostPattern?.split('|')[0]
  if (!token) return false
  return new RegExp(token, 'i').test(text)
}

test('kernel source cannot import a plugin directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-kernel-'))
  mkdirSync(join(dir, 'plugins/demo/web'), { recursive: true })
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(dir, 'plugins/demo/web/index.ts'), 'export const plugin = {}\n')
  writeFileSync(join(dir, 'src/app.ts'), "import { plugin } from '../plugins/demo/web/index.ts'\n")
  try {
    const errors = kernelImportErrors(dir)
    assert.ok(errors.some((error) => error.includes('src/app.ts')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the kernel app cannot decide on-device vision by model name', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-vision-'))
  const file = join(dir, 'apps/mobile-shell/android/app/src/main/Vision.kt')
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, 'model.startsWith("qwen")\n')
  try {
    const errors = kernelOnDeviceVisionErrors(dir)
    assert.ok(errors.some((error) => error.includes('Vision.kt')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('builtin model rates do not name preset model ids', () => {
  const cost = readFileSync(join(root, 'src/lib/llm/cost.ts'), 'utf8')
  assert.equal(cost.includes('deepseek-'), false)
})

test('the default preset apply path does not name the preset vendor', () => {
  const providers = readFileSync(join(root, 'src/lib/llm/aiProviders.ts'), 'utf8')
  const panel = readFileSync(join(root, 'src/components/AiHubPanel.tsx'), 'utf8')
  const categories = readFileSync(join(root, 'src/lib/llm/modelCategories.ts'), 'utf8')
  const vision = readFileSync(join(root, 'src/lib/llm/visionCapability.ts'), 'utf8')
  assert.equal(/deepseek/i.test(providers), false)
  assert.equal(/deepseek/i.test(panel), false)
  assert.equal(/deepseek/i.test(categories), false)
  assert.equal(/deepseek/i.test(vision), false)
  const zh = readFileSync(join(root, 'src/lib/i18n/locales/zh-CN/settings.ts'), 'utf8')
  const en = readFileSync(join(root, 'src/lib/i18n/locales/en/settings.ts'), 'utf8')
  assert.equal(/deepseek/i.test(zh), false)
  assert.equal(/deepseek/i.test(en), false)
  assert.match(zh, /'settings\.ai\.hub\.commonProviders': '常用服务商'/)
  assert.match(en, /'settings\.ai\.hub\.commonProviders': 'Common providers'/)
  assert.equal(zh.includes('presetTemplate'), false)
  assert.equal(en.includes('presetTemplate'), false)
})

test('the page slot inspector does not keep chat architectures', () => {
  const inspect = readFileSync(join(root, 'src/lib/modelSlots/inspect.ts'), 'utf8')
  const hook = readFileSync(join(root, 'src/lib/modelSlots/slotArch.ts'), 'utf8')
  const unit = readFileSync(
    join(
      root,
      'plugins/ondevice-engine-llamacpp/web/host-units/llm-ondevice-llamacpp.ts',
    ),
    'utf8',
  )
  for (const arch of ['qwen', 'minicpm', 'gemma', 'llama', 'phi3', 'smollm']) {
    assert.equal(inspect.includes(arch), false, arch)
    assert.equal(hook.includes(arch), false, arch)
  }
  assert.match(unit, /registerSlotArchitectures/)
  assert.match(unit, /'qwen2'/)
  assert.match(unit, /install: installLlamaCppSlotArchitectures/)
})

test('imported weight architectures stay in the chat engine plugin', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-user-slot-'))
  const file = join(
    dir,
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt',
  )
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, 'private val textArch = setOf("qwen35")\n')
  try {
    const errors = userSlotArchErrors(dir)
    assert.ok(errors.some((error) => error.includes('qwen')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('gateway cannot import a plugin directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-gateway-'))
  mkdirSync(join(dir, 'gateway/lib'), { recursive: true })
  mkdirSync(join(dir, 'plugins/demo'), { recursive: true })
  writeFileSync(
    join(dir, 'gateway/lib/bad.mjs'),
    "import { install } from '../../plugins/demo/install.mjs'\n",
  )
  try {
    const errors = kernelImportErrors(dir)
    assert.ok(errors.some((error) => error.includes('gateway/lib/bad.mjs')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('open plugin contract holds without an assembly root', async () => {
  const base = mkdtempSync(join(tmpdir(), 'open-contract-'))
  try {
    const checkout = channelCheckout(base, root)
    const pluginStyles = (dir) => trackedSourceFiles(dir, ['.css'], ['plugins']).sort()
    assert.deepEqual(pluginStyles(checkout), pluginStyles(root), 'open layout guard must see the same plugin styles')
    const env = { ...process.env }
    delete env.SEPZOK_ASSEMBLY_ROOT
    prepareOpenAndroid(checkout, env)
    const output = execFileSync(process.execPath, ['packages/plugin-tools/check.mjs'], {
      cwd: checkout, env, encoding: 'utf8',
    })
    assert.match(output, /plugin contract ok/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('channel manifests match the legacy matrix except the recorded diffs', { skip: !assemblyRoot }, async () => {
  const errors = await checkPluginContract()
  assert.deepEqual(errors, [])
})

test('every host unit file is classified by the disk, not a table', () => {
  const order = JSON.parse(readFileSync(join(root, 'src/lib/capability/hostPlugins.order.json'), 'utf8'))
  assert.ok(order.length > 40)
  const index = hostUnitIndex({ openRoot: root, assemblyRoot })
  assert.deepEqual(index.unfinished, WIP_HOST_UNITS)
  for (const unit of index.kernel) {
    assert.equal(Object.prototype.hasOwnProperty.call(index.owners, unit), false, unit)
    assert.equal(WIP_HOST_UNITS.includes(unit), false, unit)
  }
  const classified = new Set([...index.kernel, ...index.unfinished, ...Object.keys(index.owners)])
  // Open-only checkouts do not have the commercial unit files; the assembly run checks them.
  if (assemblyRoot) assert.deepEqual(order.filter((id) => !classified.has(id)), [])
  const catalog = readFileSync(join(root, 'src/lib/capability/hostPlugins.ts'), 'utf8')
  assert.equal(catalog.includes('id: \''), false)
  const registrar = readFileSync(join(root, 'src/lib/capability/plugins/registerOfficial.ts'), 'utf8')
  assert.equal(registrar.includes('case \''), false)
  assert.equal(registrar.includes('module-draw'), false)
  assert.equal(registrar.includes('web-search'), false)
})

test('every non-kernel host unit has an owner plugin that exists', { skip: !commercial }, () => {
  const map = hostPluginMap({ openRoot: root, assemblyRoot })
  const index = hostUnitIndex({ openRoot: root, assemblyRoot })
  const order = JSON.parse(readFileSync(join(root, 'src/lib/capability/hostPlugins.order.json'), 'utf8'))
  const plugins = loadAllPlugins({ openRoot: root, assemblyRoot })
  for (const unit of order) {
    if (index.kernel.includes(unit)) {
      assert.equal(Object.prototype.hasOwnProperty.call(map, unit), false, unit)
      continue
    }
    assert.equal(Object.prototype.hasOwnProperty.call(map, unit), true, unit)
  }
  for (const [unit, value] of Object.entries(map)) {
    for (const pluginId of [value].flat().filter(Boolean)) {
      assert.equal(plugins.has(pluginId), true, `${unit} -> ${pluginId}`)
    }
  }
})

test('a channel compile symlink is not a second copy of the chat path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-chat-link-'))
  const real = join(dir, 'plugins/ai-protocol-openai/apple')
  const linkDir = join(dir, 'apps/macos-store/Generated/targets/demo')
  mkdirSync(real, { recursive: true })
  mkdirSync(linkDir, { recursive: true })
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(real, 'OpenAiWire.swift'), 'let path = "/chat/completions"\n')
  symlinkSync(join(real, 'OpenAiWire.swift'), join(linkDir, 'OpenAiWire.swift'))
  writeFileSync(join(dir, 'src/client.ts'), "const url = base + '/chat/completions'\n")
  try {
    const errors = chatPathLiteralErrors(dir)
    assert.ok(errors.includes("src/client.ts copies /chat/completions; use OPENAI_CHAT_COMPLETIONS_PATH"))
    assert.equal(errors.some((error) => error.includes('Generated/targets')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('host source cannot copy the chat completions path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-chat-path-'))
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(join(dir, 'src/client.ts'), "const url = base + '/chat/completions'\n")
  writeFileSync(join(dir, 'src/client.test.ts'), "const url = '/chat/completions'\n")
  try {
    const errors = chatPathLiteralErrors(dir)
    assert.ok(errors.includes("src/client.ts copies /chat/completions; use OPENAI_CHAT_COMPLETIONS_PATH"))
    assert.ok(errors.some((error) => error.includes('missing plugins/ai-protocol-openai/apple/OpenAiWire.swift')))
    assert.equal(errors.some((error) => error.includes('client.test.ts')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a baked Apple target cannot compile a plugin the channel omits', () => {
  const open = mkdtempSync(join(tmpdir(), 'plugin-apple-'))
  const assembly = mkdtempSync(join(tmpdir(), 'plugin-apple-asm-'))
  mkdirSync(join(open, 'plugins/demo/apple'), { recursive: true })
  mkdirSync(join(open, 'apps/ios-shell/Sepzok.xcodeproj'), { recursive: true })
  mkdirSync(join(open, 'apps/ios-shell/Generated/channels'), { recursive: true })
  mkdirSync(join(open, 'apps/macos-store/Sources'), { recursive: true })
  mkdirSync(join(open, 'apps/macos-store/Generated/channels'), { recursive: true })
  mkdirSync(join(assembly, 'channels'), { recursive: true })
  mkdirSync(join(assembly, 'plugins/ads-demo/ios'), { recursive: true })
  mkdirSync(join(assembly, 'plugins/acct-oauth/ios'), { recursive: true })
  writeFileSync(join(open, 'plugins/demo/apple/Demo.swift'), 'enum Demo {}\n')
  writeFileSync(join(assembly, 'plugins/ads-demo/ios/RewardedAds.swift'), 'enum RewardedAds {}\n')
  writeFileSync(
    join(assembly, 'plugins/acct-oauth/ios/OauthHostMac.swift'),
    'import AppKit\nenum OauthHost {}\n',
  )
  writeFileSync(
    join(open, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj'),
    '/* Demo.swift in Sources */\n/* RewardedAds.swift in Sources */\n/* OauthHostMac.swift in Sources */\n',
  )
  writeFileSync(join(assembly, 'channels/macos-cn.json'), JSON.stringify({ plugins: [] }))
  writeFileSync(join(assembly, 'channels/ios-test.json'), JSON.stringify({ plugins: [] }))
  writeFileSync(
    join(open, 'apps/ios-shell/Generated/apple-assemble.json'),
    JSON.stringify({
      macosLinkedChannel: 'macos-cn',
      channels: [
        { id: 'ios-test', platform: 'ios' },
        { id: 'macos-cn', platform: 'macos' },
      ],
    }),
  )
  writeFileSync(
    join(open, 'apps/ios-shell/Generated/channels/ios-test.debug.xcconfig'),
    'SEPZOK_CHANNEL_ID = ios-test\n',
  )
  writeFileSync(
    join(open, 'apps/macos-store/Generated/channels/macos-cn.xcconfig'),
    'SEPZOK_CHANNEL_ID = macos-cn\n',
  )
  const roots = { openRoot: open, assemblyRoot: assembly }
  try {
    const omitted = appleTargetErrors(roots)
    assert.ok(omitted.some((error) => error.includes('compiles Demo.swift without listing demo')))
    assert.ok(omitted.some((error) => error.includes('compiles RewardedAds.swift without listing ads-demo')))
    assert.equal(omitted.some((error) => error.includes('OauthHostMac.swift')), false)
    writeFileSync(join(assembly, 'channels/ios-test.json'), JSON.stringify({ plugins: ['demo'] }))
    writeFileSync(join(open, 'apps/ios-shell/Sepzok.xcodeproj/project.pbxproj'), '\n')
    const missing = appleTargetErrors(roots)
    assert.ok(missing.some((error) => error.includes('lists demo but does not compile Demo.swift')))
    assert.equal(missing.some((error) => error.includes('OauthHostMac.swift')), false)
  } finally {
    rmSync(open, { recursive: true, force: true })
    rmSync(assembly, { recursive: true, force: true })
  }
})

test('the anthropic default model is not copied outside the preset', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-anthropic-model-'))
  mkdirSync(join(dir, 'plugins/ai-preset-anthropic'), { recursive: true })
  mkdirSync(join(dir, 'src'), { recursive: true })
  writeFileSync(
    join(dir, 'plugins/ai-preset-anthropic/plugin.json'),
    JSON.stringify({ preset: { defaultModel: 'claude-test' } }),
  )
  writeFileSync(join(dir, 'src/client.ts'), "const model = 'claude-test'\n")
  try {
    const errors = anthropicDefaultModelErrors(dir)
    assert.ok(errors.some((error) => error.includes('src/client.ts')))
    assert.ok(errors.some((error) => error.includes('missing plugins/ai-protocol-anthropic/web/wire.ts')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the protocol wire index must match plugin wire files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-wires-'))
  const wireDir = join(dir, 'plugins/ai-protocol-anthropic/web')
  mkdirSync(wireDir, { recursive: true })
  mkdirSync(join(dir, 'src/lib/llm'), { recursive: true })
  writeFileSync(join(wireDir, 'wire.ts'), 'export const version = 1\n')
  const index = join(dir, 'src/lib/llm/protocolWires.generated.ts')
  writeFileSync(index, 'export const stale = 1\n')
  try {
    assert.ok(protocolWireErrors(dir).some((error) => error.includes('drifted')))
    writeFileSync(
      index,
      "/** Generated wire index. Do not edit. */\nimport type { ProtocolWire } from './protocolWireRegistry.ts'\nimport { protocolWire as wire0 } from '../../../plugins/ai-protocol-anthropic/web/wire.ts'\n\nexport const PROTOCOL_WIRES: readonly ProtocolWire[] = [wire0]\n",
    )
    assert.deepEqual(protocolWireErrors(dir), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('preset plugins allow one default', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-presets-'))
  const writePreset = (id, isDefault) => {
    mkdirSync(join(dir, 'plugins', id, 'web'), { recursive: true })
    writeFileSync(join(dir, 'plugins', id, 'web', 'preset.ts'), 'export const preset = {}\n')
    writeFileSync(
      join(dir, 'plugins', id, 'plugin.json'),
      JSON.stringify({ id, slots: ['ai.preset'], preset: { default: isDefault } }),
    )
  }
  try {
    writePreset('ai-preset-one', true)
    writePreset('ai-preset-two', true)
    mkdirSync(join(dir, 'src/lib/llm'), { recursive: true })
    writeFileSync(join(dir, 'src/lib/llm/presets.generated.ts'), 'export {}\n')
    assert.ok(presetIndexErrors(dir).some((error) => error.includes('exactly one default')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('the host plugin index follows the order list', () => {
  assert.deepEqual(assemblerOrderErrors(['alarm-exact', 'update'], ['alarm-exact', 'update']), [])
  const drifted = assemblerOrderErrors(['alarm-exact', 'update'], ['update', 'alarm-exact'])
  assert.equal(drifted.length, 1)
})

test('unfinished plugins, store engines, and missing dependencies fail the contract', () => {
  const plugins = new Map([
    ['base', { id: 'base', apiVersion: '1', distribution: 'open', provides: [], status: 'active' }],
    ['engine', {
      id: 'engine',
      apiVersion: '1',
      distribution: 'open',
      provides: [],
      requires: ['base'],
      delivery: 'download',
      storeSafe: false,
      status: 'active',
    }],
    ['wip-mod', { id: 'wip-mod', apiVersion: '1', distribution: 'open', provides: ['module.voxel'], status: 'wip' }],
    ['paid', { id: 'paid', apiVersion: '1', distribution: 'commercial', provides: ['capability-paid'], status: 'active' }],
  ])
  const store = validateChannel({
    id: 'store',
    channel: 'store',
    distribution: 'commercial',
    plugins: ['engine'],
  }, plugins)
  assert.ok(store.some((error) => error.includes('not store-safe')))
  assert.ok(store.some((error) => error.includes('requires base')))
  const unfinished = validateChannel({
    id: 'oss',
    channel: 'sideload',
    distribution: 'open',
    plugins: ['wip-mod'],
  }, plugins)
  assert.ok(unfinished.some((error) => error.includes('unfinished')))
  assert.ok(unfinished.some((error) => error.includes('localeFallback')))
  const commercialInOpen = validateChannel({
    id: 'oss',
    channel: 'sideload',
    distribution: 'open',
    plugins: ['paid'],
  }, plugins)
  assert.ok(commercialInOpen.some((error) => error.includes('commercial')))
})

test('cycles, exclusive providers without an empty implementation, and unknown source hosts fail', () => {
  const plugins = new Map([
    ['a', { id: 'a', apiVersion: '1', distribution: 'open', provides: [], requires: ['b'], status: 'active' }],
    ['b', { id: 'b', apiVersion: '1', distribution: 'open', provides: [], requires: ['a'], status: 'active' }],
  ])
  assert.ok(dependencyCycles(plugins).some((error) => error.includes('cycle')))
  const exclusive = validatePlugin({
    id: 'update',
    apiVersion: '1',
    distribution: 'commercial',
    provides: ['capability-update'],
    exclusive: true,
  }, new Map([['update', {}]]))
  assert.ok(exclusive.some((error) => error.includes('empty implementation')))
  const playerBase = { id: 'speech', apiVersion: '1', distribution: 'open', provides: ['ondevice.speech'] }
  const noPlugins = new Map()
  assert.deepEqual(validatePlugin({ ...playerBase, playerAssets: ['assets/sherpa-onnx/'] }, noPlugins), [])
  assert.ok(
    validatePlugin({ ...playerBase, playerAssets: ['sherpa-onnx/'] }, noPlugins)
      .some((error) => error.includes('playerAssets') && error.includes('assets/')),
  )
  assert.ok(
    validatePlugin({ ...playerBase, playerAssets: ['assets/../secret/'] }, noPlugins)
      .some((error) => error.includes('playerAssets') && error.includes('..')),
  )
  assert.ok(
    validatePlugin({ ...playerBase, playerAssets: ['assets/sherpa-onnx'] }, noPlugins)
      .some((error) => error.includes('playerAssets') && error.includes('/ 结尾')),
  )
  assert.ok(
    validatePlugin({ ...playerBase, playerAssets: ['assets/player/'] }, noPlugins)
      .some((error) => error.includes('playerAssets') && error.includes('assets/player/')),
  )
  const sourced = validateChannel({
    id: 'oss',
    channel: 'sideload',
    distribution: 'open',
    plugins: ['pack'],
  }, new Map([[
    'pack',
    {
      id: 'pack',
      sources: [{ host: 'downloads.example', allow: false }],
    },
  ]]))
  assert.ok(sourced.some((error) => error.includes('outside the allow list')))
})

test('android host bundles omit plugins outside that shared asset union', async () => {
  const profiles = await matrixProfiles()
  const sources = profiles ? hostBundleSources(root, assemblyRoot, profiles) : null
  const assemblyPlugins = Boolean(commercial && sources)
  const accountCn = commercial?.productAccountByRegion?.cn ?? null
  const accountIntl = commercial?.productAccountByRegion?.intl ?? null
  const shelfId =
    assemblyRoot && commercial
      ? [...loadAllPlugins({ openRoot: root, assemblyRoot }).values()].find(
          (plugin) => plugin.distribution === 'commercial' && plugin.bridgeRole === 'cloud-shelf',
        )?.id ?? null
      : null
  const officialId = assemblyRoot ? (hostPluginMap({ openRoot: root, assemblyRoot })['llm-online'] ?? null) : null
  const accountUnit = accountCn ? `plugins/${accountCn}/web/host-units/account.ts` : null
  const oss = sources?.['src/lib/capability/hostPlugins.bundle-full-oss.generated.ts']
  const cn = sources?.['src/lib/capability/hostPlugins.bundle-full-cn.generated.ts']
  const playerIntl = sources?.['src/lib/capability/hostPlugins.bundle-player-intl.generated.ts']
  if (oss) {
    for (const spec of ['llm-online.ts', 'speech-asr.ts', 'speech-tts.ts', 'cloud-official.ts']) {
      assert.equal(oss.includes(spec), false, spec)
    }
    assert.equal(oss.includes('llm-ondevice-llamacpp.ts'), false)
    assert.equal(oss.includes('ai-access-byok'), true)
  }
  const experimental = sources?.['src/lib/capability/hostPlugins.bundle-full-oss-x.generated.ts']
  if (experimental) {
    assert.equal(experimental.includes('llm-ondevice-llamacpp.ts'), true)
    if (accountCn) assert.equal(experimental.includes(accountCn), false)
  }
  const playerOssX = sources?.['src/lib/capability/hostPlugins.bundle-player-oss-x.generated.ts']
  if (playerOssX) {
    assert.equal(playerOssX.includes('llm-ondevice-llamacpp.ts'), true)
    for (const spec of ['llm-online.ts', 'cloud-official.ts', 'module-draw.ts']) {
      assert.equal(playerOssX.includes(spec), false, spec)
    }
  }
  if (assemblyPlugins) {
    assert.equal(cn.includes('llm-online.ts'), true)
    assert.equal(cn.includes('llm-ondevice-llamacpp.ts'), false)
    assert.equal(cn.includes('module-draw.ts'), false)
    assert.equal(playerIntl.includes('llm-ondevice-llamacpp.ts'), false)
    assert.equal(playerIntl.includes('cloud-official.ts'), true)
  } else if (sources) {
    assert.equal(cn, undefined)
    assert.equal(playerIntl, undefined)
  }
  const llm = readFileSync(
    join(root, 'plugins/ai-access-byok/web/registerLlmChatFacade.ts'),
    'utf8',
  )
  const speechAsrFacade = readFileSync(
    join(root, 'plugins/speech-capture/web/registerSpeechAsrFacade.ts'),
    'utf8',
  )
  const speechOnDevice = readFileSync(
    join(root, 'plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice.ts'),
    'utf8',
  )
  const speechTtsFacade = readFileSync(
    join(root, 'plugins/speech-synthesis/web/registerSpeechTtsFacade.ts'),
    'utf8',
  )
  const speech = `${speechAsrFacade}\n${speechOnDevice}\n${speechTtsFacade}`
  const official = readFileSync(join(root, 'src/lib/capability/plugins/registerOfficial.ts'), 'utf8')
  const cloud = readFileSync(join(root, 'plugins/cloud-api/web/registerCloudApi.ts'), 'utf8')
  if (oss && accountCn) assert.equal(oss.includes(accountCn), false)
  if (assemblyPlugins && accountCn) assert.equal(cn.includes(accountCn), true)
  if (assemblyPlugins && accountIntl) assert.equal(playerIntl.includes(accountIntl), false)
  assert.equal(llm.includes('registerBundled'), true)
  assert.equal(llm.includes('chatOnDeviceLlm'), false)
  assert.equal(llm.includes("id: 'llm-ondevice-llamacpp'"), false)
  assert.equal(llm.includes('channelPluginBundled'), false)
  assert.equal(llm.includes('registerAccountPlugin'), false)
  assert.equal(llm.includes("id: 'account'"), false)
  assert.equal(speechAsrFacade.includes('if (!hostUnitBundled(id)) return'), false)
  assert.equal(speechAsrFacade.includes('onDeviceRecognizeWav'), false)
  assert.equal(speechOnDevice.includes('if (!hostUnitBundled(id)) return'), true)
  assert.equal(speechOnDevice.includes('onDeviceRecognizeWav'), true)
  assert.equal(official.includes('imageOnDevice.ts'), false)
  assert.equal(official.includes('plugins/ondevice-engine-sherpa/web/registerSpeechOnDevice'), false)
  const agent = readFileSync(join(root, 'src/lib/gateway/agent.ts'), 'utf8')
  assert.equal(agent.includes('plugins/imageOnDevice.ts'), false)
  assert.equal(agent.includes('plugins/ocrOnDevice.ts'), false)
  assert.equal(agent.includes('plugins/detectOnDevice.ts'), false)
  assert.equal(agent.includes('plugins/decisionOnDevice.ts'), false)
  assert.equal(agent.includes('onDeviceCapabilityInvoke.ts'), true)
  const vite = readFileSync(join(root, 'vite.config.ts'), 'utf8')
  const engines = [
    ['src/lib/llm/ondevice/infer.ts', 'src/lib/llm/ondevice/inferAbsent.ts', 'invokeNativeHostRpc'],
    [
      'plugins/ondevice-engine-sherpa/web/ondevice/infer.ts',
      'src/lib/speech/ondevice/inferAbsent.ts',
      'invokeNativeHostRpc',
    ],
    ['src/lib/image/ondevice/infer.ts', 'src/lib/image/ondevice/inferAbsent.ts', 'invokeNativeHostRpc'],
    ['src/lib/ocr/ondevice/infer.ts', 'src/lib/ocr/ondevice/inferAbsent.ts', 'invokeNativeHostRpc'],
    ['src/lib/detect/ondevice/infer.ts', 'src/lib/detect/ondevice/inferAbsent.ts', 'invokeNativeHostRpc'],
    ['src/lib/llm/ondevice/catalog.generated.ts', 'src/lib/llm/ondevice/catalog.generated.absent.ts', 'qwen35-08b'],
    ['src/lib/llm/ondevice/nativeEnginePacks.generated.ts', 'src/lib/llm/ondevice/nativeEnginePacks.generated.absent.ts', 'needle-engine-ondevice'],
    ['src/lib/image/ondevice/catalog.generated.ts', 'src/lib/image/ondevice/catalog.generated.absent.ts', 'image-ondevice-fast'],
    [
      'plugins/ondevice-engine-sherpa/web/ondevice/packRows.ts',
      'plugins/ondevice-engine-sherpa/web/ondevice/packRows.absent.ts',
      '../packs.generated.ts',
    ],
    [
      'plugins/ondevice-engine-sherpa/web/engineManifest.ts',
      'plugins/ondevice-engine-sherpa/web/engineManifest.absent.ts',
      './engineManifest.generated.ts',
    ],
    ['src/lib/speech/ondevice/packs.generated.ts', 'src/lib/speech/ondevice/packs.generated.absent.ts', 'speech-asr-ondevice-light'],
    ['src/lib/ocr/ondevice/packs.generated.ts', 'src/lib/ocr/ondevice/packs.generated.absent.ts', 'ocr-ondevice-zh'],
    ['src/lib/detect/ondevice/packs.generated.ts', 'src/lib/detect/ondevice/packs.generated.absent.ts', 'detect-ondevice-face'],
    ['src/lib/llm/ondevice/hosted.ts', 'src/lib/llm/ondevice/hostedAbsent.ts', 'pocketPackHost'],
    ['src/lib/image/ondevice/hosted.ts', 'src/lib/image/ondevice/hostedAbsent.ts', 'pocketPackHost'],
    [
      'plugins/ondevice-engine-sherpa/web/ondevice/hosted.ts',
      'src/lib/speech/ondevice/hostedAbsent.ts',
      'pocketPackHost',
    ],
    ['src/lib/detect/ondevice/hosted.ts', 'src/lib/detect/ondevice/hostedAbsent.ts', 'pocketPackHost'],
    ['src/lib/cloud/pocketPackHost.ts', 'src/lib/cloud/pocketPackHostAbsent.ts', 'officialEndpoints'],
    ['src/lib/ocr/ondevice/hosted.ts', 'src/lib/ocr/ondevice/hostedAbsent.ts', 'RapidAI/RapidOCR'],
    ['src/lib/ocr/ondevice/engine.ts', 'src/lib/ocr/ondevice/engineAbsent.ts', 'repo1.maven.org'],
    ['src/lib/ondevice/desktopHost.ts', 'src/lib/ondevice/desktopHostAbsent.ts', '/__sepzok/llmRpc'],
    ['src/lib/ondevice/memory.ts', 'src/lib/ondevice/memoryAbsent.ts', 'invokeNativeHostRpc'],
    ['src/lib/storageManager/native.ts', 'src/lib/storageManager/nativeAbsent.ts', 'invokeNativeHostRpc'],
    ['src/lib/onDeviceHostBridge.ts', 'src/lib/onDeviceHostBridgeAbsent.ts', 'llmRpc'],
    ['src/lib/imeHostBridge.ts', 'src/lib/imeHostBridgeAbsent.ts', 'imeRpc'],
    ['src/lib/activityHostBridge.ts', 'src/lib/activityHostBridgeAbsent.ts', 'activityRpc'],
    ['src/lib/remindHostBridge.ts', 'src/lib/remindHostBridgeAbsent.ts', 'remindRpc'],
    ['src/lib/assetKits/ondevice.ts', 'src/lib/assetKits/ondeviceAbsent.ts', 'invokeNativeHostRpc'],
  ]
  function walkOnDeviceInfer(dir, out) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walkOnDeviceInfer(path, out)
        continue
      }
      if (name === 'infer.ts' && path.includes(`${sep}ondevice${sep}`)) {
        out.push(relative(root, path))
      }
    }
  }
  const inferFiles = []
  walkOnDeviceInfer(join(root, 'src'), inferFiles)
  walkOnDeviceInfer(join(root, 'plugins'), inferFiles)
  assert.deepEqual(
    inferFiles.sort(),
    engines.filter((row) => row[0].endsWith('/infer.ts')).map((row) => row[0]).sort(),
  )
  const generatedFiles = []
  function walkGenerated(dir, out) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walkGenerated(path, out)
        continue
      }
      if (name.endsWith('.generated.ts') && path.includes(`${sep}ondevice${sep}`)) {
        out.push(relative(root, path))
      }
    }
  }
  walkGenerated(join(root, 'src'), generatedFiles)
  assert.deepEqual(
    generatedFiles.sort(),
    engines.filter((row) => row[0].endsWith('.generated.ts')).map((row) => row[0]).sort(),
  )
  const hostedFiles = []
  function walkHosted(dir, out) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walkHosted(path, out)
        continue
      }
      if (name === 'hosted.ts' && path.includes(`${sep}ondevice${sep}`)) {
        out.push(relative(root, path))
      }
    }
  }
  walkHosted(join(root, 'src'), hostedFiles)
  walkHosted(join(root, 'plugins'), hostedFiles)
  assert.deepEqual(
    hostedFiles.sort(),
    engines.filter((row) => row[0].endsWith('/hosted.ts')).map((row) => row[0]).sort(),
  )
  const urlFiles = []
  function walkDownloadUrls(dir, out) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        walkDownloadUrls(path, out)
        continue
      }
      if (!name.endsWith('.ts') || name.includes('.test.') || name.includes('Absent')) continue
      if (!path.includes(`${sep}ondevice${sep}`)) continue
      if (!readFileSync(path, 'utf8').includes('https://')) continue
      out.push(relative(root, path))
    }
  }
  walkDownloadUrls(join(root, 'src'), urlFiles)
  const aliased = new Set(engines.map((row) => row[0]))
  for (const rel of urlFiles) {
    assert.equal(aliased.has(rel), true, rel)
  }
  const packDownload = readFileSync(join(root, 'src/lib/ondevice/packDownload.ts'), 'utf8')
  assert.equal(packDownload.includes('repo1.maven.org'), false)
  const onDeviceRpc = []
  for (const name of readdirSync(join(root, 'src/lib/ondevice'))) {
    if (!name.endsWith('.ts') || name.includes('.test.') || name.endsWith('Absent.ts')) continue
    const rel = `src/lib/ondevice/${name}`
    if (!readFileSync(join(root, rel), 'utf8').includes('invokeNativeHostRpc')) continue
    onDeviceRpc.push(rel)
  }
  assert.deepEqual(onDeviceRpc, ['src/lib/ondevice/memory.ts'])
  assert.equal(existsSync(join(root, 'src/lib/laya')), false)
  assert.equal(
    existsSync(join(root, 'plugins/ondevice-engine-laya/web/packs.generated.ts')),
    true,
  )
  const layaUnit = readFileSync(
    join(root, 'plugins/ondevice-engine-laya/web/host-units/decision-ondevice-ort.ts'),
    'utf8',
  )
  assert.equal(layaUnit.includes('src/lib/laya'), false)
  assert.match(layaUnit, /packs\.generated\.ts/)
  const kernelCapabilityRows = readFileSync(
    join(root, 'src/lib/capability/modules/pluginCapabilityRows.bundle-kernel.generated.ts'),
    'utf8',
  )
  assert.equal(kernelCapabilityRows.includes('ondevice-engine-laya'), false)
  const assembledRows = readFileSync(
    join(root, 'src/lib/capability/modules/pluginCapabilityRows.assembled.ts'),
    'utf8',
  )
  assert.equal(
    assembledRows.includes('plugins/ondevice-engine-laya/web/capability-modules.ts'),
    true,
  )
  for (const rel of onDeviceRpc) {
    assert.equal(vite.includes(rel), true, rel)
    assert.equal(vite.includes(rel.replace(/\.ts$/, 'Absent.ts')), true, rel)
  }
  const assetRpc = []
  for (const name of readdirSync(join(root, 'src/lib/assetKits'))) {
    if (!name.endsWith('.ts') || name.includes('.test.') || name.endsWith('Absent.ts')) continue
    const rel = `src/lib/assetKits/${name}`
    if (!readFileSync(join(root, rel), 'utf8').includes('invokeNativeHostRpc')) continue
    assetRpc.push(rel)
  }
  assert.deepEqual(assetRpc, ['src/lib/assetKits/ondevice.ts'])
  const ossPlugins = sources?.['src/lib/capability/hostPlugins.bundle-full-oss.generated.ts']
  const cnPlugins = sources?.['src/lib/capability/hostPlugins.bundle-full-cn.generated.ts']
  const playerPlugins = sources?.['src/lib/capability/hostPlugins.bundle-player-cn.generated.ts']
  const experimentalPlugins = sources?.['src/lib/capability/hostPlugins.bundle-full-oss-x.generated.ts']
  assert.equal(existsSync(join(root, 'src/lib/capability/hostPlugins.bundle-full-cn.generated.ts')), false)
  if (assemblyRoot) {
    assert.equal(
      existsSync(join(assemblyRoot, 'generated/host-bundles/hostPlugins.bundle-full-cn.generated.ts')),
      Boolean(commercial),
    )
  }
  if (ossPlugins && experimentalPlugins) {
    assert.equal(ossPlugins.includes('"asset-library"'), false)
    assert.equal(experimentalPlugins.includes('"asset-library"'), true)
    assert.equal(ossPlugins.includes('"ondevice-base"'), false)
    assert.equal(experimentalPlugins.includes('"ondevice-base"'), true)
  }
  if (assemblyPlugins) {
    assert.equal(cnPlugins.includes('"asset-library"'), false)
    assert.equal(playerPlugins.includes('"asset-library"'), false)
    assert.equal(playerPlugins.includes('"ondevice-base"'), true)
    assert.equal(cnPlugins.includes('"ondevice-base"'), false)
  }
  const aliasTableEarly = readFileSync(
    join(root, 'src/lib/capability/channelViteAliases.generated.ts'),
    'utf8',
  )
  assert.match(vite, /aliasPairsForBundle/)
  assert.equal(vite.includes('"asset-library"'), false)
  assert.equal(vite.includes('"ondevice-base"'), false)
  const kernelPlugins = readFileSync(
    join(root, 'src/lib/capability/hostPlugins.bundle-kernel.generated.ts'),
    'utf8',
  )
  if (shelfId && ossPlugins && experimentalPlugins) {
    const quoted = `"${shelfId}"`
    assert.equal(ossPlugins.includes(quoted), false)
    assert.equal(experimentalPlugins.includes(quoted), false)
    assert.equal(kernelPlugins.includes(quoted), false)
    if (assemblyPlugins) {
      assert.equal(cnPlugins.includes(quoted), true)
      assert.equal(playerPlugins.includes(quoted), true)
    }
    assert.equal(vite.includes(shelfId), false)
  }
  assert.match(aliasTableEarly, /pocketPackHost\.ts/)
  const onDeviceHosts = readFileSync(join(root, 'src/lib/llm/ondevice/hosts.ts'), 'utf8')
  assert.equal(onDeviceHosts.includes('pocketPackHost'), true)
  assert.equal(onDeviceHosts.includes('officialEndpoints'), false)
  assert.equal(onDeviceHosts.includes('www.modelscope.cn'), true)
  if (commercial?.officialHostPattern) assert.equal(matchesOfficialHost(onDeviceHosts), false)
  const guestSpeech = readFileSync(
    join(root, 'plugins/cast-display/web/displayCast/guestSpeechPacks.mjs'),
    'utf8',
  )
  assert.equal(guestSpeech.includes('pocketPackHost'), true)
  assert.equal(guestSpeech.includes('officialShelf'), false)
  for (const rel of [
    'src/lib/assetKits/hosted.ts',
    'src/lib/assetKits/webglCorePack.ts',
    'src/lib/runtime/assembleWorkspace.mjs',
  ]) {
    const text = readFileSync(join(root, rel), 'utf8')
    assert.equal(text.includes('pocketPackHost'), true, rel)
    assert.equal(text.includes('officialEndpoints'), false, rel)
    assert.equal(text.includes('officialShelf'), false, rel)
  }
  const kitBodies = readFileSync(
    join(root, 'scripts/lib/hosted-asset-kit-bodies.mjs'),
    'utf8',
  )
  assert.equal(kitBodies.includes('POCKET_ASSET_KITS_HOST_BASE'), false)
  const packBases = [
    'OFFICIAL_ONDEVICE_MODELS_BASE',
    'OFFICIAL_LLM_PACKS_BASE',
    'OFFICIAL_SPEECH_PACKS_BASE',
    'OFFICIAL_IMAGE_PACKS_BASE',
    'OFFICIAL_DETECT_PACKS_BASE',
    'OFFICIAL_LAYA_PACKS_BASE',
    'OFFICIAL_ASSET_KITS_BASE',
    'OFFICIAL_ASSET_KIT_MODULES_BASE',
    'OFFICIAL_HELP_DOC_ASSETS_BASE',
    'OFFICIAL_HOST_WALLPAPERS_BASE',
    'OFFICIAL_DISPLAY_ONLINE_URL',
    'OFFICIAL_SITE_HOME_URL',
    'OFFICIAL_HOSTING_BASE',
    'OFFICIAL_LEGACY',
  ]
  const packBaseHits = []
  function walkPackBases(dir) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        if (name === 'node_modules' || name === 'build' || name === '.git') continue
        walkPackBases(path)
        continue
      }
      if (!name.endsWith('.ts') && !name.endsWith('.mjs') && !name.endsWith('.tsx')) continue
      if (name.includes('.test.')) continue
      const rel = relative(root, path)
      if (
        rel === 'src/lib/cloud/pocketPackHost.ts' ||
        rel === 'src/lib/cloud/officialEndpoints.ts' ||
        rel === 'src/lib/cloud/officialEndpointsAbsent.ts'
      ) {
        continue
      }
      const text = readFileSync(path, 'utf8')
      for (const base of packBases) {
        if (text.includes(base)) packBaseHits.push(`${rel} ${base}`)
      }
    }
  }
  walkPackBases(join(root, 'src'))
  assert.deepEqual(packBaseHits, [])
  const endpointImporters = []
  function walkEndpointImports(dir) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        if (name === 'node_modules' || name === 'build' || name === '.git') continue
        walkEndpointImports(path)
        continue
      }
      if (!name.endsWith('.ts') && !name.endsWith('.mjs') && !name.endsWith('.tsx')) continue
      if (name.includes('.test.')) continue
      const rel = relative(root, path)
      if (
        rel === 'src/lib/cloud/pocketPackHost.ts' ||
        rel === 'src/lib/cloud/officialEndpoints.ts' ||
        rel === 'src/lib/cloud/officialEndpointsAbsent.ts' ||
        rel === 'src/lib/capability/channelViteAliases.generated.ts'
      ) {
        continue
      }
      if (readFileSync(path, 'utf8').includes('officialEndpoints')) endpointImporters.push(rel)
    }
  }
  walkEndpointImports(join(root, 'src'))
  assert.deepEqual(endpointImporters, [])
  const catalogText = readFileSync(join(root, 'scripts/lib/desktop-ondevice-catalog.mjs'), 'utf8')
  assert.equal(catalogText.includes('official-endpoints'), false)
  if (commercial?.officialHostPattern) assert.equal(matchesOfficialHost(catalogText), false)
  assert.equal(catalogText.includes('OFFICIAL_HOSTING_BASE'), false)
  assert.equal(catalogText.includes('OFFICIAL_LAYA_PACKS_BASE'), false)
  const storageRpc = []
  for (const name of readdirSync(join(root, 'src/lib/storageManager'))) {
    if (!name.endsWith('.ts') || name.includes('.test.') || name.endsWith('Absent.ts')) continue
    const rel = `src/lib/storageManager/${name}`
    if (!readFileSync(join(root, rel), 'utf8').includes('invokeNativeHostRpc')) continue
    storageRpc.push(rel)
  }
  assert.deepEqual(storageRpc, ['src/lib/storageManager/native.ts'])
  const kernelBridge = readFileSync(join(root, 'src/lib/nativeHostBridge.ts'), 'utf8')
  const bundledBridge = readFileSync(join(root, 'src/lib/onDeviceHostBridge.ts'), 'utf8')
  for (const rpc of [
    'speechInferRpc',
    'llmRpc',
    'imageRpc',
    'ocrRpc',
    'detectRpc',
    'decisionRpc',
    'onDeviceMemoryRpc',
    'onDeviceStorageRpc',
    'assetKitRpc',
  ]) {
    assert.equal(kernelBridge.includes(`case '${rpc}'`), false, rpc)
    assert.equal(bundledBridge.includes(`case '${rpc}'`), true, rpc)
  }
  const channelBridges = {
    imeRpc: 'src/lib/imeHostBridge.ts',
    activityRpc: 'src/lib/activityHostBridge.ts',
    remindRpc: 'src/lib/remindHostBridge.ts',
  }
  for (const [rpc, rel] of Object.entries(channelBridges)) {
    assert.equal(kernelBridge.includes(`case '${rpc}'`), false, rpc)
    assert.equal(readFileSync(join(root, rel), 'utf8').includes(`case '${rpc}'`), true, rel)
  }
  const remindBridge = readFileSync(join(root, 'src/lib/remindHostBridge.ts'), 'utf8')
  assert.equal(remindBridge.includes("callPluginByRole('exact-alarm'"), true)
  assert.equal(remindBridge.includes('alarm-exact'), false)
  assert.equal(remindBridge.includes('android.remindRpc'), false)
  const alertBridge = readFileSync(join(root, 'src/lib/alertNative.ts'), 'utf8')
  assert.equal(alertBridge.includes("callPluginByRole('full-screen-alert'"), true)
  assert.equal(alertBridge.includes("'alert-fullscreen'"), false)
  assert.equal(alertBridge.includes('android.alertRpc'), false)
  assert.equal(alertBridge.includes('android.pluginCall('), false)
  const imeBridge = readFileSync(join(root, 'src/lib/imeHostBridge.ts'), 'utf8')
  assert.equal(imeBridge.includes("callPluginByRole('input-method'"), true)
  assert.equal(imeBridge.includes("'ime'"), false)
  assert.equal(imeBridge.includes('android.imeRpc'), false)
  const activityBridge = readFileSync(join(root, 'src/lib/activityHostBridge.ts'), 'utf8')
  assert.equal(activityBridge.includes("callPluginByRole('step-count'"), true)
  assert.equal(activityBridge.includes("'step-counter'"), false)
  assert.equal(activityBridge.includes('android.activityRpc'), false)
  assert.equal(bundledBridge.includes('row.pluginId'), true)
  assert.equal(bundledBridge.includes("'ondevice-engine-sherpa'"), false)
  assert.equal(bundledBridge.includes('android.speechInferRpc'), false)
  assert.equal(bundledBridge.includes("'ondevice-engine-llamacpp'"), false)
  assert.equal(bundledBridge.includes('android.llmRpc'), false)
  assert.equal(bundledBridge.includes("'ondevice-engine-sdcpp'"), false)
  assert.equal(bundledBridge.includes('android.imageRpc'), false)
  assert.equal(bundledBridge.includes("callPluginByRole('on-device', `memory/${method}`"), true)
  assert.equal(bundledBridge.includes("callPluginByRole('on-device', `storage/${method}`"), true)
  assert.equal(bundledBridge.includes("'ondevice-base'"), false)
  assert.equal(bundledBridge.includes('android.onDeviceMemoryRpc'), false)
  assert.equal(bundledBridge.includes('android.onDeviceStorageRpc'), false)
  assert.equal(bundledBridge.includes("callPluginByRole('asset-pack'"), true)
  assert.equal(bundledBridge.includes("'asset-library'"), false)
  assert.equal(bundledBridge.includes("'ondevice-engine-laya'"), false)
  assert.equal(bundledBridge.includes("'ondevice-engine-ort'"), false)
  assert.equal(bundledBridge.includes('ondeviceEngineByChannel'), true)
  assert.equal(bundledBridge.includes('row.nativeMethodPrefix'), true)
  assert.equal(bundledBridge.includes('android.ocrRpc'), false)
  assert.equal(bundledBridge.includes('android.assetKitRpc'), false)
  const packPage = readFileSync(join(root, 'src/lib/player/packApk.ts'), 'utf8')
  const alertPage = readFileSync(join(root, 'src/lib/alertNative.ts'), 'utf8')
  const aliasTable = readFileSync(
    join(root, 'src/lib/capability/channelViteAliases.generated.ts'),
    'utf8',
  )
  assert.equal(packPage.includes("callPluginByRole('apk-pack'"), true)
  assert.equal(packPage.includes("'pack-apk'"), false)
  assert.equal(packPage.includes('packApkRpc'), false)
  assert.equal(alertPage.includes("callPluginByRole('full-screen-alert'"), true)
  assert.equal(alertPage.includes("'alert-fullscreen'"), false)
  assert.match(vite, /aliasPairsForBundle/)
  assert.equal(vite.includes('aliasUnlessPlugin'), false)
  const webPlugins = sources?.['src/lib/capability/hostPlugins.bundle-web-cn.generated.ts']
  for (const id of ['composition-input', 'step-counter', 'alarm-exact', 'asset-library', 'ondevice-base', 'module-draw']) {
    assert.equal(vite.includes(`'${id}'`) || vite.includes(`"${id}"`), false, id)
  }
  if (shelfId) assert.equal(vite.includes(`'${shelfId}'`) || vite.includes(`"${shelfId}"`), false, shelfId)
  if (assemblyPlugins) {
    for (const id of ['composition-input', 'step-counter', 'alarm-exact']) {
      assert.equal(webPlugins.includes(`"${id}"`), false, id)
    }
  }
  assert.match(aliasTable, /imeHostBridge\.ts/)
  assert.match(aliasTable, /pocketPackHost\.ts/)
  assert.equal(kernelBridge.includes(`case 'videoRpc'`), true)
  assert.equal(kernelBridge.includes("callPluginByRole('video-edit'"), true)
  assert.equal(kernelBridge.includes("'create-video'"), false)
  assert.equal(kernelBridge.includes('android.pluginCall('), true)
  assert.equal(kernelBridge.includes('android.videoRpc'), false)
  assert.equal(vite.includes('videoHostBridge'), false)
  assert.equal(vite.includes('pluginCapabilityRows.assembled.ts'), true)
  const modules = readFileSync(
    join(root, 'src/lib/capability/modules/pluginModules.assembled.ts'),
    'utf8',
  )
  assert.equal(modules.includes('plugins/create-image/'), false)
  assert.equal(modules.includes('plugins/create-video/'), false)
  for (const id of ['full-cn', 'full-oss', 'full-oss-x', 'web-cn', 'ios-cn', 'player-cn']) {
    const host = sources?.[`src/lib/capability/hostPlugins.bundle-${id}.generated.ts`]
    if (!host) {
      assert.equal(assemblyPlugins, false, id)
      continue
    }
    const rows = readFileSync(
      join(root, `src/lib/capability/modules/pluginCapabilityRows.bundle-${id}.generated.ts`),
      'utf8',
    )
    for (const plugin of ['create-image', 'create-video']) {
      assert.equal(rows.includes(`plugins/${plugin}/`), host.includes(`"${plugin}"`), `${id} ${plugin}`)
    }
    const routeRows = readFileSync(
      join(root, `src/lib/capability/pluginRouteRows.bundle-${id}.generated.ts`),
      'utf8',
    )
    assert.equal(routeRows.includes('plugins/module-draw/'), host.includes('"module-draw"'), id)
  }
  assert.equal(vite.includes('module-draw'), false)
  assert.match(vite, /aliasPairsForBundle/)
  assert.match(aliasTableEarly, /drawEntry\.ts/)
  assert.match(
    vite,
    /const voxelBundled = voxelRoot != null && \(hostBundle \? false : includeVendorModules\)/,
  )
  const assembledUnits = readFileSync(
    join(root, 'src/lib/capability/hostPlugins.assembled.ts'),
    'utf8',
  )
  assert.equal(assembledUnits.includes('module-voxel.ts'), true)
  for (const bundle of [
    'full-cn',
    'full-intl',
    'full-oss',
    'player-cn',
    'web-cn',
    'ios-cn',
    'macos-cn',
  ]) {
    const text = sources?.[`src/lib/capability/hostPlugins.bundle-${bundle}.generated.ts`]
    if (!text) {
      assert.equal(assemblyPlugins, false, bundle)
      continue
    }
    assert.equal(text.includes('module-voxel.ts'), false, bundle)
  }
  if (assemblyPlugins) {
    // 官网境内渠道清单（android-cn-sideload）composition.input 为 off、插件列表不含 composition-input；bundle 必须与清单一致。
    const cnManifest = JSON.parse(
      readFileSync(join(assemblyRoot, 'channels/android-cn-sideload.json'), 'utf8'),
    )
    assert.equal(cnManifest.capabilities['composition.input'], 'off')
    assert.equal(cnManifest.plugins.includes('composition-input'), false)
    assert.equal(cnPlugins.includes('"composition-input"'), false)
    // speech-capture stays off the CN host bundle when the channel list omits it
    // (pluginsForProfile must not re-inject via ANDROID_HOST_CALL_IDS).
    assert.equal(cnManifest.plugins.includes('speech-capture'), false)
    assert.equal(cnPlugins.includes('"speech-capture"'), false)
    assert.equal(cnPlugins.includes('speech-capture.ts'), false)
    assert.equal(cnPlugins.includes('speech-mic.ts'), false)
    const storeCnPlugins = sources?.['src/lib/capability/hostPlugins.bundle-store-cn.generated.ts']
    assert.equal(storeCnPlugins.includes('"speech-capture"'), false)
    assert.equal(storeCnPlugins.includes('speech-capture.ts'), false)
  }
  for (const [real, absent, bridge] of engines) {
    const realSrc = readFileSync(join(root, real), 'utf8')
    const absentSrc = readFileSync(join(root, absent), 'utf8')
    assert.equal(realSrc.includes(bridge), true, real)
    assert.equal(absentSrc.includes(bridge), false, absent)
    assert.equal(absentSrc.includes("from './infer.ts'"), false, absent)
    const aliasSource = `${vite}\n${aliasTableEarly}`
    assert.equal(aliasSource.includes(absent), true, absent)
    assert.equal(aliasSource.includes(real), true, real)
    assert.equal(absentSrc.includes('void probeDesktopOnDeviceHost'), false, absent)
    for (const match of realSrc.matchAll(/^export (?:async )?function (\w+)/gm)) {
      assert.equal(absentSrc.includes(`function ${match[1]}`), true, `${absent} ${match[1]}`)
    }
    if (real.endsWith('.generated.ts')) {
      for (const match of realSrc.matchAll(/^export const (\w+)/gm)) {
        assert.match(absentSrc, new RegExp(`export const ${match[1]}\\b`), `${absent} ${match[1]}`)
      }
    }
    if (real.endsWith('/hosted.ts') && bridge === 'pocketPackHost') {
      assert.equal(realSrc.includes('officialEndpoints'), false, real)
    }
    if (real.endsWith('/pocketPackHost.ts')) {
      assert.equal(realSrc.includes('https://'), false, real)
      assert.equal(absentSrc.includes('https://'), false, absent)
      for (const match of realSrc.matchAll(/^export const (\w+)/gm)) {
        assert.match(
          absentSrc,
          new RegExp(`export const ${match[1]}\\b`),
          `${absent} ${match[1]}`,
        )
      }
    }
    if (
      real.endsWith('.generated.ts') ||
      real.endsWith('/hosted.ts') ||
      real.endsWith('/engine.ts') ||
      real.endsWith('/tokenizerEngine.ts')
    ) {
      assert.equal(absentSrc.includes('https://'), false, absent)
      assert.equal(absentSrc.includes('officialEndpoints'), false, absent)
    }
  }
  assert.equal(cloud.includes('getBakedCloudApiBase'), false)
  assert.equal(cloud.includes("id === 'cloud-official'"), false)
  assert.equal(cloud.includes('官方云函数'), false)
  assert.equal(llm.includes("id: 'llm-online'"), false)
  assert.equal(llm.includes('cloudChatCompletions'), false)
  assert.equal(speech.includes('cloudSpeechAsr'), false)
  assert.equal(speech.includes('cloudSpeechTts'), false)
  const registration = readFileSync(
    join(root, 'src/lib/capability/hostUnitRegistration.ts'),
    'utf8',
  )
  assert.equal(registration.includes('registration.install?.()'), true)
  if (oss && accountUnit) assert.equal(oss.includes(accountUnit), false)
  if (assemblyPlugins && officialId && shelfId && accountCn && accountUnit) {
    const officialRoot = join(assemblyRoot, 'plugins', officialId, 'web/host-units')
    const officialLlm = readFileSync(join(officialRoot, 'llm-online.ts'), 'utf8')
    const officialAsr = readFileSync(join(officialRoot, 'speech-asr.ts'), 'utf8')
    const officialTts = readFileSync(join(officialRoot, 'speech-tts.ts'), 'utf8')
    const officialCloud = readFileSync(
      join(assemblyRoot, 'plugins', shelfId, 'web/host-units/cloud-official.ts'),
      'utf8',
    )
    assert.equal(officialLlm.includes('cloudChatCompletions'), true)
    assert.equal(officialAsr.includes('cloudSpeechAsr'), true)
    assert.equal(officialTts.includes('cloudSpeechTts'), true)
    assert.equal(officialCloud.includes("id: 'cloud-official'"), true)
    assert.equal(officialCloud.includes('skipGeneric: true'), true)
    assert.equal(officialCloud.includes('HOST_SPACES.cloudOfficial'), true)
    const account = readFileSync(
      join(assemblyRoot, 'plugins', accountCn, 'web/host-units/account.ts'),
      'utf8',
    )
    assert.equal(account.includes('isOfficialAccountPluginReady'), true)
    assert.equal(account.includes('isCloudBuild'), true)
    assert.equal(cn.includes(accountUnit), true)
    assert.equal(cn.includes('commercial-host-units'), false)
    assert.equal(playerIntl.includes(accountUnit), false)
    const webCn = sources['src/lib/capability/hostPlugins.bundle-web-cn.generated.ts']
    const iosCn = sources['src/lib/capability/hostPlugins.bundle-ios-cn.generated.ts']
    const macosIntl = sources['src/lib/capability/hostPlugins.bundle-macos-intl.generated.ts']
    assert.equal(webCn.includes('llm-local.ts'), false)
    assert.equal(webCn.includes('llm-online.ts'), true)
    // 官网境内清单 ai.byok 为 off、插件列表无 ai-access-byok，本地模型桥不进 cn bundle。
    const cnByokManifest = JSON.parse(
      readFileSync(join(assemblyRoot, 'channels/android-cn-sideload.json'), 'utf8'),
    )
    assert.equal(cnByokManifest.capabilities['ai.byok'], 'off')
    assert.equal(cnByokManifest.plugins.includes('ai-access-byok'), false)
    assert.equal(cn.includes('llm-local.ts'), false)
    assert.equal(iosCn.includes('ime-pinyin.ts'), false)
    assert.equal(iosCn.includes('llm-online.ts'), true)
    assert.equal(macosIntl.includes('llm-local.ts'), false)
    assert.equal(macosIntl.includes('llm-online.ts'), true)
    assert.equal(macosIntl.includes('llm-ondevice-llamacpp.ts'), false)
  }
  const llamacpp = readFileSync(
    join(root, 'plugins/ondevice-engine-llamacpp/web/registerLlmOnDevice.ts'),
    'utf8',
  )
  assert.equal(llamacpp.includes('chatOnDeviceLlm'), true)
  const cnRegistrars = sources?.['src/lib/capability/registrars.bundle-full-cn.generated.ts']
  const ossRegistrars = sources?.['src/lib/capability/registrars.bundle-full-oss.generated.ts']
  const experimentalRegistrars = sources?.['src/lib/capability/registrars.bundle-full-oss-x.generated.ts']
  const playerRegistrars = sources?.['src/lib/capability/registrars.bundle-player-cn.generated.ts']
  const coreShadow = 'capability/plugins/'
  const studioCoreRegistrars = [
    'registerHarnessOfficialPlugin',
    'registerAgentCompanionPlugins',
    'registerAgentOfficialPlugin',
    'registerStudioHarnessPlugins',
    'registerStudioOfficialPlugin',
  ]
  if (cnRegistrars) {
    assert.equal(cnRegistrars.includes(`${coreShadow}llmOnDevice`), false)
    assert.equal(cnRegistrars.includes(`${coreShadow}imageOnDevice`), false)
    assert.equal(cnRegistrars.includes(`${coreShadow}ocrOnDevice`), false)
    assert.equal(cnRegistrars.includes(`${coreShadow}detectOnDevice`), false)
    assert.equal(cnRegistrars.includes(`${coreShadow}decisionOnDevice`), false)
    assert.equal(cnRegistrars.includes('registerSpeechOnDevice'), false)
    assert.equal(cnRegistrars.includes('ondevice-engine-llamacpp/web/register'), false)
    for (const fn of studioCoreRegistrars) {
      assert.equal(cnRegistrars.includes(fn), true, `full-cn registrars must include ${fn}`)
    }
  }
  if (ossRegistrars) {
    assert.equal(ossRegistrars.includes(`${coreShadow}llmOnDevice`), false)
    for (const fn of studioCoreRegistrars) {
      assert.equal(ossRegistrars.includes(fn), true, `full-oss registrars must include ${fn}`)
    }
  }
  for (const rel of [
    'plugins/agent-companion/web/registerAgentCompanion.ts',
    'plugins/harness-official/web/registerHarnessOfficial.ts',
    'plugins/studio-agent/web/studioAgentImpl.ts',
    'plugins/studio-harness/web/studioHarnessImpl.ts',
  ]) {
    const src = readFileSync(join(root, rel), 'utf8')
    assert.equal(
      src.includes('hostUnitBundled('),
      false,
      `${rel} must gate on channelPluginBundled, not hostUnitBundled`,
    )
  }
  if (experimentalRegistrars) {
    assert.equal(
      experimentalRegistrars.includes('ondevice-engine-llamacpp/web/registerLlmOnDevice'),
      true,
    )
    assert.equal(
      experimentalRegistrars.includes('ondevice-engine-sdcpp/web/registerImageOnDevice'),
      true,
    )
    assert.equal(
      experimentalRegistrars.includes('ondevice-engine-sherpa/web/registerSpeechOnDevice'),
      true,
    )
  }
  if (playerRegistrars) {
    assert.equal(
      playerRegistrars.includes('ondevice-engine-llamacpp/web/registerLlmOnDevice'),
      true,
    )
    assert.equal(
      playerRegistrars.includes('ondevice-engine-laya/web/registerDecisionOnDevice'),
      true,
    )
  }
  assert.equal(vite.includes('resolveHostBundleFile'), true)
  assert.equal(vite.includes('commercialDevIndexPath'), true)
  assert.equal(vite.includes('rewriteSiblingCheckoutImport'), true)
  const sample = '../../../pocket-system/src/lib/capability/hostPluginTypes.ts'
  const rewritten = rewriteSiblingCheckoutImport(root, sample)
  if (rewritten) {
    assert.equal(
      realpathSync(rewritten),
      realpathSync(join(root, 'src/lib/capability/hostPluginTypes.ts')),
    )
    assert.equal(
      realpathSync(rewriteSiblingCheckoutImport(root, '../../../pocket-system/plugins/composition-input/plugin.json')),
      realpathSync(join(root, 'plugins/composition-input/plugin.json')),
    )
  }
  const isolated = mkdtempSync(join(tmpdir(), 'plugin-checkout-'))
  try {
    assert.equal(rewriteSiblingCheckoutImport(isolated, sample), null)
    assert.equal(
      rewriteSiblingCheckoutImport(root, '../../plugins/ledger-sync/web/host-units/sync.ts'),
      null,
    )
  } finally {
    rmSync(isolated, { recursive: true, force: true })
  }
  for (const bundle of HOST_BUNDLES) {
    assert.equal(vite.includes(bundle.file), true, bundle.file)
    assert.equal(vite.includes(bundle.registrars), true, bundle.registrars)
  }
  const kernelBundle = sources?.['src/lib/capability/hostPlugins.bundle-kernel.generated.ts']
  const kernelRows = sources?.['src/lib/capability/modules/pluginCapabilityRows.bundle-kernel.generated.ts']
  const kernelRoutes = sources?.['src/lib/capability/pluginRouteRows.bundle-kernel.generated.ts']
  if (kernelBundle && kernelRows && kernelRoutes) {
    assert.match(kernelBundle, /BUNDLED_CHANNEL_PLUGINS: readonly string\[\] \| null = \[\]/)
    assert.equal(kernelBundle.includes('commercial-host-units'), false)
    assert.equal(kernelBundle.includes("from '../../../plugins/"), false)
    assert.equal(kernelBundle.includes('module-voxel.ts'), false)
    assert.equal(kernelBundle.includes('kernel-host-units/home-in-use.ts'), true)
    assert.equal(kernelBundle.includes('kernel-host-units/light-app-runtime.ts'), true)
    assert.equal(kernelRows.includes('plugins/'), false)
    assert.equal(kernelRoutes.includes('plugins/'), false)
  }
  assert.equal(vite.includes('VITE_KERNEL_BOOT'), true)
  assert.equal(vite.includes('kernel-boot-import-guard'), true)
  assert.equal(vite.includes('resolved-path-alias'), true)
  assert.equal(vite.includes('swapTargetForResolvedId'), true)
  assert.equal(vite.includes('hostFacingPluginImports(pathSwaps)'), true)
  {
    const aliasIdx = vite.indexOf('resolvedPathAlias(pathSwaps)')
    const facingIdx = vite.indexOf('hostFacingPluginImports(pathSwaps)')
    assert.ok(aliasIdx >= 0 && facingIdx > aliasIdx, 'path swaps must run before host-facing resolves')
  }
  assert.equal(vite.includes('presets.kernel.ts'), true)
  assert.equal(vite.includes('protocolWires.kernel.ts'), true)
  assert.equal(vite.includes("command !== 'build'"), true)
  const scripts = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).scripts
  const modes = []
  for (const script of Object.values(scripts)) {
    const viteMode = String(script).match(/vite build --mode (\S+)/)
    const spaMode = String(script).match(/run-android-spa-build\.mjs (\S+)/)
    if (viteMode) modes.push(viteMode[1])
    if (spaMode) modes.push(spaMode[1])
  }
  const spaBuilder = existsSync(join(root, 'scripts/run-android-spa-build.mjs'))
  // The public snapshot drops the commercial build scripts together with their mode
  // files; a tree keeps both commercial modes or neither.
  const commercialModes = ['commercial-cn', 'commercial-global']
  const sorted = modes.sort()
  const shared = sorted.filter((mode) => !commercialModes.includes(mode))
  const withCommercial = sorted.filter((mode) => commercialModes.includes(mode))
  assert.deepEqual(shared, spaBuilder ? ['android', 'android-player', 'oss-x'] : [])
  assert.ok(
    withCommercial.length === 0 || withCommercial.join() === commercialModes.join(),
    `commercial build modes must come as a pair, got ${withCommercial.join()}`,
  )
  if (!spaBuilder) {
    for (const script of Object.values(scripts)) {
      assert.equal(String(script).includes('run-android-spa-build.mjs'), false)
    }
  }
  for (const mode of ['commercial-cn', 'commercial-global', 'ios', 'macos', 'android', 'android-player', 'oss-x']) {
    assert.equal(vite.includes(`'${mode}'`) || vite.includes(`"${mode}"`), true, mode)
  }
})

function nativeChannel(partial) {
  return {
    id: 'sample',
    distribution: 'open',
    localeFallback: 'en',
    localeGate: 'off',
    desktopDownloadUrl: '',
    homeDockVoice: 'off',
    cloudRegion: 'global',
    cloudProvider: 'none',
    preferOfficial: 'own',
    plugins: [],
    ...partial,
  }
}

test('a swift file classified as macos fails when platforms is only ios', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-platforms-'))
  const pluginDir = join(dir, 'ios-only')
  mkdirSync(join(pluginDir, 'macos'), { recursive: true })
  writeFileSync(join(pluginDir, 'macos', 'DesktopOnly.swift'), 'import Foundation\n')
  try {
    const errors = nativePlatformErrors({
      id: 'ios-only',
      dir: pluginDir,
      platforms: ['ios'],
    })
    assert.ok(errors.some((error) => error.includes('macos/DesktopOnly.swift') && error.includes('macos')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a macos channel cannot list a plugin whose platforms omit macos', () => {
  const plugins = new Map([
    ['ios-only', { id: 'ios-only', distribution: 'open', status: 'active', platforms: ['ios'], provides: [] }],
  ])
  const errors = validateChannel(nativeChannel({
    id: 'mac-sample',
    platform: 'macos',
    plugins: ['ios-only'],
  }), plugins)
  assert.ok(errors.some((error) => error.includes('mac-sample') && error.includes('ios-only') && error.includes('macos')))
})

test('a web-only plugin with no platforms field may sit on an ios channel', () => {
  const plugins = new Map([
    ['web-only', { id: 'web-only', distribution: 'open', status: 'active', provides: [] }],
  ])
  const errors = validateChannel(nativeChannel({
    id: 'ios-sample',
    platform: 'ios',
    plugins: ['web-only'],
  }), plugins)
  assert.equal(errors.some((error) => error.includes('does not declare')), false)
  assert.deepEqual(errors, [])
})

test('an open macOS channel cannot list a web plugin that omits macos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-platforms-web-'))
  mkdirSync(join(dir, 'web'))
  try {
    const plugins = new Map([
      ['web-and-ios', {
        id: 'web-and-ios',
        dir,
        distribution: 'open',
        status: 'active',
        platforms: ['ios'],
        provides: ['lan.rooms'],
      }],
    ])
    const errors = validateChannel(nativeChannel({
      id: 'mac-web',
      platform: 'macos',
      distribution: 'open',
      plugins: ['web-and-ios'],
    }), plugins)
    assert.ok(errors.some((error) => error.includes('mac-web') && error.includes('web-and-ios') && error.includes('macos')))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a commercial channel may list the web half of a commercial plugin', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-platforms-commercial-'))
  mkdirSync(join(dir, 'web'))
  try {
    const plugins = new Map([
      ['store-half', {
        id: 'store-half',
        dir,
        distribution: 'commercial',
        status: 'active',
        platforms: ['android'],
        provides: ['capability-billing'],
      }],
    ])
    const errors = validateChannel(nativeChannel({
      id: 'ios-store',
      platform: 'ios',
      distribution: 'commercial',
      plugins: ['store-half'],
    }), plugins)
    assert.equal(errors.some((error) => error.includes('does not declare')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an Android channel may list a macOS-only plugin that also has web code', () => {
  const dir = mkdtempSync(join(tmpdir(), 'plugin-platforms-mac-web-'))
  mkdirSync(join(dir, 'web'))
  try {
    const plugins = new Map([
      ['mac-native', {
        id: 'mac-native',
        dir,
        distribution: 'open',
        status: 'active',
        platforms: ['macos'],
        provides: ['node.hosted'],
      }],
    ])
    const errors = validateChannel(nativeChannel({
      id: 'android-sample',
      platform: 'android',
      distribution: 'open',
      plugins: ['mac-native'],
    }), plugins)
    assert.equal(errors.some((error) => error.includes('does not declare')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
