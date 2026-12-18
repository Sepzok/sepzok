import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { attachScreencastMux, createPlaywrightCdpSession } from './screencast-mux.mjs'

function fakeSession() {
  const listeners = new Map()
  const sent = []
  return {
    sent,
    send: async (method, params) => {
      sent.push({ method, params })
      return { result: {} }
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, [])
      listeners.get(method).push(fn)
    },
    emit(method, params) {
      for (const fn of listeners.get(method) || []) fn(params)
    },
  }
}

describe('android screencast mux', () => {
  it('starts once, fans out frames, and acks centrally', async () => {
    const session = fakeSession()
    const mux = attachScreencastMux(session)
    const a = []
    const b = []
    mux.addFrameHandler((ev) => a.push(ev.data))
    await mux.ensureStarted({ quality: 70 })
    await mux.ensureStarted({ quality: 10 })
    const cdp = createPlaywrightCdpSession(mux, session)
    cdp.on('Page.screencastFrame', (ev) => b.push(ev.data))
    await cdp.send('Page.startScreencast', { quality: 10 })
    session.emit('Page.screencastFrame', { data: 'abc', sessionId: 9 })
    assert.deepEqual(a, ['abc'])
    assert.deepEqual(b, ['abc'])
    assert.equal(
      session.sent.filter((s) => s.method === 'Page.startScreencast').length,
      1,
    )
    assert.equal(
      session.sent.some((s) => s.method === 'Page.screencastFrameAck'),
      true,
    )
    await cdp.send('Page.screencastFrameAck', { sessionId: 9 })
    await cdp.detach()
    assert.equal(mux.handlerCount, 1)
  })
})
