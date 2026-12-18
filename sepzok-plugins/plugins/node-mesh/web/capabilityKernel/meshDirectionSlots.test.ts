import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyHostPlugin,
  resetHostPluginRuntimeForTests,
  type HostRuntimeInput,
} from '../../../../src/lib/capability/context.ts'
import { listMeshDirections } from '../../../../src/lib/capability/contributions.ts'
import { registerCatalogHostPlugin } from '../../../../src/lib/capability/hostUnitRegistration.ts'
import { hostPlugin, hostRegistration } from '../host-units/node-mesh.ts'
import {
  hostPlugin as meshComputePlugin,
  hostRegistration as meshComputeRegistration,
} from '../../../node-mesh-compute/web/host-units/node-mesh-compute.ts'
import {
  hostPlugin as meshSensorPlugin,
  hostRegistration as meshSensorRegistration,
} from '../../../node-mesh-sensor/web/host-units/node-mesh-sensor.ts'
import {
  hostPlugin as meshDataPlugin,
  hostRegistration as meshDataRegistration,
} from '../../../node-mesh-data/web/host-units/node-mesh-data.ts'
import {
  hostPlugin as meshActionsPlugin,
  hostRegistration as meshActionsRegistration,
} from '../../../node-mesh-actions/web/host-units/node-mesh-actions.ts'

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const registryPath = join(root, 'plugins/node-mesh/web/capabilityKernel/registry-v2.json')

function runtimeInput(): HostRuntimeInput {
  return {
    fiberState: () => undefined,
    aiTransport: 'byok',
    hasLocalLlmKey: false,
    cloudEnabled: false,
    hasCloudSession: false,
    p3dGranted: false,
    drawGranted: false,
    connections: [],
    activeHomePluginId: 'home-in-use',
    activeSkinId: 'plain',
    activeStudioChromeId: 'studio-chrome-mascot',
    speechAsrPluginId: 'speech-asr',
    speechTtsPluginId: 'speech-tts',
    installedSpeechPackIds: [],
    installedLlmModelIds: [],
    isHostPluginUserEnabled: () => true,
  }
}

afterEach(() => {
  resetHostPluginRuntimeForTests()
})

describe('mesh.direction slot registry', () => {
  it('union of direction slots equals registry-v2 ids with no double claim', () => {
    registerCatalogHostPlugin(hostPlugin, hostRegistration)
    registerCatalogHostPlugin(meshComputePlugin, meshComputeRegistration)
    registerCatalogHostPlugin(meshSensorPlugin, meshSensorRegistration)
    registerCatalogHostPlugin(meshDataPlugin, meshDataRegistration)
    registerCatalogHostPlugin(meshActionsPlugin, meshActionsRegistration)
    applyHostPlugin(hostPlugin.id)
    applyHostPlugin(meshComputePlugin.id)
    applyHostPlugin(meshSensorPlugin.id)
    applyHostPlugin(meshDataPlugin.id)
    applyHostPlugin(meshActionsPlugin.id)
    const directions = listMeshDirections(runtimeInput())
    assert.equal(directions.length, 4)

    const registry = JSON.parse(readFileSync(registryPath, 'utf8')) as {
      rows: { id: string; shareClass: string }[]
    }
    const registryIds = new Set(registry.rows.map((row) => row.id))
    const shareBySlot = new Map(registry.rows.map((row) => [row.id, row.shareClass]))

    const union = new Set<string>()
    const ownerBySlot = new Map<string, string>()
    for (const direction of directions) {
      for (const slot of direction.slots) {
        assert.equal(
          ownerBySlot.has(slot),
          false,
          `slot ${slot} claimed by both ${ownerBySlot.get(slot)} and ${direction.id}`,
        )
        ownerBySlot.set(slot, direction.id)
        union.add(slot)
        if (direction.shareClass) {
          assert.equal(
            shareBySlot.get(slot),
            direction.shareClass,
            `slot ${slot} shareClass mismatch for direction ${direction.id}`,
          )
        }
      }
    }

    assert.equal(union.size, registryIds.size)
    for (const id of registryIds) {
      assert.equal(union.has(id), true, `registry id ${id} has no mesh.direction owner`)
    }
    for (const slot of union) {
      assert.equal(registryIds.has(slot), true, `direction slot ${slot} missing from registry-v2`)
    }
  })

  const directionUnits = [
    { id: 'compute', plugin: meshComputePlugin, registration: meshComputeRegistration },
    { id: 'sensor', plugin: meshSensorPlugin, registration: meshSensorRegistration },
    { id: 'data', plugin: meshDataPlugin, registration: meshDataRegistration },
    { id: 'actions', plugin: meshActionsPlugin, registration: meshActionsRegistration },
  ]

  for (const dropped of directionUnits) {
    it(`without ${dropped.id}, the other directions keep their slots`, () => {
      registerCatalogHostPlugin(hostPlugin, hostRegistration)
      applyHostPlugin(hostPlugin.id)
      for (const unit of directionUnits) {
        if (unit.id === dropped.id) continue
        registerCatalogHostPlugin(unit.plugin, unit.registration)
        applyHostPlugin(unit.plugin.id)
      }
      const directions = listMeshDirections(runtimeInput())
      assert.deepEqual(
        directions.map((row) => row.id).sort(),
        directionUnits.filter((unit) => unit.id !== dropped.id).map((unit) => unit.id).sort(),
      )
    })
  }
})