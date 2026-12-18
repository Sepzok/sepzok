import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  OFFICIAL_COPY_UPDATE_HINT_KEY,
  loadOfficialCopyUpdateHintDismissed,
  mergeOfficialCopyUpdateHintDismissed,
  saveOfficialCopyUpdateHintDismissed,
  shouldShowOfficialCopyUpdateHint,
} from './officialCopyUpdateHint.ts'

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

describe('officialCopyUpdateHint', () => {
  afterEach(() => {
    store.clear()
  })

  it('defaults to empty and shows a new fingerprint', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(loadOfficialCopyUpdateHintDismissed(), '')
    assert.equal(shouldShowOfficialCopyUpdateHint('demo-remind@1.2.0'), true)
    assert.equal(shouldShowOfficialCopyUpdateHint(''), false)
  })

  it('hides after dismiss until the fingerprint changes', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveOfficialCopyUpdateHintDismissed('demo-remind@1.2.0'), true)
    assert.equal(store.get(OFFICIAL_COPY_UPDATE_HINT_KEY), 'demo-remind@1.2.0')
    assert.equal(
      shouldShowOfficialCopyUpdateHint('demo-remind@1.2.0'),
      false,
    )
    assert.equal(
      shouldShowOfficialCopyUpdateHint('demo-remind@1.3.0'),
      true,
    )
  })

  it('keeps the hint down after a subset of the dismissed wave is followed', () => {
    const dismissed = mergeOfficialCopyUpdateHintDismissed(
      'demo-remind@1.2.0|weixin-chat@2.0.0',
      '',
    )
    assert.equal(
      shouldShowOfficialCopyUpdateHint('weixin-chat@2.0.0', dismissed),
      false,
    )
    assert.equal(
      shouldShowOfficialCopyUpdateHint(
        'weixin-chat@2.0.0|demo-remind@1.3.0',
        dismissed,
      ),
      true,
    )
  })

  it('clears the key when fingerprint is empty', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: localStorageMock,
      configurable: true,
    })
    assert.equal(saveOfficialCopyUpdateHintDismissed('a@1'), true)
    assert.equal(saveOfficialCopyUpdateHintDismissed(''), true)
    assert.equal(store.has(OFFICIAL_COPY_UPDATE_HINT_KEY), false)
  })

  it('returns false when storage throws', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem() {
          throw new Error('denied')
        },
        setItem() {
          throw new Error('denied')
        },
        removeItem() {
          throw new Error('denied')
        },
      },
      configurable: true,
    })
    assert.equal(saveOfficialCopyUpdateHintDismissed('a@1'), false)
    assert.equal(loadOfficialCopyUpdateHintDismissed(), '')
  })
})
