import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createReadMemo } from './readMemo.ts'

describe('createReadMemo', () => {
  it('loads once then reuses until TTL', async () => {
    let loads = 0
    const memo = createReadMemo<number>(60_000)
    const load = async () => {
      loads += 1
      return loads
    }
    assert.equal(await memo.getOrLoad(load), 1)
    assert.equal(await memo.getOrLoad(load), 1)
    assert.equal(loads, 1)
  })

  it('clear during inflight does not cache the stale result', async () => {
    let loads = 0
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const memo = createReadMemo<string>(60_000)
    const first = memo.getOrLoad(async () => {
      loads += 1
      await firstGate
      return 'stale'
    })
    memo.clear()
    const second = memo.getOrLoad(async () => {
      loads += 1
      return 'fresh'
    })
    releaseFirst()
    assert.equal(await first, 'stale')
    assert.equal(await second, 'fresh')
    assert.equal(await memo.getOrLoad(async () => 'later'), 'fresh')
    assert.equal(loads, 2)
  })

  it('coalesces concurrent loads', async () => {
    let loads = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const memo = createReadMemo<string>(60_000)
    const load = async () => {
      loads += 1
      await gate
      return 'ok'
    }
    const p1 = memo.getOrLoad(load)
    const p2 = memo.getOrLoad(load)
    release()
    assert.deepEqual(await Promise.all([p1, p2]), ['ok', 'ok'])
    assert.equal(loads, 1)
  })
})
