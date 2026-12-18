import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  dismissOnDevicePrompt,
  getFirstRunPhase,
  isFirstRunDone,
  isOnDevicePromptDismissed,
  isFirstRunMade,
  markFirstRunDone,
  markFirstRunMade,
  markFirstRunRitualDone,
  resetFirstRun,
  setFirstRunPhase,
  settleFirstRunIfInviteClosed,
  shouldForceCloudSpeech,
  shouldOfferOnDevicePrompt,
} from './state.ts'
import { readFirstRunInvitation, resolveFirstRunInvitation } from './invitation.ts'
import { resolvePostWelcomeView } from '../ondevice/setupState.ts'
import { SPEECH_ASR_ONDEVICE_ZH_ID } from '../speech/ondevice/ids.ts'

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

describe('cold start view', () => {
  it('cold start is home; the login card is not the boot view', () => {
    assert.equal(resolvePostWelcomeView(), 'scene')
    assert.notEqual(resolvePostWelcomeView(), 'onboarding')
    assert.equal(getFirstRunPhase(), 'firstMake')
    assert.equal(settleFirstRunIfInviteClosed(), 'done')
    assert.equal(isFirstRunDone(), true)
  })
})

describe('firstRun state', () => {
  it('starts at firstMake until login settles', () => {
    assert.equal(getFirstRunPhase(), 'firstMake')
    assert.equal(isFirstRunDone(), false)
    assert.equal(shouldForceCloudSpeech(), true)
  })

  it('stored ritual upgrades to firstMake so login can show', () => {
    mem.set('sepzok.firstRun.phase', 'ritual')
    assert.equal(getFirstRunPhase(), 'firstMake')
    assert.equal(isFirstRunDone(), false)
  })

  it('firstMake still forces cloud speech until a local pack is ready', () => {
    markFirstRunRitualDone()
    assert.equal(getFirstRunPhase(), 'firstMake')
    assert.equal(shouldForceCloudSpeech(), true)
  })

  it('ritual done enters firstMake without rewriting speech prefs', () => {
    mem.set(
      'sepzok.speech.ondevice.v1',
      JSON.stringify({
        speechAsrPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
        speechTtsPluginId: SPEECH_ASR_ONDEVICE_ZH_ID,
        installedPackIds: [SPEECH_ASR_ONDEVICE_ZH_ID],
      }),
    )
    markFirstRunRitualDone()
    assert.equal(getFirstRunPhase(), 'firstMake')
    assert.equal(mem.get('sepzok.onboarding.done'), '1')
    assert.equal(shouldForceCloudSpeech(), false)
    const prefs = JSON.parse(mem.get('sepzok.speech.ondevice.v1')!) as {
      speechAsrPluginId: string
    }
    assert.equal(prefs.speechAsrPluginId, SPEECH_ASR_ONDEVICE_ZH_ID)
  })

  it('done stops forcing cloud speech', () => {
    markFirstRunDone()
    assert.equal(getFirstRunPhase(), 'done')
    assert.equal(shouldForceCloudSpeech(), false)
  })

  it('legacy welcome-done without phase is done so upgrades keep on-device speech', () => {
    mem.set('sepzok.onboarding.done', '1')
    assert.equal(getFirstRunPhase(), 'done')
    assert.equal(shouldForceCloudSpeech(), false)
  })

  it('reset clears phase and on-device prompt', () => {
    setFirstRunPhase('done')
    markFirstRunMade()
    dismissOnDevicePrompt()
    resetFirstRun()
    assert.equal(mem.get('sepzok.firstRun.phase'), undefined)
    assert.equal(isFirstRunMade(), false)
    assert.equal(isOnDevicePromptDismissed(), false)
  })

  it('settles firstMake on home boot without waiting for login or a key', () => {
    markFirstRunRitualDone()
    assert.equal(settleFirstRunIfInviteClosed(), 'done')
    setFirstRunPhase('firstMake')
    assert.equal(
      settleFirstRunIfInviteClosed({
        onboardingDone: true,
        cloudBuild: true,
        supportsInvite: true,
        hasSession: false,
        inviteSettled: false,
        preferOfficialCloudBuild: true,
      }),
      'done',
    )
    setFirstRunPhase('done')
    assert.equal(settleFirstRunIfInviteClosed(), 'done')
  })

  it('stops forcing cloud speech when own AI is explicitly first', () => {
    mem.set('sepzok.cloud.preferOfficial.v1', '0')
    assert.equal(shouldForceCloudSpeech(), false)
  })

  it('on-device prompt only after a finished make, on Android, with no packs', () => {
    assert.equal(
      shouldOfferOnDevicePrompt({
        firstRunDone: true,
        made: false,
        dismissed: false,
        android: true,
        installedSpeechIds: [],
      }),
      false,
    )
    assert.equal(
      shouldOfferOnDevicePrompt({
        firstRunDone: false,
        made: true,
        dismissed: false,
        android: true,
        installedSpeechIds: [],
      }),
      false,
    )
    assert.equal(
      shouldOfferOnDevicePrompt({
        firstRunDone: true,
        made: true,
        dismissed: false,
        android: true,
        installedSpeechIds: [],
      }),
      true,
    )
    assert.equal(
      shouldOfferOnDevicePrompt({
        firstRunDone: true,
        made: true,
        dismissed: true,
        android: true,
        installedSpeechIds: [],
      }),
      false,
    )
    assert.equal(
      shouldOfferOnDevicePrompt({
        firstRunDone: true,
        made: true,
        dismissed: false,
        android: true,
        installedSpeechIds: ['speech-asr-ondevice-zh'],
      }),
      false,
    )
  })

  it('markFirstRunMade records eligibility; dismiss-done does not', () => {
    markFirstRunDone()
    assert.equal(isFirstRunMade(), false)
    markFirstRunMade()
    assert.equal(isFirstRunMade(), true)
    assert.equal(getFirstRunPhase(), 'done')
  })
})

