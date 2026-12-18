import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  __resetBackTraceForTests,
  captureBackTrace,
  currentBackSeq,
  installBackDump,
  nextBackSeq,
  rememberLastBack,
  type ZaogetBackWindow,
} from './backTrace.ts'
import {
  __resetOverlayBackForTests,
  pushOverlayBack,
} from './overlayBack.ts'

const originalWindow = (globalThis as { window?: unknown }).window
const originalHistory = (globalThis as { history?: unknown }).history

function mockWindow(partial: Partial<ZaogetBackWindow> = {}): ZaogetBackWindow {
  const w = {
    ...partial,
  } as ZaogetBackWindow
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: w,
  })
  return w
}

beforeEach(() => {
  __resetBackTraceForTests()
  __resetOverlayBackForTests()
  mockWindow()
  Object.defineProperty(globalThis, 'history', {
    configurable: true,
    value: {
      length: 3,
      state: { pocket: true, view: 'studio' },
    },
  })
})

afterEach(() => {
  __resetOverlayBackForTests()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: originalWindow,
  })
  Object.defineProperty(globalThis, 'history', {
    configurable: true,
    value: originalHistory,
  })
})

describe('backTrace', () => {
  it('snapshots hist, overlay labels, and handler flags', () => {
    const w = mockWindow({
      __sepzokHandleBack: () => true,
      __sepzokStudioBack: () => true,
      __sepzokStudioChatBack: () => false,
      __sepzokStudioChatOpen: true,
    })
    pushOverlayBack(() => true, 'modal')
    pushOverlayBack(() => true, 'studio-inspect')
    nextBackSeq()
    const snap = captureBackTrace()
    assert.equal(snap.seq, 1)
    assert.equal(snap.hist, 3)
    assert.equal(snap.histView, 'studio')
    assert.equal(snap.overlay, 2)
    assert.deepEqual(snap.overlays, ['modal', 'studio-inspect'])
    assert.equal(snap.canPeel, true)
    assert.equal(snap.handleBack, true)
    assert.equal(snap.studioBack, true)
    assert.equal(snap.studioChatBack, true)
    assert.equal(snap.settingsBack, false)
    assert.equal(snap.chatOpen, true)
    rememberLastBack({ via: 'studioLeave', ...snap })
    assert.equal(w.__sepzokLastBack?.via, 'studioLeave')
  })

  it('installs a CDP dump and increments seq only when asked', () => {
    assert.equal(currentBackSeq(), 0)
    const w = mockWindow()
    const uninstall = installBackDump()
    assert.equal(typeof w.__sepzokBackDump, 'function')
    Object.defineProperty(globalThis, 'history', {
      configurable: true,
      value: {
        length: 4,
        state: { pocket: true, view: 'studio-chat' },
      },
    })
    const dump = w.__sepzokBackDump?.()
    assert.equal(dump?.seq, 0)
    assert.equal(dump?.hist, 4)
    assert.equal(dump?.histView, 'studio-chat')
    assert.equal(nextBackSeq(), 1)
    assert.equal(captureBackTrace().seq, 1)
    uninstall()
    assert.equal(w.__sepzokBackDump, undefined)
  })
})
