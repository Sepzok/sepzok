import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  handleHostPermRequest,
  isHostPermRequest,
  type HostPermRequest,
} from './hostPermissionIframe.ts'

function req(
  method: HostPermRequest['method'],
  params?: Record<string, unknown>,
): HostPermRequest {
  return {
    source: 'sepzok-host-perm',
    type: 'request',
    id: 1,
    method,
    params,
  }
}

describe('isHostPermRequest', () => {
  it('accepts sepzok-host-perm envelopes', () => {
    assert.equal(isHostPermRequest(req('request', { name: 'camera' })), true)
    assert.equal(
      isHostPermRequest({
        source: 'pocket-host-perm',
        type: 'request',
        id: 1,
        method: 'request',
      }),
      true,
    )
    assert.equal(isHostPermRequest(req('request', { name: 'camera' })), true)
    assert.equal(isHostPermRequest({ source: 'sepzok-speech-record' }), false)
  })
})

describe('handleHostPermRequest', () => {
  it('rejects unknown permission groups', async () => {
    await assert.rejects(
      () => handleHostPermRequest(req('request', { name: 'not-a-group' })),
      /未知权限组/,
    )
  })

  it('resolves unsupported for camera when the host bridge is missing', async () => {
    assert.equal(await handleHostPermRequest(req('request', { name: 'camera' })), 'unsupported')
    assert.equal(
      await handleHostPermRequest(req('request', { name: 'media_images' })),
      'unsupported',
    )
    assert.equal(
      await handleHostPermRequest(req('request', { name: 'bluetooth' })),
      'unsupported',
    )
  })

  it('opens settings as a boolean flag when the host bridge is missing', async () => {
    assert.deepEqual(await handleHostPermRequest(req('openSettings')), { opened: false })
  })
})
