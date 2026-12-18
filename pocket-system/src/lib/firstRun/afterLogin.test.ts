import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  createByokProvider,
  createOfficialProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
  projectLegacyFields,
} from '../llm/aiProviders.ts'
import { configSetsFromEffortBindings } from '../llm/configSets.ts'
import type { ApiSettings } from '../../types'
import {
  isSpeechIoAsked,
  loadSpeechIoPrefs,
  saveSpeechIoPrefs,
  settleSpeechIoFirstRun,
} from '../speech/ioPrefs.ts'
import {
  applyOfficialCatchUp,
  applySpeechIoCatchUp,
  syncOfficialSpeechAfterLogin,
} from './afterLogin.ts'

function emptyByokSettings(): ApiSettings {
  const providers = [createOfficialProvider(['fixture-official']), createByokProvider({})]
  const effortBindings = {
    turbo: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
    standard: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
    siege: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
    uncapped: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-flash' },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

function keyedByokSettings(): ApiSettings {
  const official = createOfficialProvider(['fixture-official'])
  const officialModel = official.models[0]!.id
  const providers = [official, createByokProvider({ apiKey: 'sk-byok' })]
  const effortBindings = {
    turbo: { providerId: POCKET_OFFICIAL_PROVIDER_ID, modelId: officialModel },
    standard: {
      providerId: POCKET_OFFICIAL_PROVIDER_ID,
      modelId: officialModel,
    },
    siege: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
    uncapped: { providerId: 'byok_deepseek', modelId: 'deepseek-v4-pro' },
  }
  return {
    providers,
    effortBindings,
    configSets: configSetsFromEffortBindings(effortBindings),
    ...projectLegacyFields({ providers, effortBindings }),
  }
}

describe('applyOfficialCatchUp', () => {
  it('adopts official after a skip-era 自备密钥 flag with no key', () => {
    const next = applyOfficialCatchUp(emptyByokSettings(), true)
    assert.equal(
      next.settings.effortBindings.standard.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(next.byokUiEnabled, false)
  })

  it('keeps a filled own-key and leaves 自备密钥 on', () => {
    const next = applyOfficialCatchUp(keyedByokSettings(), true)
    assert.equal(next.settings.effortBindings.siege.providerId, 'byok_deepseek')
    assert.equal(
      next.settings.effortBindings.standard.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(next.byokUiEnabled, true)
  })

  it('does not adopt official when prefer-cloud is off', () => {
    const next = applyOfficialCatchUp(emptyByokSettings(), true, false)
    assert.notEqual(
      next.settings.effortBindings.standard.providerId,
      POCKET_OFFICIAL_PROVIDER_ID,
    )
    assert.equal(next.byokUiEnabled, true)
  })
})

const mem = new Map<string, string>()

function installMemoryStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

describe('applySpeechIoCatchUp', { concurrency: false }, () => {
  it('leaves new sign-ins on the text field when first-run never asked', () => {
    installMemoryStorage()
    assert.equal(isSpeechIoAsked(), false)
    assert.equal(applySpeechIoCatchUp(), true)
    const prefs = loadSpeechIoPrefs()
    assert.equal(prefs.ioAsked, true)
    assert.equal(prefs.preferVoiceInput, false)
    assert.equal(prefs.preferVoicePlayback, false)
  })

  it('leaves an explicit text-first choice alone', () => {
    installMemoryStorage()
    settleSpeechIoFirstRun('text')
    assert.equal(applySpeechIoCatchUp(), false)
    const prefs = loadSpeechIoPrefs()
    assert.equal(prefs.preferVoiceInput, false)
    assert.equal(prefs.preferVoicePlayback, false)
  })

  it('does not overwrite a saved playback-off toggle', () => {
    installMemoryStorage()
    saveSpeechIoPrefs({ preferVoicePlayback: false })
    assert.equal(isSpeechIoAsked(), false)
    assert.equal(applySpeechIoCatchUp(), false)
    assert.equal(loadSpeechIoPrefs().preferVoicePlayback, false)
  })
})

describe('applyAfterCloudSession', { concurrency: false }, () => {
  it('does not adopt official AI after signing into 我的服务', async () => {
    installMemoryStorage()
    const { setServiceProfile } = await import('../cloud/serviceProfile.ts')
    const { saveSettings, loadSettings } = await import('../settings.ts')
    const { applyAfterCloudSession } = await import('./afterLogin.ts')
    setServiceProfile('selfhost', {
      selfhostApiBase: 'https://mine.example',
    })
    saveSettings(emptyByokSettings())
    const before = loadSettings().effortBindings.standard.providerId
    const next = await applyAfterCloudSession()
    assert.equal(next.effortBindings.standard.providerId, before)
    assert.equal(next.effortBindings.standard.providerId, 'byok_deepseek')
  })

  it('re-grants diagnostic consent after official sign-in when experience-improve is on', () => {
    const src = readFileSync(new URL('./afterLogin.ts', import.meta.url), 'utf8')
    assert.match(
      src,
      /=== 'selfhost'[\s\S]*return loadSettings\(\)[\s\S]*isExperienceImproveEnabled\(\)[\s\S]*cloudGrantDiagnosticConsent\(\)/s,
    )
    assert.match(src, /isSessionDetailsEnabled\(\)[\s\S]*cloudGrantSessionDetailsConsent\(\)/s)
  })
})

describe('syncOfficialSpeechAfterLogin', () => {
  it('pairs the gateway before syncing speech', async () => {
    const order: string[] = []
    await syncOfficialSpeechAfterLogin({
      ensurePaired: async () => {
        order.push('pair')
      },
      syncSpeech: async () => {
        order.push('speech')
      },
      syncWebSearch: async () => {
        order.push('search')
      },
    })
    assert.deepEqual(order, ['pair', 'speech', 'search'])
  })
})
