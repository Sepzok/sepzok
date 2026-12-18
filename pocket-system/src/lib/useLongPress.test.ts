import { readLibraryCss } from '../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAGE_SWITCHER_AXIS_LOCK_PX } from './shellPager/gesture.ts'
import {
  LONG_PRESS_CANCEL_SLOP_PX,
  LONG_PRESS_STILLNESS_RESET_PX,
  LONG_PRESS_TOUCH_MOVE_GRACE_MS,
  isLongPressPointerInterrupted,
  markLongPressPointerInterrupted,
  resetLongPressInterruptedPointersForTests,
  shouldArmLongPress,
  shouldCancelLongPressByMove,
  shouldCancelLongPressOnLeave,
  shouldRevokeLongPressOnLeave,
  shouldFireLongPressNow,
  shouldOpenLongPressContextMenu,
} from './useLongPress.ts'

const stillTouch = {
  suppressMenu: false,
  cancelled: false,
  released: false,
  interrupted: false,
  maxTravelPx: 0,
  sawMove: false,
  pointerType: 'touch',
  graceUsed: false,
  touchContactActive: true,
} as const

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('long-press move cancel', () => {
  it('cancels at slop on both a straight slide and a diagonal', () => {
    assert.equal(shouldCancelLongPressByMove(LONG_PRESS_CANCEL_SLOP_PX, 0), true)
    assert.equal(
      shouldCancelLongPressByMove(0, LONG_PRESS_CANCEL_SLOP_PX),
      true,
    )
    assert.equal(shouldCancelLongPressByMove(2, 3), true)
    assert.equal(
      shouldCancelLongPressByMove(LONG_PRESS_CANCEL_SLOP_PX - 1, 0),
      false,
    )
    assert.equal(shouldCancelLongPressByMove(2, 2), false)
  })

  it('dies before the page-axis lock, so a short slide never waits 500ms', () => {
    assert.ok(LONG_PRESS_CANCEL_SLOP_PX < PAGE_SWITCHER_AXIS_LOCK_PX)
    assert.ok(LONG_PRESS_CANCEL_SLOP_PX <= 3)
    assert.ok(LONG_PRESS_STILLNESS_RESET_PX < LONG_PRESS_CANCEL_SLOP_PX)
    const css = readLibraryCss()
    assert.match(
      css,
      /\.apps-screen-pager\s*\{[^}]*touch-action:\s*pan-y/s,
    )
    const src = read('./useLongPress.ts')
    assert.match(src, /LONG_PRESS_STILLNESS_RESET_PX/)
    assert.match(src, /armTimer\(\)/)
  })

  it('a swipe-interrupted finger does not re-arm long-press', () => {
    resetLongPressInterruptedPointersForTests()
    assert.equal(shouldArmLongPress({ enabled: true, pointerId: 7 }), true)
    markLongPressPointerInterrupted(7)
    assert.equal(isLongPressPointerInterrupted(7), true)
    assert.equal(shouldArmLongPress({ enabled: true, pointerId: 7 }), false)
    assert.equal(shouldArmLongPress({ enabled: true, pointerId: 8 }), true)
    assert.equal(shouldArmLongPress({ enabled: false, pointerId: 8 }), false)
    resetLongPressInterruptedPointersForTests()
    assert.equal(shouldArmLongPress({ enabled: true, pointerId: 7 }), true)
    const src = read('./useLongPress.ts')
    // Capture/synthetic pointercancel must not un-bury while the finger is down.
    assert.doesNotMatch(src, /acceptCancel/)
    assert.match(src, /Clear ONLY on pointerup/)
  })

  it('waits for late touch moves before firing; travel / lost contact block', () => {
    assert.ok(LONG_PRESS_TOUCH_MOVE_GRACE_MS >= 200)
    assert.equal(shouldFireLongPressNow({ ...stillTouch }), 'wait-grace')
    assert.equal(
      shouldFireLongPressNow({ ...stillTouch, graceUsed: true }),
      'fire',
    )
    // touchend already cleared contact — stale timer must not open the menu.
    assert.equal(
      shouldFireLongPressNow({
        ...stillTouch,
        graceUsed: true,
        touchContactActive: false,
      }),
      'block',
    )
    assert.equal(
      shouldFireLongPressNow({
        ...stillTouch,
        maxTravelPx: LONG_PRESS_CANCEL_SLOP_PX,
        sawMove: true,
        graceUsed: true,
      }),
      'block',
    )
    // Under cancel-slop travel is still a swipe, not a hold.
    assert.equal(
      shouldFireLongPressNow({
        ...stillTouch,
        maxTravelPx: LONG_PRESS_STILLNESS_RESET_PX,
        sawMove: true,
        graceUsed: false,
      }),
      'block',
    )
    assert.equal(
      shouldFireLongPressNow({
        ...stillTouch,
        sawMove: true,
        maxTravelPx: 0,
      }),
      'fire',
    )
    const src = read('./useLongPress.ts')
    assert.match(src, /hasActiveTouchContact/)
    assert.match(src, /noteTouchPointerDownContact/)
    assert.match(src, /ensureTouchStreamWatch\(\)/)
    assert.match(src, /touchend/)
    assert.match(src, /activeTouchCount/)
  })

  it('touch contextmenu never opens the sheet; mouse still can', () => {
    assert.equal(
      shouldOpenLongPressContextMenu({
        enabled: true,
        suppressMenu: false,
        pointerType: 'mouse',
      }),
      true,
    )
    assert.equal(
      shouldOpenLongPressContextMenu({
        enabled: true,
        suppressMenu: false,
        pointerType: 'touch',
      }),
      false,
    )
    assert.equal(
      shouldOpenLongPressContextMenu({
        enabled: true,
        suppressMenu: false,
        pointerType: 'pen',
      }),
      false,
    )
    assert.equal(
      shouldOpenLongPressContextMenu({
        enabled: true,
        suppressMenu: true,
        pointerType: 'mouse',
      }),
      false,
    )
    assert.equal(
      shouldCancelLongPressOnLeave({ pointerType: 'touch', released: false }),
      true,
    )
    assert.equal(
      shouldCancelLongPressOnLeave({ pointerType: 'pen', released: false }),
      true,
    )
    assert.equal(
      shouldCancelLongPressOnLeave({ pointerType: 'touch', released: true }),
      false,
    )
    assert.equal(
      shouldCancelLongPressOnLeave({ pointerType: 'mouse', released: false }),
      false,
    )
    assert.equal(
      shouldRevokeLongPressOnLeave({ fired: false, maxTravelPx: 0 }),
      true,
    )
    assert.equal(
      shouldRevokeLongPressOnLeave({ fired: true, maxTravelPx: 0 }),
      false,
    )
    assert.equal(
      shouldRevokeLongPressOnLeave({
        fired: true,
        maxTravelPx: LONG_PRESS_CANCEL_SLOP_PX,
      }),
      true,
    )
    const src = read('./useLongPress.ts')
    assert.match(src, /shouldArmLongPress/)
    assert.match(src, /shouldOpenLongPressContextMenu/)
    assert.match(src, /markLongPressPointerInterrupted/)
    assert.match(src, /pointerType === 'touch' \|\| input\.pointerType === 'pen'/)
    assert.match(src, /suppressMenu\.current = true/)
    assert.match(src, /addEventListener\('pointermove'/)
    assert.match(src, /addEventListener\('touchmove'/)
    assert.match(src, /onPointerUp:[\s\S]*?shouldCancelLongPressByMove/)
    const consume = src.match(/consume: \(\) => \{[\s\S]*?return true\s*\}/)
    assert.ok(consume)
    assert.doesNotMatch(consume[0], /suppressMenu/)
    assert.match(src, /onPointerDown:[\s\S]*?suppressMenu\.current = false/)
    // Any cancel buries the finger — no trusted exception.
    assert.doesNotMatch(src, /isTrusted/)
  })

  it('hooks cancel pending and revoke an already-open menu', () => {
    const src = read('./useLongPress.ts')
    assert.match(src, /onPointerMove/)
    assert.match(src, /shouldCancelLongPressByMove/)
    assert.match(src, /cancelled\.current = true/)
    assert.match(src, /onRevoke/)
    assert.match(src, /if \(fired\.current\) revoke\.current\?\.\(\)/)
    assert.match(
      src,
      /if \(fired\.current && !cancelled\.current\) \{\s*cancelled\.current = true\s*revoke\.current\?\.\(\)/,
    )
    assert.match(src, /if \(!fired\.current && !cancelled\.current\) return false/)
    assert.match(src, /timer\.current = window\.setTimeout/)
  })

  it('does not treat pager-only cancel as the path', () => {
    const src = read('./useLongPress.ts')
    assert.doesNotMatch(src, /canPage/)
    assert.doesNotMatch(src, /shouldStartShellTabPager/)
    const cell = read('../components/LibraryAppsIconCell.tsx')
    const listRow = read('../views/library/AppListRow.tsx')
    const storeRow = read('../views/library/LibraryAppsShelf.tsx')
    const pager = read('../components/LibraryAppsScreenPager.tsx')
    assert.match(cell, /useAppIconPressGesture/)
    assert.match(cell, /onPointerMove=\{press\.onPointerMove\}/)
    assert.match(cell, /onRevoke: onLongPressCancel|longPressOptions:.*onRevoke: onLongPressCancel/)
    assert.match(listRow, /useAppIconPressGesture/)
    assert.match(listRow, /press\.onPointerDown\(event\)/)
    assert.match(listRow, /press\.onPointerMove\(event\)/)
    assert.match(storeRow, /useAppIconPressGesture/)
    assert.match(storeRow, /onPointerMove=\{press\.onPointerMove\}/)
    assert.match(pager, /markLongPressPointerInterrupted\(pointerId\)/)
    assert.match(pager, /cancelIconLongPress\(drag\.target, drag\.pointerId\)/)
  })
})