describe('firstRun invitation', () => {
  it('does not overlay first-make or speech-io coaches', () => {
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'firstMake',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: false,
      }),
      null,
    )
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'ritual',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: false,
      }),
      null,
    )
  })

  it('does not overlay on-device download after a finished make', () => {
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'done',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: false,
        made: false,
      }),
      null,
    )
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'done',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: false,
        made: true,
      }),
      null,
    )
  })

  it('hides on-device prompt after dismiss and before first make', () => {
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'done',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: true,
        made: true,
      }),
      null,
    )
    assert.equal(
      resolveFirstRunInvitation({
        phase: 'firstMake',
        cloudSpeechReady: true,
        android: true,
        installedSpeechIds: [],
        promptDismissed: false,
      }),
      null,
    )
  })
})

describe('readFirstRunInvitation engine available', () => {
  const prevLocation = (globalThis as { location?: Location }).location

  afterEach(() => {
    if (prevLocation) {
      ;(globalThis as { location: Location }).location = prevLocation
    } else {
      delete (globalThis as { location?: Location }).location
    }
    delete (globalThis as { window?: unknown }).window
  })

  function mockEngine(available: boolean): void {
    ;(globalThis as { location: { hostname: string } }).location = {
      hostname: 'appassets.sepzod.runtime',
    }
    const bridge = {
      speechInferRpc(this: unknown, _token: string, method: string) {
        if (this !== bridge) throw new Error('must call on bridge')
        if (method === 'engine') {
          return JSON.stringify({
            ok: true,
            status: 200,
            body: { available, linked: false, installed: false },
          })
        }
        return JSON.stringify({ ok: false, status: 400, body: { error: 'bad' } })
      },
    }
    ;(globalThis as { window: unknown }).window = {
      __sepzokHostBridgeToken: 't',
      SepzokIos: bridge,
    }
  }

  it('hides the invite when the engine is not available', () => {
    markFirstRunDone()
    markFirstRunMade()
    mockEngine(false)
    assert.equal(readFirstRunInvitation({ cloudSpeechReady: true }), null)
  })

  it('does not overlay on-device download when the engine is available', () => {
    markFirstRunDone()
    markFirstRunMade()
    mockEngine(true)
    assert.equal(readFirstRunInvitation({ cloudSpeechReady: true }), null)
  })
})
