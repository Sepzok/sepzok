import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { listAppliedMeshDirections } from '../../../src/lib/capability/contributions.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration as meshHostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import {
  hostPlugin as meshActionsPlugin,
  hostRegistration as meshActionsRegistration,
} from '../web/host-units/node-mesh-actions.ts'

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('node-mesh-actions mesh directions', () => {
  it('omits actions when only node-mesh is applied', () => {
    registerCatalogHostPlugin(hostPlugin, meshHostRegistration)
    applyHostPlugin(hostPlugin.id)
    const ids = listAppliedMeshDirections().map((row) => row.id)
    assert.equal(ids.includes('actions'), false)
  })

  it('registers actions direction when node-mesh-actions is applied', () => {
    registerCatalogHostPlugin(hostPlugin, meshHostRegistration)
    registerCatalogHostPlugin(meshActionsPlugin, meshActionsRegistration)
    applyHostPlugin(hostPlugin.id)
    applyHostPlugin(meshActionsPlugin.id)
    const actions = listAppliedMeshDirections().filter((row) => row.id === 'actions')
    assert.equal(actions.length, 1)
    assert.equal(actions[0]?.slots.length, 0)
    assert.equal(actions[0]?.shareClass, undefined)
  })

  it('keeps material todo and peer action methods off the mesh host unit', () => {
    const meshUnit = readFileSync(
      fileURLToPath(new URL('../../node-mesh/web/host-units/node-mesh.ts', import.meta.url)),
      'utf8',
    )
    const actionsUnit = readFileSync(
      fileURLToPath(new URL('../web/host-units/node-mesh-actions.ts', import.meta.url)),
      'utf8',
    )
    assert.doesNotMatch(meshUnit, /materialTodos|peerActionHost/)
    assert.match(actionsUnit, /attachMeshBridge\(/)
    assert.match(actionsUnit, /installPeerActionHost:/)
    assert.match(actionsUnit, /submitMaterialCapture:/)
  })
})