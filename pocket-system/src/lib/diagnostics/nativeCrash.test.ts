import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  ingestNativeCrashLogs,
  parseNativeCrashPayload,
  persistJsCrash,
} from './nativeCrash.ts'
import { clearIssueJournal, listIssues } from './issueJournal.ts'

const originalLocalStorage = globalThis.localStorage
const originalWindow = (globalThis as { window?: unknown }).window

function mockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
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

describe('nativeCrash', () => {
  beforeEach(() => {
    mockLocalStorage()
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    })
  })

  it('parses a native crash payload and ignores junk', () => {
    const parsed = parseNativeCrashPayload(
      JSON.stringify({
        kind: 'uncaught',
        message: 'NullPointerException',
        stack: 'at app.example.runtime.MainActivity.onCreate',
        ts: 1786960000000,
        thread: 'main',
      }),
    )
    assert.equal(parsed?.kind, 'uncaught')
    assert.equal(parsed?.message, 'NullPointerException')
    assert.match(String(parsed?.stack), /MainActivity/)
    assert.equal(parseNativeCrashPayload(''), null)
    assert.equal(parseNativeCrashPayload('not-json'), null)
  })

  it('ingests consumeLastCrash into the shell journal', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          consumeLastCrash: () =>
            JSON.stringify({
              kind: 'webview_renderer',
              message: 'renderer crashed',
              didCrash: true,
              ts: 1786960000000,
            }),
        },
      },
    })
    assert.equal(ingestNativeCrashLogs(), true)
    const rows = listIssues({ kind: 'shell' })
    assert.equal(rows.length, 1)
    assert.match(rows[0]!.message, /WebView|渲染/)
    assert.ok(rows[0]!.tags.includes('crash'))
    assert.ok(rows[0]!.tags.includes('webview_renderer'))
  })

  it('peeks then consumes only after a journal row is written', () => {
    let consumed = false
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          peekLastCrash: () =>
            JSON.stringify({
              kind: 'dirty_exit',
              message: '前台异常退出（未捕获）',
              lastState: 'resume',
              ts: 1786960000000,
            }),
          consumeLastCrash: () => {
            consumed = true
            return ''
          },
        },
      },
    })
    assert.equal(ingestNativeCrashLogs(), true)
    assert.equal(consumed, true)
    const rows = listIssues({ kind: 'shell' })
    assert.equal(rows.length, 1)
    assert.match(rows[0]!.message, /前台异常退出/)
    assert.ok(rows[0]!.tags.includes('dirty_exit'))
  })

  it('ingests every row from peekCrashRing', () => {
    let consumedRing = false
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          peekCrashRing: () =>
            JSON.stringify([
              {
                kind: 'dirty_exit',
                message: '前台异常退出（划掉/强杀）',
                lastState: 'pause_quick',
                ts: 1786960000001,
              },
              {
                kind: 'js_uncaught',
                message: 'boom',
                ts: 1786960000002,
              },
            ]),
          peekLastCrash: () => '',
          consumeLastCrash: () => '',
          consumeCrashRing: () => {
            consumedRing = true
            return '[]'
          },
        },
      },
    })
    assert.equal(ingestNativeCrashLogs(), true)
    assert.equal(consumedRing, true)
    const rows = listIssues({ kind: 'shell' })
    assert.equal(rows.length, 2)
    assert.ok(rows.some((r) => r.tags.includes('dirty_exit')))
    assert.ok(rows.some((r) => r.tags.includes('js_uncaught')))
  })

  it('does not consume when peek payload is junk', () => {
    let consumed = false
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokAndroid: {
          peekLastCrash: () => 'not-json',
          consumeLastCrash: () => {
            consumed = true
            return ''
          },
        },
      },
    })
    assert.equal(ingestNativeCrashLogs(), false)
    assert.equal(consumed, false)
  })

  it('ingests crash rows from SepzokIos', () => {
    let consumed = false
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokIos: {
          peekLastCrash: () =>
            JSON.stringify({
              kind: 'dirty_exit',
              message: '前台异常退出（未捕获）',
              lastState: 'resume',
              ts: 1786960000100,
            }),
          consumeLastCrash: () => {
            consumed = true
            return ''
          },
          peekCrashRing: () => '[]',
          consumeCrashRing: () => '[]',
        },
      },
    })
    assert.equal(ingestNativeCrashLogs(), true)
    assert.equal(consumed, true)
    const rows = listIssues({ kind: 'shell' })
    assert.equal(rows.length, 1)
    assert.ok(rows[0]!.tags.includes('dirty_exit'))
  })

  it('persistJsCrash writes through SepzokIos.noteJsCrash', () => {
    const seen: string[] = []
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        SepzokIos: {
          noteJsCrash(token: string, json: string) {
            seen.push(token, json)
            return '{"ok":true}'
          },
        },
      },
    })
    persistJsCrash('js_uncaught', 'ios boom', 'stack')
    assert.equal(seen.length, 2)
    assert.match(seen[1]!, /ios boom/)
  })
})
