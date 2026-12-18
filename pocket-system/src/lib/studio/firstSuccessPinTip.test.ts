import { readStudioAgentRunSource, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  FIRST_SUCCESS_PIN_TIP_KEY,
  acceptFirstSuccessPinTip,
  dismissFirstSuccessPinTip,
  markFirstSuccessPinTipOffered,
  pinTipStatusFor,
  shouldOfferFeatureDoneHomeActions,
  shouldOfferFirstSuccessPinTip,
  shouldResumeFirstSuccessPinTip,
  readyAskHomeActionFlags,
  featureDoneHomeCopy,
  shouldDismissFeedbackAskAfterHomeInstall,
} from './firstSuccessPinTip.ts'

const store = new Map<string, string>()

const localStorageMock = {
  getItem(key: string) {
    return store.has(key) ? store.get(key)! : null
  },
  setItem(key: string, value: string) {
    store.set(key, String(value))
  },
  removeItem(key: string) {
    store.delete(key)
  },
}

describe('firstSuccessPinTip', () => {
  beforeEach(() => {
    store.clear()
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
  })

  afterEach(() => {
    store.clear()
  })

  it('never auto-offers after first generation', () => {
    assert.equal(shouldOfferFirstSuccessPinTip(), false)
    assert.equal(shouldResumeFirstSuccessPinTip(), false)
    markFirstSuccessPinTipOffered('app-1')
    assert.equal(shouldResumeFirstSuccessPinTip(), false)
    assert.equal(shouldOfferFirstSuccessPinTip(), false)
  })

  it('tracks offered / dismissed / accepted per app', () => {
    markFirstSuccessPinTipOffered('app-1')
    assert.equal(pinTipStatusFor('app-1'), 'offered')
    assert.equal(shouldResumeFirstSuccessPinTip(), false)
    assert.equal(shouldOfferFirstSuccessPinTip(), false)

    dismissFirstSuccessPinTip('app-1')
    assert.equal(pinTipStatusFor('app-1'), 'dismissed')
    assert.equal(shouldResumeFirstSuccessPinTip(), false)
    assert.equal(shouldOfferFirstSuccessPinTip(), false)

    acceptFirstSuccessPinTip('app-2')
    assert.equal(pinTipStatusFor('app-2'), 'accepted')
    assert.equal(shouldOfferFirstSuccessPinTip(), false)
    assert.ok(store.get(FIRST_SUCCESS_PIN_TIP_KEY)?.includes('app-1'))
  })

  it('offers home actions only after a working-app accept, once per app', () => {
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'pin-app',
        canPack: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'pin-app',
        canPack: true,
        planChecklistOpen: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'none',
        canPack: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'none',
        canPack: false,
      }),
      false,
    )
    markFirstSuccessPinTipOffered('app-1')
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'pin-app',
        canPack: true,
      }),
      false,
    )
  })

  it('ignores blank app ids and broken storage JSON', () => {
    assert.equal(shouldResumeFirstSuccessPinTip(), false)
    assert.equal(markFirstSuccessPinTipOffered('  '), false)
    store.set(FIRST_SUCCESS_PIN_TIP_KEY, 'not-json')
    assert.equal(pinTipStatusFor('app-1'), null)
    assert.equal(shouldOfferFirstSuccessPinTip(), false)
  })

  it('puts pin and pack on an idle working preview, not mid-run or plan asks', () => {
    const base = {
      appId: 'app-1',
      offerKind: 'pin-app' as const,
      canPack: true,
      hasWorkingPreview: true,
      runIdle: true,
    }
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        hasWorkingPreview: false,
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        runIdle: false,
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        pendingContinue: true,
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'plan',
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'choice',
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        layoutAsk: true,
      }),
      null,
    )
    assert.equal(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        planChecklistOpen: true,
      }),
      null,
    )
    assert.deepEqual(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'plan',
        runIdle: false,
      }),
      null,
    )
    assert.deepEqual(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
      }),
      { add: true, pack: true },
    )
    assert.deepEqual(
      readyAskHomeActionFlags(base),
      { add: true, pack: true },
    )
    assert.deepEqual(
      readyAskHomeActionFlags({
        ...base,
        purpose: 'feedback',
        alreadyPinned: true,
      }),
      { add: false, pack: true },
    )
    assert.equal(
      shouldOfferFeatureDoneHomeActions({
        appId: 'app-1',
        offerKind: 'pin-app',
        canPack: false,
        alreadyPinned: true,
      }),
      false,
    )
    const copy = featureDoneHomeCopy({
      name: '系统快照',
      offerKind: 'pin-app',
      canPack: true,
      alreadyPinned: true,
      tr: (key) => key,
    })
    assert.equal(copy.addLabel, undefined)
    assert.equal(copy.packLabel, true)
    assert.equal(copy.body, 'studio.tip.featureDone.pack.body')
    const hud = readFileSync(
      fileURLToPath(new URL('../../views/studio/StudioAskHud.tsx', import.meta.url)),
      'utf8',
    )
    const view = readStudioViewSource()
    assert.match(hud, /homeActions\?\.addLabel/)
    assert.match(hud, /homeActions\?\.packLabel/)
    assert.match(hud, /StudioHomeOfferRow/)
    assert.match(view, /readyAskHomeActionFlags/)
    assert.match(view, /hasWorkingPreview/)
    assert.match(view, /workingPreviewFiles = previewFiles \|\| app\.files/)
    assert.match(
      view,
      /hasWorkingPreview: hasWorkingCreatePreview/,
    )
    assert.match(view, /runIdle: !busy/)
    assert.match(view, /pendingContinue: Boolean\(app\.pendingContinue\)/)
    assert.match(view, /layoutAsk: hudAsk\?\.layoutAsk/)
    assert.match(view, /planChecklistOpen: createPlanHasOpenChecklist\(app\.createPlan\)/)
    assert.doesNotMatch(
      view,
      /hasWorkingPreview: hasPreviewableCreateLayout\(app\.files\)/,
    )
    assert.match(view, /StudioHomeOfferRow/)
    assert.match(view, /homeActions=\{previewCoversList \? undefined : homeActions\}/)
    assert.doesNotMatch(view, /data-testid="create-preview-pin-home"/)
    assert.doesNotMatch(view, /data-testid="create-preview-commands"/)
    assert.match(view, /capabilityOn\('packApk'\)/)
    assert.doesNotMatch(
      view,
      /canPack: shouldOfferPackLightAppApk\(app\) && packApkReady/,
    )
    assert.match(view, /studio.tip.firstSuccessPin.add/)
    assert.match(view, /studio.tip.firstSuccessPin.pack/)
    assert.match(view, /studio.menu.packApk/)
    assert.match(view, /completeFeatureDoneHomeOffer/)
    assert.match(view, /onInstalled=\{\(\) => \{/)
    assert.match(view, /PROMPT_ACTION_PACK_APK/)
    assert.match(view, /shouldDismissFeedbackAskAfterHomeInstall/)
    assert.match(view, /latestOpenPromptFor\(appRef\.current\.messages, 'pin'\)/)
    assert.doesNotMatch(view, /onInstalled=\{\(\) => void persistLauncherReveal/)
  })

  it('dismisses only the working-app feedback ask after pin or standalone install', () => {
    assert.equal(shouldDismissFeedbackAskAfterHomeInstall('feedback'), true)
    assert.equal(shouldDismissFeedbackAskAfterHomeInstall('choice'), false)
    assert.equal(shouldDismissFeedbackAskAfterHomeInstall('plan'), false)
    assert.equal(shouldDismissFeedbackAskAfterHomeInstall(null), false)
    acceptFirstSuccessPinTip('app-1')
    assert.equal(
      readyAskHomeActionFlags({
        purpose: 'feedback',
        hasWorkingPreview: true,
        runIdle: true,
        appId: 'app-1',
        offerKind: 'pin-app',
        canPack: true,
      }),
      null,
    )
  })

  it('wires feature-done home actions to accept_local, not layout fill', () => {
    const run = readStudioAgentRunSource()
    const acceptAt = run.indexOf('const acceptAskLocally')
    const acceptBody = run.slice(acceptAt, run.indexOf('const answerAsk', acceptAt))
    assert.ok(acceptAt > 0)
    assert.match(acceptBody, /shouldOfferFeatureDoneHomeActions/)
    assert.match(acceptBody, /createPlanHasOpenChecklist\(next\.createPlan\)/)
    assert.match(acceptBody, /firstSuccessNextStepPromptFields/)
    assert.doesNotMatch(acceptBody, /markFirstSuccessPinTipOffered/)
    assert.match(run, /hostFeedbackAskLabels/)
    assert.match(run, /displayAskQ/)
  })
})
