import { resolveFiber } from '../hostPluginState.ts'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  injectHostSpace,
  registerHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../context.ts'
import { HOST_SPACES } from '../hostPlugins.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
} from '../hostPluginPrefs.ts'
import { reconcileHostPlugins } from '../reconcile.ts'
import {
  getSlotBackend,
  HOST_SLOTS,
  resetSlotBackendsForTests,
} from '../slots.ts'
import { resetOfficialHostPluginFlagForTests } from './registerOfficial.ts'
import type { StudioHarnessFacade } from '../../studio/studioHarnessTypes.ts'
import { syncCommunityHarnessBackends } from '../../studio/studioHarnessHost.ts'
import { registerStudioHarnessPlugins } from '../../../../plugins/studio-harness/web/studioHarnessImpl.ts'
import {
  importCommunityHarnessPack,
  pluginIdForHarnessPack,
  resetStudioHarnessPrefsForTests,
  setCommunityHarnessEnabled,
  StudioHarnessResolveError,
} from '../../agent/harnessPacks/index.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

function input(partial: Partial<HostRuntimeInput> = {}): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: true,
    cloudEnabled: false,
    hasCloudSession: false,
    p3dGranted: false,
    drawGranted: false,
    connections: [],
    activeHomePluginId: 'home-in-use',
    activeSkinId: 'plain',
    activeStudioChromeId: 'studio-chrome-mascot',
    speechAsrPluginId: 'speech-asr',
    speechTtsPluginId: 'speech-tts',
    installedSpeechPackIds: [],
    installedLlmModelIds: [],
    isHostPluginUserEnabled,
    ...partial,
  }
}

function bootHarness(run: (opts: { harnessPack?: { id: string } }) => unknown) {
  registerHostPlugin({
    resolveState: resolveFiber,
    id: 'agent-official',
    kind: 'capability',
    space: HOST_SPACES.agentRuntime,
    provides: [HOST_SPACES.agentRuntime],
    requires: [],
    layer: 'L0',
    titleKey: 'a',
    summaryKey: 'a',
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.agentRuntime, { run })
    },
  })
  registerStudioHarnessPlugins()
  reconcileHostPlugins(input())
  const facade = injectHostSpace<StudioHarnessFacade>(HOST_SPACES.studioHarness)
  assert.ok(facade?.resolve && facade.run)
  return facade
}

