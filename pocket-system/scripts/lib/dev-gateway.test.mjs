import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { probeLocalGateway } from './dev-gateway.mjs'

function jsonRes(ok, body, status = ok ? 200 : 500) {
  return {
    ok,
    status,
    json: async () => body,
  }
}

describe('probeLocalGateway', () => {
  it('ready when /health returns ok + version', async () => {
    const state = await probeLocalGateway(async () =>
      jsonRes(true, { ok: true, version: '1.0.0' }),
    )
    assert.equal(state, 'ready')
  })

  it('occupied when something else answers', async () => {
    const state = await probeLocalGateway(async () =>
      jsonRes(true, { hello: true }),
    )
    assert.equal(state, 'occupied')
  })

  it('down when the port refuses', async () => {
    const state = await probeLocalGateway(async () => {
      throw new Error('ECONNREFUSED')
    })
    assert.equal(state, 'down')
  })
})
