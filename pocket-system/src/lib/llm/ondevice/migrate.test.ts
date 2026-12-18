import assert from 'node:assert/strict'
import { describe, it, beforeEach, afterEach } from 'node:test'
import { loadSettings, saveSettings } from '../../settings.ts'
import { ONDEVICE_PROVIDER_ID } from '../aiProviders.ts'
import {
  LEGACY_ONDEVICE_CATALOG_IDS,
  mapLegacyOnDeviceCatalogId,
  migrateOnDeviceLlmCatalogIfNeeded,
  ONDEVICE_CATALOG_MIGRATION_KEY,
  ONDEVICE_SUGGESTED_MODEL_KEY,
  isLegacyOnDeviceCatalogId,
} from './migrate.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_2B_ID,
} from './ids.ts'
import { loadOnDeviceLlmPrefs } from './prefs.ts'

const PREFS_KEY = 'sepzok.llm.ondevice.v1'
const SETTINGS_KEY = 'pocket.settings.v1'

describe('on-device catalog migration', () => {
  const saved: Record<string, string | null> = {}

  beforeEach(() => {
    if (typeof localStorage === 'undefined') return
    for (const key of [PREFS_KEY, ONDEVICE_CATALOG_MIGRATION_KEY, ONDEVICE_SUGGESTED_MODEL_KEY, SETTINGS_KEY]) {
      saved[key] = localStorage.getItem(key)
      localStorage.removeItem(key)
    }
  })

  afterEach(() => {
    if (typeof localStorage === 'undefined') return
    for (const [key, value] of Object.entries(saved)) {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    }
  })

  it('maps legacy ids to qwen35 packs', () => {
    assert.equal(mapLegacyOnDeviceCatalogId('qwen25-05b'), ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(mapLegacyOnDeviceCatalogId('qwen3-17b'), ONDEVICE_MODEL_QWEN35_2B_ID)
    assert.equal(mapLegacyOnDeviceCatalogId('qwen35-08b'), undefined)
  })

  it('marks known retired catalog ids', () => {
    assert.ok(isLegacyOnDeviceCatalogId('qwen3-vl-2b'))
    assert.equal(isLegacyOnDeviceCatalogId('qwen35-2b'), false)
    assert.equal(LEGACY_ONDEVICE_CATALOG_IDS.length, 6)
  })

  it('migrates prefs and settings once when legacy active model present', () => {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        installedModelIds: ['qwen25-05b'],
        activeModelId: 'qwen25-05b',
      }),
    )
    const loaded = loadSettings()
    saveSettings({
      ...loaded,
      effortBindings: {
        ...loaded.effortBindings,
        standard: { providerId: ONDEVICE_PROVIDER_ID, modelId: 'qwen25-05b' },
      },
      model: 'qwen25-05b',
    })

    const first = migrateOnDeviceLlmCatalogIfNeeded()
    assert.equal(first.ran, true)
    assert.ok(first.removedLegacyIds.includes('qwen25-05b'))
    assert.equal(first.suggestedModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(first.reboundStandard, true)

    const prefs = loadOnDeviceLlmPrefs()
    assert.deepEqual(prefs.installedModelIds, [])
    assert.equal(prefs.activeModelId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.equal(localStorage.getItem(ONDEVICE_SUGGESTED_MODEL_KEY), ONDEVICE_MODEL_QWEN35_08B_ID)

    const settings = loadSettings()
    assert.notEqual(
      settings.effortBindings?.standard?.providerId,
      ONDEVICE_PROVIDER_ID,
    )
    const slm = settings.configSets
      ? Object.values(settings.configSets)[0]?.bindings?.slm?.standard
      : undefined
    assert.equal(slm?.providerId, ONDEVICE_PROVIDER_ID)
    assert.equal(slm?.modelId, ONDEVICE_MODEL_QWEN35_08B_ID)

    const second = migrateOnDeviceLlmCatalogIfNeeded()
    assert.equal(second.ran, false)
  })
})
