/**
 * Sepzok platform example: sepzok.voxel play HUD
 * Source of truth for Agent tool read_platform_example id=voxel-play
 *
 * Use the bed stamp and .wz-bar when present. Otherwise wool regions for the bed
 * and a custom stock bar. Do not stop. Do not switch to Quoin.
 */
function hasSepzokVoxel() {
  return typeof sepzok !== 'undefined' && sepzok.voxel && typeof sepzok.voxel.current === 'function'
}

async function placeCatalogBed(world) {
  var stamps = await world.listStamps()
  var hasBed = stamps.stamps.some(function (row) {
    return row.kind === 'prop' && row.style === 'bed'
  })
  if (hasBed) {
    await world.placeStamp({ kind: 'prop', style: 'bed', origin: { x: 3, z: -2 }, facing: 'east' })
    return
  }
  await placeWoolBed(world)
}

async function placeWoolBed(world) {
  await world.setRegion({
    kind: 'box',
    origin: { x: 3, y: 5, z: -2 },
    size: { x: 2, y: 1, z: 3 },
    material: 'wood',
  })
  await world.setRegion({
    kind: 'box',
    origin: { x: 3, y: 6, z: -2 },
    size: { x: 2, y: 1, z: 3 },
    material: 'wool-red',
  })
}

function mountCatalogBar(value) {
  var bar = document.querySelector('.wz-bar')
  if (!bar) return mountCustomStock(value)
  bar.innerHTML = '<i style="width:' + Math.round(value * 100) + '%"></i>'
}

function mountCustomStock(value) {
  var el = document.createElement('div')
  el.style.cssText = 'position:absolute;left:16px;top:48px;width:140px;height:10px;border-radius:999px;background:rgba(26,34,48,0.28);overflow:hidden;'
  var fill = document.createElement('span')
  fill.style.cssText = 'display:block;height:100%;width:' + Math.round(value * 100) + '%;background:#3d6ca8;'
  el.appendChild(fill)
  document.body.appendChild(el)
  return el
}

async function bootPlayHud() {
  if (!hasSepzokVoxel()) throw new Error('sepzok.voxel is not available in this host.')
  var world = await sepzok.voxel.current()
  await placeCatalogBed(world)
  await world.lookAt({ origin: { x: 3, y: 7, z: -2 } })
  mountCatalogBar(0.7)
}

void bootPlayHud
void placeWoolBed
void mountCustomStock
