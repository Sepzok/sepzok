import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  filesOverlayBuildsWorld,
  overlaySourceBuildsWorld,
  voxelWorldBuildGateMessage,
  VOXEL_WORLD_BUILD_GATE_EN,
} from './overlayContract.ts'

const BUILDING =
  '(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: "tree", style: "oak", origin: [0, 0, 0] }); await world.lookAt({ origin: { x: 0, y: 6, z: 0 } }); })();'

describe('voxel overlayBuildsWorld contract', () => {
  it('requires current/open, a voxel mutation, and lookAt', () => {
    assert.equal(overlaySourceBuildsWorld(BUILDING), true)
    assert.equal(
      overlaySourceBuildsWorld(
        'const world = await sepzok.voxel.open(); world.fill({}); world.lookAt({ origin: [0, 6, 0] })',
      ),
      true,
    )
    assert.equal(
      overlaySourceBuildsWorld(
        'document.body.innerHTML = "<p class=\\"wz-panel\\">HUD</p>"',
      ),
      false,
    )
    assert.equal(
      overlaySourceBuildsWorld(
        'const world = await sepzok.voxel.current(); world.lookAt({ origin: [0, 6, 0] })',
      ),
      false,
    )
    assert.equal(
      overlaySourceBuildsWorld(
        'const world = await sepzok.voxel.current(); await world.placeStamp({ kind: "tree" })',
      ),
      false,
    )
  })

  it('ignores commented-out current/placeStamp/lookAt', () => {
    assert.equal(
      overlaySourceBuildsWorld(
        '/* sepzok.voxel.current(); world.placeStamp(); world.lookAt(); */\nconst hud = 1\n',
      ),
      false,
    )
    assert.equal(
      overlaySourceBuildsWorld(
        '// sepzok.voxel.current()\n// world.placeStamp()\n// world.lookAt()\n',
      ),
      false,
    )
  })

  it('does not treat generateIsland as a custom world', () => {
    assert.equal(
      overlaySourceBuildsWorld(
        'const world = await sepzok.voxel.current(); generateIsland(world, 22); world.lookAt({ origin: [0, 6, 0] })',
      ),
      false,
    )
  })

  it('joins html + js files; world.pvox skips the overlay contract', () => {
    assert.equal(
      filesOverlayBuildsWorld({
        'index.html': '<p class="wz-panel">落叶</p>',
        'main.js': BUILDING,
      }),
      true,
    )
    assert.equal(
      filesOverlayBuildsWorld({
        'index.html': '<p class="wz-panel">落叶</p>',
        'main.js': 'document.querySelector(".wz-panel").textContent = "扫"',
      }),
      false,
    )
    assert.equal(
      voxelWorldBuildGateMessage(
        { 'world.pvox': 'x' },
        'official.voxel',
      ),
      null,
    )
    const emptyGate =
      voxelWorldBuildGateMessage({ 'voxel.json': '{}' }, 'official.voxel') || ''
    assert.match(emptyGate, /空白起始世界/)
    assert.doesNotMatch(emptyGate, /搭岛/)
    assert.doesNotMatch(VOXEL_WORLD_BUILD_GATE_EN, /island/)
    assert.match(
      voxelWorldBuildGateMessage(
        {
          'voxel.json': '{}',
          'index.html': '<p class="wz-panel">HUD</p>',
          'main.js': 'document.body.appendChild(document.createElement("div"))',
        },
        'official.app',
        [{ connectionId: 'sepzok-voxel', capabilities: ['world'] }],
      ) || '',
      /current\(\)/,
    )
    assert.equal(
      voxelWorldBuildGateMessage(
        { 'main.js': BUILDING },
        'official.voxel',
      ),
      null,
    )
    assert.match(
      voxelWorldBuildGateMessage(
        {
          'voxel.json': '{}',
          'main.js':
            "console.log('Sepzok app ready');\n" + BUILDING,
        },
        'official.voxel',
      ) || '',
      /空白起始世界/,
    )
  })
})
