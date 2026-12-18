/**
 * Sepzok platform example: sepzok.voxel current world
 * Source of truth for Agent tool read_platform_example id=voxel-runtime
 * Runtime: VoxelView overlay (declare sepzok-voxel + world; opening enters the current world)
 *
 * Start with listMaterials / listStamps; use placeStamp when the catalog has a match.
 * If the catalog has no match, defineMaterial + cylinder/sphere. Do not stop.
 * After building, lookAt({ origin }). Do not switch to Quoin. Do not pass raw 16³ cubes.
 * Quality is only low / balanced / showcase.
 */
function hasSepzokVoxel() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.voxel &&
    typeof sepzok.voxel.current === 'function'
  )
}

async function currentVoxelWorld() {
  if (!hasSepzokVoxel()) {
    throw new Error('sepzok.voxel is not available in this host.')
  }
  return sepzok.voxel.current()
}

async function placeCatalogTree(world) {
  var stamps = await world.listStamps()
  var hasOak = stamps.stamps.some(function (row) {
    return row.kind === 'tree' && row.style === 'oak'
  })
  if (hasOak) {
    return world.placeStamp({
      kind: 'tree',
      style: 'oak',
      origin: { x: 4, z: 4 },
      facing: 'north',
    })
  }
  return placeCustomCanopy(world)
}

async function placeCustomCanopy(world) {
  await world.defineMaterial({
    name: 'canopy-teal',
    color: [0.12, 0.55, 0.42],
  })
  await world.fill({
    kind: 'cylinder',
    origin: { x: 6, y: 4, z: 6 },
    radius: 0,
    height: 4,
    material: 'log',
  })
  await world.fill({
    kind: 'sphere',
    origin: { x: 6, y: 8, z: 6 },
    radius: 2,
    material: 'canopy-teal',
  })
}

function declareVoxelCapability() {
  set_meta({
    requestedCapabilities: [{
      connectionId: 'sepzok-voxel',
      capabilities: ['world'],
      description: 'Voxel world',
    }],
  })
}

function bindWorldTap(world, onHit) {
  if (!world || typeof world.onTap !== 'function') return
  world.onTap(function (hit) {
    if (!hit || !hit.point) return
    onHit(hit)
  })
}

async function bootWorld() {
  var world = await currentVoxelWorld()
  await placeCatalogTree(world)
  await world.lookAt({ origin: { x: 4, y: 6, z: 4 } })
}

void currentVoxelWorld
void placeCatalogTree
void placeCustomCanopy
void declareVoxelCapability
void bindWorldTap
void bootWorld
