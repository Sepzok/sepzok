/**
 * Sepzok platform example: sepzok.voxel speech overlay
 * Source of truth for Agent tool read_platform_example id=voxel-speech
 *
 * 先改 .wz-speech CSS 变量。没有合适 HUD class 就自写气泡 DOM。
 * 用户角色出生 / lookAt 锚点，不要再摆一个代表玩家的 figure。
 */
function hasSepzokVoxel() {
  return typeof sepzok !== 'undefined' && sepzok.voxel && typeof sepzok.voxel.current === 'function'
}

async function styleCatalogSpeech() {
  document.documentElement.style.setProperty('--wz-bubble-bg', 'rgba(255,252,245,0.94)')
  document.documentElement.style.setProperty('--wz-bubble-fg', '#1a2230')
  document.documentElement.style.setProperty('--wz-accent', '#3d6ca8')
  var bubble = document.querySelector('.wz-speech')
  if (bubble) bubble.textContent = '站到石碑前。'
}

function placeCustomSpeechBubble(text) {
  var el = document.createElement('div')
  el.setAttribute('data-wz-click', '1')
  el.style.cssText = 'position:absolute;left:16px;right:16px;bottom:120px;padding:12px 14px;border-radius:14px;background:#fff;color:#1a2230;font:15px/1.45 sans-serif;pointer-events:auto;'
  el.textContent = text
  document.body.appendChild(el)
  return el
}

async function spawnAtNamedSpot() {
  if (!hasSepzokVoxel()) throw new Error('当前环境无 sepzok.voxel。')
  var world = await sepzok.voxel.current()
  await world.setMarker({ id: 'hero', origin: { x: 2, y: 8, z: 2 }, label: '主角' })
  await world.lookAt({ markerId: 'hero' })
  if (!document.querySelector('.wz-speech')) {
    placeCustomSpeechBubble('从这边走进院子。')
  } else {
    await styleCatalogSpeech()
  }
}

void spawnAtNamedSpot
void placeCustomSpeechBubble
void styleCatalogSpeech
