import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import { registerCatalogHostPlugin } from '../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import { localHostCapabilityAdverts } from '../../node-mesh/web/hostCapabilityMesh.ts'
import {
  hostPlugin as meshDataPlugin,
  hostRegistration as meshDataRegistration,
} from '../web/host-units/node-mesh-data.ts'

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('node-mesh-data local adverts', () => {
  it('omits session.data when only node-mesh is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    applyHostPlugin(hostPlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('session.data'), false)
  })

  it('includes session.data when node-mesh-data is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    registerCatalogHostPlugin(meshDataPlugin, meshDataRegistration)
    applyHostPlugin(hostPlugin.id)
    applyHostPlugin(meshDataPlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('session.data'), true)
  })

  it('keeps session data methods off the mesh host unit', () => {
    const meshUnit = readFileSync(
      fileURLToPath(new URL('../../node-mesh/web/host-units/node-mesh.ts', import.meta.url)),
      'utf8',
    )
    const dataUnit = readFileSync(
      fileURLToPath(new URL('../web/host-units/node-mesh-data.ts', import.meta.url)),
      'utf8',
    )
    assert.doesNotMatch(meshUnit, /sessionDataHost|sessionDataVerb|SessionDataConsentModal/)
    assert.match(dataUnit, /attachMeshBridge\(/)
    assert.match(dataUnit, /openSessionDataBinding:/)
  })
})
