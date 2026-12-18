import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseTestBalance, productionStore, appleStoreBuild, watchTestBalance, type BalanceView } from './testFlightBalance.ts'
import { formatPointCount } from '../formatPointCount.ts'

const starter = {
  environment: 'Sandbox', plan: 'starter', planExpiresAt: Date.now() + 60000, quotaRemaining: 20000000,
}
const free = { ...starter, plan: 'free', planExpiresAt: null, quotaRemaining: 5000000 }

describe('TestFlight balance projection', () => {
  it('stays off outside the international Apple channels and formats internal units once', () => {
    assert.equal(appleStoreBuild, false)
    assert.equal(formatPointCount(parseTestBalance(starter).quotaRemaining), (20000).toLocaleString())
    assert.equal(formatPointCount(parseTestBalance(free).quotaRemaining), (5000).toLocaleString())
    for (const invalid of [
      null, { ...starter, environment: 'Production' }, { ...starter, plan: 'unknown' },
      { ...starter, quotaRemaining: -1 }, { ...starter, quotaRemaining: NaN },
      { ...starter, planExpiresAt: null }, { ...starter, planExpiresAt: 'tomorrow' },
    ]) assert.throws(() => parseTestBalance(invalid))
  })

  it('uses the official view only on explicit non-tester denial and allows retry', async () => {
    const views: BalanceView[] = []
    const errors = [{ status: 403, code: 'sandbox_not_authorized' }, { status: 403, code: 'region_unavailable' },
      { status: 503 }, { status: 401 }, new Error('offline')]
    const w = watchTestBalance(async () => {
      if (errors.length) throw errors.shift()
      return free
    }, v => views.push(v))
    for (let n = 0; n < 6; n++) await w.refresh()
    assert.deepEqual(views.map(v => v.kind), ['official', 'error', 'error', 'error', 'error', 'sandbox'])
    w.stop()
  })

  it('drops a stale response after a grant and never publishes after account change', async () => {
    const views: BalanceView[] = []
    const pending: Array<(data: unknown) => void> = []
    const w = watchTestBalance(() => new Promise(resolve => pending.push(resolve)), v => views.push(v))
    const first = w.refresh()
    const granted = w.refresh()
    pending[1](starter)
    await granted
    pending[0](free)
    await first
    const late = w.refresh()
    w.stop()
    pending[2](starter)
    await late
    assert.deepEqual(views, [{ kind: 'sandbox', balance: starter }])
  })

  it('refreshes after expiration, preserving pack credits and clearing the paid label', async ctx => {
    ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
    const views: BalanceView[] = []
    let reads = 0
    const w = watchTestBalance(async () => ++reads === 1 ? { ...starter, planExpiresAt: 2000 } : free,
      v => views.push(v))
    await w.refresh()
    ctx.mock.timers.tick(1300)
    await Promise.resolve()
    assert.equal(reads, 2)
    assert.deepEqual(views.at(-1), { kind: 'sandbox', balance: free })
    w.stop()
  })

  it('times out once and ignores a late result', async ctx => {
    ctx.mock.timers.enable({ apis: ['setTimeout'] })
    const views: BalanceView[] = []
    let finish!: (v: unknown) => void
    const w = watchTestBalance(() => new Promise(resolve => { finish = resolve }), v => views.push(v))
    const pending = w.refresh()
    ctx.mock.timers.tick(12001)
    finish(free)
    await pending
    assert.deepEqual(views, [{ kind: 'error' }])
    w.stop()
  })
})

it('accepts a verified production indicator without treating an API object as production', async () => {
  const views: BalanceView[] = []
  const watcher = watchTestBalance(async () => productionStore, value => views.push(value))
  await watcher.refresh()
  watcher.stop()
  assert.deepEqual(views, [{ kind: 'official' }])
})
