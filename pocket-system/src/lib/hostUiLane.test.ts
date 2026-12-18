import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { readInUseHomeViewSource } from '../views/home/readInUseHomeViewSource.mjs'
import { __resetHostMainThreadForTests } from './diagnostics/hostMainThread.ts'
import {
  HOST_UI_COOLDOWN_MS,
  afterHostPaint,
  afterHostPaintIdle,
  armHostFirstPaintHold,
  isHostFirstPaintPending,
  releaseHostFirstPaintHold,
  beginHostUi,
  beginHostUiPointer,
  endHostUi,
  endHostUiPointer,
  isHostUiHot,
  pulseHostUi,
  resetHostUiLane,
  runWhenHostIdle,
  whenHostIdle,
} from './hostUiLane.ts'

beforeEach(() => {
  resetHostUiLane()
  __resetHostMainThreadForTests()
})

afterEach(() => {
  resetHostUiLane()
  __resetHostMainThreadForTests()
})

describe('hostUiLane', () => {
  it('is cold until begin, hot until end plus cooldown', () => {
    assert.equal(isHostUiHot(), false)
    beginHostUi('settings_open')
    assert.equal(isHostUiHot(), true)
    endHostUi('settings_open')
    assert.equal(isHostUiHot(), true)
  })

  it('nested begin/end only cools after the last end', () => {
    beginHostUi('pager')
    beginHostUi('pointer')
    endHostUi('pointer')
    assert.equal(isHostUiHot(), true)
    endHostUi('pager')
    assert.equal(isHostUiHot(), true)
  })

  it('pulse leaves the cooldown window hot', () => {
    pulseHostUi('navigate')
    assert.equal(isHostUiHot(), true)
  })

  it('pointer begin is idempotent', () => {
    beginHostUiPointer()
    beginHostUiPointer()
    endHostUiPointer()
    endHostUiPointer()
    assert.equal(isHostUiHot(), true)
  })

  it('locks cooldown at 1200ms for slow swipe gaps', () => {
    assert.equal(HOST_UI_COOLDOWN_MS, 1200)
  })

  it('does not run idle work while hot, then flushes after cooldown', async () => {
    const ran: string[] = []
    beginHostUi('tap')
    runWhenHostIdle(() => {
      ran.push('idle')
    })
    assert.deepEqual(ran, [])
    endHostUi('tap')
    await new Promise((resolve) => setTimeout(resolve, 500))
    assert.deepEqual(ran, [])
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS - 500 + 40))
    assert.deepEqual(ran, ['idle'])
  })

  it('runs only one idle waiter per flush tick', () => {
    const pending: Array<() => void> = []
    const prevRic = (
      globalThis as { requestIdleCallback?: typeof requestIdleCallback }
    ).requestIdleCallback
    ;(globalThis as { requestIdleCallback: typeof requestIdleCallback }).requestIdleCallback =
      ((cb: IdleRequestCallback) => {
        pending.push(() => cb({ didTimeout: false, timeRemaining: () => 16 }))
        return 1
      }) as typeof requestIdleCallback
    try {
      resetHostUiLane()
      const ran: string[] = []
      runWhenHostIdle(() => {
        ran.push('a')
      }, 'a')
      runWhenHostIdle(() => {
        ran.push('b')
      }, 'b')
      assert.equal(pending.length, 1)
      pending.shift()!()
      assert.deepEqual(ran, ['a'])
      assert.equal(pending.length, 1)
      pending.shift()!()
      assert.deepEqual(ran, ['a', 'b'])
    } finally {
      if (prevRic) {
        ;(globalThis as { requestIdleCallback: typeof requestIdleCallback }).requestIdleCallback =
          prevRic
      } else {
        delete (globalThis as { requestIdleCallback?: typeof requestIdleCallback })
          .requestIdleCallback
      }
      resetHostUiLane()
    }
  })

  it('afterHostPaint runs on the next turn', async () => {
    let painted = false
    afterHostPaint(() => {
      painted = true
    })
    assert.equal(painted, false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(painted, true)
  })

  it('reports first-paint pending while the hold is armed', () => {
    assert.equal(isHostFirstPaintPending(), false)
    armHostFirstPaintHold()
    assert.equal(isHostFirstPaintPending(), true)
  })

  it('holds until chrome releases, then two paints, before idle work', async () => {
    armHostFirstPaintHold()
    armHostFirstPaintHold()
    const ran: string[] = []
    runWhenHostIdle(() => {
      ran.push('idle')
    })
    assert.equal(isHostUiHot(), true)
    assert.equal(isHostFirstPaintPending(), true)
    assert.deepEqual(ran, [])
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.deepEqual(ran, [])
    releaseHostFirstPaintHold()
    releaseHostFirstPaintHold()
    assert.equal(isHostFirstPaintPending(), false)
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.deepEqual(ran, [])
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['idle'])
    assert.equal(isHostUiHot(), false)
  })

  it('whenHostIdle waits out a hold', async () => {
    beginHostUi('boot')
    let done = false
    const pending = whenHostIdle().then(() => {
      done = true
    })
    assert.equal(done, false)
    endHostUi('boot')
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    await pending
    assert.equal(done, true)
  })

  it('afterHostPaintIdle does not run while the first-paint hold is on', async () => {
    armHostFirstPaintHold()
    const ran: string[] = []
    afterHostPaintIdle(() => {
      ran.push('scan')
    })
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.deepEqual(ran, [])
    releaseHostFirstPaintHold()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.deepEqual(ran, [])
    await new Promise((resolve) => setTimeout(resolve, HOST_UI_COOLDOWN_MS + 40))
    assert.deepEqual(ran, ['scan'])
  })

  it('App arms the first-paint hold', () => {
    const app = readAppSource()
    const kernel = readFileSync(new URL('./capability/kernel.ts', import.meta.url), 'utf8')
    const main = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8')
    const speech = readFileSync(
      new URL('../../plugins/speech-capture/web/useHostSpeech.ts', import.meta.url),
      'utf8',
    )
    assert.match(app, /armHostFirstPaintHold\(\)/)
    assert.match(app, /markHostDockChromeReady/)
    assert.match(app, /whenDockInteractive/)
    const invite = readFileSync(
      new URL('../app/useFirstRunInvitation.ts', import.meta.url),
      'utf8',
    )
    assert.match(invite, /inviteLaneReady/)
    assert.match(invite, /whenBootIdleReady\('invite_lane'\)/)
    assert.match(app, /whenBootIdle\(\(\) => \{[\s\S]*startHostPluginRuntime/)
    assert.doesNotMatch(app, /whenDockInteractive\(\(\) => \{[\s\S]*startHostPluginRuntime/)
    assert.match(kernel, /ensureHostPluginFetch/)
    assert.match(kernel, /measureHostLoadAsync\('plugin_fetch'/)
    assert.match(main, /registerSW\(\{ immediate: false \}\)/)
    assert.match(speech, /ensureSpeechCatalog/)
    assert.doesNotMatch(speech, /whenBootIdle\(run, 'speech_host'\)/)
    const hook = readFileSync(
      new URL('../hooks/useAfterHostPaint.ts', import.meta.url),
      'utf8',
    )
    const home = readInUseHomeViewSource()
    const swipe = readFileSync(
      new URL('../app/HostSwipePage.tsx', import.meta.url),
      'utf8',
    )
    assert.match(hook, /isHostFirstPaintPending/)
    assert.match(home, /useAfterHostPaint\('home'\)/)
    assert.doesNotMatch(swipe, /if \(!hostChromeReady\) return/)
    assert.doesNotMatch(swipe, /HomeHostSkeleton/)
  })
})

describe('hostUiLane idle queue', () => {
  it('keeps draining after a waiter throws', async () => {
    const ran: string[] = []
    const prev = process.listeners('uncaughtException')
    process.removeAllListeners('uncaughtException')
    const errs: unknown[] = []
    process.on('uncaughtException', (e) => errs.push(e))
    try {
      runWhenHostIdle(() => {
        throw new Error('boom')
      }, 'bad')
      runWhenHostIdle(() => ran.push('second'), 'good')
      await new Promise((r) => setTimeout(r, 50))
    } finally {
      process.removeAllListeners('uncaughtException')
      for (const l of prev) process.on('uncaughtException', l)
    }
    assert.deepEqual(ran, ['second'])
    assert.equal(errs.length, 1)
  })
})
