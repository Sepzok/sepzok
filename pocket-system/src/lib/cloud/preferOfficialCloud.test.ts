import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  aiChannelOrder,
  effectiveAiTransport,
  hasCreateWriter,
  preferOfficialCloudSwitchChecked,
  prefersOfficialCloud,
  PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT,
  readStoredPreferOfficialCloud,
  resolvePreferOfficialCloud,
  resolvePreferOfficialCloudPriority,
  setPreferOfficialCloudEnabled,
  shouldMigrateBindingsToOfficial,
  speechSetupOffer,
} from './preferOfficialCloud.ts'
import { isByokShippingAllowed } from './byokUi.ts'

const mem = new Map<string, string>()

function installStorage(): void {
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

beforeEach(() => {
  installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
})

afterEach(() => {
  installChannelSlot(null)
})

const signedOfficial = {
  cloudBuild: true,
  preferBuild: true,
  officialProfile: true,
  cloudEnabled: true,
  hasSession: true,
  stored: null as boolean | null,
}

describe('resolvePreferOfficialCloud', () => {
  it('defaults on when the package prefers cloud and the user is signed in', () => {
    assert.equal(resolvePreferOfficialCloud(signedOfficial), true)
  })

  it('defaults off when signed out', () => {
    assert.equal(
      resolvePreferOfficialCloud({ ...signedOfficial, hasSession: false }),
      false,
    )
  })

  it('keeps an explicit off through sign-in', () => {
    assert.equal(
      resolvePreferOfficialCloud({ ...signedOfficial, stored: false }),
      false,
    )
  })

  it('routes a signed-in user to official cloud when own keys are not in the package', () => {
    installStorage()
    installChannelSlot({ capabilities: { 'ai.byok': 'off' } })
    const base = {
      cloudBuild: true,
      preferBuild: false,
      officialProfile: true,
      cloudEnabled: true,
      hasSession: true,
      stored: null as boolean | null,
    }
    assert.equal(isByokShippingAllowed(), false)
    assert.equal(prefersOfficialCloud(base), true)
    assert.equal(prefersOfficialCloud({ ...base, stored: false }), true)
    assert.equal(prefersOfficialCloud({ ...base, hasSession: false }), false)
    assert.equal(prefersOfficialCloud({ ...base, cloudEnabled: false }), false)
  })

  it('lets a signed-in user opt in when the package default is local', () => {
    assert.equal(
      resolvePreferOfficialCloud({
        ...signedOfficial,
        preferBuild: false,
        stored: true,
      }),
      true,
    )
    assert.equal(
      resolvePreferOfficialCloud({
        ...signedOfficial,
        preferBuild: false,
        stored: null,
      }),
      false,
    )
  })

  it('never routes to official cloud without a commercial client or official profile', () => {
    assert.equal(
      resolvePreferOfficialCloud({ ...signedOfficial, cloudBuild: false }),
      false,
    )
    assert.equal(
      resolvePreferOfficialCloud({
        ...signedOfficial,
        officialProfile: false,
      }),
      false,
    )
  })

  it('does not hit official cloud when online service is off', () => {
    assert.equal(
      resolvePreferOfficialCloud({ ...signedOfficial, cloudEnabled: false }),
      false,
    )
  })
})

describe('resolvePreferOfficialCloudPriority', () => {
  it('uses stored ?? bake and does not require a session', () => {
    assert.equal(
      resolvePreferOfficialCloudPriority({
        cloudBuild: true,
        officialProfile: true,
        preferBuild: true,
        stored: null,
      }),
      'official',
    )
    assert.equal(
      resolvePreferOfficialCloudPriority({
        cloudBuild: true,
        officialProfile: true,
        preferBuild: true,
        stored: false,
      }),
      'own',
    )
    assert.equal(
      resolvePreferOfficialCloudPriority({
        cloudBuild: true,
        officialProfile: true,
        preferBuild: false,
        stored: true,
      }),
      'official',
    )
  })

  it('stays on own AI without a commercial client', () => {
    assert.equal(
      resolvePreferOfficialCloudPriority({
        cloudBuild: false,
        officialProfile: true,
        preferBuild: true,
        stored: null,
      }),
      'own',
    )
  })
})

describe('preferOfficialCloudSwitchChecked', () => {
  it('shows the stored value even when signed out', () => {
    assert.equal(
      preferOfficialCloudSwitchChecked({
        ...signedOfficial,
        hasSession: false,
        stored: true,
      }),
      true,
    )
  })

  it('follows bake when unsigned and nothing is stored', () => {
    assert.equal(
      preferOfficialCloudSwitchChecked({
        ...signedOfficial,
        hasSession: false,
        stored: null,
      }),
      true,
    )
    assert.equal(
      preferOfficialCloudSwitchChecked({
        ...signedOfficial,
        hasSession: false,
        preferBuild: false,
        stored: null,
      }),
      false,
    )
  })
})

describe('effectiveAiTransport', () => {
  beforeEach(() => {
    ;(globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__ = true
  })

  afterEach(() => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
  })

  it('keeps pocket_proxy while preferring official cloud', () => {
    const settings = {
      aiTransport: 'pocket_proxy' as const,
      providers: [],
      apiKey: '',
    }
    assert.equal(effectiveAiTransport(settings, true, false), 'pocket_proxy')
    assert.equal(effectiveAiTransport(settings, true, true), 'pocket_proxy')
  })

  it('falls to BYOK when prefer-cloud is off and a key is saved', () => {
    assert.equal(
      effectiveAiTransport(
        {
          aiTransport: 'pocket_proxy',
          providers: [
            {
              id: 'mine',
              kind: 'chat_completions',
              name: 'Mine',
              apiKey: 'sk-1',
              models: [],
            },
          ],
          apiKey: '',
        },
        false,
        true,
      ),
      'byok',
    )
  })

  it('keeps leftover official under own-first when signed in and no key', () => {
    assert.equal(
      effectiveAiTransport(
        { aiTransport: 'pocket_proxy', providers: [], apiKey: '' },
        false,
        true,
      ),
      'pocket_proxy',
    )
  })

  it('does not invent pocket_proxy under own-first without an official session', () => {
    assert.equal(
      effectiveAiTransport(
        { aiTransport: 'pocket_proxy', providers: [], apiKey: '' },
        false,
        false,
      ),
      'ondevice',
    )
  })

  it('does not keep pocket_proxy when the compile flag is missing', () => {
    delete (globalThis as { __POCKET_CLOUD_BUILD__?: boolean }).__POCKET_CLOUD_BUILD__
    const got = effectiveAiTransport(
      { aiTransport: 'pocket_proxy', providers: [], apiKey: '' },
      true,
      true,
    )
    assert.notEqual(got, 'pocket_proxy')
    assert.equal(got, isByokShippingAllowed() ? 'byok' : 'ondevice')
  })

  it('does not return the official channel when official network is off', () => {
    const got = effectiveAiTransport(
      { aiTransport: 'pocket_proxy', providers: [], apiKey: '' },
      true,
      true,
      false,
    )
    assert.notEqual(got, 'pocket_proxy')
    assert.equal(got, isByokShippingAllowed() ? 'byok' : 'ondevice')
  })
})

describe('stored prefer-official toggle', () => {
  afterEach(() => mem.clear())

  it('persists explicit on/off', () => {
    installStorage()
    assert.equal(readStoredPreferOfficialCloud(), null)
    setPreferOfficialCloudEnabled(false)
    assert.equal(readStoredPreferOfficialCloud(), false)
    setPreferOfficialCloudEnabled(true)
    assert.equal(readStoredPreferOfficialCloud(), true)
    installChannelSlot(null)
    setPreferOfficialCloudEnabled(false)
    assert.equal(readStoredPreferOfficialCloud(), true)
  })
})

describe('packaging default constant', () => {
  it('ships official packages preferring cloud unless env overrides', () => {
    assert.equal(PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT, true)
  })
})

const here = dirname(fileURLToPath(import.meta.url))

describe('ai priority policy', () => {
  it('orders channels from the priority', () => {
    const official = {
      cloudBuild: true,
      officialProfile: true,
      preferBuild: true,
      stored: true,
    } as const
    const own = {
      cloudBuild: true,
      officialProfile: true,
      preferBuild: true,
      stored: false,
    } as const
    assert.deepEqual(aiChannelOrder(official), ['official', 'byok', 'ondevice'])
    assert.deepEqual(aiChannelOrder(own), ['byok', 'official', 'ondevice'])
    installChannelSlot(null)
    assert.deepEqual(aiChannelOrder(own), ['official', 'ondevice'])
    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    assert.equal(shouldMigrateBindingsToOfficial(official), true)
    assert.equal(shouldMigrateBindingsToOfficial(own), false)
  })

  it('offers download when local tools exist, otherwise sign-in', () => {
    assert.equal(speechSetupOffer(true), 'download')
    assert.equal(speechSetupOffer(false), 'login')
  })

  it('treats session, own key, or an on-device model as a create writer', () => {
    assert.equal(
      hasCreateWriter({
        hasSession: false,
        hasOwnKey: false,
        onDeviceReady: false,
      }),
      false,
    )
    assert.equal(
      hasCreateWriter({
        hasSession: false,
        hasOwnKey: false,
        onDeviceReady: true,
      }),
      true,
    )
    assert.equal(
      hasCreateWriter({
        hasSession: true,
        hasOwnKey: false,
        onDeviceReady: false,
      }),
      true,
    )
    assert.equal(
      hasCreateWriter({
        hasSession: false,
        hasOwnKey: true,
        onDeviceReady: false,
      }),
      true,
    )
  })

  it('does not let the online LLM module rewrite the priority switch', () => {
    const registry = readFileSync(
      join(here, '../capability/modules/registry.ts'),
      'utf8',
    )
    assert.equal(registry.includes('setPreferOfficialCloudEnabled'), false)
    const composer = readFileSync(
      join(here, '../../components/VoiceFirstComposer.tsx'),
      'utf8',
    )
    assert.equal(composer.includes('openSpeechSettingsLocal'), false)
    assert.equal(composer.includes("label('openSpeechSettings')"), false)
    assert.match(composer, /requestHostCapabilitySheet\('asr'\)/)
  })
})
