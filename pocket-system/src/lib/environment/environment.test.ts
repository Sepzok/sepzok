import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  EnvironmentError,
  cloudEnvId,
  formatEnvActionAddress,
  formatEnvAppAddress,
  formatEnvId,
  parseEnvActionAddress,
  parseEnvAppAddress,
  parseEnvId,
} from './index.ts'

describe('environment ids (core)', () => {
  it('parses local and cloud', () => {
    assert.deepEqual(parseEnvId('local'), { kind: 'local' })
    assert.deepEqual(parseEnvId(cloudEnvId()), {
      kind: 'cloud',
      providerId: 'sepzok-official',
    })
  })

  it('rejects peer-shaped ids without an interconnect plugin', () => {
    assert.throws(() => parseEnvId('peer:http://a'), (err: unknown) => {
      return err instanceof EnvironmentError && err.code === 'peer_unavailable'
    })
    assert.throws(() => parseEnvId('peer:'), EnvironmentError)
  })

  it('rejects illegal envId without falling back to local', () => {
    assert.throws(() => parseEnvId(''), EnvironmentError)
    assert.throws(() => parseEnvId('cloud:'), EnvironmentError)
    assert.throws(() => parseEnvId('linked'), EnvironmentError)
    assert.throws(() => parseEnvId(null), EnvironmentError)
  })

  it('round-trips formatEnvId for local and cloud', () => {
    assert.equal(formatEnvId({ kind: 'local' }), 'local')
    assert.throws(() => formatEnvId({ kind: 'peer', bondId: 'http://a/' }))
    assert.equal(
      formatEnvId({ kind: 'cloud', providerId: 'sepzok-official' }),
      'cloud:sepzok-official',
    )
  })
})

describe('environment addresses (core)', () => {
  it('parses app and action addresses for cloud', () => {
    const envId = cloudEnvId()
    const appAddr = formatEnvAppAddress(envId, 'notes.inbox')
    assert.deepEqual(parseEnvAppAddress(appAddr), {
      env: { kind: 'cloud', providerId: 'sepzok-official' },
      packageKey: 'notes.inbox',
    })
    const act = formatEnvActionAddress(envId, 'notes.inbox', 'ready')
    assert.deepEqual(parseEnvActionAddress(act), {
      env: { kind: 'cloud', providerId: 'sepzok-official' },
      packageKey: 'notes.inbox',
      actionOrPortId: 'ready',
    })
  })

  it('rejects thin address shapes', () => {
    assert.throws(() => parseEnvAppAddress('notes.inbox'), EnvironmentError)
    assert.throws(
      () => parseEnvActionAddress('env/local/action/only'),
      EnvironmentError,
    )
  })
})