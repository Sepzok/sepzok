import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { callModuleCapability } from './capabilityPick.ts'
import { setHostCapabilityMeshTestHooks } from './hostCapabilityMesh.ts'
import { resetMineDeviceSnapshot } from './capabilityKernel/snapshot.ts'
import { setMinePeerOriginTestOverride } from '../../../src/lib/mineBridge.ts'
import '../../../src/lib/mineBridge.install.test.ts'

describe('callModuleCapability', () => {
  afterEach(() => {
    setHostCapabilityMeshTestHooks(null)
    setMinePeerOriginTestOverride(null)
    resetMineDeviceSnapshot()
  })

  it('forwards open slot string via test hook when peer is mine', async () => {
    setMinePeerOriginTestOverride(['https://node.example'])
    setHostCapabilityMeshTestHooks({
      hostRpc: ({ slot, method, body }) => {
        assert.equal(slot, 'flowdoc.bridge')
        assert.equal(method, 'descriptor')
        assert.deepEqual(body, {})
        return {
          ok: true,
          status: 200,
          body: { commands: [{ method: 'run', label: '从头跑' }] },
        }
      },
    })
    const env = await callModuleCapability({
      peerOrigin: 'https://node.example',
      slot: 'flowdoc.bridge',
      method: 'descriptor',
    })
    assert.equal(env.ok, true)
    assert.deepEqual(env.body.commands, [{ method: 'run', label: '从头跑' }])
  })

  it('returns target_not_ready when origin is not mine', async () => {
    setMinePeerOriginTestOverride([])
    const env = await callModuleCapability({
      peerOrigin: 'https://stranger.example',
      slot: 'flowdoc.bridge',
      method: 'state',
    })
    assert.equal(env.ok, false)
    assert.equal(env.code, 'target_not_ready')
  })
})
