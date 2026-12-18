import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { installHostPermissionBridge } from './hostPermissionBridge.ts'

describe('installHostPermissionBridge', () => {
  it('posts camera and album groups on sepzok-host-perm', () => {
    const src = installHostPermissionBridge()
    assert.match(src, /sepzok-host-perm/)
    assert.match(src, /requestHostPermission/)
    assert.match(src, /openHostAppSettings/)
    assert.match(src, /callHostPerm\('request'/)
    assert.doesNotMatch(src, /sepzok-speech-record/)
  })
})
