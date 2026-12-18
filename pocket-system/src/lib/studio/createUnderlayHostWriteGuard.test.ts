import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  CREATE_UNDERLAY_PEEK_WRITE_DENIED,
  hostPersistBridgeHit,
} from './createUnderlayHostWriteGuard.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createUnderlayHostWriteGuard', () => {
  it('freezes private document edits but allows reads', () => {
    const req = { source: 'sepzok-files', type: 'request', id: 23 }
    assert.equal(hostPersistBridgeHit({ ...req, method: 'readPrivate' }), null)
    for (const method of ['writePrivate', 'removePrivate']) {
      assert.deepEqual(hostPersistBridgeHit({ ...req, method }), {
        kind: 'request', channel: req.source, id: req.id,
      })
    }
  })
  it('hostPersistBridgeHit classifies storage and list-preview writes', () => {
    assert.deepEqual(
      hostPersistBridgeHit({
        source: 'sepzap-storage',
        type: 'mutate',
        method: 'setItem',
        key: 'k',
        value: 'v',
      }),
      { kind: 'storage' },
    )
    assert.equal(
      hostPersistBridgeHit({
        source: 'sepzap-list-preview',
        type: 'request',
        id: 7,
        method: 'get',
      }),
      null,
    )
    assert.deepEqual(
      hostPersistBridgeHit({
        source: 'sepzap-list-preview',
        type: 'request',
        id: 8,
        method: 'set',
        params: { text: 'hi' },
      }),
      { kind: 'request', channel: 'sepzap-list-preview', id: 8 },
    )
  })

})

describe('create underlay peek write wiring', () => {
  it('RunnerFrame passes hostWritesFrozen into onMessage ctx', () => {
    const runner = readFileSync(
      join(here, '../../components/RunnerFrame.tsx'),
      'utf8',
    )
    const onMessage = readFileSync(
      join(here, '../../components/runnerFrameOnMessage.ts'),
      'utf8',
    )
    assert.match(runner, /hostWritesFrozen/)
    assert.match(runner, /hostWritesFrozenRef/)
    assert.match(onMessage, /CREATE_UNDERLAY_PEEK_WRITE_DENIED/)
    assert.match(onMessage, /hostPersistBridgeHit/)
  })

  it('denied message is stable for light apps', () => {
    assert.match(CREATE_UNDERLAY_PEEK_WRITE_DENIED, /只读/)
  })
})