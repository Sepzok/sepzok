import type { AppFileMap, PocketApp } from '../../types.ts'
import { OFFICIAL_HARNESS_IDS } from '../agent/harnessPacks/types.ts'
import { isVoxelWorldApp, PVOX_FILE } from './identity.ts'

/** Finish / preview copy: keep 空白起始世界 so loop hints still match. */
export const VOXEL_WORLD_BUILD_GATE_ZH =
  '还是空白起始世界。overlay 须 current() 后 setRegion/placeStamp/fill 自己改地形，再 lookAt 对准；或写入 world.pvox。不要只留 HUD 盖在空白世界上。'

export const VOXEL_WORLD_BUILD_GATE_EN =
  'This is still the empty starter world. Overlay must current() then setRegion/placeStamp/fill the terrain and lookAt it, or write world.pvox. Do not ship a HUD on the empty starter world.'

export function stripJsComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:'"])\/\/[^\n]*/g, '$1')
}

/**
 * Overlay builds a custom world: open the current world, mutate voxels, then
 * aim the camera. Static source contract — HUD-only / current-only / mutate
 * without lookAt must not pass.
 */
export function overlaySourceBuildsWorld(source: string): boolean {
  const text = stripJsComments(source)
  return (
    /sepzok\.voxel\.(?:current|open)\s*\(/.test(text) &&
    /\.(?:setRegion|placeStamp|fill|carve|generateRegion)\s*\(/.test(text) &&
    /\.lookAt\s*\(/.test(text)
  )
}

export function filesOverlayBuildsWorld(
  files: AppFileMap | null | undefined,
): boolean {
  if (!files) return false
  const chunks: string[] = []
  for (const [path, body] of Object.entries(files)) {
    if (!/\.(html|js)$/i.test(path)) continue
    if (typeof body !== 'string') continue
    if (isPrefabOverlaySource(path, body)) continue
    chunks.push(body)
  }
  return overlaySourceBuildsWorld(chunks.join('\n'))
}

function isPrefabOverlaySource(path: string, body: string): boolean {
  const text = body || ''
  if (path === 'index.html') {
    return (
      !text.trim() ||
      text.includes('data-pocket-empty-starter') ||
      /<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i.test(
        text,
      )
    )
  }
  if (path === 'main.js') {
    return !text.trim() || text.includes("console.log('Sepzok app ready'") || text.includes("console.log('Sepzok app ready'")
  }
  return false
}

export function isVoxelBuildWorkspace(app: {
  files?: AppFileMap | null
  harnessPackId?: string
  requestedCapabilities?: PocketApp['requestedCapabilities']
}): boolean {
  if (app.harnessPackId === OFFICIAL_HARNESS_IDS.voxel) return true
  return isVoxelWorldApp({
    files: app.files || undefined,
    requestedCapabilities: app.requestedCapabilities,
  })
}

/** Shared preview + finish gate. world.pvox counts as a baked world. */
export function voxelWorldBuildGateMessage(
  files: AppFileMap | null | undefined,
  harnessPackId: string | undefined,
  requestedCapabilities?: PocketApp['requestedCapabilities'],
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  const map = files || {}
  if (
    !isVoxelBuildWorkspace({
      files: map,
      harnessPackId,
      requestedCapabilities,
    })
  ) {
    return null
  }
  if (typeof map[PVOX_FILE] === 'string') return null
  if (filesOverlayBuildsWorld(map)) return null
  return locale === 'en' ? VOXEL_WORLD_BUILD_GATE_EN : VOXEL_WORLD_BUILD_GATE_ZH
}
