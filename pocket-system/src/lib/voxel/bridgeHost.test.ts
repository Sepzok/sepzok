import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { VoxelAgent } from 'sepzok-voxel/agent'
import { VoxelWorld } from 'sepzok-voxel/core'
import { generateIsland } from 'sepzok-voxel/world'
import {
  bindVoxelStage,
  handleVoxelBridgeRequest,
  resetVoxelBridgeForTests,
  setVoxelModuleEnabledForTests,
  VOXEL_BRIDGE_MUTATION_BURST,
  type VoxelStageHandle,
  voxelStageWorldToken,
} from './bridgeHost.ts'

beforeEach(() => {
  setVoxelModuleEnabledForTests(true)
})

afterEach(() => {
  resetVoxelBridgeForTests()
})

function makeSandbox(seed = 7): VoxelStageHandle {
  const world = new VoxelWorld(seed)
  generateIsland(world, 16)
  const agent = new VoxelAgent(
    world,
    () => ({
      origin: [0.5, 12, 0.5],
      direction: [0, -1, 1],
    }),
    {
      teleport() {},
      lookAt() {},
      projectMarker() {
        return { visible: true, x: 12, y: 24 }
      },
    },
  )
  return {
    world,
    agent,
    setQuality() {},
    look() {},
  }
}

const voxelEngineHere = existsSync(
  path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../../vendor/sepzok-voxel/src/shell/index.ts',
  ),
)

