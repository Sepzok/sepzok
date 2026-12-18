import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EnvironmentError } from '../../../../src/lib/environment/types.ts'
import { formatPeerEnvId, parsePeerEnvIdString, peerEnvId } from './peerEnv.ts'

describe('peer env ids (plugin)', () => {
  it('formats and parses peer bond origins', () => {
    const envId = peerEnvId('http://a')
    assert.equal(envId, 'peer:http://a')
    assert.deepEqual(parsePeerEnvIdString(envId), {
      kind: 'peer',
      bondId: 'http://a',
    })
    assert.equal(formatPeerEnvId({ kind: 'peer', bondId: 'http://a' }), 'peer:http://a')
  })

  it('rejects empty peer bond', () => {
    assert.throws(() => parsePeerEnvIdString('peer:'), EnvironmentError)
    assert.throws(() => peerEnvId(''), EnvironmentError)
  })
})