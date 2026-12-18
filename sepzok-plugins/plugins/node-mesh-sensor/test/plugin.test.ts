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
  hostPlugin as meshSensorPlugin,
  hostRegistration as meshSensorRegistration,
} from '../web/host-units/node-mesh-sensor.ts'

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('node-mesh-sensor local adverts', () => {
  it('omits sensor slots when only node-mesh is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    applyHostPlugin(hostPlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('speech.mic'), false)
  })

  it('includes sensor slots when node-mesh-sensor is applied', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    registerCatalogHostPlugin(meshSensorPlugin, meshSensorRegistration)
    applyHostPlugin(hostPlugin.id)
    applyHostPlugin(meshSensorPlugin.id)
    const slots = localHostCapabilityAdverts().map((row) => row.slot)
    assert.equal(slots.includes('speech.mic'), true)
  })

  it('keeps sensor methods off the mesh host unit', () => {
    const meshUnit = readFileSync(
      fileURLToPath(new URL('../../node-mesh/web/host-units/node-mesh.ts', import.meta.url)),
      'utf8',
    )
    const sensorUnit = readFileSync(
      fileURLToPath(new URL('../web/host-units/node-mesh-sensor.ts', import.meta.url)),
      'utf8',
    )
    assert.doesNotMatch(meshUnit, /mineSensorConsent|meshHostSession|MineSensorConsentModal|peerMicChunks/)
    assert.match(sensorUnit, /attachMeshBridge\(/)
    assert.match(sensorUnit, /openMinePeerSensorSession:/)
  })
})