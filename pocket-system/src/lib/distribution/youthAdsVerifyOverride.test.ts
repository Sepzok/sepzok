import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  isYouthAdsVerifyOverrideActive,
  resetYouthAdsVerifyOverrideForTests,
  setYouthAdsVerifyOverride,
  youthAdsVerifyAllowed,
} from './youthAdsVerifyOverride.ts'

const here = dirname(fileURLToPath(import.meta.url))

afterEach(() => {
  resetYouthAdsVerifyOverrideForTests()
})

describe('youthAdsVerifyOverride', () => {
  it('does not read URL or web storage', () => {
    const src = readFileSync(join(here, 'youthAdsVerifyOverride.ts'), 'utf8')
    assert.doesNotMatch(src, /localStorage|sessionStorage|location\.search|URLSearchParams/)
  })

  it('denies override when neither vite nor emu dev path is allowed', () => {
    assert.equal(
      setYouthAdsVerifyOverride(true, { viteDev: false, emuNativeEnabled: false }),
      'denied',
    )
    assert.equal(isYouthAdsVerifyOverrideActive(), false)
  })

  it('allows override on vite dev', () => {
    assert.equal(youthAdsVerifyAllowed({ viteDev: true, emuNativeEnabled: false }), true)
    assert.equal(
      setYouthAdsVerifyOverride(true, { viteDev: true, emuNativeEnabled: false }),
      'ok',
    )
    assert.equal(isYouthAdsVerifyOverrideActive(), true)
    assert.equal(
      setYouthAdsVerifyOverride(false, { viteDev: true, emuNativeEnabled: false }),
      'ok',
    )
    assert.equal(isYouthAdsVerifyOverrideActive(), false)
  })

  it('allows override on debug emulator native session', () => {
    assert.equal(youthAdsVerifyAllowed({ viteDev: false, emuNativeEnabled: true }), true)
    assert.equal(
      setYouthAdsVerifyOverride(true, { viteDev: false, emuNativeEnabled: true }),
      'ok',
    )
    assert.equal(isYouthAdsVerifyOverrideActive(), true)
  })

  it('release-style gate rejects without injectable emu or vite flags', () => {
    assert.equal(
      setYouthAdsVerifyOverride(true, { viteDev: false, emuNativeEnabled: false }),
      'denied',
    )
    assert.equal(isYouthAdsVerifyOverrideActive(), false)
  })
})