import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  currentMeshBridge,
  installPeerActionHost,
  MESH_UNAVAILABLE,
  materialTodoCount,
  readMaterialTodoSnapshot,
  submitMaterialCapture,
} from '../../../src/lib/meshBridge.ts'
import { hostRegistration as meshHostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import { hostRegistration as meshActionsRegistration } from '../web/host-units/node-mesh-actions.ts'

describe('mesh bridge and node-mesh-actions', () => {
  it('has no todo or action methods until node-mesh-actions installs', async () => {
    meshHostRegistration.install?.()
    const bridge = currentMeshBridge()
    assert.ok(bridge)
    assert.equal(typeof bridge.submitMaterialCapture, 'undefined')
    assert.equal(typeof bridge.installPeerActionHost, 'undefined')
    await assert.rejects(
      submitMaterialCapture({ origin: 'http://192.168.1.9:8765', requestId: 'req-x' }),
      (err: Error) => err.message === MESH_UNAVAILABLE,
    )
    assert.throws(() => installPeerActionHost(), (err: Error) => err.message === MESH_UNAVAILABLE)
    assert.equal(readMaterialTodoSnapshot().rev, 0)
    assert.equal(materialTodoCount('http://192.168.1.9:8765'), 0)

    meshActionsRegistration.install?.()
    assert.equal(typeof currentMeshBridge()?.submitMaterialCapture, 'function')
    assert.equal(typeof currentMeshBridge()?.installPeerActionHost, 'function')
  })
})
