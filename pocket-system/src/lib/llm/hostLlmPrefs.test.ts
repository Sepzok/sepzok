import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  buildLlmProvidersView,
  isOfficialLlmCloudReady,
  LLM_OFFICIAL_OPTION_ID,
  refreshOnDeviceLlmPrefsFromNative,
  selectLlmProvider,
} from './hostLlmPrefs.ts'
import {
  ONDEVICE_IMPORTED_MODEL_ID,
  markOnDeviceModelActive,
} from './ondevice/prefs.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
  ONDEVICE_MODEL_SMALL_ID,
} from './ondevice/ids.ts'

const PREFS_KEY = 'sepzok.llm.ondevice.v1'
const memory = new Map<string, string>()

before(() => {
  if (typeof localStorage !== 'undefined') return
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
})

describe('hostLlmPrefs', () => {
  before(() => {
    ;(globalThis as { location?: { hostname: string } }).location = {
      hostname: 'localhost',
    }
  })

  afterEach(() => {
    memory.clear()
    localStorage.removeItem(PREFS_KEY)
  })

  it('marks official LLM ready when session and official provider are present, without a gateway', () => {
    assert.equal(
      isOfficialLlmCloudReady({
        enabled: true,
        hasSession: true,
        officialAvailable: true,
      }),
      true,
    )
    assert.equal(
      isOfficialLlmCloudReady({
        enabled: true,
        hasSession: false,
        officialAvailable: true,
      }),
      false,
    )
    assert.equal(
      isOfficialLlmCloudReady({
        enabled: true,
        hasSession: true,
        officialAvailable: false,
      }),
      false,
    )
  })

  it('selects official LLM without pairing and skips gateway sync', async () => {
    let syncCalls = 0
    const view = await selectLlmProvider(LLM_OFFICIAL_OPTION_ID, {
      paired: () => false,
      sync: async () => {
        syncCalls += 1
      },
    })
    assert.equal(view.selectedId, LLM_OFFICIAL_OPTION_ID)
    assert.equal(syncCalls, 0)
  })

  it('syncs official LLM to gateway only when already paired', async () => {
    let syncCalls = 0
    await selectLlmProvider(LLM_OFFICIAL_OPTION_ID, {
      paired: () => true,
      sync: async () => {
        syncCalls += 1
      },
    })
    assert.equal(syncCalls, 1)
  })

  it('lists official LLM only, never on-device short reply', () => {
    const view = buildLlmProvidersView()
    assert.equal(view.selectedId, LLM_OFFICIAL_OPTION_ID)
    assert.ok(view.options.every((o) => o.kind === 'cloud'))
    assert.ok(!view.options.some((o) => o.id === ONDEVICE_MODEL_SMALL_ID))
  })

  it('keeps stored prefs when native status is missing', () => {
    const prefs = refreshOnDeviceLlmPrefsFromNative({
      readStatus: () => null,
    })
    assert.deepEqual(prefs.installedModelIds, [])
  })

  it('keeps stored prefs when native installed list is empty', () => {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        installedModelIds: [ONDEVICE_MODEL_SMALL_ID],
        activeModelId: ONDEVICE_MODEL_SMALL_ID,
        lightAppUsesOnDevice: true,
      }),
    )
    const prefs = refreshOnDeviceLlmPrefsFromNative({
      readStatus: () => ({
        installedModelIds: [],
        loadedModelId: '',
        llmStuck: false,
        llmBusy: false,
      }),
    })
    assert.ok(prefs.installedModelIds.includes(ONDEVICE_MODEL_SMALL_ID))
  })

  it('merges native installed model ids into stored prefs', () => {
    if (typeof localStorage === 'undefined') return
    const prefs = refreshOnDeviceLlmPrefsFromNative({
      readStatus: () => ({
        installedModelIds: [ONDEVICE_MODEL_SMALL_ID],
        loadedModelId: ONDEVICE_MODEL_SMALL_ID,
        llmStuck: false,
        llmBusy: false,
      }),
    })
    assert.ok(prefs.installedModelIds.includes(ONDEVICE_MODEL_SMALL_ID))
  })

  it('keeps stored imported id when native omits it', () => {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        installedModelIds: [ONDEVICE_IMPORTED_MODEL_ID],
        activeModelId: ONDEVICE_IMPORTED_MODEL_ID,
        lightAppUsesOnDevice: true,
      }),
    )
    const prefs = refreshOnDeviceLlmPrefsFromNative({
      readStatus: () => ({
        installedModelIds: [ONDEVICE_MODEL_SMALL_ID],
        loadedModelId: ONDEVICE_MODEL_SMALL_ID,
        llmStuck: false,
        llmBusy: false,
      }),
    })
    assert.ok(prefs.installedModelIds.includes(ONDEVICE_IMPORTED_MODEL_ID))
    assert.ok(prefs.installedModelIds.includes(ONDEVICE_MODEL_SMALL_ID))
  })

  it('manual Load records the loaded SLM as active, not a leftover 2B', () => {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        installedModelIds: [
          ONDEVICE_MODEL_QWEN35_2B_ID,
          ONDEVICE_MODEL_QWEN35_08B_ID,
        ],
        activeModelId: ONDEVICE_MODEL_QWEN35_2B_ID,
        lightAppUsesOnDevice: true,
      }),
    )
    const prefs = markOnDeviceModelActive(ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(prefs.activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
  })
})
