import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolvePeerHostLeaf } from './peerHostLeaf.ts'

describe('resolvePeerHostLeaf', () => {
  it('maps seed Sepzok actions to phone chrome', () => {
    assert.deepEqual(
      resolvePeerHostLeaf({ actionId: 'sepzok.action_phone' }),
      { kind: 'home' },
    )
    assert.deepEqual(
      resolvePeerHostLeaf({ actionId: 'sepzok.action_enter_studio' }),
      { kind: 'create' },
    )
    assert.deepEqual(
      resolvePeerHostLeaf({ actionId: 'sepzok.action_discover' }),
      { kind: 'discover' },
    )
    assert.deepEqual(
      resolvePeerHostLeaf({ actionId: 'sepzok.action_settings' }),
      { kind: 'settings' },
    )
  })

  it('maps viewMode when action id is unknown', () => {
    assert.deepEqual(
      resolvePeerHostLeaf({
        actionId: 'custom.action',
        viewMode: 'sepzok-studio',
      }),
      { kind: 'create' },
    )
  })

  it('maps desktop/node host actions to home on phone', () => {
    assert.deepEqual(
      resolvePeerHostLeaf({
        actionId: 'sepzok.action_desktop',
        viewMode: 'sepzok-desktop',
      }),
      { kind: 'home' },
    )
    assert.deepEqual(
      resolvePeerHostLeaf({ actionId: 'sepzok.action_node' }),
      { kind: 'home' },
    )
  })

  it('returns null for flowdoc (peer list UI, not host chrome)', () => {
    assert.equal(
      resolvePeerHostLeaf({
        actionId: 'flowdoc.action_doc',
        viewMode: 'flowdoc.doc',
      }),
      null,
    )
  })
})

