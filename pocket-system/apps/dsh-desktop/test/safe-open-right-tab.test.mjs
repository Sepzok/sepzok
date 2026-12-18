import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  isNoSessionSurfaceError,
  openRightTabAfterBind,
  safeOpenRightTab,
} from '../src/client/safeOpenRightTab.ts'

describe('safeOpenRightTab', () => {
  it('returns ok when openTab succeeds on first try', async () => {
    const calls = []
    const result = await safeOpenRightTab(
      {
        openTab(kind, options) {
          calls.push({ kind, options })
        },
      },
      'sepzok-cloud-admin',
    )
    assert.deepEqual(result, { ok: true })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].kind, 'sepzok-cloud-admin')
  })

  it('retries no session surface then ok', async () => {
    let attempts = 0
    /** @type {Array<() => void>} */
    const queue = []
    const done = safeOpenRightTab(
      {
        openTab() {
          attempts += 1
          if (attempts < 2) {
            throw new Error('sidebarRight: no session surface is mounted')
          }
        },
        schedule(fn) {
          queue.push(fn)
        },
        now: () => 0,
        windowMs: 1000,
      },
      'sepzok-linked-admin',
    )
    while (queue.length) {
      const fn = queue.shift()
      fn()
    }
    const result = await done
    assert.deepEqual(result, { ok: true })
    assert.equal(attempts, 2)
  })

  it('stops retrying when the time window has elapsed', async () => {
    let attempts = 0
    let now = 0
    /** @type {Array<() => void>} */
    const queue = []
    const done = safeOpenRightTab(
      {
        openTab() {
          attempts += 1
          throw new Error('sidebarRight: no session surface is mounted')
        },
        schedule(fn) {
          queue.push(fn)
        },
        now: () => now,
        windowMs: 1000,
      },
      'sepzok-cloud-admin',
    )
    while (queue.length) {
      now += 400
      const fn = queue.shift()
      fn()
    }
    const result = await done
    assert.equal(result.ok, false)
    if (result.ok) throw new Error('expected failure')
    assert.match(result.error, /no session surface/)
    assert.ok(attempts >= 2)
    assert.ok(now >= 1000)
  })

  it('fails immediately on non-surface errors', async () => {
    let attempts = 0
    const result = await safeOpenRightTab(
      {
        openTab() {
          attempts += 1
          throw new Error('permission denied')
        },
        windowMs: 1000,
      },
      'sepzok-cloud-admin',
    )
    assert.equal(result.ok, false)
    if (result.ok) throw new Error('expected failure')
    assert.match(result.error, /permission denied/)
    assert.equal(attempts, 1)
  })
})

describe('isNoSessionSurfaceError', () => {
  it('matches host message', () => {
    assert.equal(
      isNoSessionSurfaceError(
        new Error('sidebarRight: no session surface is mounted'),
      ),
      true,
    )
    assert.equal(isNoSessionSurfaceError(new Error('other')), false)
  })
})

describe('openRightTabAfterBind', () => {
  it('opens only after bind resolves', async () => {
    const order = []
    const result = await openRightTabAfterBind(
      async () => {
        order.push('bind')
      },
      async () => {
        order.push('open')
        return { ok: true }
      },
    )
    assert.deepEqual(result, { ok: true })
    assert.deepEqual(order, ['bind', 'open'])
  })

  it('propagates bind failure before open', async () => {
    const order = []
    await assert.rejects(
      () =>
        openRightTabAfterBind(
          async () => {
            order.push('bind')
            throw new Error('bind failed')
          },
          async () => {
            order.push('open')
            return { ok: true }
          },
        ),
      /bind failed/,
    )
    assert.deepEqual(order, ['bind'])
  })
})
