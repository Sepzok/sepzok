import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { install, type MacosCircleAuth } from '../host/macosCircle.ts'
import { setMinePeerOriginTestOverride } from '../web/mineDevices/peerSync.ts'

const MINE = 'http://10.1.1.8:8791'
const STRANGER = 'http://10.1.1.9:8791'

function pair(origin: string): MacosCircleAuth {
  return { role: 'pair', peerOrigin: origin }
}

describe('macos mine circle gate', () => {
  afterEach(() => setMinePeerOriginTestOverride(null))

  it('strangers see linked-only packages; mine peers do not', () => {
    const host = { onStorageSet: null as ((packageKey: string) => void) | null }
    const gate = install(host, { E2E_MINE_PEER_ORIGINS: MINE })
    try {
      assert.equal(gate.allowStorageForAuth(pair(STRANGER), 'demo.notes'), false)
      assert.equal(gate.allowStorageForAuth(pair(MINE), 'demo.notes'), true)
      assert.equal(gate.allowStorageForAuth({ role: 'owner', peerOrigin: null }, 'demo.notes'), true)

      host.onStorageSet?.('demo.notes')
      assert.equal(gate.allowStorageForAuth(pair(STRANGER), 'demo.notes'), true)
      assert.equal(gate.allowStorageForAuth(pair(MINE), 'demo.notes'), false)
      assert.equal(gate.allowStorageForAuth(pair(STRANGER), ''), false)
    } finally {
      gate.close()
    }
  })
})
