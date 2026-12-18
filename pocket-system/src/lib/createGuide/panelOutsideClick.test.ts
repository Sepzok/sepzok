import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  CREATE_GUIDE_OUTSIDE_CLICK_IGNORE,
  elementInCreateGuideOverlay,
  shouldIgnorePanelOutsideClick,
} from './panelOutsideClick.ts'

describe('panelOutsideClick', () => {
  it('exports overlay/bubble selector used by the dock', () => {
    assert.match(CREATE_GUIDE_OUTSIDE_CLICK_IGNORE, /studio-create-im-actions/)
    assert.match(CREATE_GUIDE_OUTSIDE_CLICK_IGNORE, /create-guide-picker/)
    assert.match(CREATE_GUIDE_OUTSIDE_CLICK_IGNORE, /remember-ask-card/)
    assert.doesNotMatch(CREATE_GUIDE_OUTSIDE_CLICK_IGNORE, /create-guide-overlay/)
  })

  it('elementInCreateGuideOverlay follows closest()', () => {
    assert.equal(
      elementInCreateGuideOverlay({
        closest: (sel) =>
          sel === CREATE_GUIDE_OUTSIDE_CLICK_IGNORE ? {} : null,
      }),
      true,
    )
    assert.equal(
      elementInCreateGuideOverlay({ closest: () => null }),
      false,
    )
    assert.equal(elementInCreateGuideOverlay(null), false)
  })

  it('shouldIgnorePanelOutsideClick ignores missing bar or target', () => {
    assert.equal(shouldIgnorePanelOutsideClick(null, null), true)
  })
})
