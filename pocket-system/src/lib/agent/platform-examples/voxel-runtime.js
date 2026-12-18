/**
 * Sepzok platform example: sepzok.voxel current world
 * Source of truth for Agent tool read_platform_example id=voxel-runtime
 * Runtime: VoxelView overlay（声明 sepzok-voxel + world，打开即进入当前世界）
 *
 * 先 listMaterials / listStamps；有对口图章就 placeStamp。
 * 目录没有时 defineMaterial + 圆柱/球自制，不要停，不要改走 Quoin。
 * 搭完 lookAt({ origin }) 对准。不要传 raw 16³ 立方。画质只有 low / balanced / showcase。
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
    throw new Error('当前环境无 sepzok.voxel。请在支持方块世界的随造宿主中运行。')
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
      description: '方块世界',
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
