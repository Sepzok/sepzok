import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DISPLAY_GUEST_OCCUPIED_IDLE_MS,
  DISPLAY_GUEST_OCCUPIED_POLL_MS,
  DISPLAY_GUEST_PENDING_IDLE_MS,
  DISPLAY_GUEST_POLL_MS,
  DISPLAY_GUEST_WAIT_IDLE_MS,
  displayGuestOccupiedStateKey,
  displayGuestPollPlan,
  displayGuestWaitShouldPause,
} from '../web/displayCast/displayGuestIdle.mjs'

describe('displayGuestWaitShouldPause', () => {
  it('pauses only after waiting long enough', () => {
    assert.equal(
      displayGuestWaitShouldPause('waiting', DISPLAY_GUEST_WAIT_IDLE_MS),
      true,
    )
    assert.equal(
      displayGuestWaitShouldPause('waiting', DISPLAY_GUEST_WAIT_IDLE_MS + 1),
      true,
    )
  })

  it('keeps polling while waiting is still short', () => {
    assert.equal(displayGuestWaitShouldPause('waiting', 0), false)
    assert.equal(
      displayGuestWaitShouldPause('waiting', DISPLAY_GUEST_WAIT_IDLE_MS - 1),
      false,
    )
  })

  it('waiting helper ignores pending and occupied', () => {
    assert.equal(
      displayGuestWaitShouldPause('pending', DISPLAY_GUEST_WAIT_IDLE_MS * 4),
      false,
    )
    assert.equal(
      displayGuestWaitShouldPause('occupied', DISPLAY_GUEST_WAIT_IDLE_MS * 4),
      false,
    )
  })
})

describe('displayGuestPollPlan', () => {
  it('pauses occupied polling while the page is hidden', () => {
    const plan = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: true,
      unchangedMs: 0,
    })
    assert.equal(plan.pause, true)
    assert.equal(plan.stop, false)
    assert.equal(plan.intervalMs, DISPLAY_GUEST_OCCUPIED_POLL_MS)
  })

  it('keeps a hidden occupied page paused even after 30 minutes', () => {
    const plan = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: true,
      unchangedMs: DISPLAY_GUEST_OCCUPIED_IDLE_MS,
    })
    assert.equal(plan.pause, true)
    assert.equal(plan.stop, false)
  })

  it('backs off to 5 seconds while occupied and visible', () => {
    const plan = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: false,
      unchangedMs: 0,
    })
    assert.equal(plan.pause, false)
    assert.equal(plan.stop, false)
    assert.equal(plan.intervalMs, 5_000)
    assert.equal(plan.intervalMs, DISPLAY_GUEST_OCCUPIED_POLL_MS)
  })

  it('does not stop a visible occupied page before 30 minutes', () => {
    const plan = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_OCCUPIED_IDLE_MS - 1,
    })
    assert.equal(plan.stop, false)
    assert.equal(plan.pause, false)
    assert.equal(plan.intervalMs, DISPLAY_GUEST_OCCUPIED_POLL_MS)
  })

  it('stops a visible occupied page after 30 minutes without a state change', () => {
    const at = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_OCCUPIED_IDLE_MS,
    })
    const after = displayGuestPollPlan({
      status: 'occupied',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_OCCUPIED_IDLE_MS + 1,
    })
    assert.equal(at.stop, true)
    assert.equal(at.pause, false)
    assert.equal(at.intervalMs, DISPLAY_GUEST_OCCUPIED_POLL_MS)
    assert.equal(after.stop, true)
  })

  it('does not pause pending or waiting when the page is hidden', () => {
    const pending = displayGuestPollPlan({
      status: 'pending',
      pageHidden: true,
      unchangedMs: 0,
    })
    const waiting = displayGuestPollPlan({
      status: 'waiting',
      pageHidden: true,
      unchangedMs: 0,
    })
    assert.equal(pending.pause, false)
    assert.equal(pending.stop, false)
    assert.equal(pending.intervalMs, DISPLAY_GUEST_POLL_MS)
    assert.equal(waiting.pause, false)
    assert.equal(waiting.stop, false)
  })

  it('stops pending after 2 minutes', () => {
    const under = displayGuestPollPlan({
      status: 'pending',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_PENDING_IDLE_MS - 1,
    })
    const at = displayGuestPollPlan({
      status: 'pending',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_PENDING_IDLE_MS,
    })
    assert.equal(under.stop, false)
    assert.equal(under.pause, false)
    assert.equal(under.intervalMs, DISPLAY_GUEST_POLL_MS)
    assert.equal(at.stop, true)
    assert.equal(at.pause, false)
    assert.equal(DISPLAY_GUEST_PENDING_IDLE_MS, 120_000)
  })

  it('stops waiting after 2 minutes', () => {
    const under = displayGuestPollPlan({
      status: 'waiting',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_WAIT_IDLE_MS - 1,
    })
    const at = displayGuestPollPlan({
      status: 'waiting',
      pageHidden: false,
      unchangedMs: DISPLAY_GUEST_WAIT_IDLE_MS,
    })
    assert.equal(under.stop, false)
    assert.equal(at.stop, true)
    assert.equal(at.pause, false)
    assert.equal(at.intervalMs, DISPLAY_GUEST_POLL_MS)
  })
})

describe('displayGuestOccupiedStateKey', () => {
  it('changes when the package ticket or received chunks change', () => {
    const base = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: false,
      packageProgress: { receivedChunks: 1, totalChunks: 4, ratio: 0.25 },
    })
    const chunks = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: false,
      packageProgress: { receivedChunks: 2, totalChunks: 4, ratio: 0.5 },
    })
    const ready = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: true,
      packageTicket: 'ticket-a',
    })
    const nextTicket = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: true,
      packageTicket: 'ticket-b',
    })
    assert.notEqual(base, chunks)
    assert.notEqual(base, ready)
    assert.notEqual(ready, nextTicket)
  })

  it('stays the same when only the ratio or app name changes', () => {
    const a = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: false,
      appName: '甲',
      packageProgress: { receivedChunks: 1, totalChunks: 4, ratio: 0.25 },
    })
    const b = displayGuestOccupiedStateKey({
      status: 'occupied',
      hasPackage: false,
      appName: '乙',
      packageProgress: { receivedChunks: 1, totalChunks: 4, ratio: 0.2500001 },
    })
    assert.equal(a, b)
  })
})
