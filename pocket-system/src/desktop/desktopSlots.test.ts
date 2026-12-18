import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DESKTOP_MAX_SLOTS,
  DESKTOP_PHONE_ASPECT,
  DESKTOP_PHONE_H,
  DESKTOP_PHONE_W,
  autoLayoutDesktopFrames,
  clampDesktopFrame,
  closeDesktopSlot,
  createHomeSlot,
  desktopFocusViewKey,
  desktopLayoutMode,
  isDesktopFrameZoomed,
  isDesktopHomePhoneShellEnabled,
  isDesktopShellView,
  maxFitDesktopPhoneFrame,
  moveDesktopSlotFrame,
  navigateFocusedSlot,
  openRunInSlots,
  openViewInSlots,
  pickDesktopPhoneLayout,
  reconcileDesktopFrames,
  resolveDockPlacement,
  scaleDesktopFramesOnResize,
  toggleZoomDesktopFrame,
  touchSlotFocus,
  type DesktopSlot,
} from './desktopSlots.ts'

function runSlots(n: number): DesktopSlot[] {
  const out: DesktopSlot[] = []
  for (let i = 0; i < n; i++) {
    out.push({
      id: `s${i}`,
      view: { kind: 'run', appId: `a${i}` },
      pinned: false,
      lastFocusedAt: i,
    })
  }
  return out
}

describe('desktopSlots', () => {
  it('openRunInSlots fills until max then replaces LRU; focuses existing app', () => {
    let slots: ReturnType<typeof openRunInSlots>['slots'] = []
    for (let i = 0; i < DESKTOP_MAX_SLOTS; i++) {
      const r = openRunInSlots(slots, `a${i}`, 10 + i)
      slots = r.slots
    }
    assert.equal(slots.length, DESKTOP_MAX_SLOTS)
    assert.ok(slots.every((s) => s.view.kind === 'run'))
    const beforeIds = slots.map((s) => s.id)
    const again = openRunInSlots(slots, 'a0', 200)
    assert.equal(again.focusId, beforeIds[0])
    assert.equal(again.slots.length, DESKTOP_MAX_SLOTS)
    const overflow = openRunInSlots(slots, 'fresh', 300)
    assert.equal(overflow.slots.length, DESKTOP_MAX_SLOTS)
    assert.ok(
      overflow.slots.some(
        (s) => s.view.kind === 'run' && s.view.appId === 'fresh',
      ),
    )
  })

  it('DSH desktop embed flag is off without window query', () => {
    assert.equal(isDesktopHomePhoneShellEnabled(), false)
  })

  it('shell views are not run; openViewInSlots still supports legacy home pin', () => {
    assert.equal(isDesktopShellView({ kind: 'home' }), true)
    assert.equal(isDesktopShellView({ kind: 'run', appId: 'x' }), false)
    let slots = [createHomeSlot(1)]
    for (let i = 0; i < DESKTOP_MAX_SLOTS - 1; i++) {
      const r = openViewInSlots(slots, { kind: 'run', appId: `a${i}` }, 10 + i)
      slots = r.slots
    }
    const beforeHomeId = slots.find((s) => s.view.kind === 'home')?.id
    const r = openViewInSlots(slots, { kind: 'run', appId: 'extra' }, 100)
    assert.ok(r.slots.some((s) => s.view.kind === 'home' && s.pinned))
    assert.equal(r.slots.find((s) => s.view.kind === 'home')?.id, beforeHomeId)
  })

  it('resolveDockPlacement auto uses side on wide windows', () => {
    assert.equal(resolveDockPlacement('auto', 1600, 900), 'left')
    assert.equal(resolveDockPlacement('auto', 900, 900), 'bottom')
    assert.equal(resolveDockPlacement('right', 1600, 900), 'right')
  })

  it('desktopFocusViewKey is stable for home and distinct per run app', () => {
    assert.equal(desktopFocusViewKey({ kind: 'home' }), 'home')
    assert.equal(desktopFocusViewKey({ kind: 'run', appId: 'a' }), 'run:a')
    assert.notEqual(
      desktopFocusViewKey({ kind: 'run', appId: 'a' }),
      desktopFocusViewKey({ kind: 'run', appId: 'b' }),
    )
  })

  it('navigateFocusedSlot updates only the focused cell', () => {
    const home = createHomeSlot(1)
    const other = {
      id: 's2',
      view: { kind: 'run' as const, appId: 'x' },
      pinned: false,
      lastFocusedAt: 2,
    }
    const next = navigateFocusedSlot(
      [home, other],
      other.id,
      { kind: 'run', appId: 'y' },
      9,
    )
    assert.equal(next[0]!.view.kind, 'home')
    assert.equal(next[1]!.view.kind, 'run')
    if (next[1]!.view.kind === 'run') {
      assert.equal(next[1]!.view.appId, 'y')
    }
    assert.equal(touchSlotFocus(next, home.id, 11)[0]!.lastFocusedAt, 11)
  })
})

