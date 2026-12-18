import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const store = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../web/mineDevices/peerLinkStore.ts'),
  'utf8',
)

describe('peer link store contract', () => {
  it('notes other-peer reachability and the share-lan prompt', () => {
    assert.match(store, /noteOtherPeerReachability/)
    assert.match(store, /shouldPromptShareLanModal/)
  })
})