afterEach(() => {
  memory.clear()
  resetStudioHarnessPrefsForTests()
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

describe('studio.harness facade', () => {
  it('resolves only through the injected facade', () => {
    const facade = bootHarness(() => ({ ok: true }))
    const resolved = facade.resolve({ surface: 'app' })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.pack.id, 'official.app')
  })

  it('fails closed when a pinned pack is missing', async () => {
    const facade = bootHarness(() => ({ ok: true }))
    await assert.rejects(
      () =>
        facade.run({
          surface: 'app',
          studioHarnessId: 'community.missing',
          settings: {} as never,
          userPrompt: 'x',
          history: [],
          files: {},
          meta: { name: 't', description: '', entry: 'index.html' },
        }),
      (err: unknown) =>
        err instanceof StudioHarnessResolveError && err.reason === 'missing_pinned',
    )
  })

  it('runs the selected backend, not a silent fallback', async () => {
    const facade = bootHarness(() => ({ ok: true }))
    const resolved = facade.resolve({ surface: 'app' })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.pack.id, 'official.app')
    assert.ok(getSlotBackend(pluginIdForHarnessPack('official.app')))
    assert.equal(HOST_SLOTS.studioHarness, 'studio.harness')
  })

  it('does not run a disabled community backend', async () => {
    installLocalStorageMock()
    const pack = importCommunityHarnessPack({
      format: 'sepzap-studio-harness',
      version: 1,
      id: 'community.mini',
      title: '短应用',
      domain: 'custom',
      workspace: 'light-app',
      systemPrompt: '做轻应用。',
      tools: [
        'list_files',
        'read_file',
        'write_file',
        'edit_file',
        'set_meta',
        'check_preview',
        'ask_user',
        'finish',
      ],
      loop: { requirePreview: true, requireTests: 'never', skipEndCheck: true },
    })
    const facade = bootHarness(() => ({ ok: true }))
    syncCommunityHarnessBackends()
    setCommunityHarnessEnabled(pack.id, false)
    syncCommunityHarnessBackends()
    await assert.rejects(
      () =>
        facade.run({
          surface: 'app',
          studioHarnessId: pack.id,
          settings: {} as never,
          userPrompt: 'x',
          history: [],
          files: {},
          meta: { name: 't', description: '', entry: 'index.html' },
        }),
      (err: unknown) =>
        err instanceof StudioHarnessResolveError && err.reason === 'missing_pinned',
    )
  })

  it('desktop still runs the TypeScript backend, not studioAgentRpc', async () => {
    const { isStudioAgentNativeAvailable } = await import('../../studioAgentNative.ts')
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'localhost',
    }
    const facade = bootHarness(() => ({ ok: true }))
    assert.equal(isStudioAgentNativeAvailable(), false)
    const resolved = facade.resolve({ surface: 'app' })
    assert.equal(resolved.ok, true)
    if (resolved.ok) assert.equal(resolved.pack.id, 'official.app')
    assert.ok(getSlotBackend(pluginIdForHarnessPack('official.app')))
  })

  it('installed Android harness.run starts studioAgentRpc and skips runToolLoop', async () => {
    const tsLoop: string[] = []
    const rpcMethods: string[] = []
    let startPackId = ''
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const events = new EventTarget()
    const bridge = {
      studioAgentRpc: function studioAgentRpc(
        this: unknown,
        _token: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error(
            "Java bridge method can't be invoked on a non-injected object",
          )
        }
        rpcMethods.push(method)
        if (method === 'start') {
          const body = JSON.parse(bodyJson) as { pack?: { id?: string } }
          startPackId = body.pack?.id || ''
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { runId: 'native-run', phase: 'running' },
          })
        }
        if (method === 'subscribe') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'native-run',
              phase: 'done',
              seq: 1,
              events: [{ type: 'done', text: 'ok' }],
              files: {},
              endReason: 'finished',
              assistantSummary: 'ok',
            },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events),
    }
    const facade = bootHarness((opts) => {
      tsLoop.push(opts.harnessPack?.id ?? '')
      return { ok: true }
    })
    const out = await facade.run({
      surface: 'app',
      settings: {} as never,
      userPrompt: 'x',
      history: [],
      files: { 'index.html': '<p></p>' },
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    assert.deepEqual(tsLoop, [])
    assert.ok(rpcMethods.includes('start'))
    assert.equal(startPackId, 'official.app')
    assert.equal(out.endReason, 'finished')
  })

  it('uses official.app for MiniCPM 2B on 做应用 (no auto suite bind)', async () => {
    const rpcMethods: string[] = []
    let startPackId = ''
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.androidplatform.net',
    }
    const events = new EventTarget()
    const bridge = {
      studioAgentRpc: function studioAgentRpc(
        this: unknown,
        _token: string,
        method: string,
        bodyJson: string,
      ) {
        if (this !== bridge) {
          throw new Error(
            "Java bridge method can't be invoked on a non-injected object",
          )
        }
        rpcMethods.push(method)
        if (method === 'start') {
          const body = JSON.parse(bodyJson) as {
            pack?: { id?: string; tools?: string[] }
          }
          startPackId = body.pack?.id || ''
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { runId: 'native-run', phase: 'running' },
          })
        }
        if (method === 'subscribe') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: {
              runId: 'native-run',
              phase: 'done',
              seq: 1,
              events: [{ type: 'done', text: 'ok' }],
              files: {},
              endReason: 'finished',
              assistantSummary: 'ok',
            },
          })
        }
        return JSON.stringify({ ok: true, status: 200, body: {} })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 'host-token',
      SepzokAndroid: bridge,
      addEventListener: events.addEventListener.bind(events),
      removeEventListener: events.removeEventListener.bind(events),
      dispatchEvent: events.dispatchEvent.bind(events),
    }
    const facade = bootHarness(() => ({ ok: true }))
    assert.equal(
      facade.resolve({ surface: 'app', onDeviceModelId: 'minicpm5-2b' }).ok ===
        true &&
        (
          facade.resolve({
            surface: 'app',
            onDeviceModelId: 'minicpm5-2b',
          }) as { pack: { id: string } }
        ).pack.id,
      'official.app',
    )
    await facade.run({
      surface: 'app',
      onDeviceModelId: 'minicpm5-2b',
      settings: {} as never,
      userPrompt: 'x',
      history: [],
      files: { 'index.html': '<p></p>' },
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    assert.ok(rpcMethods.includes('start'))
    assert.equal(startPackId, 'official.app')
    assert.ok(getSlotBackend(pluginIdForHarnessPack('official.app')))
  })
})
