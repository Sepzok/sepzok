import { it } from 'node:test'
import assert from 'node:assert/strict'
import { attachMeshBridge } from '../meshBridge.ts'
import { handleSessionBridgeRequest } from './sessionBridgeHost.ts'

it('coalesces requests, preserves read access after a refused upgrade and closes late opens', async () => {
  let opens = 0,
    closes = 0,
    denied = true
  const release = attachMeshBridge({
    bindMineDevicePick() {},
    bindMineSlotActiveBar() {},
    async openSessionDataBinding(options) {
      opens++
      if (options.allowWrite) throw Error('denied')
      return { ...options, spaceId: 'temp', spaceName: 'test', deviceName: 'test', kind: 'local' }
    },
    async closeSessionDataBinding() {
      closes++
    },
    async runSessionDataVerb() {
      return denied
        ? { ok: false, status: 403, body: { error: 'no access' } }
        : { ok: true, status: 200, body: { total: 1 } }
    },
  })
  try {
    const opts = {
      frameKey: {},
      appId: 'test',
      appName: 'test',
      hasReadCap: true,
      hasWriteCap: true,
    }
    const call = (method: string, params = {}) =>
      handleSessionBridgeRequest(
        { source: 'sepzok-session', id: 1, type: 'request', method, params },
        opts,
      )
    await Promise.all([call('open', { write: false }), call('open', { write: false })])
    assert.equal(opens, 1)
    await assert.rejects(call('open', { write: true }), /denied/)
    await assert.rejects(call('search'), /no access/)
    denied = false
    assert.deepEqual(await call('search'), { total: 1 })
    assert.equal(closes, 0)
    await call('close')
    assert.equal(closes, 1)
    const late = call('open', { write: false })
    await call('close')
    await assert.rejects(late, /已取消/)
    await assert.rejects(call('search'))
  } finally {
    release()
  }
})

it('rejects v1 requests on an old peer without sending writes or blocking its legacy API', async () => {
  let sent = 0
  const release = attachMeshBridge({
    bindMineDevicePick() {},
    bindMineSlotActiveBar() {},
    async openSessionDataBinding(options) {
      return { ...options, spaceId: 'temp', spaceName: 'test', deviceName: 'test', kind: 'peer' }
    },
    async runSessionDataVerb() {
      sent++
      return { ok: true, status: 200, body: { total: 1 } }
    },
    async closeSessionDataBinding() {},
  })
  const opts = { frameKey: {}, appId: 'test', appName: 'test', hasReadCap: true, hasWriteCap: true }
  const call = (method: string, params = {}, recordContractVersion?: 1) =>
    handleSessionBridgeRequest(
      { source: 'sepzok-session', id: 1, type: 'request', method, params },
      { ...opts, recordContractVersion },
    )
  try {
    await call('open', { write: true })
    await assert.rejects(call('search', {}, 1), { code: 'record_version_unsupported' })
    await assert.rejects(call('write', { ifRevision: 'a' }), { code: 'record_version_unsupported' })
    assert.equal(sent, 0)
    assert.deepEqual(await call('search'), { total: 1 })
    assert.equal(sent, 1)
    await call('close')
  } finally {
    release()
  }
})
