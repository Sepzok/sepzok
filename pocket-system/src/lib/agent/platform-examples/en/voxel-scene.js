/**
 * Sepzok platform example: sepzok.voxel palace / house scene
 * Source of truth for Agent tool read_platform_example id=voxel-scene
 *
 * Use placeStamp when palace parts exist. If palace/* is missing, brick columns,
 * glass windows, and a custom marble plinth. Do not stop. Do not switch to Quoin / webgl-game-loop.
 */
function hasSepzokVoxel() {
  return typeof sepzok !== 'undefined' && sepzok.voxel && typeof sepzok.voxel.current === 'function'
}

async function placePalaceParts(world) {
  var stamps = await world.listStamps()
  var hasColumn = stamps.stamps.some(function (row) {
    return row.kind === 'palace' && row.style === 'column'
  })
  if (hasColumn) {
    await world.placeStamp({ kind: 'palace', style: 'column', origin: { x: -4, z: 0 } })
    await world.placeStamp({ kind: 'palace', style: 'gate', origin: { x: 0, z: -6 }, facing: 'south' })
    await world.placeStamp({ kind: 'palace', style: 'wall-window', origin: { x: 4, z: 0 }, facing: 'east' })
    await world.placeStamp({ kind: 'palace', style: 'roof', origin: { x: 0, y: 8, z: 0 } })
    return
  }
  await placeCustomPavilion(world)
}

async function placeCustomPavilion(world) {
  await world.defineMaterial({
    name: 'marble',
    color: [0.86, 0.84, 0.8],
  })
  await world.setRegion({
    kind: 'box',
    origin: { x: -3, y: 4, z: -3 },
    size: { x: 7, y: 1, z: 7 },
    material: 'marble',
  })
  await world.fill({
    kind: 'cylinder',
    origin: { x: -2, y: 5, z: -2 },
    radius: 0,
    height: 4,
    material: 'brick',
  })
  await world.fill({
    kind: 'cylinder',
    origin: { x: 2, y: 5, z: -2 },
    radius: 0,
    height: 4,
    material: 'brick',
  })
  await world.setRegion({
    kind: 'box',
    origin: { x: -1, y: 6, z: -3 },
    size: { x: 3, y: 2, z: 1 },
    material: 'glass',
  })
}

async function bootScene() {
  if (!hasSepzokVoxel()) throw new Error('sepzok.voxel is not available in this host.')
  var world = await sepzok.voxel.current()
  await placePalaceParts(world)
  await world.lookAt({ origin: { x: 0, y: 6, z: 0 } })
}

void bootScene
void placeCustomPavilion
