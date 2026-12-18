import assert from 'node:assert/strict'
import { installChannelSlot } from './query.ts'
import { itAssembled } from './testAssembly.test.ts'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  addSelfhostServer,
  selfhostBackendId,
  setServiceProfile,
} from '../cloud/serviceProfile.ts'
import { injectHostService } from './hostServices.ts'
import { HOST_SPACES } from './hostPlugins.ts'
import {
  isHostPluginApplied,
  resetHostPluginRuntimeForTests,
} from './context.ts'
import { resetSlotBackendsForTests } from './slots.ts'
import {
  isHostPluginUserEnabled,
  resetHostPluginPrefsForTests,
} from './hostPluginPrefs.ts'
import { reconcileHostPlugins } from './reconcile.ts'
import type { HostRuntimeInput } from './context.ts'
import {
  registerOfficialHostPlugins,
  resetOfficialHostPluginFlagForTests,
} from './plugins/registerOfficial.ts'
import type { CloudApiFacade } from './cloudApiContract.ts'
import { resolveWiredCloudBackendId } from './slotRouter.ts'
import { registerCloudApiPlugins } from '../../../plugins/cloud-api/web/registerCloudApi.ts'
import { resetCloudFnBackendSourcesForTests } from './cloudFnBackends.ts'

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

beforeEach(() => {
  installLocalStorageMock()
  installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
})

afterEach(() => {
  memory.clear()
  resetHostPluginRuntimeForTests()
  resetSlotBackendsForTests()
  resetOfficialHostPluginFlagForTests()
  resetHostPluginPrefsForTests()
  resetCloudFnBackendSourcesForTests()
  installChannelSlot(null)
})

describe('cloud api facade', () => {
  it('wires official / selfhost / offline without cross-profile fallback', () => {
    setServiceProfile('official')
    assert.equal(resolveWiredCloudBackendId(), 'cloud-official')
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api/',
    })
    assert.equal(resolveWiredCloudBackendId(), 'cloud-selfhost:default')
    setServiceProfile('offline')
    assert.equal(resolveWiredCloudBackendId(), null)
    installChannelSlot(null)
    setServiceProfile('offline')
    assert.equal(resolveWiredCloudBackendId(), 'cloud-official')
  })

  it('applies the facade and resolves getApiBase from the wired backend only', () => {
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://my.example.com/api/',
    })
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    assert.ok(isHostPluginApplied('cloud-api-facade'))
    assert.ok(isHostPluginApplied('cloud-selfhost'))
    assert.ok(isHostPluginApplied('cloud-selfhost:default'))
    assert.equal(isHostPluginApplied('cloud-official'), false)
    const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    assert.ok(api)
    assert.equal(api.getBackendId(), 'cloud-selfhost:default')
    assert.equal(api.getApiBase(), 'https://my.example.com/api')
  })

  it('does not silently route a missing or unsigned backend to official', async () => {
    setServiceProfile('official')
    const home = addSelfhostServer({
      apiBase: 'https://home.example/api',
      label: 'home',
    })
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    assert.ok(api)
    assert.equal(api.getBackendId(), 'cloud-official')
    assert.ok(api.listBackends().some((row) => row.id === selfhostBackendId(home.id)))
    assert.equal(
      api.listBackends().some((row) => row.id === 'cloud-selfhost:missing'),
      false,
    )
    await assert.rejects(
      () => api.invokeFn('fn_x', selfhostBackendId(home.id), { payload: {} }),
      /请先在设置里登录/,
    )
    await assert.rejects(
      () => api.invokeFn('fn_x', 'cloud-selfhost:missing', { payload: {} }),
      /没有地址/,
    )
  })

  itAssembled('keeps the official cloud function row out until that unit installs', () => {
    setServiceProfile('offline')
    registerCloudApiPlugins()
    reconcileHostPlugins(input())
    const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    assert.ok(api)
    assert.equal(
      api.listBackends().some((row) => row.kind === 'official'),
      false,
    )
    resetOfficialHostPluginFlagForTests()
    resetHostPluginRuntimeForTests()
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    const installed = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    assert.ok(installed)
    assert.ok(installed.listBackends().some((row) => row.id === 'cloud-official' && row.kind === 'official'))
  })

  it('offline profile keeps the facade but exposes no backend', () => {
    setServiceProfile('offline')
    registerOfficialHostPlugins()
    reconcileHostPlugins(input())
    assert.ok(isHostPluginApplied('cloud-api-facade'))
    const api = injectHostService<CloudApiFacade>(HOST_SPACES.cloudApi)
    assert.ok(api)
    assert.equal(api.getBackendId(), null)
    assert.equal(api.getApiBase(), null)
  })
})
