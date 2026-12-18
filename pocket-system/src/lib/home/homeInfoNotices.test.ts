import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import {
  clearHomeInfoNotices,
  markHomeInfoNoticeRead,
  publishHomeInfoNotice,
  readLatestHomeInfoNotice,
  resetHomeInfoNoticesForTests,
} from './homeInfoNotices.ts'

function installSessionStoragePolyfill(): void {
  const g = globalThis as typeof globalThis & {
    sessionStorage?: Storage
  }
  if (g.sessionStorage && typeof g.sessionStorage.getItem === 'function') return
  const map = new Map<string, string>()
  g.sessionStorage = {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, String(value))
    },
  }
}

describe('homeInfoNotices', () => {
  before(() => {
    installSessionStoragePolyfill()
  })

  afterEach(() => {
    resetHomeInfoNoticesForTests()
  })

  it('publishes and reads the latest unread notice', () => {
    publishHomeInfoNotice('app-a', { text: '第一条', tag: 't' }, 1000)
    publishHomeInfoNotice('app-a', { text: '第二条', tag: 't' }, 2000)
    const latest = readLatestHomeInfoNotice()
    assert.ok(latest)
    assert.equal(latest.text, '第二条')
    assert.equal(latest.tag, 't')
  })

  it('clears by tag and marks read', () => {
    const row = publishHomeInfoNotice('app-b', { text: '要清掉', tag: 'demo' }, 1000)
    assert.equal(clearHomeInfoNotices('app-b', 'demo'), 1)
    assert.equal(readLatestHomeInfoNotice(), null)
    const again = publishHomeInfoNotice('app-b', { text: '再来', tag: 'x' }, 2000)
    markHomeInfoNoticeRead(again.id)
    assert.equal(readLatestHomeInfoNotice(), null)
    assert.ok(row.id)
  })

  it('rejects empty text', () => {
    assert.throws(() => publishHomeInfoNotice('a', { text: '   ' }), /不能为空/)
  })

  it('keeps autoDismissMs on published notices', () => {
    const row = publishHomeInfoNotice(
      'app-c',
      { text: '一会消', autoDismissMs: 1200 },
      1000,
    )
    assert.equal(row.autoDismissMs, 1200)
    assert.equal(readLatestHomeInfoNotice()?.autoDismissMs, 1200)
  })
})
