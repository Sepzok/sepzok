import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  isOnDeviceSetupSettled,
  markOnDeviceSetupSettled,
  normalizeOnDeviceSetupPrefs,
  resolvePostWelcomeView,
  shouldShowOnDeviceSetup,
} from './setupState.ts'

const SETUP_KEY = 'sepzok.ondevice.setup.v1'
const ONBOARDING_KEY = 'sepzok.onboarding.done'
const mem = new Map<string, string>()

beforeEach(() => {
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
})

afterEach(() => {
  mem.clear()
})

describe('on-device first-run setup state', () => {
  it('shows once on Android when nothing is installed', () => {
    assert.equal(
      shouldShowOnDeviceSetup({
        android: true,
        settled: false,
        installedSpeechIds: [],
        installedSlmIds: [],
      }),
      true,
    )
    assert.equal(
      shouldShowOnDeviceSetup({
        android: false,
        settled: false,
        installedSpeechIds: [],
        installedSlmIds: [],
      }),
      false,
    )
    assert.equal(
      shouldShowOnDeviceSetup({
        android: true,
        settled: true,
        installedSpeechIds: [],
        installedSlmIds: [],
      }),
      false,
    )
    assert.equal(
      shouldShowOnDeviceSetup({
        android: true,
        settled: false,
        installedSpeechIds: ['speech-asr-ondevice-zh'],
        installedSlmIds: [],
      }),
      false,
    )
  })

  it('persists settled and routes after welcome', () => {
    assert.equal(normalizeOnDeviceSetupPrefs({}).settled, false)
    assert.equal(isOnDeviceSetupSettled(), false)
    assert.equal(resolvePostWelcomeView(), 'scene')
    assert.notEqual(resolvePostWelcomeView(), 'onboarding')
    mem.set(ONBOARDING_KEY, '1')
    assert.equal(resolvePostWelcomeView(), 'scene')
    assert.notEqual(resolvePostWelcomeView(), 'ondevice-setup')
    assert.notEqual(resolvePostWelcomeView(), 'onboarding')
    markOnDeviceSetupSettled()
    assert.equal(isOnDeviceSetupSettled(), true)
    assert.equal(mem.get(SETUP_KEY), '{"settled":true}')
  })
})
