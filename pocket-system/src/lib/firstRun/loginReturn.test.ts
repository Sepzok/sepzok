import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { LAST_SESSION_KEY, readLastSession } from '../lastSession.ts'
import { readPocketHistoryState, replacePocketView } from '../navHistory.ts'
import {
  applyAfterLoginDestination,
  rememberLoginReturn,
  resetLoginReturn,
  takeLoginReturn,
} from './loginReturn.ts'

const mem = new Map<string, string>()
let historyState: unknown = null

const accountPage = readFileSync(
  new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url),
  'utf8',
)
const nav = readFileSync(
  new URL('../../app/useAppNavigation.ts', import.meta.url),
  'utf8',
)
const settingsView = readFileSync(
  new URL('../../views/SettingsView.tsx', import.meta.url),
  'utf8',
)
const inviteRouter = readFileSync(
  new URL('../../app/AppRouter.tsx', import.meta.url),
  'utf8',
)

function installStorageAndHistory() {
  mem.clear()
  historyState = null
  const store = {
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
  const historyLike = {
    get state() {
      return historyState
    },
    replaceState(next: unknown) {
      historyState = next
    },
    pushState(next: unknown) {
      historyState = next
    },
    length: 1,
    back() {},
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'history', {
    value: historyLike,
    configurable: true,
  })
  Object.defineProperty(globalThis, 'window', {
    value: Object.assign(new EventTarget(), {
      location: { href: 'http://localhost/', search: '' },
      history: historyLike,
    }),
    configurable: true,
  })
}

describe('loginReturn', () => {
  beforeEach(() => {
    resetLoginReturn()
    installStorageAndHistory()
  })

  afterEach(() => {
    resetLoginReturn()
    mem.clear()
  })

  it('defaults to settings root when nothing was remembered', () => {
    assert.deepEqual(takeLoginReturn(), { view: 'settings' })
  })

  it('remembers a restorable previous view and consumes it once', () => {
    rememberLoginReturn({ view: 'library' })
    assert.deepEqual(takeLoginReturn(), { view: 'library' })
    assert.deepEqual(takeLoginReturn(), { view: 'settings' })
  })

  it('folds studio into the desktop, same as last-session restore', () => {
    rememberLoginReturn({ view: 'studio', appId: 'draft-1' })
    assert.deepEqual(takeLoginReturn(), { view: 'scene' })
  })

  it('keeps a running app as the return target', () => {
    rememberLoginReturn({
      view: 'run',
      appId: 'desk',
      presentation: 'workbench',
    })
    assert.deepEqual(takeLoginReturn(), {
      view: 'run',
      appId: 'desk',
      presentation: 'workbench',
    })
  })

  it('rewrites history off the account page before reload', () => {
    replacePocketView('settings', { settingsPage: 'online-account' })
    applyAfterLoginDestination({ view: 'settings' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'settings',
      settingsPage: 'root',
    })
    assert.deepEqual(readLastSession(), { view: 'settings' })
    assert.notEqual(readPocketHistoryState()?.settingsPage, 'online-account')
    assert.ok(mem.has(LAST_SESSION_KEY))
  })

  it('restores a library return onto history', () => {
    replacePocketView('settings', { settingsPage: 'online-account' })
    applyAfterLoginDestination({ view: 'library' })
    assert.deepEqual(readPocketHistoryState(), {
      pocket: true,
      view: 'library',
    })
    assert.deepEqual(readLastSession(), { view: 'library' })
  })

  it('each successful login restores its destination before committing session navigation', () => {
    const handlers = [
      'finishLanLogin',
      'runAuth',
      'runPhoneAuth',
      'finishSignedIn',
      'runFusionLogin',
      'finishEmailAuthSession',
    ]
    for (const handler of handlers) {
      const start = accountPage.indexOf('  const ' + handler + ' = async ')
      assert.notEqual(start, -1, handler)
      const end = accountPage.indexOf('\n  }\n', start)
      assert.ok(end > start, handler)
      assert.match(
        accountPage.slice(start, end),
        /applyAfterLoginDestination\(takeLoginReturn\(\)\)\s+(?:sessionNavigationStarted = |return )commitSessionNavigationAfterLogin\(\)/,
        handler,
      )
    }
    assert.doesNotMatch(accountPage, /location\.reload\(/)
  })

  it('opening account from another view remembers that view', () => {
    assert.match(
      nav,
      /settingsPage === 'online-account'[\s\S]*rememberLoginReturn/,
    )
    assert.match(
      settingsView,
      /target === 'online-account'[\s\S]*rememberLoginReturn\(\{\s*view:\s*'settings'\s*\}\)/,
    )
  })

  it('first-run invite lands on the desktop; later invite does not force it', () => {
    assert.match(
      inviteRouter,
      /if \(inviteFirstRun\) \{\s*applyAfterLoginDestination\(\{\s*view:\s*'scene'\s*\}\)/,
    )
    assert.match(
      inviteRouter,
      /applyAfterLoginDestination\(\{\s*view:\s*'scene'\s*\}\)[\s\S]*promoteE2eLoginToSessionReload/,
    )
  })
})
