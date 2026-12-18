import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  HOME_INFO_TIP_KEYS,
  HOME_INFO_TIP_MS,
  HOME_PAGING_LABEL_LINGER_MS,
  pickHomeInfoTipStartIndex,
} from './homeInfoTips.ts'

describe('homeInfoTips', () => {
  it('picks one tip with an 8s reading window', () => {
    assert.equal(HOME_INFO_TIP_MS, 8000)
    assert.ok(HOME_INFO_TIP_KEYS.length >= 4)
    assert.equal(pickHomeInfoTipStartIndex(7, () => 0), 0)
    assert.equal(pickHomeInfoTipStartIndex(7, () => 0.99), 6)
  })

  it('keeps the swipe page label visible briefly after the finger lifts', () => {
    assert.ok(HOME_PAGING_LABEL_LINGER_MS >= 1200)
    assert.ok(HOME_PAGING_LABEL_LINGER_MS <= 3000)
  })

  it('keeps tip keys under chrome.home.info.tip', () => {
    for (const key of HOME_INFO_TIP_KEYS) {
      assert.match(key, /^chrome\.home\.info\.tip\./)
    }
    assert.ok(HOME_INFO_TIP_KEYS.includes('chrome.home.info.tip.scope'))
    assert.doesNotMatch(HOME_INFO_TIP_KEYS.join('\n'), /egg|popal|包包/)
  })
})
