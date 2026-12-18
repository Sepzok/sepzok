import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import { localHostCapabilityAdverts } from '../../node-mesh/web/hostCapabilityMesh.ts'
import {
  hostPlugin as meshComputePlugin,
  hostRegistration as meshComputeRegistration,
} from '../web/host-units/node-mesh-compute.ts'

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('node-mesh-compute local adverts', () => {
  it('omits compute slots when only node-mesh is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    applyHostPlugin(hostPlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('chat.reply'), false)
  })

  it('includes compute slots when node-mesh-compute is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    registerCatalogHostPlugin(meshComputePlugin, meshComputeRegistration)
    applyHostPlugin(hostPlugin.id)
    applyHostPlugin(meshComputePlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('chat.reply'), true)
  })
})