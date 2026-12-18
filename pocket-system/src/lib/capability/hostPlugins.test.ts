import { resolveActive, resolveFiber } from './hostPluginState.ts'
import assert from 'node:assert/strict'
import { itAssembled } from './testAssembly.test.ts'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  HOST_PLUGINS,
  HOST_SPACES,
  getHostPlugin,
  hostPluginRequirementsMet,
  hostPluginsByKind,
  hostPluginsProviding,
  isHostPluginCatalogVisible,
  isHttpCapabilityConnection,
  isMcpCapabilityConnection,
  listHostPlugins,
  resolveHostPluginState,
  type HostPlugin,
} from './hostPlugins.ts'
import { pluginRouteEnabled } from './pluginRoutes.assembled.ts'
import type { FiberState } from './types.ts'

describe('host plugins catalog', () => {
  itAssembled('lists catalog-visible assembled units under the default shipping profile', () => {
    const ids = listHostPlugins().map((p) => p.id)
    assert.equal(pluginRouteEnabled('draw'), false)
    assert.equal(pluginRouteEnabled('voxel'), false)
    assert.equal(ids.includes('module-draw'), false)
    assert.equal(ids.includes('module-voxel'), false)
    assert.equal(ids.includes('account'), true)
    assert.deepEqual(
      ids,
      HOST_PLUGINS.filter((plugin) => isHostPluginCatalogVisible(plugin)).map(
        (plugin) => plugin.id,
      ),
    )
    assert.equal(getHostPlugin('conn-http')?.kind, 'capability')
    assert.equal(getHostPlugin('conn-mcp')?.space, HOST_SPACES.mcp)
    assert.equal(getHostPlugin('llm-local')?.layer, 'L1')
    assert.equal(getHostPlugin('llm-online')?.layer, 'L2')
    assert.equal(getHostPlugin('module-draw')?.kind, 'host-module')
    assert.equal(getHostPlugin('module-voxel')?.kind, 'host-module')
    assert.ok(hostPluginsByKind('speech-io').every((p) => p.kind === 'speech-io'))
    assert.equal(getHostPlugin('mascot-bun'), undefined)
    assert.equal(getHostPlugin('studio-chrome-rail'), undefined)
    assert.deepEqual(hostPluginsProviding(HOST_SPACES.uiStudioChrome).map((p) => p.id), [])
  })

  itAssembled('keeps Draw and Voxel as host modules that require llm.chat, not light-app space', () => {
    const draw = getHostPlugin('module-draw')
    const voxel = getHostPlugin('module-voxel')
    const runtime = getHostPlugin('light-app-runtime')
    assert.ok(draw && voxel && runtime)
    assert.equal(draw.space, HOST_SPACES.draw)
    assert.equal(voxel.space, HOST_SPACES.voxel)
    assert.ok(draw.requires.includes(HOST_SPACES.llmChat))
    assert.ok(voxel.requires.includes(HOST_SPACES.llmChat))
    assert.ok(!draw.provides.includes(HOST_SPACES.lightApp))
    assert.ok(!voxel.provides.includes(HOST_SPACES.lightApp))
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.llmChat).map((p) => p.id),
      ['llm-chat-facade'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.chatReply).map((p) => p.id),
      ['slm-chat-facade'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.imageOnDevice).map((p) => p.id),
      ['image-ondevice-facade', 'image-ondevice-sdcpp'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.visionOcr).map((p) => p.id),
      ['ocr-ondevice-facade', 'ocr-ondevice-rapid'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.videoEdit).map((p) => p.id),
      ['video-edit-facade', 'video-edit-media3'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.visionDetect).map((p) => p.id),
      ['detect-ondevice-facade', 'detect-ondevice-ort'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.llmLocal).map((p) => p.id),
      ['llm-local'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.llmOnline).map((p) => p.id),
      ['llm-online'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.speechAsr).map((p) => p.id),
      ['speech-asr-facade'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.speechTts).map((p) => p.id),
      ['speech-tts-facade'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.cloudApi).map((p) => p.id),
      ['cloud-api-facade'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.cloudOfficial).map((p) => p.id),
      ['cloud-official'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.cloudSelfhost).map((p) => p.id),
      ['cloud-selfhost'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.speechAsrCloud).map((p) => p.id),
      ['speech-asr'],
    )
    assert.deepEqual(
      hostPluginsProviding(HOST_SPACES.imePinyin).map((p) => p.id),
      ['ime-pinyin'],
    )
    assert.deepEqual(getHostPlugin('ime-pinyin')?.requires, [HOST_SPACES.speechIme])
  })
})