describe('desktop phone layout', () => {
  it('phone constants match ordinary handset ratio', () => {
    assert.equal(DESKTOP_PHONE_W, 390)
    assert.equal(DESKTOP_PHONE_H, 844)
    assert.ok(Math.abs(DESKTOP_PHONE_ASPECT - 390 / 844) < 1e-9)
  })

  it('pickDesktopPhoneLayout keeps 390:844 and prefers one cell for N=1', () => {
    const one = pickDesktopPhoneLayout(1, 1200, 800)
    assert.equal(one.cols, 1)
    assert.equal(one.rows, 1)
    assert.ok(one.phoneW > 0)
    assert.ok(Math.abs(one.phoneW / one.phoneH - DESKTOP_PHONE_ASPECT) < 1e-6)

    const wide = pickDesktopPhoneLayout(4, 1600, 700)
    assert.ok(wide.cols >= 2)
    assert.ok(Math.abs(wide.phoneW / wide.phoneH - DESKTOP_PHONE_ASPECT) < 1e-6)

    const tall = pickDesktopPhoneLayout(4, 500, 1200)
    assert.ok(tall.rows >= 2)
    assert.ok(Math.abs(tall.phoneW / tall.phoneH - DESKTOP_PHONE_ASPECT) < 1e-6)
  })

  it('autoLayoutDesktopFrames places N phones without empty 4x2 grid', () => {
    const laid = autoLayoutDesktopFrames(runSlots(3), 1400, 900)
    assert.equal(laid.length, 3)
    assert.ok(laid.every((s) => s.frame && !s.frame.manual))
    for (const s of laid) {
      const f = s.frame!
      assert.ok(Math.abs(f.w / f.h - DESKTOP_PHONE_ASPECT) < 1e-6)
      assert.ok(f.x >= 0)
      assert.ok(f.y >= 0)
      assert.ok(f.x + f.w <= 1400 + 0.5)
      assert.ok(f.y + f.h <= 900 + 0.5)
    }
  })

  it('clampDesktopFrame keeps phones inside the stage', () => {
    const clamped = clampDesktopFrame(
      { x: 2000, y: -50, w: 200, h: 200 / DESKTOP_PHONE_ASPECT, manual: true },
      800,
      600,
    )
    assert.ok(clamped.x + clamped.w <= 800)
    assert.ok(clamped.y >= 0)
    assert.ok(clamped.y + clamped.h <= 600)
  })

  it('reconcile keeps manual frames; new slots get auto seats', () => {
    let slots = autoLayoutDesktopFrames(runSlots(2), 1600, 1400)
    // Compact so (40,40) is not clamped by a near-full-height phone.
    slots = slots.map((s, i) =>
      i === 0 && s.frame
        ? {
            ...s,
            frame: { ...s.frame, w: 180, h: 180 / DESKTOP_PHONE_ASPECT },
          }
        : s,
    )
    const beforeH = slots[0]!.frame!.h
    slots = moveDesktopSlotFrame(slots, 's0', 40, 40, 1600, 1400)
    assert.equal(slots[0]!.frame!.manual, true)
    assert.ok(Math.abs(slots[0]!.frame!.y - 40) < 1)
    assert.equal(desktopLayoutMode(slots), 'mixed')

    const withNew: DesktopSlot[] = [
      ...slots,
      {
        id: 's2',
        view: { kind: 'run', appId: 'a2' },
        pinned: false,
        lastFocusedAt: 9,
      },
    ]
    const next = reconcileDesktopFrames(withNew, 1600, 1400)
    assert.equal(next[0]!.frame!.manual, true)
    assert.ok(Math.abs(next[0]!.frame!.x - 40) < 1)
    assert.ok(Math.abs(next[0]!.frame!.y - 40) < 1)
    assert.ok(Math.abs(next[0]!.frame!.h - beforeH) < 1)
    assert.ok(next[2]!.frame)
    assert.equal(next[2]!.frame!.manual, false)
  })

  it('scaleDesktopFramesOnResize re-packs when all auto', () => {
    const small = autoLayoutDesktopFrames(runSlots(2), 800, 600)
    const w0 = small[0]!.frame!.w
    const big = scaleDesktopFramesOnResize(small, 800, 600, 1600, 900)
    assert.ok(big[0]!.frame!.w > w0)
    assert.equal(big[0]!.frame!.manual, false)
  })

  it('scaleDesktopFramesOnResize preserves manual after resize', () => {
    let slots = autoLayoutDesktopFrames(runSlots(4), 1600, 1400)
    // Shrink first so move to (10,20) fits without clamp.
    slots = slots.map((s, i) =>
      i === 0 && s.frame
        ? {
            ...s,
            frame: { ...s.frame, w: 120, h: 120 / DESKTOP_PHONE_ASPECT },
          }
        : s,
    )
    slots = moveDesktopSlotFrame(slots, 's0', 10, 20, 1600, 1400)
    assert.ok(Math.abs(slots[0]!.frame!.y - 20) < 1)
    const next = scaleDesktopFramesOnResize(slots, 1600, 1400, 3200, 2800)
    assert.equal(next[0]!.frame!.manual, true)
    assert.ok(next[0]!.frame!.x > 10)
    assert.ok(next[0]!.frame!.y > 20)
  })

  it('closeDesktopSlot removes the phone and focuses the latest remaining', () => {
    const laid = autoLayoutDesktopFrames(runSlots(3), 1200, 900)
    const closed = closeDesktopSlot(laid, 's1', 1200, 900)
    assert.equal(closed.slots.length, 2)
    assert.equal(
      closed.slots.some((s) => s.id === 's1'),
      false,
    )
    assert.equal(closed.focusId, 's2')
    const empty = closeDesktopSlot(closed.slots, closed.focusId, 1200, 900)
    const last = empty.slots[0]!
    const gone = closeDesktopSlot(empty.slots, last.id, 1200, 900)
    assert.equal(gone.slots.length, 0)
    assert.equal(gone.focusId, '')
  })

  it('toggleZoomDesktopFrame fills the stage then restores a mid size', () => {
    const mid = {
      x: 40,
      y: 40,
      w: 200,
      h: 200 / DESKTOP_PHONE_ASPECT,
      manual: true as const,
    }
    const zoomed = toggleZoomDesktopFrame(mid, 1000, 800)
    assert.equal(isDesktopFrameZoomed(zoomed, 1000, 800), true)
    const max = maxFitDesktopPhoneFrame(1000, 800)
    assert.ok(Math.abs(zoomed.w - max.w) < 1)
    const back = toggleZoomDesktopFrame(zoomed, 1000, 800)
    assert.equal(isDesktopFrameZoomed(back, 1000, 800), false)
    assert.ok(back.w < zoomed.w)
  })
})
