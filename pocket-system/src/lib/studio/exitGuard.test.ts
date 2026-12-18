import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __resetStudioExitGuardForTests,
  guardHostExitWithLiveStudio,
  hasLiveStudioCreation,
  installStudioExitBeforeUnloadGuard,
} from './exitGuard.ts'
import {
  publishStudioSession,
  resetStudioSessionForTests,
  type StudioLiveSnapshot,
} from './session.ts'

function makeSnapshot(
  appId: string,
  overrides: Partial<StudioLiveSnapshot> = {},
): StudioLiveSnapshot {
  return {
    appId,
    appName: '测试应用',
    busy: false,
    awaitingUser: false,
    pendingContinue: false,
    hudPhase: null,
    softProgress: 0,
    speech: null,
    speechAsk: null,
    bubbleOpen: false,
    speechMuted: false,
    ...overrides,
  }
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => queueMicrotask(resolve))
}

afterEach(() => {
  resetStudioSessionForTests()
  __resetStudioExitGuardForTests()
})

describe('studio exitGuard', () => {
  it('attaches beforeunload only while a studio creation session is live', async () => {
    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>()
    const fakeWindow = {
      addEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        let set = listeners.get(type)
        if (!set) {
          set = new Set()
          listeners.set(type, set)
        }
        set.add(fn)
      },
      removeEventListener(type: string, fn: EventListenerOrEventListenerObject) {
        listeners.get(type)?.delete(fn)
      },
    }

    const uninstall = installStudioExitBeforeUnloadGuard(
      fakeWindow as unknown as Window,
    )
    assert.equal(hasLiveStudioCreation(), false)
    assert.equal(listeners.get('beforeunload')?.size ?? 0, 0)

    publishStudioSession('app-1', makeSnapshot('app-1', { busy: true }))
    await flushMicrotasks()
    assert.equal(hasLiveStudioCreation(), true)
    assert.equal(listeners.get('beforeunload')?.size, 1)

    let prevented = false
    const fakeEvent = {
      preventDefault() {
        prevented = true
      },
      returnValue: undefined as unknown,
    }
    for (const fn of listeners.get('beforeunload') ?? []) {
      if (typeof fn === 'function') fn(fakeEvent as unknown as Event)
    }
    assert.equal(prevented, true)
    assert.equal(fakeEvent.returnValue, '')

    publishStudioSession('app-1', makeSnapshot('app-1', { busy: false }))
    await flushMicrotasks()
    assert.equal(hasLiveStudioCreation(), false)
    assert.equal(listeners.get('beforeunload')?.size, 0)

    publishStudioSession('app-2', makeSnapshot('app-2', { awaitingUser: true }))
    await flushMicrotasks()
    assert.equal(listeners.get('beforeunload')?.size, 1)

    uninstall()
    assert.equal(listeners.get('beforeunload')?.size, 0)
  })

  it('does not intercept host exit when no creation is live', () => {
    let proceeded = false
    let asked = false
    const intercepted = guardHostExitWithLiveStudio(
      () => {
        proceeded = true
      },
      async () => {
        asked = true
        return true
      },
    )
    assert.equal(intercepted, false)
    assert.equal(proceeded, false)
    assert.equal(asked, false)
  })

  it('intercepts host exit when live and only proceeds on confirm', async () => {
    publishStudioSession('app-1', makeSnapshot('app-1', { pendingContinue: true }))
    let proceeded = 0
    let askCount = 0
    let resolveAsk: ((ok: boolean) => void) | null = null

    const ask = () => {
      askCount += 1
      return new Promise<boolean>((resolve) => {
        resolveAsk = resolve
      })
    }

    const first = guardHostExitWithLiveStudio(() => {
      proceeded += 1
    }, ask)
    const duplicate = guardHostExitWithLiveStudio(() => {
      proceeded += 1
    }, ask)

    assert.equal(first, true)
    assert.equal(duplicate, true)
    assert.equal(askCount, 1)
    assert.equal(proceeded, 0)

    resolveAsk!(false)
    await flushMicrotasks()
    assert.equal(proceeded, 0)

    const again = guardHostExitWithLiveStudio(() => {
      proceeded += 1
    }, ask)
    assert.equal(again, true)
    assert.equal(askCount, 2)

    resolveAsk!(true)
    await flushMicrotasks()
    assert.equal(proceeded, 1)
  })
})