describe('host plugin time (fiber-like state)', () => {
  it('treats local LLM as pending without a key and degraded when official is selected', () => {
    const local = getHostPlugin('llm-local')!
    assert.equal(resolveHostPluginState(local, { hasLocalLlmKey: false }), 'pending')
    assert.equal(
      resolveHostPluginState(local, { hasLocalLlmKey: true, aiTransport: 'byok' }),
      'active',
    )
    assert.equal(
      resolveHostPluginState(local, {
        hasLocalLlmKey: true,
        aiTransport: 'pocket_proxy',
      }),
      'degraded',
    )
  })

  it('treats on-device short reply as pending until installed and active when a pack is present', () => {
    const od = getHostPlugin('llm-ondevice-llamacpp')!
    assert.equal(od.layer, 'L0')
    assert.match(
      readFileSync(
        join(
          dirname(fileURLToPath(import.meta.url)),
          '../../../plugins/ondevice-engine-llamacpp/web/host-units/llm-ondevice-llamacpp.ts',
        ),
        'utf8',
      ),
      /llmForm: 'ondevice'/,
    )
    assert.equal(resolveHostPluginState(od, { installedLlmModelIds: [] }), 'pending')
    assert.equal(
      resolveHostPluginState(od, {
        installedLlmModelIds: ['qwen35-08b'],
        aiTransport: 'ondevice',
      }),
      'active',
    )
    assert.equal(
      resolveHostPluginState(od, {
        installedLlmModelIds: ['qwen35-08b'],
        aiTransport: 'byok',
      }),
      'active',
    )
  })

  itAssembled('treats online LLM as pending until cloud is on', () => {
    const online = getHostPlugin('llm-online')!
    assert.equal(resolveHostPluginState(online, { cloudEnabled: false }), 'pending')
    assert.equal(
      resolveHostPluginState(online, {
        cloudEnabled: true,
        aiTransport: 'pocket_proxy',
      }),
      'active',
    )
  })

  itAssembled('uses sepzok-speech fiber for cloud asr/tts and keeps mic L0 active', () => {
    const mic = getHostPlugin('speech-mic')!
    const asr = getHostPlugin('speech-asr')!
    const asrFacade = getHostPlugin('speech-asr-facade')!
    const ttsFacade = getHostPlugin('speech-tts-facade')!
    assert.equal(resolveHostPluginState(mic), 'active')
    assert.equal(resolveHostPluginState(asrFacade), 'active')
    assert.equal(resolveHostPluginState(ttsFacade), 'active')
    assert.equal(asr.space, HOST_SPACES.speechAsrCloud)
    assert.equal(resolveHostPluginState(asr, { speechAsrPluginId: 'speech-asr' }), 'pending')
    assert.equal(
      resolveHostPluginState(asr, {
        fiberState: 'active',
        speechAsrPluginId: 'speech-asr',
      }),
      'active',
    )
  })

  it('marks on-device ASR pending until installed and active when selected', () => {
    const zh = getHostPlugin('speech-asr-ondevice-zh')!
    assert.equal(zh?.layer, 'L0')
    assert.match(
      readFileSync(
        join(
          dirname(fileURLToPath(import.meta.url)),
          '../../../plugins/ondevice-engine-sherpa/web/host-units/speech-asr-ondevice-zh.ts',
        ),
        'utf8',
      ),
      /speechForm: 'ondevice'/,
    )
    assert.equal(resolveHostPluginState(zh, { speechAsrPluginId: zh.id }), 'pending')
    assert.equal(
      resolveHostPluginState(zh, {
        speechAsrPluginId: zh.id,
        installedSpeechPackIds: [zh.id],
      }),
      'active',
    )
    assert.equal(
      resolveHostPluginState(zh, {
        speechAsrPluginId: 'speech-asr',
        installedSpeechPackIds: [zh.id],
      }),
      'degraded',
    )
  })

  it('marks Draw pending until granted; Voxel stays closed without a plugin route', () => {
    const draw = getHostPlugin('module-draw')!
    const voxel = getHostPlugin('module-voxel')!
    assert.equal(resolveHostPluginState(draw, { drawGranted: true }), 'pending')
    assert.equal(resolveHostPluginState(voxel, { voxelGranted: true }), 'pending')
    const originalWindow = globalThis.window
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        __sepzokShipping: { capabilities: { 'module.draw': 'on' } },
      },
    })
    try {
      assert.equal(resolveHostPluginState(draw, { drawGranted: false }), 'pending')
      assert.equal(resolveHostPluginState(draw, { drawGranted: true }), 'active')
      assert.equal(resolveHostPluginState(voxel, { voxelGranted: true }), 'pending')
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      })
    }
  })

  it('treats HTTP/MCP as pending until a matching connection exists', () => {
    const http = getHostPlugin('conn-http')!
    const mcp = getHostPlugin('conn-mcp')!
    assert.equal(resolveHostPluginState(http), 'pending')
    assert.equal(resolveHostPluginState(http, { hasHttpConnection: true }), 'active')
    assert.equal(
      resolveHostPluginState(http, {
        hasHttpConnection: true,
        fiberState: 'failed',
      }),
      'failed',
    )
    assert.equal(resolveHostPluginState(mcp, { hasMcpConnection: true }), 'active')
    assert.equal(isHttpCapabilityConnection({ type: 'http', provider: 'http' }), true)
    assert.equal(isHttpCapabilityConnection({ type: 'http', provider: 'acme' }), true)
    assert.equal(
      isHttpCapabilityConnection({ type: 'http', provider: 'openai_compat' }),
      false,
    )
    assert.equal(isMcpCapabilityConnection({ type: 'mcp', provider: 'mcp' }), true)
    assert.equal(isHttpCapabilityConnection({ type: 'mcp', provider: 'mcp' }), false)
  })

  it('treats studio chrome as pending when another chrome is selected', () => {
    assert.equal(getHostPlugin('studio-chrome-mascot'), undefined)
    assert.equal(getHostPlugin('studio-chrome-rail'), undefined)
  })

  it('retired mascot switcher plugins are absent', () => {
    assert.equal(getHostPlugin('mascot-switcher-recents'), undefined)
    assert.equal(getHostPlugin('mascot-switcher-cover'), undefined)
  })

  it('hides host modules from the catalog when geek preview is off', () => {
    const originalWindow = globalThis.window
    const originalLocalStorage = globalThis.localStorage
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: { __sepzokDistribution: 'geek' },
    })
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem() {
          return null
        },
        setItem() {},
        removeItem() {},
      },
    })
    try {
      const ids = listHostPlugins().map((p) => p.id)
      assert.equal(ids.includes('module-draw'), false)
      assert.equal(ids.includes('module-voxel'), false)
      assert.equal(resolveHostPluginState(getHostPlugin('module-draw')!), 'pending')
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      })
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      })
    }
  })

  it('treats resident plugins as active without branching on plugin id', () => {
    const shape: HostPlugin = {
      resolveState: resolveFiber,
      id: 'resident-probe',
      kind: 'capability',
      space: 'probe.space',
      provides: [],
      requires: [],
      layer: 'L0',
      titleKey: 'probe.title',
      summaryKey: 'probe.summary',
    }
    assert.equal(
      resolveHostPluginState({ ...shape, resolveState: resolveActive }),
      'active',
    )
    assert.equal(resolveHostPluginState(shape), 'pending')
    assert.equal(resolveHostPluginState(getHostPlugin('speech-ime')!), 'active')
    assert.equal(resolveHostPluginState(getHostPlugin('ime-pinyin')!), 'active')
    const source = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'hostPlugins.ts'),
      'utf8',
    )
    for (const id of [
      'speech-ime',
      'ime-pinyin',
      'speech-asr-facade',
      'speech-tts-facade',
      'cloud-api-facade',
    ]) {
      assert.equal(source.includes(id), false, id)
    }
    assert.equal(source.includes('plugin.id ==='), false)
  })

  it('checks inject space requirements against provider states', () => {
    const mic = getHostPlugin('speech-mic')!
    assert.equal(hostPluginRequirementsMet(mic, new Map()), true)
    const draw = getHostPlugin('module-draw')!
    const states = new Map<string, FiberState>([['llm-chat-facade', 'pending']])
    assert.equal(hostPluginRequirementsMet(draw, states), false)
    states.set('llm-chat-facade', 'active')
    assert.equal(hostPluginRequirementsMet(draw, states), true)
  })
})
