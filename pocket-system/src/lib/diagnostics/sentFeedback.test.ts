import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  SENT_FEEDBACK_MAX,
  SENT_FEEDBACK_STORAGE_KEY,
  clearSentFeedback,
  listSentFeedback,
  recordSentFeedback,
  sentFeedbackCount,
  sentFeedbackDoneKey,
} from './sentFeedback.ts'
import { USER_FEEDBACK_FORMAT, type UserFeedbackPack } from './userFeedback.ts'

const originalLocalStorage = globalThis.localStorage

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      get length() {
        return store.size
      },
      key(index: number) {
        return [...store.keys()][index] ?? null
      },
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

function pack(partial: Partial<UserFeedbackPack> = {}): UserFeedbackPack {
  return {
    format: USER_FEEDBACK_FORMAT,
    exportedAt: '2026-08-19T18:55:52.750Z',
    pocketVersion: '1.0.0',
    platform: 'android',
    channelId: '',
    userAgent: '',
    webhookConfigured: false,
    source: 'settings',
    category: 'problem',
    message: 'pocket发送的反馈要在手机端也留下记录',
    screenshot: null,
    images: [],
    ...partial,
  }
}

beforeEach(() => {
  mockLocalStorage()
})

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('sentFeedback', () => {
  it('records text and path without storing image bytes', () => {
    const dataUrl = 'data:image/jpeg;base64,aaaa'
    const row = recordSentFeedback(
      pack({
        images: [{ mime: 'image/jpeg', dataUrl }],
        screenshot: { mime: 'image/jpeg', dataUrl },
      }),
      'official',
      100,
    )
    assert.ok(row)
    assert.equal(row.imageCount, 1)
    assert.equal(row.path, 'official')
    assert.equal(row.message, 'pocket发送的反馈要在手机端也留下记录')
    const raw = localStorage.getItem(SENT_FEEDBACK_STORAGE_KEY) || ''
    assert.doesNotMatch(raw, /data:image/)
    assert.doesNotMatch(raw, /aaaa/)
    assert.equal(listSentFeedback()[0]?.id, row.id)
    assert.equal(sentFeedbackCount(), 1)
  })

  it('records Studio 送修 as a repair note', () => {
    const row = recordSentFeedback(
      {
        category: 'repair',
        source: 'studio-repair',
        message: '预览空白',
        images: [],
      },
      'official',
      100,
      { cloudId: 'diag_repair1', appId: 'app_sent' },
    )
    assert.equal(row?.category, 'repair')
    assert.equal(row?.source, 'studio-repair')
    assert.equal(row?.appId, 'app_sent')
    assert.equal(listSentFeedback()[0]?.category, 'repair')
    assert.equal(listSentFeedback()[0]?.appId, 'app_sent')
  })

  it('keeps an official cloud id without treating it as the local row id', () => {
    const row = recordSentFeedback(pack(), 'official', 100, {
      cloudId: 'diag_ab12cd',
    })
    assert.equal(row?.cloudId, 'diag_ab12cd')
    assert.notEqual(row?.id, 'diag_ab12cd')
    assert.equal(listSentFeedback()[0]?.cloudId, 'diag_ab12cd')
  })

  it('skips empty messages and caps the log', () => {
    assert.equal(recordSentFeedback(pack({ message: '   ' }), 'local'), null)
    for (let i = 0; i < SENT_FEEDBACK_MAX + 4; i += 1) {
      recordSentFeedback(pack({ message: `item ${i}` }), 'local', i + 1)
    }
    const list = listSentFeedback()
    assert.equal(list.length, SENT_FEEDBACK_MAX)
    assert.equal(list[0]?.message, `item ${SENT_FEEDBACK_MAX + 3}`)
  })

  it('clears the on-device log', () => {
    recordSentFeedback(pack(), 'official')
    clearSentFeedback()
    assert.equal(sentFeedbackCount(), 0)
    assert.equal(localStorage.getItem(SENT_FEEDBACK_STORAGE_KEY), null)
  })

  it('returns null when storage rejects the write', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem() {
          return null
        },
        setItem() {
          throw new Error('quota')
        },
        removeItem() {},
        clear() {},
      },
    })
    assert.equal(recordSentFeedback(pack(), 'official'), null)
  })

  it('picks toast keys from path and whether the log saved', () => {
    assert.equal(
      sentFeedbackDoneKey('official', true),
      'settings.userFeedback.msg.officialSent',
    )
    assert.equal(
      sentFeedbackDoneKey('official', false),
      'settings.userFeedback.msg.officialSentNoLog',
    )
    assert.equal(
      sentFeedbackDoneKey('local', true),
      'settings.userFeedback.msg.exported',
    )
    assert.equal(
      sentFeedbackDoneKey('local', false),
      'settings.userFeedback.msg.exportedNoLog',
    )
  })
})
