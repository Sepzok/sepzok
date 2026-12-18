import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { __setHostDialogHandlerForTests } from '../hostDialog.ts'
import {
  FIRST_SUCCESS_MODIFY_TIP_DISMISSED_KEY,
  FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY,
  dismissFirstSuccessModifyTip,
  isFirstSuccessModifyTipDismissed,
  isFirstSuccessModifyTipOffered,
  presentFirstSuccessModifyTip,
  shouldOfferFirstSuccessModifyTip,
} from './firstSuccessModifyTip.ts'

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

describe('firstSuccessModifyTip', () => {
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

  it('offers only on first successful generation outside create-guide', () => {
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: true,
      }),
      true,
    )
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: false,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: false,
        createGuideActive: false,
        appReady: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: true,
        appReady: true,
      }),
      false,
    )
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: false,
      }),
      false,
    )
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: true,
        chainedRun: true,
      }),
      false,
    )
  })

  it('shows as a host alert: offered while open, dismissed once closed', async () => {
    let seen: { title: string; body: string; confirmLabel: string; alert?: boolean } | null =
      null
    let close: ((choice: 'confirm' | 'cancel') => void) | null = null
    __setHostDialogHandlerForTests((pending) => {
      seen = pending
      close = pending.resolve
    })
    try {
      const shown = presentFirstSuccessModifyTip({
        title: '应用已可使用',
        body: '之后可在首页打开。',
        confirmLabel: '知道了',
      })
      assert.deepEqual(
        seen && {
          title: seen.title,
          body: seen.body,
          confirmLabel: seen.confirmLabel,
          alert: seen.alert,
        },
        { title: '应用已可使用', body: '之后可在首页打开。', confirmLabel: '知道了', alert: true },
      )
      assert.equal(isFirstSuccessModifyTipOffered(), true)
      assert.equal(isFirstSuccessModifyTipDismissed(), false)
      assert.equal(
        shouldOfferFirstSuccessModifyTip({
          runOk: true,
          wasFirstGeneration: true,
          createGuideActive: false,
          appReady: true,
        }),
        false,
      )
      close!('cancel')
      await shown
      assert.equal(isFirstSuccessModifyTipDismissed(), true)
    } finally {
      __setHostDialogHandlerForTests(null)
    }
  })

  it('keeps tip prompts out of the create-sheet foot (buttons without body)', () => {
    const block = readFileSync(
      fileURLToPath(
        new URL('../../views/studio/view/StudioCreateSheetBlock.tsx', import.meta.url),
      ),
      'utf8',
    )
    assert.match(block, /prompt\?\.promptPurpose === 'tip'/)
  })

  it('does not re-offer after offered or dismissed', () => {
    store.set(FIRST_SUCCESS_MODIFY_TIP_OFFERED_KEY, '1')
    assert.equal(isFirstSuccessModifyTipOffered(), true)
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: true,
      }),
      false,
    )

    dismissFirstSuccessModifyTip()
    assert.equal(isFirstSuccessModifyTipDismissed(), true)
    assert.equal(store.get(FIRST_SUCCESS_MODIFY_TIP_DISMISSED_KEY), '1')
    assert.equal(
      shouldOfferFirstSuccessModifyTip({
        runOk: true,
        wasFirstGeneration: true,
        createGuideActive: false,
        appReady: true,
      }),
      false,
    )
  })

  it('offers only after the page leaves the blank starter, not when a plan run returns ok', () => {
    const run = readStudioAgentRunSource()
    assert.match(run, /const appReady = !isEmptyStarterApp\(appRef\.current\.files\)/)
    assert.match(run, /if \(runSettled && appReady\) markFirstRunMade\(\)/)
    assert.match(run, /appRef\.current\.id === firstGenUsableTipAppIdRef\.current/)
    assert.match(run, /if \(attachGuide && !phaseAtSend\)/)
    assert.doesNotMatch(run, /if \(ok\) markFirstRunMade\(\)/)
    assert.doesNotMatch(run, /wasFirstGeneration: attachGuide/)
  })
})