describe('voxel bridge host', { skip: voxelEngineHere ? false : '方块世界引擎不在这份检出里' }, () => {
  it('binds the stage world and does not construct a second world on createWorld', async () => {
    const sandbox = makeSandbox(3)
    bindVoxelStage('app-a', sandbox, 'low')
    const created = (await handleVoxelBridgeRequest('app-a', 'createWorld', {
      quality: 'low',
    })) as { worldId: string; quality: string; token: number }
    assert.equal(created.quality, 'low')
    assert.equal(created.token, voxelStageWorldToken('app-a'))
    const again = (await handleVoxelBridgeRequest('app-a', 'current', {})) as { token: number }
    assert.equal(again.token, created.token)
    const mesh = (await handleVoxelBridgeRequest('app-a', 'getMesh', {})) as {
      token: number
      chunks: Array<{ opaqueFaces: number; glassFaces?: number }>
    }
    assert.equal(mesh.token, created.token)
    assert.ok(mesh.chunks.length >= 1)
    assert.equal(Object.prototype.hasOwnProperty.call(mesh.chunks[0] ?? {}, 'positions'), false)
  })

  it('rejects module off, unknown method, oversize region, and raw arrays', async () => {
    setVoxelModuleEnabledForTests(false)
    await assert.rejects(
      () => handleVoxelBridgeRequest('app-a', 'createWorld', {}),
      /方块世界模块未开启/,
    )
    setVoxelModuleEnabledForTests(true)
    bindVoxelStage('app-b', makeSandbox())
    await assert.rejects(
      () => handleVoxelBridgeRequest('app-b', 'configure', {}),
      /未知方法/,
    )
    await assert.rejects(
      () =>
        handleVoxelBridgeRequest('app-b', 'setRegion', {
          kind: 'box',
          origin: { x: 0, y: 0, z: 0 },
          size: { x: 64, y: 64, z: 64 },
          material: 'stone',
        }),
      /体积|过大|超过/,
    )
    await assert.rejects(
      () =>
        handleVoxelBridgeRequest('app-b', 'setRegion', {
          voxels: new Array(16 * 16 * 16).fill(1),
        }),
      /raw/,
    )
  })

  it('rejects medium/high quality and writes without a stage', async () => {
    await assert.rejects(
      () => handleVoxelBridgeRequest('app-c', 'createWorld', { quality: 'medium' }),
      /low、balanced 或 showcase/,
    )
    await assert.rejects(
      () => handleVoxelBridgeRequest('app-c', 'getBlock', { position: { x: 0, y: 0, z: 0 } }),
      /舞台尚未打开/,
    )
  })

  it('placeStamp and setRegion mutate the bound stage world', async () => {
    const sandbox = makeSandbox(4)
    bindVoxelStage('app-same', sandbox)
    const before = sandbox.world.getBlock(2, 8, 2)
    await handleVoxelBridgeRequest('app-same', 'setRegion', {
      kind: 'box',
      origin: { x: 2, y: 8, z: 2 },
      size: { x: 1, y: 1, z: 1 },
      material: 'sand',
    })
    assert.notEqual(sandbox.world.getBlock(2, 8, 2), before)
    assert.equal(sandbox.world.materials.get(sandbox.world.getBlock(2, 8, 2))?.name, 'sand')
    await handleVoxelBridgeRequest('app-same', 'placeStamp', {
      kind: 'prop',
      style: 'crate',
      origin: { x: 6, y: 8, z: 6 },
    })
    assert.equal(sandbox.world.materials.get(sandbox.world.getBlock(6, 8, 6))?.name, 'wood')
  })

  it('fails after dispose and does not open a second session', async () => {
    bindVoxelStage('app-rep', makeSandbox())
    await handleVoxelBridgeRequest('app-rep', 'dispose', {})
    await assert.rejects(
      () => handleVoxelBridgeRequest('app-rep', 'setRegion', {
        kind: 'box',
        origin: { x: 0, y: 4, z: 0 },
        size: { x: 1, y: 1, z: 1 },
        material: 'stone',
      }),
      /舞台尚未打开/,
    )
  })

  it('defineMaterial then setRegion writes the custom name on the stage world', async () => {
    const sandbox = makeSandbox(5)
    bindVoxelStage('app-mat', sandbox)
    await handleVoxelBridgeRequest('app-mat', 'defineMaterial', {
      name: 'marble',
      color: [0.9, 0.9, 0.88],
    })
    await handleVoxelBridgeRequest('app-mat', 'setRegion', {
      kind: 'box',
      origin: { x: 1, y: 8, z: 1 },
      size: { x: 1, y: 1, z: 1 },
      material: 'marble',
    })
    assert.equal(sandbox.world.materials.get(sandbox.world.getBlock(1, 8, 1))?.name, 'marble')
    const listed = (await handleVoxelBridgeRequest('app-mat', 'listMaterials', {})) as {
      materials: Array<{ name: string }>
    }
    assert.ok(listed.materials.some((row) => row.name === 'glass'))
    assert.ok(listed.materials.some((row) => row.name === 'marble'))
    await assert.rejects(
      () =>
        handleVoxelBridgeRequest('app-mat', 'placeStamp', {
          kind: 'tree',
          style: 'oak-missing',
          origin: { x: 0, z: 0 },
        }),
      /未知图章/,
    )
  })

  it('lets overlay boot mutate past 8 calls; bind resets the window', async () => {
    bindVoxelStage('app-rate', makeSandbox())
    for (let i = 0; i < 20; i += 1) {
      await handleVoxelBridgeRequest('app-rate', 'current', {})
    }
    for (let i = 0; i < 12; i += 1) {
      await handleVoxelBridgeRequest('app-rate', 'setRegion', {
        kind: 'box',
        origin: { x: i, y: 8, z: 0 },
        size: { x: 1, y: 1, z: 1 },
        material: 'sand',
      })
    }
    bindVoxelStage('app-rate', makeSandbox())
    for (let i = 0; i < VOXEL_BRIDGE_MUTATION_BURST; i += 1) {
      await handleVoxelBridgeRequest('app-rate', 'setRegion', {
        kind: 'box',
        origin: { x: i % 16, y: 9, z: 1 },
        size: { x: 1, y: 1, z: 1 },
        material: 'stone',
      })
    }
    await assert.rejects(
      () =>
        handleVoxelBridgeRequest('app-rate', 'setRegion', {
          kind: 'box',
          origin: { x: 0, y: 10, z: 0 },
          size: { x: 1, y: 1, z: 1 },
          material: 'dirt',
        }),
      /过于频繁/,
    )
    bindVoxelStage('app-rate', makeSandbox())
    await handleVoxelBridgeRequest('app-rate', 'setRegion', {
      kind: 'box',
      origin: { x: 0, y: 8, z: 0 },
      size: { x: 1, y: 1, z: 1 },
      material: 'sand',
    })
  })
})
