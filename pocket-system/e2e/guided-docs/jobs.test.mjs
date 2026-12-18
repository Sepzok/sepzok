import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  E2E_FAST_JOB_CAP,
  parseJobsSpec,
  resolveE2eJobs,
  runFlowPool,
} = require('./jobs.js')

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('e2e jobs', () => {
  it('caps the default fast pool and still uses the cpu', () => {
    assert.equal(E2E_FAST_JOB_CAP, 4)
    assert.equal(
      resolveE2eJobs({ mode: 'fast', count: 40, cpu: 16 }),
      4,
    )
    assert.equal(resolveE2eJobs({ mode: 'fast', count: 40, cpu: 6 }), 3)
    assert.equal(resolveE2eJobs({ mode: 'fast', count: 2, cpu: 16 }), 2)
    assert.equal(resolveE2eJobs({ mode: 'fast', count: 0, cpu: 16 }), 0)
  })

  it('honors an explicit count above the default cap', () => {
    assert.equal(
      resolveE2eJobs({ mode: 'fast', count: 20, jobs: '8', cpu: 4 }),
      8,
    )
    assert.equal(
      resolveE2eJobs({ mode: 'fast', count: 3, jobs: '8' }),
      3,
    )
  })

  it('treats an empty spec as unset and rejects junk', () => {
    assert.equal(parseJobsSpec(''), null)
    assert.equal(parseJobsSpec(undefined), null)
    assert.equal(
      resolveE2eJobs({ mode: 'fast', count: 10, jobs: '', cpu: 8 }),
      4,
    )
    assert.throws(() => parseJobsSpec('0'), /positive integer/)
    assert.throws(() => parseJobsSpec('2.5'), /positive integer/)
    assert.throws(() => parseJobsSpec('02'), /positive integer/)
    assert.throws(
      () => resolveE2eJobs({ mode: 'fast', count: 4, jobs: 'nope' }),
      /positive integer/,
    )
  })

  it('refuses parallel slow mode instead of dropping the job count', () => {
    assert.equal(resolveE2eJobs({ mode: 'slow', count: 12 }), 1)
    assert.equal(resolveE2eJobs({ mode: 'slow', count: 12, jobs: '1' }), 1)
    assert.throws(
      () => resolveE2eJobs({ mode: 'slow', count: 12, jobs: '4' }),
      /one flow at a time/,
    )
  })

  it('fills free slots with other flows', async () => {
    const slots = ['a', 'b', 'c', 'd'].map((flowId) => ({
      flowId,
      locale: 'zh-CN',
    }))
    let started = 0
    /** @type {(value?: unknown) => void} */
    let open
    const gate = new Promise((resolve) => {
      open = resolve
    })
    const pending = runFlowPool(slots, 4, async () => {
      started += 1
      if (started === 4) open()
      await gate
      return { status: 'pass' }
    })
    await gate
    assert.equal(started, 4)
    const results = await pending
    assert.equal(results.length, 4)
    assert.ok(results.every((row) => row.status === 'pass'))
  })

  it('does not run two locales of the same flow together', async () => {
    const slots = [
      { flowId: 'create-expense', locale: 'zh-CN' },
      { flowId: 'create-expense', locale: 'en' },
      { flowId: 'guest-home', locale: 'zh-CN' },
      { flowId: 'guest-home', locale: 'en' },
    ]
    let current = 0
    let maxSame = 0
    let maxTotal = 0
    /** @type {Map<string, number>} */
    const byId = new Map()
    await runFlowPool(slots, 4, async (slot) => {
      const n = (byId.get(slot.flowId) || 0) + 1
      byId.set(slot.flowId, n)
      current += 1
      maxSame = Math.max(maxSame, n)
      maxTotal = Math.max(maxTotal, current)
      await delay(40)
      byId.set(slot.flowId, n - 1)
      current -= 1
      return { status: 'pass' }
    })
    assert.equal(maxSame, 1)
    assert.equal(maxTotal, 2)
  })

  it('stops starting work when asked and rejects a zero-width pool', async () => {
    const slots = [
      { flowId: 'a', locale: 'zh-CN' },
      { flowId: 'b', locale: 'zh-CN' },
    ]
    let started = 0
    const results = await runFlowPool(
      slots,
      2,
      async () => {
        started += 1
        await delay(30)
        return { status: 'pass' }
      },
      () => true,
    )
    assert.equal(started, 0)
    assert.equal(results.length, 2)
    assert.equal(results[0], undefined)
    assert.equal(results[1], undefined)
    await assert.rejects(
      () => runFlowPool([{ flowId: 'a', locale: 'zh-CN' }], 0, async () => {}),
      /positive integer/,
    )
  })
})
